import { storeProductsReader } from '../../data/store-products.reader';
import { ProductNotFoundError } from '../../shared/errors';
import { HttpEvent, UUID_PATTERN } from '../../shared/http-event';
import { HttpResult, ok, toHttpError } from '../../shared/http-response';
import { getStoreTenantId } from '../../shared/store-request';

/** GET /store/products/{id} (pública): un producto activo de la tienda. */
export const handler = async (event: HttpEvent): Promise<HttpResult> => {
  try {
    const tenantId = getStoreTenantId(event);
    const id = event.pathParameters?.id ?? '';

    // Un id mal escrito es una página que no existe: 404, no 400.
    const product = UUID_PATTERN.test(id) ? await storeProductsReader.findById(tenantId, id) : null;
    if (!product) {
      throw new ProductNotFoundError(id);
    }
    return ok('Product retrieved successfully', product);
  } catch (error) {
    return toHttpError(error, 'get-store-product');
  }
};
