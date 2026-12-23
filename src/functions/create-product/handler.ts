import { randomUUID } from 'node:crypto';
import { categoriesReader } from '../../data/categories.reader';
import { productsRepo } from '../../data/products.repository';
import type { Product } from '../../models/product';
import { requireTenantId } from '../../shared/authenticated-user';
import { activeById, ancestorsOf } from '../../shared/categories';
import { ProductCategoryMismatchError } from '../../shared/errors';
import { getJsonBody, HttpEvent } from '../../shared/http-event';
import { created, HttpResult, toHttpError } from '../../shared/http-response';
import { parseBody } from '../../shared/validation';
import { createProductSchema } from './schema';

/**
 * POST /products: crea el producto sin imágenes (se agregan después con
 * PATCH, cuando ya existe su carpeta <tenantId>/products/<id>/). La categoría
 * debe ser del tenant y estar activa.
 */
export const handler = async (event: HttpEvent): Promise<HttpResult> => {
  try {
    const tenantId = await requireTenantId(event);
    const input = parseBody(createProductSchema, getJsonBody(event));

    const categories = activeById(await categoriesReader.listByTenant(tenantId));
    if (!categories.has(input.categoryId)) {
      throw new ProductCategoryMismatchError(input.categoryId);
    }

    const now = new Date().toISOString();
    const product: Product = {
      tenantId,
      productId: randomUUID(),
      categoryId: input.categoryId,
      category: ancestorsOf(categories, input.categoryId),
      name: input.name,
      description: input.description ?? null,
      basePrice: input.basePrice,
      isActive: input.isActive ?? true,
      attributes: input.attributes ?? [],
      images: [],
      createdAt: now,
      updatedAt: now,
    };
    await productsRepo.create(product);

    return created('Product created successfully', { id: product.productId });
  } catch (error) {
    return toHttpError(error, 'create-product');
  }
};
