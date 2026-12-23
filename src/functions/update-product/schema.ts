import { z } from 'zod';
import { attributesField } from '../../shared/product-schema';
import {
  booleanField,
  optionalText,
  positiveNumber,
  requiredText,
  uuidField,
} from '../../shared/validation';

/**
 * ProductImageRefDto: una imagen que ya tiene (id) o un archivo recién subido
 * (s3Key). Que vengan los dos lo rechaza la función (código 18), como Nest.
 */
const imageRefSchema = z
  .strictObject({
    id: z.string({ error: 'id must be a UUID' }).optional(),
    s3Key: z.string({ error: 's3Key must be a string' }).optional(),
  })
  .superRefine((ref, ctx) => {
    if (ref.s3Key === undefined) {
      const valid = ref.id !== undefined && uuidField('id').safeParse(ref.id).success;
      if (!valid) ctx.addIssue({ code: 'custom', path: ['id'], message: 'id must be a UUID' });
    }
    if (ref.id === undefined && (ref.s3Key === undefined || ref.s3Key === '')) {
      ctx.addIssue({ code: 'custom', path: ['s3Key'], message: 's3Key should not be empty' });
    }
  });

/**
 * UpdateProductDto: todo opcional. `images` es la lista final, en orden (la
 * primera es la portada); las que no se listan se quitan. Sin `images` no se
 * tocan.
 */
export const updateProductSchema = z.strictObject({
  categoryId: uuidField('categoryId').optional(),
  name: requiredText('name').optional(),
  description: optionalText('description'),
  basePrice: positiveNumber('basePrice').optional(),
  isActive: booleanField('isActive').optional(),
  attributes: attributesField.optional(),
  images: z.array(imageRefSchema, { error: 'images must be an array' }).optional(),
});

export type UpdateProductInput = z.output<typeof updateProductSchema>;
