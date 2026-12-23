import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import type { Product } from '../models/product';
import { config } from '../shared/config';
import { fromProductItem, PRODUCT_SK_PREFIX, productSk, toProductItem } from './products.table';

/** El producto cambió (o se borró) entre la lectura y la escritura. */
export class ProductConflictError extends Error {
  constructor(productId: string) {
    super(`Product ${productId} changed concurrently`);
    this.name = 'ProductConflictError';
  }
}

export interface ProductsRepository {
  /** Todos los productos del tenant, también los borrados. */
  listByTenant(tenantId: string): Promise<Product[]>;
  findById(tenantId: string, productId: string): Promise<Product | null>;
  create(product: Product): Promise<void>;
  /**
   * Reemplaza el producto si sigue activo y nadie lo cambió desde que se leyó
   * (`previous.updatedAt`). Si no, lanza ProductConflictError.
   */
  replace(previous: Product, next: Product): Promise<void>;
  /** Borrado lógico si sigue activo; si no, lanza ProductConflictError. */
  softDelete(product: Product, deletedAt: string): Promise<void>;
}

interface DocumentClient {
  send(command: unknown): Promise<unknown>;
}

const ACTIVE = 'attribute_exists(sk) AND attribute_not_exists(deletedAt)';

export class DynamoProductsRepository implements ProductsRepository {
  constructor(
    private readonly client: DocumentClient,
    private readonly table: () => string,
  ) {}

  async listByTenant(tenantId: string): Promise<Product[]> {
    const products: Product[] = [];
    let startKey: Record<string, unknown> | undefined;
    do {
      const page = (await this.client.send(
        new QueryCommand({
          TableName: this.table(),
          KeyConditionExpression: 'tenantId = :tenantId AND begins_with(sk, :prefix)',
          ExpressionAttributeValues: { ':tenantId': tenantId, ':prefix': PRODUCT_SK_PREFIX },
          ConsistentRead: true,
          ExclusiveStartKey: startKey,
        }),
      )) as { Items?: Record<string, unknown>[]; LastEvaluatedKey?: Record<string, unknown> };
      for (const item of page.Items ?? []) {
        const product = fromProductItem(item);
        if (product) products.push(product);
      }
      startKey = page.LastEvaluatedKey;
    } while (startKey);
    return products;
  }

  async findById(tenantId: string, productId: string): Promise<Product | null> {
    const result = (await this.client.send(
      new GetCommand({
        TableName: this.table(),
        Key: { tenantId, sk: productSk(productId) },
        ConsistentRead: true,
      }),
    )) as { Item?: Record<string, unknown> };
    return fromProductItem(result.Item);
  }

  async create(product: Product): Promise<void> {
    await this.client.send(
      new PutCommand({
        TableName: this.table(),
        Item: toProductItem(product),
        ConditionExpression: 'attribute_not_exists(sk)',
      }),
    );
  }

  async replace(previous: Product, next: Product): Promise<void> {
    try {
      await this.client.send(
        new PutCommand({
          TableName: this.table(),
          Item: toProductItem(next),
          ConditionExpression: `${ACTIVE} AND updatedAt = :previous`,
          ExpressionAttributeValues: { ':previous': previous.updatedAt },
        }),
      );
    } catch (error) {
      if (error instanceof ConditionalCheckFailedException) {
        throw new ProductConflictError(previous.productId);
      }
      throw error;
    }
  }

  async softDelete(product: Product, deletedAt: string): Promise<void> {
    try {
      await this.client.send(
        new UpdateCommand({
          TableName: this.table(),
          Key: { tenantId: product.tenantId, sk: productSk(product.productId) },
          UpdateExpression: 'SET deletedAt = :deletedAt, updatedAt = :deletedAt',
          ConditionExpression: ACTIVE,
          ExpressionAttributeValues: { ':deletedAt': deletedAt },
        }),
      );
    } catch (error) {
      if (error instanceof ConditionalCheckFailedException) {
        throw new ProductConflictError(product.productId);
      }
      throw error;
    }
  }
}

let instance: ProductsRepository | undefined;
const getInstance = (): ProductsRepository =>
  (instance ??= new DynamoProductsRepository(
    DynamoDBDocumentClient.from(new DynamoDBClient({ region: config.region }), {
      marshallOptions: { removeUndefinedValues: true },
    }),
    () => config.productsTable,
  ));

/** Repositorio de la tabla; el cliente se crea al primer uso. */
export const productsRepo: ProductsRepository = {
  listByTenant: (...args) => getInstance().listByTenant(...args),
  findById: (...args) => getInstance().findById(...args),
  create: (...args) => getInstance().create(...args),
  replace: (...args) => getInstance().replace(...args),
  softDelete: (...args) => getInstance().softDelete(...args),
};
