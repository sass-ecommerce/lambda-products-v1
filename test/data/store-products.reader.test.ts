import { DynamoStoreProductsReader } from '../../src/data/store-products.reader';

// Ítem tal como lo guarda event-rule-products: el mismo de
// test/contract/read-items.ts en lambda-event-rule-v1. Si cambia allá, cambia aquí.
const stored = {
  tenantId: 't1',
  productId: 'x1',
  categoryId: 'polos',
  category: [{ id: 'polos', parentId: null, name: 'Polos', slug: 'polos' }],
  name: 'Polo',
  description: null,
  basePrice: 39.9,
  isActive: true,
  attributes: [{ attributeKey: 'color', attributeLabel: 'Color', value: 'Rojo' }],
  images: [
    {
      id: 'i1',
      s3Key: 't1/products/x1/i1.jpg',
      url: 'https://cdn.test/t1/products/x1/i1.jpg',
      isPrimary: true,
      sortOrder: 0,
    },
  ],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
  sourceUpdatedAt: '2026-01-02T00:00:00.000Z',
};

const visible = {
  productId: 'x1',
  categoryId: 'polos',
  category: stored.category,
  name: 'Polo',
  description: null,
  basePrice: 39.9,
  attributes: stored.attributes,
  images: [
    { id: 'i1', url: 'https://cdn.test/t1/products/x1/i1.jpg', isPrimary: true, sortOrder: 0 },
  ],
  createdAt: '2026-01-01T00:00:00.000Z',
};

const row = (n: number, overrides: object = {}) => ({
  ...stored,
  productId: `id${n}`,
  ...overrides,
});

const send = jest.fn();
const reader = new DynamoStoreProductsReader({ send }, () => 'tbl');
const queries = () => send.mock.calls.map(([command]) => command.input);

beforeEach(() => send.mockReset());

describe('findById', () => {
  it('entrega solo los campos públicos', async () => {
    send.mockResolvedValue({ Item: stored });

    expect(await reader.findById('t1', 'x1')).toEqual(visible);
    expect(queries()[0]).toEqual({ TableName: 'tbl', Key: { tenantId: 't1', productId: 'x1' } });
  });

  it.each([
    ['inexistente', undefined],
    ['borrado', { ...stored, deletedAt: '2026-02-01T00:00:00.000Z' }],
    ['inactivo', { ...stored, isActive: false }],
  ])('%s → null', async (_, item) => {
    send.mockResolvedValue({ Item: item });
    expect(await reader.findById('t1', 'x1')).toBeNull();
  });
});

describe('listPage', () => {
  it('pide uno más que el límite; si sobra, hay otra página', async () => {
    send.mockResolvedValue({ Items: [row(1), row(2), row(3)] });

    const page = await reader.listPage('t1', 2);

    expect(page.items.map((item) => item.productId)).toEqual(['id1', 'id2']);
    expect(page.lastId).toBe('id2');
    expect(queries()[0]).toMatchObject({
      TableName: 'tbl',
      KeyConditionExpression: 'tenantId = :tenantId',
      FilterExpression:
        'attribute_not_exists(deletedAt) AND (attribute_not_exists(isActive) OR isActive = :active)',
      ExpressionAttributeValues: { ':tenantId': 't1', ':active': true },
      Limit: 3,
    });
  });

  it('con justo el límite no anuncia otra página, aunque DynamoDB deje la consulta abierta', async () => {
    send
      .mockResolvedValueOnce({ Items: [row(1), row(2)], LastEvaluatedKey: { productId: 'id2' } })
      .mockResolvedValueOnce({ Items: [] });

    const page = await reader.listPage('t1', 2);

    expect(page.items).toHaveLength(2);
    expect(page.lastId).toBeNull();
    expect(queries()[1].ExclusiveStartKey).toEqual({ productId: 'id2' });
  });

  it('sigue leyendo si el filtro dejó la página corta', async () => {
    send
      .mockResolvedValueOnce({ Items: [], LastEvaluatedKey: { productId: 'id9' } })
      .mockResolvedValueOnce({ Items: [row(10)] });

    expect((await reader.listPage('t1', 2)).items).toHaveLength(1);
  });

  it('continúa después del id recibido, siempre en la misma tienda', async () => {
    send.mockResolvedValue({ Items: [] });
    await reader.listPage('t1', 2, 'id2');
    expect(queries()[0].ExclusiveStartKey).toEqual({ tenantId: 't1', productId: 'id2' });
  });
});
