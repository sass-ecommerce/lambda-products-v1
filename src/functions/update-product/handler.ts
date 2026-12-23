import { categoriesReader } from '../../data/categories.reader';
import { ProductConflictError, productsRepo } from '../../data/products.repository';
import { isDeleted, Product } from '../../models/product';
import { requireTenantId } from '../../shared/authenticated-user';
import { activeById, ancestorsOf } from '../../shared/categories';
import { nextVersion } from '../../shared/clock';
import { ProductCategoryMismatchError, ProductNotFoundError } from '../../shared/errors';
import { getJsonBody, getProductId, HttpEvent } from '../../shared/http-event';
import { HttpResult, ok, toHttpError } from '../../shared/http-response';
import { productFolder, replaceImages } from '../../shared/product-images';
import { parseBody } from '../../shared/validation';
import { buildViewUrl } from '../../shared/view-url';
import { UpdateProductInput, updateProductSchema } from './schema';

/** Intentos ante una edición en paralelo del mismo producto (Nest lo bloqueaba con un lock). */
const MAX_ATTEMPTS = 3;

/** Nueva versión del producto con los campos enviados. */
const applyChanges = async (
  product: Product,
  input: UpdateProductInput,
  now: Date,
): Promise<Product> => {
  const { images, categoryId, ...fields } = input;
  const next: Product = { ...product, updatedAt: nextVersion(product.updatedAt, now) };

  // Solo se valida la categoría si cambia (como Nest).
  if (categoryId !== undefined && categoryId !== product.categoryId) {
    const categories = activeById(await categoriesReader.listByTenant(product.tenantId));
    if (!categories.has(categoryId)) {
      throw new ProductCategoryMismatchError(categoryId);
    }
    next.categoryId = categoryId;
    next.category = ancestorsOf(categories, categoryId);
  }

  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) Object.assign(next, { [key]: value });
  }

  if (images) {
    next.images = replaceImages(
      product.images,
      images,
      productFolder(product.tenantId, product.productId),
      next.updatedAt,
      buildViewUrl,
    );
  }
  return next;
};

/**
 * PATCH /products/{id}: cambia los campos enviados y, con `images`, deja la
 * lista final de imágenes. Escribe solo si nadie cambió el producto desde que
 * se leyó; si no, vuelve a leer y reintenta.
 */
export const handler = async (event: HttpEvent): Promise<HttpResult> => {
  try {
    const tenantId = await requireTenantId(event);
    const productId = getProductId(event);
    const input = parseBody(updateProductSchema, getJsonBody(event));

    for (let attempt = 1; ; attempt++) {
      const product = await productsRepo.findById(tenantId, productId);
      if (!product || isDeleted(product)) {
        throw new ProductNotFoundError(productId);
      }

      const next = await applyChanges(product, input, new Date());
      try {
        await productsRepo.replace(product, next);
        return ok('Product updated successfully', { id: productId });
      } catch (error) {
        if (!(error instanceof ProductConflictError) || attempt >= MAX_ATTEMPTS) throw error;
      }
    }
  } catch (error) {
    return toHttpError(error, 'update-product');
  }
};
