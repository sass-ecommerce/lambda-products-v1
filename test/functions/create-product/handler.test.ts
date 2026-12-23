import { categoriesReader } from '../../../src/data/categories.reader';
import { productsRepo } from '../../../src/data/products.repository';
import { handler } from '../../../src/functions/create-product';
import {
  category,
  CATEGORY_ID,
  httpEvent,
  NO_TENANT,
  PARENT_ID,
  parentCategory,
  parse,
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

beforeEach(() => {
  jest.resetAllMocks();
  silenceConsole();
  categories.listByTenant.mockResolvedValue([parentCategory(), category()]);
});

const create = async (body: unknown, authorizer?: Record<string, string>) =>
  parse(await handler(httpEvent({ body, authorizer })));

it('crea el producto con la cadena de categorías y responde 201 con el id', async () => {
  const { status, body } = await create({
    categoryId: CATEGORY_ID,
    name: 'Polo',
    basePrice: '39.90',
    attributes: [{ attributeKey: 'color', attributeLabel: 'Color', value: 'Rojo' }],
  });

  expect(status).toBe(201);
  expect(body.message).toBe('Product created successfully');
  const [saved] = repo.create.mock.calls[0];
  expect(body.data).toEqual({ id: saved.productId });
  expect(saved).toMatchObject({
    tenantId: TENANT,
    categoryId: CATEGORY_ID,
    category: [
      { id: PARENT_ID, parentId: null, name: 'Ropa', slug: 'ropa' },
      { id: CATEGORY_ID, parentId: PARENT_ID, name: 'Polos', slug: 'polos' },
    ],
    name: 'Polo',
    description: null,
    basePrice: 39.9,
    isActive: true,
    images: [],
  });
  expect(saved.updatedAt).toBe(saved.createdAt);
  expect(categories.listByTenant).toHaveBeenCalledWith(TENANT);
});

it.each([[[]], [[category({ deletedAt: '2026-02-01T00:00:00.000Z' })]]])(
  'categoría inexistente o borrada → 422 código 13',
  async (found) => {
    categories.listByTenant.mockResolvedValue(found);
    expect(await create({ categoryId: CATEGORY_ID, name: 'Polo', basePrice: 10 })).toEqual({
      status: 422,
      body: {
        code: 13,
        message: `Category '${CATEGORY_ID}' not found in this tenant`,
        errors: null,
      },
    });
    expect(repo.create).not.toHaveBeenCalled();
  },
);

it('body inválido → 400 con los mensajes de class-validator', async () => {
  const { status, body } = await create({
    categoryId: 'abc',
    basePrice: -1,
    color: 'rojo',
    attributes: [{ attributeKey: 'talla', attributeLabel: 'Talla', value: '' }],
  });
  expect(status).toBe(400);
  expect(body.errors).toEqual([
    'property color should not exist',
    'categoryId must be a UUID',
    'name should not be empty',
    'basePrice must be a positive number',
    'attributes.0.value should not be empty',
  ]);
});

it('usuario sin tienda → 403 código 19', async () => {
  expect((await create({}, NO_TENANT)).body.code).toBe(19);
});
