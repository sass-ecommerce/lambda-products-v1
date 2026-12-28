import { storeProductsReader } from '../../../src/data/store-products.reader';
import { handler } from '../../../src/functions/list-store-products';
import { httpEvent, ID, parse, silenceConsole } from '../../support/mocks';

jest.mock('../../../src/data/store-products.reader', () => ({
  storeProductsReader: { listPage: jest.fn(), findById: jest.fn() },
}));

const reader = jest.mocked(storeProductsReader);
const item = { productId: ID, name: 'X' } as never;

beforeEach(() => {
  jest.resetAllMocks();
  silenceConsole();
  reader.listPage.mockResolvedValue({ items: [item], lastId: null });
});

/** Sin contexto de authorizer: la ruta es pública. */
const list = async (query?: Record<string, string>) =>
  parse(await handler(httpEvent({ query, authorizer: null })));

it('responde sin token con la tienda del parámetro', async () => {
  expect(await list({ tenantId: 't1' })).toEqual({
    status: 200,
    body: {
      code: 200,
      message: 'Products retrieved successfully',
      data: { items: [{ productId: ID, name: 'X' }], nextToken: null },
    },
  });
  expect(reader.listPage).toHaveBeenCalledWith('t1', 20, undefined);
});

it('nextToken lleva a la página siguiente', async () => {
  reader.listPage.mockResolvedValue({ items: [item], lastId: ID });
  const { nextToken } = (await list({ tenantId: 't1', limit: '1' })).body.data;

  await list({ tenantId: 't1', limit: '1', nextToken });

  expect(reader.listPage).toHaveBeenLastCalledWith('t1', 1, ID);
});

it('un nextToken de otra tienda no cambia la tienda consultada', async () => {
  const nextToken = Buffer.from(JSON.stringify({ tenantId: 't2', productId: ID })).toString(
    'base64url',
  );
  await list({ tenantId: 't1', nextToken });
  expect(reader.listPage).toHaveBeenCalledWith('t1', 20, ID);
});

it.each([
  [undefined, 'tenantId should not be empty'],
  [{ tenantId: '' }, 'tenantId should not be empty'],
  [{ tenantId: 't1', limit: '0' }, 'limit must be an integer between 1 and 100'],
  [{ tenantId: 't1', limit: '101' }, 'limit must be an integer between 1 and 100'],
  [{ tenantId: 't1', limit: 'x' }, 'limit must be an integer between 1 and 100'],
  [{ tenantId: 't1', nextToken: 'basura' }, 'nextToken is invalid'],
  [{ tenantId: 't1', nextToken: 'bnVsbA' }, 'nextToken is invalid'],
])('%j → 400', async (query, message) => {
  const { status, body } = await list(query as Record<string, string> | undefined);
  expect(status).toBe(400);
  expect(body.errors).toEqual([message]);
  expect(reader.listPage).not.toHaveBeenCalled();
});
