/**
 * Carga inicial: copia products y product_images de Postgres a
 * ctv-tbl-products-write-<stage>, con los mismos UUID (las keys de S3 y las
 * colecciones ya apuntan a ellos).
 *
 *   npm run backfill -- --stage dev            # simulación: solo muestra qué haría
 *   npm run backfill -- --stage dev --apply    # escribe y verifica
 *
 * - Lee la URL de Postgres del SecureString /<stage>/ctv/database/postgres-url
 *   (o de POSTGRES_URL si está definida). Nunca la imprime.
 * - Productos borrados: se copian con deletedAt (el stream no los publica).
 * - Imágenes: las activas, en el orden de Nest (portada, sortOrder, fecha).
 * - Cadena de categorías: la de la copia de categories en Postgres (mismos UUID
 *   que categories-write), raíz → categoría.
 * - No pisa ítems que ya existan: se informan y se saltan.
 * - Ejecutarla después del primer despliegue de stream-products y de los
 *   consumidores que leen products-read: el stream empieza en LATEST y cada
 *   alta activa llena la tabla de lectura.
 */
import { isDeepStrictEqual } from 'node:util';
import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { Client } from 'pg';
import { toProductItem } from '../src/data/products.table';
import type {
  CategoryAncestor,
  Product,
  ProductAttribute,
  ProductImage,
} from '../src/models/product';

const REGION = process.env.AWS_REGION ?? 'us-east-1';

interface ProductRow {
  id: string;
  tenant_id: string;
  category_id: string;
  name: string;
  description: string | null;
  base_price: string;
  is_active: boolean;
  attributes: unknown;
  created_at: Date;
  updated_at: Date | null;
  deleted_at: Date | null;
}

interface ImageRow {
  id: string;
  product_id: string;
  s3_key: string;
  url: string | null;
  is_primary: boolean;
  sort_order: number;
  created_at: Date;
  updated_at: Date | null;
}

interface CategoryRow {
  id: string;
  parent_id: string | null;
  name: string;
  slug: string;
  deleted_at: Date | null;
}

const parseArgs = () => {
  const args = process.argv.slice(2);
  const stageIndex = args.indexOf('--stage');
  const stage = stageIndex >= 0 ? args[stageIndex + 1] : 'dev';
  if (!['dev', 'staging', 'prod'].includes(stage)) throw new Error(`Invalid --stage ${stage}`);
  return { stage, apply: args.includes('--apply') };
};

const getParameter = async (name: string, decrypt = false): Promise<string> => {
  const { Parameter } = await new SSMClient({ region: REGION }).send(
    new GetParameterCommand({ Name: name, WithDecryption: decrypt }),
  );
  if (!Parameter?.Value) throw new Error(`Parameter ${name} is empty`);
  return Parameter.Value;
};

const getPostgresUrl = async (stage: string): Promise<string> => {
  if (process.env.POSTGRES_URL) return process.env.POSTGRES_URL;
  const url = new URL(await getParameter(`/${stage}/ctv/database/postgres-url`, true));
  url.searchParams.delete('sslmode');
  return url.toString();
};

/** Nest guardaba `{}` por defecto en la columna jsonb; el modelo nuevo usa una lista. */
const toAttributes = (value: unknown): ProductAttribute[] =>
  Array.isArray(value) ? (value as ProductAttribute[]) : [];

/** Cadena raíz → categoría, cortada en el primer padre borrado (como la CTE de Nest). */
const ancestors = (byId: Map<string, CategoryRow>, categoryId: string): CategoryAncestor[] => {
  const chain: CategoryAncestor[] = [];
  let current = byId.get(categoryId);
  while (current && !current.deleted_at && chain.length < 20) {
    chain.unshift({
      id: current.id,
      parentId: current.parent_id,
      name: current.name,
      slug: current.slug,
    });
    current = current.parent_id ? byId.get(current.parent_id) : undefined;
  }
  return chain;
};

