import { z } from 'zod';
import { attributesField } from '../../shared/product-schema';
import {
  booleanField,
  optionalText,
  positiveNumber,
  requiredText,
  uuidField,
} from '../../shared/validation';

/** CreateProductDto. */
export const createProductSchema = z.strictObject({
  categoryId: uuidField('categoryId'),
  name: requiredText('name'),
  description: optionalText('description'),
  basePrice: positiveNumber('basePrice'),
  isActive: booleanField('isActive').optional(),
  attributes: attributesField.optional(),
});
