import { categoriesReader } from '../../../src/data/categories.reader';
import { productsRepo } from '../../../src/data/products.repository';
import { handler } from '../../../src/functions/list-products';
import {
  category,
  CATEGORY_ID,
  httpEvent,
  image,
  parentCategory,
  PARENT_ID,
  parse,
  product,
  silenceConsole,
  TENANT,
} from '../../support/mocks';

jest.mock('../../../src/data/products.repository', () =>
  require('../../support/mocks').repositoryModule(),
);
jest.mock('../../../src/data/categories.reader', () =>
  require('../../support/mocks').categoriesModule(),
);

const repo = jest.mocked(productsRepo);
const categories = jest.mocked(categoriesReader);

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const at = (day: number) => `2026-01-${String(day).padStart(2, '0')}T00:00:00.000Z`;

beforeEach(() => {
  jest.resetAllMocks();
  silenceConsole();
  categories.listByTenant.mockResolvedValue([parentCategory(), category()]);
  repo.listByTenant.mockResolvedValue([
    product({ productId: uuid(1), name: 'Polo rojo', createdAt: at(1) }),
    product({ productId: uuid(2), name: 'Polo azul', createdAt: at(2), isActive: false }),
    product({ productId: uuid(3), name: 'Gorra', createdAt: at(3), categoryId: PARENT_ID }),
    product({ productId: uuid(4), name: 'Borrado', createdAt: at(4), deletedAt: at(5) }),
  ]);
});

const list = async (query?: Record<string, string>) => parse(await handler(httpEvent({ query })));

it('lista los activos y no borrados, más nuevos primero, con total y páginas', async () => {
  const { status, body } = await list();

  expect(status).toBe(200);
  expect(body.message).toBe('Products retrieved successfully');
  expect(body.data.products.map((p: { id: string }) => p.id)).toEqual([uuid(3), uuid(2), uuid(1)]);
  expect(body.data.meta).toEqual({ total: 3, page: 1, limit: 10, totalPages: 1 });
  expect(repo.listByTenant).toHaveBeenCalledWith(TENANT);
});

it('filtra por nombre (sin mayúsculas), categoría y estado, y pagina', async () => {
  expect((await list({ name: 'POLO' })).body.data.meta.total).toBe(2);
  expect((await list({ categoryId: PARENT_ID })).body.data.products[0].id).toBe(uuid(3));
  expect((await list({ isActive: 'false' })).body.data.products[0].id).toBe(uuid(2));

  const { body } = await list({ page: '2', limit: '2', order: 'asc' });
  expect(body.data.products.map((p: { id: string }) => p.id)).toEqual([uuid(3)]);
  expect(body.data.meta).toEqual({ total: 3, page: 2, limit: 2, totalPages: 2 });
});

it('cada fila trae su categoría (null si se borró) y las imágenes en orden', async () => {
  repo.listByTenant.mockResolvedValue([
    product({
      images: [
        image({ id: 'b', isPrimary: false, sortOrder: 1 }),
        image({ id: 'a', isPrimary: true, sortOrder: 0 }),
      ],
    }),
    product({ productId: uuid(9), categoryId: uuid(8) }),
  ]);
  const [first, second] = (await list()).body.data.products.sort((a: { categoryId: string }) =>
    a.categoryId === CATEGORY_ID ? -1 : 1,
  );
  expect(first.category).toEqual({
    id: CATEGORY_ID,
    parentId: PARENT_ID,
    name: 'Polos',
    slug: 'polos',
  });
  expect(first.images.map((i: { id: string }) => i.id)).toEqual(['a', 'b']);
  expect(first.images[0]).toMatchObject({ tenantId: TENANT, productId: first.id, deletedAt: null });
  expect(second.category).toBeNull();
});

it('query inválido → 400', async () => {
  const { status, body } = await list({ page: '0', order: 'x', isActive: 'si', color: 'rojo' });
  expect(status).toBe(400);
  expect(body.errors).toEqual([
    'property color should not exist',
    'isActive must be a boolean value',
    'page must be a positive number',
    'order must be one of the following values: ASC, DESC',
  ]);
});
