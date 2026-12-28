import { ValidationError } from './errors';
import { getQuery, HttpEvent, UUID_PATTERN } from './http-event';

// Parámetros de las rutas públicas /store: no llevan token, así que la tienda
// llega en el query string. Nunca usarlos en las rutas /admin.

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

export const getStoreTenantId = (event: HttpEvent): string => {
  const { tenantId } = getQuery(event);
  if (!tenantId) {
    throw new ValidationError(['tenantId should not be empty']);
  }
  return tenantId;
};

export interface PageParams {
  limit: number;
  /** Id del último elemento de la página anterior. */
  after?: string;
}

export const getPageParams = (event: HttpEvent): PageParams => {
  const { limit: rawLimit, nextToken } = getQuery(event);

  const limit = rawLimit ? Number(rawLimit) : DEFAULT_LIMIT;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw new ValidationError([`limit must be an integer between 1 and ${MAX_LIMIT}`]);
  }

  return nextToken ? { limit, after: decodeNextToken(nextToken) } : { limit };
};

export const encodeNextToken = (lastId: string | null): string | null =>
  lastId === null ? null : Buffer.from(JSON.stringify({ productId: lastId })).toString('base64url');

/** Del token solo se usa el id: la tienda es siempre la del parámetro tenantId. */
const decodeNextToken = (token: string): string => {
  try {
    const { productId } = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
    if (typeof productId === 'string' && UUID_PATTERN.test(productId)) return productId;
  } catch {
    // Cae en el error de abajo.
  }
  throw new ValidationError(['nextToken is invalid']);
};
