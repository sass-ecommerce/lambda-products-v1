import { ProductConflictError, productsRepo } from '../../../src/data/products.repository';
import { handler } from '../../../src/functions/delete-product';
import { httpEvent, ID, parse, product, silenceConsole } from '../../support/mocks';

jest.mock('../../../src/data/products.repository', () =>
  require('../../support/mocks').repositoryModule(),
);

const repo = jest.mocked(productsRepo);

beforeEach(() => {
  jest.resetAllMocks();
  silenceConsole();
  repo.findById.mockResolvedValue(product());
});

const remove = async () => parse(await handler(httpEvent({ id: ID })));

it('borrado lógico y 200 con data null', async () => {
  expect(await remove()).toEqual({
    status: 200,
    body: { code: 200, message: 'Product deleted successfully', data: null },
  });
  const [current, deletedAt] = repo.softDelete.mock.calls[0];
  expect(current).toEqual(product());
  expect(deletedAt > product().updatedAt).toBe(true);
});

it('ya borrado, inexistente o borrado en paralelo → 404', async () => {
  repo.findById.mockResolvedValueOnce(product({ deletedAt: '2026-02-01T00:00:00.000Z' }));
  expect((await remove()).status).toBe(404);

  repo.findById.mockResolvedValueOnce(null);
  expect((await remove()).status).toBe(404);

  repo.softDelete.mockRejectedValueOnce(new ProductConflictError(ID));
  expect((await remove()).body.code).toBe(10);
});
