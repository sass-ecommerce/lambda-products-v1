import type { CategoryAncestor, ProductAttribute } from './product';

/**
 * Eventos product.* (source ctv.products) que publica stream-products. Es el
 * contrato que consume event-rule-products (lambda-users-products-v1); se
 * mantiene el que publicaba Nest, más las imágenes en product.created.
 */

/** Imagen en los eventos (sin fechas, como en Nest). */
export interface ProductEventImage {
  id: string;
  s3Key: string;
  url: string;
  isPrimary: boolean;
  sortOrder: number;
}

export interface ProductCreatedDetail {
  productId: string;
  tenantId: string;
  categoryId: string;
  category: CategoryAncestor[];
  name: string;
  description: string | null;
  basePrice: number;
  isActive: boolean;
  attributes: ProductAttribute[];
  /** Nuevo: Nest las mandaba recién en product.updated (la carga inicial trae imágenes). */
  images: ProductEventImage[];
  createdAt: string;
}

/** Foto completa del producto; `category` solo si cambió. */
export interface ProductUpdatedDetail {
  productId: string;
  tenantId: string;
  categoryId: string;
  category?: CategoryAncestor[];
  name: string;
  description: string | null;
  basePrice: number;
  isActive: boolean;
  attributes: ProductAttribute[];
  images: ProductEventImage[];
  updatedAt: string;
}

export interface ProductDeletedDetail {
  productId: string;
  tenantId: string;
  categoryId: string;
  deletedAt: string;
}

export type ProductEvent =
  | { detailType: 'product.created'; detail: ProductCreatedDetail }
  | { detailType: 'product.updated'; detail: ProductUpdatedDetail }
  | { detailType: 'product.deleted'; detail: ProductDeletedDetail };