const main = async () => {
  const { stage, apply } = parseArgs();
  const table = `ctv-tbl-products-write-${stage}`;
  console.log(`${apply ? 'APLICANDO' : 'SIMULACIÓN'} — Postgres → ${table}`);

  const cdnDomain = await getParameter(`/${stage}/ctv/cdn/products-domain-name`);
  const viewUrl = (key: string) =>
    `https://${cdnDomain.replace(/^https?:\/\//, '').replace(/\/+$/, '')}/${key
      .split('/')
      .map(encodeURIComponent)
      .join('/')}`;

  const pg = new Client({
    connectionString: await getPostgresUrl(stage),
    ssl: { rejectUnauthorized: false },
  });
  await pg.connect();
  const productRows = (
    await pg.query<ProductRow>(
      `SELECT id, tenant_id, category_id, name, description, base_price, is_active, attributes,
              created_at, updated_at, deleted_at
         FROM products ORDER BY created_at`,
    )
  ).rows;
  const imageRows = (
    await pg.query<ImageRow>(
      `SELECT id, product_id, s3_key, url, is_primary, sort_order, created_at, updated_at
         FROM product_images
        WHERE deleted_at IS NULL
        ORDER BY is_primary DESC, sort_order ASC, created_at ASC`,
    )
  ).rows;
  const categoryRows = (
    await pg.query<CategoryRow>('SELECT id, parent_id, name, slug, deleted_at FROM categories')
  ).rows;
  await pg.end();

  const categories = new Map(categoryRows.map((row) => [row.id, row]));
  const imagesByProduct = new Map<string, ImageRow[]>();
  for (const row of imageRows) {
    imagesByProduct.set(row.product_id, [...(imagesByProduct.get(row.product_id) ?? []), row]);
  }

  const products: Product[] = productRows.map((row) => {
    const images: ProductImage[] = (imagesByProduct.get(row.id) ?? []).map((image, index) => ({
      id: image.id,
      s3Key: image.s3_key,
      url: image.url ?? viewUrl(image.s3_key),
      // Se normaliza como lo deja replaceImages: la primera es la portada.
      isPrimary: index === 0,
      sortOrder: index,
      createdAt: image.created_at.toISOString(),
      updatedAt: (image.updated_at ?? image.created_at).toISOString(),
    }));
    return {
      tenantId: row.tenant_id,
      productId: row.id,
      categoryId: row.category_id,
      category: ancestors(categories, row.category_id),
      name: row.name,
      description: row.description,
      basePrice: Number(row.base_price),
      isActive: row.is_active,
      attributes: toAttributes(row.attributes),
      images,
      createdAt: row.created_at.toISOString(),
      updatedAt: (row.updated_at ?? row.created_at).toISOString(),
      ...(row.deleted_at ? { deletedAt: row.deleted_at.toISOString() } : {}),
    };
  });

  const active = products.filter((product) => !product.deletedAt);
  const withoutCategory = active.filter((product) => product.category.length === 0);
  const items = products.map(toProductItem);
  console.log(
    `Postgres: ${products.length} productos (${active.length} activos), ${imageRows.length} imágenes activas → ${items.length} ítems`,
  );
  if (withoutCategory.length) {
    console.warn(
      `Aviso: ${withoutCategory.length} productos activos con la categoría borrada o inexistente: ${withoutCategory
        .map((product) => product.productId)
        .join(', ')}`,
    );
  }
  if (!apply) {
    console.log('Nada escrito. Repetir con --apply para cargar.');
    return;
  }

  const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({ region: REGION }), {
    marshallOptions: { removeUndefinedValues: true },
  });
  let written = 0;
  let skipped = 0;
  for (const item of items) {
    try {
      await dynamo.send(
        new PutCommand({
          TableName: table,
          Item: item,
          ConditionExpression: 'attribute_not_exists(sk)',
        }),
      );
      written++;
    } catch (error) {
      if (!(error instanceof ConditionalCheckFailedException)) throw error;
      skipped++;
      console.warn(`Ya existía, no se toca: ${item.tenantId} ${item.sk}`);
    }
  }

  let mismatches = 0;
  for (const expected of items) {
    const { Item } = await dynamo.send(
      new GetCommand({
        TableName: table,
        Key: { tenantId: expected.tenantId, sk: expected.sk },
        ConsistentRead: true,
      }),
    );
    if (!isDeepStrictEqual(JSON.parse(JSON.stringify(expected)), Item)) {
      mismatches++;
      console.error(`Distinto o faltante: ${expected.tenantId} ${expected.sk}`);
    }
  }
  console.log(`Escritos: ${written}. Saltados (ya existían): ${skipped}.`);
  console.log(
    mismatches === 0
      ? `OK: ${items.length} ítems verificados.`
      : `ATENCIÓN: ${mismatches} ítems difieren de Postgres (revisar si son los que ya existían).`,
  );
  if (mismatches > 0) process.exitCode = 1;
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
