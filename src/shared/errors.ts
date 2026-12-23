import { ApiError } from './api-error';

// Códigos 10, 13, 14, 15 y 18: los mismos que
// backend-chapa-tu-venta/src/products/exceptions/product.exceptions.ts.
// 11, 12, 16 y 17 eran de las variantes, que no se migran.

export class ProductNotFoundError extends ApiError {
  constructor(id: string) {
    super(10, `Product '${id}' not found`, null, 404);
  }
}

export class ProductCategoryMismatchError extends ApiError {
  constructor(categoryId: string) {
    super(13, `Category '${categoryId}' not found in this tenant`, null, 422);
  }
}

export class ProductImageNotFoundError extends ApiError {
  constructor(id: string) {
    super(14, `Product image '${id}' not found`, null, 404);
  }
}

export class ProductImageKeyMismatchError extends ApiError {
  constructor(s3Key: string) {
    super(15, `Image key '${s3Key}' does not belong to this product`, null, 422);
  }
}

export class ProductImageListInvalidError extends ApiError {
  constructor(reason: string) {
    super(18, `Invalid image list: ${reason}`, null, 422);
  }
}

/**
 * Nuevo (no existe en Nest): un usuario sin tienda no tiene productos. En Nest
 * el mismo caso terminaba en un error de base de datos.
 */
export class TenantRequiredError extends ApiError {
  constructor() {
    super(19, 'You need to create a store before managing products', null, 403);
  }
}

/** Equivale al UnauthorizedException del CognitoJwtGuard de Nest. */
export class UnauthorizedError extends ApiError {
  constructor() {
    super(401, 'Invalid or expired token', null, 401);
  }
}

/** Equivale a la respuesta del ValidationPipe de Nest. */
export class ValidationError extends ApiError {
  constructor(messages: string[]) {
    super(400, 'Validation failed', messages, 400);
  }
}

/** Equivale al error de ParseUUIDPipe de Nest. */
export class InvalidUuidError extends ApiError {
  constructor() {
    super(400, 'Validation failed (uuid is expected)', null, 400);
  }
}

export class InvalidJsonBodyError extends ApiError {
  constructor() {
    super(400, 'Invalid JSON body', null, 400);
  }
}
