import { fromProductItem, toProductItem } from '../../src/data/products.table';
import { image, product } from '../support/mocks';

// Fija el formato del ítem: lambda-collections-v1 lo lee con su propia copia.
it('ítem PRODUCT#<id> con el producto y sus imágenes', () => {
  const item = toProductItem(product({ images: [image()] }));
  expect(item).toEqual({
    ...product({ images: [image()] }),
    sk: `PRODUCT#${product().productId}`,
    entity: 'PRODUCT',
  });
  expect(fromProductItem(item)).toEqual(product({ images: [image()] }));
});

it('null si no es un producto', () => {
  expect(fromProductItem(undefined)).toBeNull();
  expect(fromProductItem({ sk: 'OTRO', entity: 'OTRO' })).toBeNull();
});
