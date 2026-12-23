import { randomUUID } from 'node:crypto';
import type { ProductImage } from '../models/product';
import {
  ProductImageKeyMismatchError,
  ProductImageListInvalidError,
  ProductImageNotFoundError,
} from './errors';

/** Carpeta de productos en el bucket (StorageFolder.PRODUCTS de lambda-storage-v1). */
const PRODUCTS_FOLDER = 'products';

/** Una entrada de la lista final de imágenes: una que ya tiene (id) o un archivo recién subido (s3Key). */
export interface ProductImageRef {
  id?: string;
  s3Key?: string;
}

/** Carpeta de las fotos del producto: <tenantId>/products/<productId>/. */
export const productFolder = (tenantId: string, productId: string): string =>
  `${tenantId}/${PRODUCTS_FOLDER}/${productId}/`;

/** El archivo está directamente en la carpeta (no en una subcarpeta, que era de las variantes). */
export const isKeyInFolder = (s3Key: string, folder: string): boolean => {
  if (!s3Key.startsWith(folder)) return false;
  const fileName = s3Key.slice(folder.length);
  return fileName.length > 0 && !fileName.includes('/');
};

/**
 * Las imágenes del producto pasan a ser exactamente `refs`, en ese orden (la
 * primera es la portada), como replaceImages de Nest. Una key ya registrada
 * cuenta como esa imagen, así reintentar una petición no duplica nada. Las
 * que no se listan se quitan.
 */
export const replaceImages = (
  current: ProductImage[],
  refs: ProductImageRef[],
  folder: string,
  now: string,
  buildUrl: (key: string) => string,
): ProductImage[] => {
  const byId = new Map(current.map((image) => [image.id, image]));
  const byKey = new Map(current.map((image) => [image.s3Key, image]));

  const final: ProductImage[] = [];
  for (const ref of refs) {
    if (ref.id !== undefined && ref.s3Key !== undefined) {
      throw new ProductImageListInvalidError('each image needs either an id or an s3Key, not both');
    }

    let image: ProductImage | undefined;
    if (ref.id !== undefined) {
      image = byId.get(ref.id);
      if (!image) throw new ProductImageNotFoundError(ref.id);
    } else {
      const s3Key = ref.s3Key as string;
      if (!isKeyInFolder(s3Key, folder)) {
        throw new ProductImageKeyMismatchError(s3Key);
      }
      image = byKey.get(s3Key) ?? {
        id: randomUUID(),
        s3Key,
        url: buildUrl(s3Key),
        isPrimary: false,
        sortOrder: 0,
        createdAt: now,
        updatedAt: now,
      };
    }

    if (final.some((listed) => listed.id === image.id)) {
      throw new ProductImageListInvalidError(`image '${ref.id ?? ref.s3Key}' is listed twice`);
    }
    final.push(image);
  }

  return final.map((image, index) => ({
    ...image,
    sortOrder: index,
    isPrimary: index === 0,
    updatedAt: now,
  }));
};
