import type { DynamoDBRecord } from 'aws-lambda';
import { fromStreamImage } from '../../data/products.table';
import type { Product } from '../../models/product';
import type { ProductEvent, ProductEventImage } from '../../models/product-event';

const eventImages = (product: Product): ProductEventImage[] =>
  [...product.images]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(({ id, s3Key, url, isPrimary, sortOrder }) => ({ id, s3Key, url, isPrimary, sortOrder }));

const created = (product: Product): ProductEvent => ({
  detailType: 'product.created',
  detail: {
    productId: product.productId,
    tenantId: product.tenantId,
    categoryId: product.categoryId,
    category: product.category,
    name: product.name,
    description: product.description,
    basePrice: product.basePrice,
    isActive: product.isActive,
    attributes: product.attributes,
    images: eventImages(product),
    createdAt: product.createdAt,
  },
});

const updated = (product: Product, categoryChanged: boolean): ProductEvent => ({
  detailType: 'product.updated',
  detail: {
    productId: product.productId,
    tenantId: product.tenantId,
    categoryId: product.categoryId,
    ...(categoryChanged ? { category: product.category } : {}),
    name: product.name,
    description: product.description,
    basePrice: product.basePrice,
    isActive: product.isActive,
    attributes: product.attributes,
    images: eventImages(product),
    updatedAt: product.updatedAt,
  },
});

const deleted = (product: Product, deletedAt: string): ProductEvent => ({
  detailType: 'product.deleted',
  detail: {
    productId: product.productId,
    tenantId: product.tenantId,
    categoryId: product.categoryId,
    deletedAt,
  },
});

/**
 * Traduce un cambio de un producto al evento de dominio:
 *   alta de un producto activo   → product.created (con imágenes: la carga inicial las trae)
 *   cambio de uno activo         → product.updated (foto completa; category solo si cambió)
 *   se marca deletedAt           → product.deleted
 *   se elimina el ítem activo    → product.deleted
 * null si no hay nada que publicar: altas de productos ya borrados (carga
 * inicial) o escrituras sin cambios.
 */
export const toProductEvent = (record: DynamoDBRecord): ProductEvent | null => {
  const before = fromStreamImage(record.dynamodb?.OldImage);
  const after = fromStreamImage(record.dynamodb?.NewImage);

  switch (record.eventName) {
    case 'INSERT':
      return after && !after.deletedAt ? created(after) : null;

    case 'MODIFY': {
      if (!before || !after) return null;
      if (!before.deletedAt && after.deletedAt) return deleted(after, after.deletedAt);
      if (before.deletedAt && !after.deletedAt) return created(after);
      if (after.deletedAt || before.updatedAt === after.updatedAt) return null;
      return updated(after, before.categoryId !== after.categoryId);
    }

    case 'REMOVE':
      // No se eliminan productos desde el código; si alguien lo hace a mano,
      // la lectura lo quita (deletedAt = ahora, gana a cualquier versión anterior).
      return before && !before.deletedAt ? deleted(before, new Date().toISOString()) : null;

    default:
      return null;
  }
};
