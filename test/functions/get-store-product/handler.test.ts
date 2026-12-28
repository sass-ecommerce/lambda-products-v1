import { storeProductsReader } from '../../../src/data/store-products.reader';
import { handler } from '../../../src/functions/get-store-product';
import { httpEvent, ID, parse, silenceConsole } from '../../support/mocks';

jest.mock('../../../src/data/store-products.reader', () => ({
  storeProductsReader: { listPage: jest.fn(), findById: jest.fn() },
}));

const reader = jest.mocked(storeProductsReader);

beforeEach(() => {
  jest.resetAllMocks();
  silenceConsole();
  reader.findById.mockResolvedValue({ productId: ID, name: 'X' } as never);
});

/** Sin contexto de authorizer: la ruta es pública. */
const get = async (id = ID, query: Record<string, string> | undefined = { tenantId: 't1' }) =>
  parse(await handler(httpEvent({ id, query, authorizer: null })));

it('responde sin token con la tienda del parámetro', async () => {
  expect(await get()).toEqual({
    status: 200,
    body: {
      code: 200,
      message: 'Product retrieved successfully',
      data: { productId: ID, name: 'X' },
    },
  });
  expect(reader.findById).toHaveBeenCalledWith('t1', ID);
});

it('inexistente u oculto → 404 código 10', async () => {
  reader.findById.mockResolvedValue(null);
  expect(await get()).toEqual({
    status: 404,
    body: { code: 10, message: `Product '${ID}' not found`, errors: null },
  });
});

it('un id mal escrito → 404 sin consultar la tabla', async () => {
  expect((await get('abc')).status).toBe(404);
  expect(reader.findById).not.toHaveBeenCalled();
});

it('sin tenantId → 400', async () => {
  expect((await get(ID, {})).status).toBe(400);
  expect(reader.findById).not.toHaveBeenCalled();
});
