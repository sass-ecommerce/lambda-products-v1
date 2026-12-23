import type { Category } from '../models/category';
import type { CategoryAncestor, Product, ProductImage } from '../models/product';
import { ancestorsOf, categorySummary } from './categories';

/** Imagen con la forma de la entidad ProductImage de Nest. */
export interface ProductImageResponse {
  id: string;
  tenantId: string;
  productId: string;
  s3Key: string;
  url: string;
  isPrimary: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: null;
}

/** Fila de GET /products (findAll de Nest). */
export interface ProductListItem {
  id: string;
  tenantId: string;
  categoryId: string;
  name: string;
  description: string | null;
  basePrice: number;
  isActive: boolean;
  category: CategoryAncestor | null;
  images: ProductImageResponse[];
}

/** GET /products/:id (findOne de Nest). */
export interface ProductDetail extends ProductListItem {
  attributes: Product['attributes'];
  categories: CategoryAncestor[];
}

const toImageResponse = (product: Product, image: ProductImage): ProductImageResponse => ({
  id: image.id,
  tenantId: product.tenantId,
  productId: product.productId,
  s3Key: image.s3Key,
  url: image.url,
  isPrimary: image.isPrimary,
  sortOrder: image.sortOrder,
  createdAt: image.createdAt,
  updatedAt: image.updatedAt,
  deletedAt: null,
});

/** Orden de Nest: portada primero, luego sortOrder y fecha. */
const sortImages = (images: ProductImage[]): ProductImage[] =>
  [...images].sort(
    (a, b) =>
      Number(b.isPrimary) - Number(a.isPrimary) ||
      a.sortOrder - b.sortOrder ||
      a.createdAt.localeCompare(b.createdAt),
  );

export const toListItem = (
  product: Product,
  categories: Map<string, Category>,
): ProductListItem => ({
  id: product.productId,
  tenantId: product.tenantId,
  categoryId: product.categoryId,
  name: product.name,
  description: product.description,
  basePrice: product.basePrice,
  isActive: product.isActive,
  category: categorySummary(categories, product.categoryId),
  images: sortImages(product.images).map((image) => toImageResponse(product, image)),
});

export const toDetail = (product: Product, categories: Map<string, Category>): ProductDetail => {
  const item = toListItem(product, categories);
  return {
    ...item,
    attributes: product.attributes,
    categories: item.category ? ancestorsOf(categories, product.categoryId) : [],
  };
};
