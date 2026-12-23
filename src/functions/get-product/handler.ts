import { categoriesReader } from '../../data/categories.reader';
import { productsRepo } from '../../data/products.repository';
import { isDeleted } from '../../models/product';
import { requireTenantId } from '../../shared/authenticated-user';
import { activeById } from '../../shared/categories';
import { ProductNotFoundError } from '../../shared/errors';
import { getProductId, HttpEvent } from '../../shared/http-event';
import { HttpResult, ok, toHttpError } from '../../shared/http-response';
import { toDetail } from '../../shared/product-response';

/** GET /products/{id}: el producto con su categoría, la cadena de ancestros y las imágenes. */
export const handler = async (event: HttpEvent): Promise<HttpResult> => {
  try {
    const tenantId = await requireTenantId(event);
    const productId = getProductId(event);

    const product = await productsRepo.findById(tenantId, productId);
    if (!product || isDeleted(product)) {
      throw new ProductNotFoundError(productId);
    }

    const categories = activeById(await categoriesReader.listByTenant(tenantId));
    return ok('Product retrieved successfully', toDetail(product, categories));
  } catch (error) {
    return toHttpError(error, 'get-product');
  }
};
