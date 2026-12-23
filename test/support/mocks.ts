import type { APIGatewayProxyEvent, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import type { Category } from '../../src/models/category';
import type { Product, ProductImage } from '../../src/models/product';

export const TENANT = 'tenant-1';
export const ID = '3f1e2d4c-5b6a-4789-8abc-def012345678';
export const CATEGORY_ID = '7a2b3c4d-1e2f-4a5b-9c8d-0e1f2a3b4c5d';
export const PARENT_ID = '0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9';
export const IMAGE_ID = '9e8d7c6b-5a49-4382-9716-05f4e3d2c1b0';

/** Módulos de data/ para jest.mock: repositorio y lector de categorías sin AWS. */
export const repositoryModule = () => ({
  ...jest.requireActual('../../src/data/products.repository'),
  productsRepo: {
    listByTenant: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
    replace: jest.fn(),
    softDelete: jest.fn(),
  },
});

export const categoriesModule = () => ({
  categoriesReader: { listByTenant: jest.fn() },
});

export const category = (overrides: Partial<Category> = {}): Category => ({
  tenantId: TENANT,
  categoryId: CATEGORY_ID,
  parentId: PARENT_ID,
  name: 'Polos',
  slug: 'polos',
  ...overrides,
});

export const parentCategory = (overrides: Partial<Category> = {}): Category =>
  category({ categoryId: PARENT_ID, parentId: null, name: 'Ropa', slug: 'ropa', ...overrides });

export const image = (overrides: Partial<ProductImage> = {}): ProductImage => ({
  id: IMAGE_ID,
  s3Key: `${TENANT}/products/${ID}/a.jpg`,
  url: `https://cdn.example.net/${TENANT}/products/${ID}/a.jpg`,
  isPrimary: true,
  sortOrder: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

export const product = (overrides: Partial<Product> = {}): Product => ({
  tenantId: TENANT,
  productId: ID,
  categoryId: CATEGORY_ID,
  category: [
    { id: PARENT_ID, parentId: null, name: 'Ropa', slug: 'ropa' },
    { id: CATEGORY_ID, parentId: PARENT_ID, name: 'Polos', slug: 'polos' },
  ],
  name: 'Polo básico',
  description: null,
  basePrice: 39.9,
  isActive: true,
  attributes: [],
  images: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

interface EventOptions {
  id?: string;
  body?: unknown;
  rawBody?: string;
  query?: Record<string, string>;
  /** null = sin contexto del authorizer. */
  authorizer?: Record<string, string> | null;
}

/** Evento de API Gateway REST (v1) como lo entrega AWS después del authorizer. */
export const httpEvent = ({ id, body, rawBody, query, authorizer }: EventOptions = {}) =>
  ({
    httpMethod: 'GET',
    resource: '/products',
    path: '/products',
    headers: {},
    pathParameters: id === undefined ? null : { id },
    queryStringParameters: query ?? null,
    body: rawBody ?? (body === undefined ? null : JSON.stringify(body)),
    isBase64Encoded: false,
    requestContext:
      authorizer === null
        ? {}
        : {
            authorizer: authorizer ?? {
              principalId: 'sub-1',
              sub: 'sub-1',
              userId: 'user-1',
              tenantId: TENANT,
            },
          },
  }) as unknown as APIGatewayProxyEvent;

export const NO_TENANT = { sub: 'sub-1', userId: 'user-1', tenantId: '' };

export const parse = (result: APIGatewayProxyStructuredResultV2) => ({
  status: result.statusCode,
  body: JSON.parse(result.body as string),
});

export const silenceConsole = () => {
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
};
