import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { DynamoProductsRepository, ProductConflictError } from '../../src/data/products.repository';
import { product } from '../support/mocks';

// El cliente se reemplaza por un falso para ver los comandos que arma el adaptador.
const TABLE = 'ctv-tbl-products-write-test';
const client = { send: jest.fn() };
const repository = new DynamoProductsRepository(client as never, () => TABLE);

const input = (call = 0) => client.send.mock.calls[call][0].input;
const conditionFailed = () =>
  new ConditionalCheckFailedException({ message: 'failed', $metadata: {} });

beforeEach(() => client.send.mockReset());

it('listByTenant consulta los PRODUCT# del tenant, página por página y con lectura consistente', async () => {
  client.send
    .mockResolvedValueOnce({
      Items: [{ ...product(), sk: 'PRODUCT#1', entity: 'PRODUCT' }],
      LastEvaluatedKey: { k: 1 },
    })
    .mockResolvedValueOnce({
      Items: [{ ...product({ productId: '2' }), sk: 'PRODUCT#2', entity: 'PRODUCT' }],
    });

  const products = await repository.listByTenant('tenant-1');

  expect(products.map((p) => p.productId)).toEqual([product().productId, '2']);
  expect(input(0)).toEqual({
    TableName: TABLE,
    KeyConditionExpression: 'tenantId = :tenantId AND begins_with(sk, :prefix)',
    ExpressionAttributeValues: { ':tenantId': 'tenant-1', ':prefix': 'PRODUCT#' },
    ConsistentRead: true,
    ExclusiveStartKey: undefined,
  });
  expect(input(1).ExclusiveStartKey).toEqual({ k: 1 });
});

it('create no pisa un producto existente', async () => {
  client.send.mockResolvedValue({});
  await repository.create(product());
  expect(input().ConditionExpression).toBe('attribute_not_exists(sk)');
});

it('replace solo escribe si sigue activo y con la misma versión', async () => {
  client.send.mockResolvedValue({});
  const next = product({ name: 'X', updatedAt: '2026-01-02T00:00:00.000Z' });
  await repository.replace(product(), next);
  expect(input()).toMatchObject({
    Item: { ...next, sk: `PRODUCT#${next.productId}`, entity: 'PRODUCT' },
    ConditionExpression:
      'attribute_exists(sk) AND attribute_not_exists(deletedAt) AND updatedAt = :previous',
    ExpressionAttributeValues: { ':previous': product().updatedAt },
  });

  client.send.mockRejectedValue(conditionFailed());
  await expect(repository.replace(product(), next)).rejects.toBeInstanceOf(ProductConflictError);
});

it('softDelete marca deletedAt y updatedAt; si ya no está activo lanza conflicto', async () => {
  client.send.mockResolvedValue({});
  await repository.softDelete(product(), '2026-02-01T00:00:00.000Z');
  expect(input()).toMatchObject({
    Key: { tenantId: product().tenantId, sk: `PRODUCT#${product().productId}` },
    UpdateExpression: 'SET deletedAt = :deletedAt, updatedAt = :deletedAt',
  });

  client.send.mockRejectedValue(conditionFailed());
  await expect(repository.softDelete(product(), 'x')).rejects.toBeInstanceOf(ProductConflictError);
});
