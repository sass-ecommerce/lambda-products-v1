import type { Category } from '../models/category';

/**
 * COPIA de solo lectura del formato de ctv-tbl-categories-write-<env>. La tabla
 * es de lambda-categories-v1 (src/data/categories.table.ts): si cambia allá, se
 * replica aquí. Clave: tenantId (partición) + sk.
 *   sk = CATEGORY#<uuid>  la categoría (deletedAt solo si está borrada)
 *   sk = SLUG#<slug>      reserva del slug (aquí no se usa)
 */
export const CATEGORY_SK_PREFIX = 'CATEGORY#';

export const categorySk = (categoryId: string): string => `${CATEGORY_SK_PREFIX}${categoryId}`;

/** Ítem leído de la tabla → categoría. null si no es una categoría. */
export const fromCategoryItem = (raw: object | undefined): Category | null => {
  const item = raw as Record<string, unknown> | undefined;
  if (!item || typeof item.sk !== 'string' || !item.sk.startsWith(CATEGORY_SK_PREFIX)) {
    return null;
  }
  return {
    tenantId: item.tenantId as string,
    categoryId: item.categoryId as string,
    parentId: (item.parentId as string | null | undefined) ?? null,
    name: item.name as string,
    slug: item.slug as string,
    ...(item.deletedAt ? { deletedAt: item.deletedAt as string } : {}),
  };
};
