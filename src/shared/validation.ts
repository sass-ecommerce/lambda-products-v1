import { z } from 'zod';
import { ValidationError } from './errors';
import { UUID_PATTERN } from './http-event';

/**
 * Validación con los textos de class-validator que usaba Nest (DTOs de
 * products con ValidationPipe { whitelist, forbidNonWhitelisted, transform }):
 * `errors` lista "property X should not exist" para cada campo desconocido y
 * luego un mensaje por cada regla que no se cumple. En los objetos anidados el
 * mensaje lleva la ruta, como class-validator: "attributes.0.value should not be empty".
 */

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const toMessages = (issues: z.core.$ZodIssue[]): string[] => {
  const withPath = (issue: z.core.$ZodIssue, message: string): string => {
    const parent = issue.path.slice(0, issue.code === 'unrecognized_keys' ? undefined : -1);
    return parent.length ? `${parent.join('.')}.${message}` : message;
  };
  const unknownKeys = issues.flatMap((issue) =>
    issue.code === 'unrecognized_keys'
      ? issue.keys.map((key) => withPath(issue, `property ${key} should not exist`))
      : [],
  );
  const rules = issues
    .filter((issue) => issue.code !== 'unrecognized_keys')
    .map((issue) => withPath(issue, issue.message));
  return [...unknownKeys, ...rules];
};

/** Valida el body con el esquema; lanza ValidationError (400) con los mensajes de Nest. */
export const parseBody = <T extends z.ZodType>(schema: T, body: unknown): z.output<T> => {
  const result = schema.safeParse(isPlainObject(body) ? body : {});
  if (result.success) {
    return result.data;
  }
  throw new ValidationError(toMessages(result.error.issues));
};

/** Valida el query string (todos los valores llegan como texto). */
export const parseQuery = <T extends z.ZodType>(
  schema: T,
  query: Record<string, string>,
): z.output<T> => parseBody(schema, query);

/** @IsString() @IsNotEmpty(). */
export const requiredText = (property: string) =>
  z
    .string({
      error: (issue) =>
        issue.input === undefined
          ? `${property} should not be empty`
          : `${property} must be a string`,
    })
    .min(1, { error: `${property} should not be empty` });

/** @IsString() @IsOptional(): admite null (Nest guardaba null). */
export const optionalText = (property: string) =>
  z
    .string({ error: `${property} must be a string` })
    .nullable()
    .optional();

/** @IsUUID(). */
export const uuidField = (property: string) =>
  z
    .string({ error: `${property} must be a UUID` })
    .regex(UUID_PATTERN, { error: `${property} must be a UUID` });

/** @IsNumber() @IsPositive() con @Type(() => Number): acepta "12.5". */
export const positiveNumber = (property: string) =>
  z.preprocess(
    (value) => (typeof value === 'string' && value.trim() !== '' ? Number(value) : value),
    z
      .number({ error: `${property} must be a number conforming to the specified constraints` })
      .refine(Number.isFinite, {
        error: `${property} must be a number conforming to the specified constraints`,
      })
      .refine((value) => value > 0, { error: `${property} must be a positive number` }),
  );

/** @IsBoolean(). */
export const booleanField = (property: string) =>
  z.boolean({ error: `${property} must be a boolean value` });

/** @IsInt() @IsPositive() en el query string (page, limit). */
export const positiveIntParam = (property: string) =>
  z
    .string()
    .transform((value) => Number(value))
    .pipe(
      z
        .number()
        .refine(Number.isInteger, { error: `${property} must be an integer number` })
        .refine((value) => value > 0, { error: `${property} must be a positive number` }),
    );
