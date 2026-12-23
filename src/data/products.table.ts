import type { AttributeValue } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import type { Product } from '../models/product';

/**
 * Formato de ctv-tbl-products-write-<env>. Clave: tenantId (partición) + sk.
 *
 *   sk = PRODUCT#<uuid>  el producto, con sus imágenes en el mismo ítem
 *                        (deletedAt solo si está borrado)
 *
 * lambda-collections-v1 lee esta tabla (solo lectura) con su propia copia de
 * este formato: cualquier cambio se replica allá. test/data/products.table.test.ts
 * fija el ítem exacto.
 */
export const PRODUCT_SK_PREFIX = 'PRODUCT#';

export const productSk = (productId: string): string => `${PRODUCT_SK_PREFIX}${productId}`;

export type ProductItem = Product & { sk: string; entity: 'PRODUCT' };

export const toProductItem = (product: Product): ProductItem => ({
  ...product,
  sk: productSk(product.productId),
  entity: 'PRODUCT',
});

/** Ítem leído de la tabla → producto. null si no es un producto. */
export const fromProductItem = (raw: object | undefined): Product | null => {
  const item = raw as Record<string, unknown> | undefined;
  if (!item || item.entity !== 'PRODUCT') return null;
  return {
    tenantId: item.tenantId as string,
    productId: item.productId as string,
    categoryId: item.categoryId as string,
    category: (item.category as Product['category'] | undefined) ?? [],
    name: item.name as string,
    description: (item.description as string | null | undefined) ?? null,
    basePrice: Number(item.basePrice),
    isActive: item.isActive !== false,
    attributes: (item.attributes as Product['attributes'] | undefined) ?? [],
    images: (item.images as Product['images'] | undefined) ?? [],
    createdAt: item.createdAt as string,
    updatedAt: (item.updatedAt as string | undefined) ?? (item.createdAt as string),
    ...(item.deletedAt ? { deletedAt: item.deletedAt as string } : {}),
  };
};

/** Imagen de un registro del stream (formato DynamoDB JSON) → producto. */
export const fromStreamImage = (image: unknown): Product | null =>
  image ? fromProductItem(unmarshall(image as Record<string, AttributeValue>)) : null;
