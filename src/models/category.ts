/**
 * Categoría tal como la guarda lambda-categories-v1 en
 * ctv-tbl-categories-write-<env>. Este repo solo la lee (validar la categoría
 * de un producto y armar su cadena de ancestros).
 */
export interface Category {
  tenantId: string;
  categoryId: string;
  /** null en las categorías BASE. */
  parentId: string | null;
  name: string;
  slug: string;
  /** Borrado lógico: solo existe en las categorías borradas. */
  deletedAt?: string;
}
