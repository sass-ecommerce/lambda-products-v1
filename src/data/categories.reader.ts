import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { Category } from '../models/category';
import { config } from '../shared/config';
import { CATEGORY_SK_PREFIX, fromCategoryItem } from './categories.table';

/**
 * Lectura de las categorías del tenant en ctv-tbl-categories-write-<env>
 * (decisión de la fase 4: la tabla de escritura del otro módulo, en solo
 * lectura, para validar con datos al día). Nunca escribe.
 */
export interface CategoriesReader {
  /** Todas las categorías del tenant, también las borradas. */
  listByTenant(tenantId: string): Promise<Category[]>;
}

interface DocumentClient {
  send(command: unknown): Promise<unknown>;
}

export class DynamoCategoriesReader implements CategoriesReader {
  constructor(
    private readonly client: DocumentClient,
    private readonly table: () => string,
  ) {}

  async listByTenant(tenantId: string): Promise<Category[]> {
    const categories: Category[] = [];
    let startKey: Record<string, unknown> | undefined;
    do {
      const page = (await this.client.send(
        new QueryCommand({
          TableName: this.table(),
          KeyConditionExpression: 'tenantId = :tenantId AND begins_with(sk, :prefix)',
          ExpressionAttributeValues: { ':tenantId': tenantId, ':prefix': CATEGORY_SK_PREFIX },
          ConsistentRead: true,
          ExclusiveStartKey: startKey,
        }),
      )) as { Items?: Record<string, unknown>[]; LastEvaluatedKey?: Record<string, unknown> };
      for (const item of page.Items ?? []) {
        const category = fromCategoryItem(item);
        if (category) categories.push(category);
      }
      startKey = page.LastEvaluatedKey;
    } while (startKey);
    return categories;
  }
}

let instance: CategoriesReader | undefined;
const getInstance = (): CategoriesReader =>
  (instance ??= new DynamoCategoriesReader(
    DynamoDBDocumentClient.from(new DynamoDBClient({ region: config.region })),
    () => config.categoriesTable,
  ));

/** Lector de categorías; el cliente se crea al primer uso. */
export const categoriesReader: CategoriesReader = {
  listByTenant: (...args) => getInstance().listByTenant(...args),
};
