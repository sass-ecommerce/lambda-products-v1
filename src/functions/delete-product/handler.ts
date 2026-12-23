import { ProductConflictError, productsRepo } from '../../data/products.repository';
import { isDeleted } from '../../models/product';
import { requireTenantId } from '../../shared/authenticated-user';
import { nextVersion } from '../../shared/clock';
import { ProductNotFoundError } from '../../shared/errors';
import { getProductId, HttpEvent } from '../../shared/http-event';
import { HttpResult, ok, toHttpError } from '../../shared/http-response';

/**
 * DELETE /products/{id}: borrado lógico. El stream publica product.deleted y
 * lambda-collections-v1 saca el producto de sus colecciones.
 */
export const handler = async (event: HttpEvent): Promise<HttpResult> => {
  try {
    const tenantId = await requireTenantId(event);
    const productId = getProductId(event);

    const product = await productsRepo.findById(tenantId, productId);
    if (!product || isDeleted(product)) {
      throw new ProductNotFoundError(productId);
    }

    try {
      await productsRepo.softDelete(product, nextVersion(product.updatedAt));
    } catch (error) {
      // Lo borró otra petición entre la lectura y la escritura: 404, como si no existiera.
      if (error instanceof ProductConflictError) throw new ProductNotFoundError(productId);
      throw error;
    }

    return ok('Product deleted successfully', null);
  } catch (error) {
    return toHttpError(error, 'delete-product');
  }
};
