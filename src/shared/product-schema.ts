import { z } from 'zod';
import { requiredText } from './validation';

/** ProductAttributeDto. */
export const attributeSchema = z.strictObject({
  attributeKey: requiredText('attributeKey'),
  attributeLabel: requiredText('attributeLabel'),
  value: requiredText('value'),
});

/** @IsArray() @ValidateNested({ each: true }). */
export const attributesField = z.array(attributeSchema, { error: 'attributes must be an array' });
