import type { Category } from '../models/category';
import type { CategoryAncestor } from '../models/product';

/** Categorías activas del tenant, por id. */
export const activeById = (categories: Category[]): Map<string, Category> =>
  new Map(
    categories.filter((category) => !category.deletedAt).map((c) => [c.categoryId, c] as const),
  );

const toAncestor = (category: Category): CategoryAncestor => ({
  id: category.categoryId,
  parentId: category.parentId,
  name: category.name,
  slug: category.slug,
});

/** { id, parentId, name, slug } de la categoría, o null si no existe o está borrada (LEFT JOIN de Nest). */
export const categorySummary = (
  byId: Map<string, Category>,
  categoryId: string,
): CategoryAncestor | null => {
  const category = byId.get(categoryId);
  return category ? toAncestor(category) : null;
};

/** Profundidad máxima que se recorre (protege de un ciclo en los datos). */
const MAX_DEPTH = 20;

/**
 * Cadena raíz → categoría, como la CTE recursiva de Nest (getCategoryAncestors):
 * incluye la categoría y se corta en el primer padre borrado o inexistente.
 */
export const ancestorsOf = (
  byId: Map<string, Category>,
  categoryId: string,
): CategoryAncestor[] => {
  const chain: CategoryAncestor[] = [];
  let current = byId.get(categoryId);
  while (current && chain.length < MAX_DEPTH) {
    chain.unshift(toAncestor(current));
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return chain;
};
