/** Tipos del dominio, sin lógica. El formato de almacenamiento vive en data/. */

/** Atributo libre del producto (ProductAttributeDto de Nest). */
export interface ProductAttribute {
  attributeKey: string;
  attributeLabel: string;
  value: string;
}

/** Imagen del producto. La primera de la lista es la portada. */
export interface ProductImage {
  id: string;
  s3Key: string;
  url: string;
  isPrimary: boolean;
  sortOrder: number;
  /** ISO 8601. */
  createdAt: string;
  updatedAt: string;
}

/** Un eslabón de la cadena de categorías (raíz → categoría del producto). */
export interface CategoryAncestor {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
}

/** Producto de una tienda. Fuente de verdad: ctv-tbl-products-write-<env>. */
export interface Product {
  tenantId: string;
  productId: string;
  categoryId: string;
  /**
   * Cadena de categorías al guardar el producto o cambiarle la categoría. Solo
   * viaja en los eventos (la lectura pública la renombra con category.updated);
   * las respuestas de la API la arman de nuevo desde categories-write.
   */
  category: CategoryAncestor[];
  name: string;
  description: string | null;
  basePrice: number;
  isActive: boolean;
  attributes: ProductAttribute[];
  /** Ordenadas: la primera es la portada. */
  images: ProductImage[];
  /** ISO 8601. */
  createdAt: string;
  /** Igual a createdAt hasta la primera modificación. */
  updatedAt: string;
  /** Borrado lógico: solo existe en los productos borrados. */
  deletedAt?: string;
}

export const isDeleted = (product: Product): boolean => product.deletedAt !== undefined;
