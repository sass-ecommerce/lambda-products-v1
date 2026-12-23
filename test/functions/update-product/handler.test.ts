import { categoriesReader } from '../../../src/data/categories.reader';
import { ProductConflictError, productsRepo } from '../../../src/data/products.repository';
import { handler } from '../../../src/functions/update-product';
import {
  category,
  httpEvent,
  ID,
  image,
  IMAGE_ID,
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

const FOLDER = `${TENANT}/products/${ID}/`;

beforeEach(() => {
  jest.resetAllMocks();
  silenceConsole();
  repo.findById.mockResolvedValue(product({ images: [image()] }));
  categories.listByTenant.mockResolvedValue([parentCategory(), category()]);
});

const update = async (body: unknown, id = ID) => parse(await handler(httpEvent({ id, body })));
const saved = () => repo.replace.mock.calls[0][1];

it('cambia los campos enviados, conserva el resto y responde 200 con el id', async () => {
  const { status, body } = await update({
    name: 'Polo premium',
    basePrice: 49.9,
    description: null,
  });

  expect(status).toBe(200);
  expect(body).toEqual({ code: 200, message: 'Product updated successfully', data: { id: ID } });
  const [previous, next] = repo.replace.mock.calls[0];
  expect(previous).toEqual(product({ images: [image()] }));
  expect(next).toMatchObject({
    name: 'Polo premium',
    basePrice: 49.9,
    description: null,
    isActive: true,
  });
  expect(next.images).toEqual([image()]);
  expect(next.updatedAt > previous.updatedAt).toBe(true);
  expect(categories.listByTenant).not.toHaveBeenCalled();
});

it('al cambiar la categoría la valida y guarda la nueva cadena', async () => {
  await update({ categoryId: PARENT_ID });
  expect(saved()).toMatchObject({
    categoryId: PARENT_ID,
    category: [{ id: PARENT_ID, parentId: null, name: 'Ropa', slug: 'ropa' }],
  });

  categories.listByTenant.mockResolvedValue([category()]);
  expect((await update({ categoryId: PARENT_ID })).body.code).toBe(13);
});

it('images deja la lista final: conserva por id, registra las keys nuevas y quita el resto', async () => {
  repo.findById.mockResolvedValue(
    product({
      images: [
        image(),
        image({ id: 'old', s3Key: `${FOLDER}old.jpg`, sortOrder: 1, isPrimary: false }),
      ],
    }),
  );

  await update({ images: [{ s3Key: `${FOLDER}nueva.jpg` }, { id: IMAGE_ID }] });

  const images = saved().images;
  expect(images).toHaveLength(2);
  expect(images[0]).toMatchObject({
    s3Key: `${FOLDER}nueva.jpg`,
    url: `https://cdn.example.net/${FOLDER}nueva.jpg`,
    isPrimary: true,
    sortOrder: 0,
  });
  expect(images[1]).toMatchObject({ id: IMAGE_ID, isPrimary: false, sortOrder: 1 });
});

it('una key ya registrada cuenta como esa imagen (reintento sin duplicar)', async () => {
  await update({ images: [{ s3Key: image().s3Key }] });
  expect(saved().images.map((i: { id: string }) => i.id)).toEqual([IMAGE_ID]);
});

it.each([
  [[{ id: 'f0f0f0f0-0000-4000-8000-000000000000' }], 404, 14],
  [[{ s3Key: `${TENANT}/products/otro/a.jpg` }], 422, 15],
  [[{ s3Key: `${FOLDER}variants/v1/a.jpg` }], 422, 15],
  [[{ id: IMAGE_ID }, { s3Key: image().s3Key }], 422, 18],
  [[{ id: IMAGE_ID, s3Key: image().s3Key }], 422, 18],
])('lista de imágenes inválida %j → %i código %i', async (images, status, code) => {
  const result = await update({ images });
  expect(result.status).toBe(status);
  expect(result.body.code).toBe(code);
  expect(repo.replace).not.toHaveBeenCalled();
});

it('ref de imagen vacía → 400', async () => {
  expect((await update({ images: [{}] })).body.errors).toEqual([
    'images.0.id must be a UUID',
    'images.0.s3Key should not be empty',
  ]);
});

it('si otro lo cambió en paralelo, vuelve a leer y reintenta', async () => {
  repo.replace.mockRejectedValueOnce(new ProductConflictError(ID)).mockResolvedValueOnce();
  expect((await update({ name: 'X' })).status).toBe(200);
  expect(repo.findById).toHaveBeenCalledTimes(2);
});

it('inexistente o borrado → 404 código 10', async () => {
  repo.findById.mockResolvedValue(product({ deletedAt: '2026-02-01T00:00:00.000Z' }));
  expect((await update({ name: 'X' })).body.code).toBe(10);
});

it('valida el UUID antes que el body', async () => {
  expect((await update({ color: 'x' }, 'abc')).body.message).toBe(
    'Validation failed (uuid is expected)',
  );
  expect((await update({ color: 'x' })).body.errors).toEqual(['property color should not exist']);
});
