import type { Product } from './product';

/**
 * Producto como lo ve un comprador en la tienda pública (/store). Es una lista
 * cerrada de campos: lo interno (tenantId, isActive, s3Key, versiones) no sale.
 */
export interface StoreProduct {
  productId: string;
  name: string;
  description: string | null;
  basePrice: number;
  categoryId: string;
  /** Cadena raíz → categoría del producto. */
  category: Product['category'];
  attributes: Product['attributes'];
  images: StoreProductImage[];
  createdAt: string;
}

export interface StoreProductImage {
  id: string;
  url: string;
  isPrimary: boolean;
  sortOrder: number;
}

export interface StoreProductPage {
  items: StoreProduct[];
  lastId: string | null;
}
