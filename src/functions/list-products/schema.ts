import { z } from 'zod';
import { positiveIntParam, uuidField } from '../../shared/validation';

/** QueryProductDto (todos los valores llegan como texto). */
export const listProductsSchema = z.strictObject({
  categoryId: uuidField('categoryId').optional(),
  name: z.string().optional(),
  isActive: z
    .enum(['true', 'false'], { error: 'isActive must be a boolean value' })
    .transform((value) => value === 'true')
    .optional(),
  page: positiveIntParam('page').default(1),
  limit: positiveIntParam('limit').default(10),
  order: z
    .string()
    .transform((value) => value.toUpperCase())
    .pipe(
      z.enum(['ASC', 'DESC'], { error: 'order must be one of the following values: ASC, DESC' }),
    )
    .default('DESC'),
});

export type ListProductsQuery = z.output<typeof listProductsSchema>;
