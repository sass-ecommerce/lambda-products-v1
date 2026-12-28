import { storeProductsReader } from '../../data/store-products.reader';
import { HttpEvent } from '../../shared/http-event';
import { HttpResult, ok, toHttpError } from '../../shared/http-response';
import { encodeNextToken, getPageParams, getStoreTenantId } from '../../shared/store-request';

/** GET /store/products (pública): productos activos de la tienda, por páginas. */
export const handler = async (event: HttpEvent): Promise<HttpResult> => {
  try {
    const tenantId = getStoreTenantId(event);
    const { limit, after } = getPageParams(event);

    const { items, lastId } = await storeProductsReader.listPage(tenantId, limit, after);
    return ok('Products retrieved successfully', { items, nextToken: encodeNextToken(lastId) });
  } catch (error) {
    return toHttpError(error, 'list-store-products');
  }
};
