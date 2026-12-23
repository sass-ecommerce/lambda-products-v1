import { categoriesReader } from '../../data/categories.reader';
import { productsRepo } from '../../data/products.repository';
import { isDeleted, Product } from '../../models/product';
import { requireTenantId } from '../../shared/authenticated-user';
import { activeById } from '../../shared/categories';
import { getQuery, HttpEvent } from '../../shared/http-event';
import { HttpResult, ok, toHttpError } from '../../shared/http-response';
import { toListItem } from '../../shared/product-response';
import { parseQuery } from '../../shared/validation';
import { ListProductsQuery, listProductsSchema } from './schema';

/** Filtros de findAll de Nest: categoría exacta, nombre que contiene el texto (sin mayúsculas) y estado. */
const matches = (product: Product, query: ListProductsQuery): boolean =>
  !isDeleted(product) &&
  (query.categoryId === undefined || product.categoryId === query.categoryId) &&
  (query.name === undefined || product.name.toLowerCase().includes(query.name.toLowerCase())) &&
  (query.isActive === undefined || product.isActive === query.isActive);

/**
 * GET /products: productos del tenant, filtrados, ordenados por fecha de
 * creación y paginados con page/limit y total, como Nest. Lee todos los
 * productos del tenant de la tabla de escritura (una consulta por partición):
 * sirve para catálogos de cientos o pocos miles de productos.
 */
export const handler = async (event: HttpEvent): Promise<HttpResult> => {
  try {
    const tenantId = await requireTenantId(event);
    const query = parseQuery(listProductsSchema, getQuery(event));

    const [products, categories] = await Promise.all([
      productsRepo.listByTenant(tenantId),
      categoriesReader.listByTenant(tenantId),
    ]);

    const direction = query.order === 'ASC' ? 1 : -1;
    const filtered = products
      .filter((product) => matches(product, query))
      .sort(
        (a, b) =>
          direction *
          (a.createdAt.localeCompare(b.createdAt) || a.productId.localeCompare(b.productId)),
      );

    const start = (query.page - 1) * query.limit;
    const byId = activeById(categories);
    const total = filtered.length;

    return ok('Products retrieved successfully', {
      products: filtered.slice(start, start + query.limit).map((p) => toListItem(p, byId)),
      meta: {
        total,
        page: query.page,
        limit: query.limit,
        totalPages: Math.ceil(total / query.limit),
      },
    });
  } catch (error) {
    return toHttpError(error, 'list-products');
  }
};
