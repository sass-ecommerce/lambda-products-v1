import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { StoreProduct, StoreProductImage, StoreProductPage } from '../models/store-product';
import { config } from '../shared/config';

/**
 * Lectura de ctv-tbl-products-read-<env> para la tienda pública. La llena
 * event-rule-products (lambda-event-rule-v1); aquí nunca se escribe. Clave:
 * tenantId (partición) + productId.
 * Solo entrega productos visibles: ni borrados (deletedAt) ni inactivos.
 */
export interface StoreProductsReader {
  /** Hasta `limit` productos; `lastId` es null si no hay más. */
  listPage(tenantId: string, limit: number, after?: string): Promise<StoreProductPage>;
  findById(tenantId: string, productId: string): Promise<StoreProduct | null>;
}

interface DocumentClient {
  send(command: unknown): Promise<unknown>;
}

type Item = Record<string, unknown>;

const VISIBLE =
  'attribute_not_exists(deletedAt) AND (attribute_not_exists(isActive) OR isActive = :active)';

const isVisible = (item: Item): boolean => !item.deletedAt && item.isActive !== false;

const toStoreImage = ({ id, url, isPrimary, sortOrder }: StoreProductImage): StoreProductImage => ({
  id,
  url,
  isPrimary,
  sortOrder,
});

const toStoreProduct = (item: Item): StoreProduct => ({
  productId: item.productId as string,
  name: item.name as string,
  description: (item.description as string | null | undefined) ?? null,
  basePrice: item.basePrice as number,
  categoryId: item.categoryId as string,
  category: (item.category as StoreProduct['category'] | undefined) ?? [],
  attributes: (item.attributes as StoreProduct['attributes'] | undefined) ?? [],
  images: ((item.images as StoreProductImage[] | undefined) ?? []).map(toStoreImage),
  createdAt: item.createdAt as string,
});

export class DynamoStoreProductsReader implements StoreProductsReader {
  constructor(
    private readonly client: DocumentClient,
    private readonly table: () => string,
  ) {}

  /**
   * DynamoDB filtra después de aplicar Limit, así que una página puede venir
   * corta: se sigue leyendo hasta juntar uno más que `limit`, que además dice
   * si queda algo por mostrar.
   */
  async listPage(tenantId: string, limit: number, after?: string): Promise<StoreProductPage> {
    const items: Item[] = [];
    let startKey: Item | undefined = after ? { tenantId, productId: after } : undefined;
    do {
      const page = (await this.client.send(
        new QueryCommand({
          TableName: this.table(),
          KeyConditionExpression: 'tenantId = :tenantId',
          FilterExpression: VISIBLE,
          ExpressionAttributeValues: { ':tenantId': tenantId, ':active': true },
          Limit: limit + 1,
          ExclusiveStartKey: startKey,
        }),
      )) as { Items?: Item[]; LastEvaluatedKey?: Item };
      items.push(...(page.Items ?? []));
      startKey = page.LastEvaluatedKey;
    } while (startKey && items.length <= limit);

    const visible = items.slice(0, limit).map(toStoreProduct);
    return {
      items: visible,
      lastId: items.length > limit ? visible[visible.length - 1].productId : null,
    };
  }

  async findById(tenantId: string, productId: string): Promise<StoreProduct | null> {
    const { Item: item } = (await this.client.send(
      new GetCommand({ TableName: this.table(), Key: { tenantId, productId } }),
    )) as { Item?: Item };
    return item && isVisible(item) ? toStoreProduct(item) : null;
  }
}

let instance: StoreProductsReader | undefined;
const getInstance = (): StoreProductsReader =>
  (instance ??= new DynamoStoreProductsReader(
    DynamoDBDocumentClient.from(new DynamoDBClient({ region: config.region })),
    () => config.productsReadTable,
  ));

/** Lector de la tabla; el cliente se crea al primer uso. */
export const storeProductsReader: StoreProductsReader = {
  listPage: (...args) => getInstance().listPage(...args),
  findById: (...args) => getInstance().findById(...args),
};
