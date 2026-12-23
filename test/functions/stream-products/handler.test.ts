import { marshall } from '@aws-sdk/util-dynamodb';
import type { DynamoDBRecord, DynamoDBStreamEvent } from 'aws-lambda';
import { productEventsPublisher } from '../../../src/data/product-events.publisher';
import { toProductItem } from '../../../src/data/products.table';
import { handler } from '../../../src/functions/stream-products';
import type { Product } from '../../../src/models/product';
import { CATEGORY_ID, image, PARENT_ID, product, silenceConsole } from '../../support/mocks';

jest.mock('../../../src/data/product-events.publisher', () => ({
  productEventsPublisher: { publish: jest.fn() },
}));

const publisher = jest.mocked(productEventsPublisher);

const streamImage = (p: Product) => marshall(toProductItem(p), { removeUndefinedValues: true });

const record = (
  eventName: DynamoDBRecord['eventName'],
  before: Product | null,
  after: Product | null,
  seq = '1',
): DynamoDBRecord =>
  ({
    eventName,
    dynamodb: {
      SequenceNumber: seq,
      ...(before ? { OldImage: streamImage(before) } : {}),
      ...(after ? { NewImage: streamImage(after) } : {}),
    },
  }) as DynamoDBRecord;

const run = (...records: DynamoDBRecord[]) => handler({ Records: records } as DynamoDBStreamEvent);

const published = () => publisher.publish.mock.calls.map(([event]) => event);

beforeEach(() => {
  jest.resetAllMocks();
  silenceConsole();
  publisher.publish.mockResolvedValue('event-1');
});

const LATER = '2026-01-02T00:00:00.000Z';

it('alta → product.created con la cadena de categorías y las imágenes', async () => {
  await run(record('INSERT', null, product({ images: [image()] })));
  expect(published()).toEqual([
    {
      detailType: 'product.created',
      detail: {
        productId: product().productId,
        tenantId: product().tenantId,
        categoryId: CATEGORY_ID,
        category: product().category,
        name: 'Polo básico',
        description: null,
        basePrice: 39.9,
        isActive: true,
        attributes: [],
        images: [
          { id: image().id, s3Key: image().s3Key, url: image().url, isPrimary: true, sortOrder: 0 },
        ],
        createdAt: product().createdAt,
      },
    },
  ]);
});

it('cambio → product.updated con la foto completa; category solo si cambió la categoría', async () => {
  await run(
    record('MODIFY', product(), product({ name: 'X', updatedAt: LATER })),
    record('MODIFY', product(), product({ categoryId: PARENT_ID, category: [], updatedAt: LATER })),
  );
  const [first, second] = published();
  expect(first.detailType).toBe('product.updated');
  expect(first.detail).toMatchObject({ name: 'X', images: [], updatedAt: LATER });
  expect(first.detail).not.toHaveProperty('category');
  expect(second.detail).toMatchObject({ categoryId: PARENT_ID, category: [] });
});

it('borrado lógico → product.deleted; altas de borrados y cambios sin versión nueva no publican', async () => {
  await run(
    record('MODIFY', product(), product({ deletedAt: LATER, updatedAt: LATER })),
    record('INSERT', null, product({ deletedAt: LATER })),
    record('MODIFY', product(), product()),
  );
  expect(published()).toEqual([
    {
      detailType: 'product.deleted',
      detail: {
        productId: product().productId,
        tenantId: product().tenantId,
        categoryId: CATEGORY_ID,
        deletedAt: LATER,
      },
    },
  ]);
});

it('si falla la publicación devuelve ese registro para reintentar en orden', async () => {
  publisher.publish.mockRejectedValueOnce(new Error('throttled'));
  const result = await run(
    record('INSERT', null, product(), '7'),
    record('INSERT', null, product(), '8'),
  );
  expect(result).toEqual({ batchItemFailures: [{ itemIdentifier: '7' }] });
  expect(publisher.publish).toHaveBeenCalledTimes(1);
});
