import { categoriesReader } from '../../../src/data/categories.reader';
import { productsRepo } from '../../../src/data/products.repository';
import { handler } from '../../../src/functions/get-product';
import {
  category,
  CATEGORY_ID,
  httpEvent,
  ID,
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

beforeEach(() => {
  jest.resetAllMocks();
  silenceConsole();
  categories.listByTenant.mockResolvedValue([parentCategory({ name: 'Ropa y moda' }), category()]);
  repo.findById.mockResolvedValue(
    product({ attributes: [{ attributeKey: 'k', attributeLabel: 'K', value: 'v' }] }),
  );
});

const get = async (id = ID) => parse(await handler(httpEvent({ id })));

it('devuelve el producto con la categoría y la cadena de ancestros al día', async () => {
  const { status, body } = await get();

  expect(status).toBe(200);
  expect(body.message).toBe('Product retrieved successfully');
  expect(body.data).toMatchObject({
    id: ID,
    tenantId: TENANT,
    attributes: [{ attributeKey: 'k', attributeLabel: 'K', value: 'v' }],
    category: { id: CATEGORY_ID, parentId: PARENT_ID, name: 'Polos', slug: 'polos' },
    categories: [
      { id: PARENT_ID, parentId: null, name: 'Ropa y moda', slug: 'ropa' },
      { id: CATEGORY_ID, parentId: PARENT_ID, name: 'Polos', slug: 'polos' },
    ],
    images: [],
  });
  expect(repo.findById).toHaveBeenCalledWith(TENANT, ID);
});

it.each([null, product({ deletedAt: '2026-02-01T00:00:00.000Z' })])(
  'inexistente o borrado → 404 código 10',
  async (found) => {
    repo.findById.mockResolvedValue(found);
    expect(await get()).toEqual({
      status: 404,
      body: { code: 10, message: `Product '${ID}' not found`, errors: null },
    });
  },
);

it('id que no es UUID → 400', async () => {
  expect((await get('abc')).body.message).toBe('Validation failed (uuid is expected)');
});
