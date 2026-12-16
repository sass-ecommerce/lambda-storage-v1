import { z } from 'zod';
import { ValidationError } from './storage.errors';

// Réplica de los DTO de backend-chapa-tu-venta/src/storage/dto con los mismos
// mensajes de class-validator. strictObject equivale a whitelist +
// forbidNonWhitelisted del ValidationPipe de Nest.

export const STORAGE_FOLDERS = [
  'products',
  'variants',
  'avatars',
  'stores',
  'collections',
] as const;
export type StorageFolder = (typeof STORAGE_FOLDERS)[number];

const ALLOWED_CONTENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
] as const;

const stringField = (field: string) => z.string({ error: `${field} must be a string` });

const oneOf = <T extends readonly [string, ...string[]]>(field: string, values: T) =>
  z.enum(values, {
    error: `${field} must be one of the following values: ${values.join(', ')}`,
  });

export const presignedUploadSchema = z.strictObject({
  folder: oneOf('folder', STORAGE_FOLDERS),
  fileName: stringField('fileName').regex(/\.(jpe?g|png|webp|heic|heif)$/i, {
    error: 'fileName must have a valid image extension',
  }),
  contentType: oneOf('contentType', ALLOWED_CONTENT_TYPES),
  primaryIdentifier: stringField('primaryIdentifier').optional(),
  secondaryIdentifier: stringField('secondaryIdentifier').optional(),
});

export const presignedViewSchema = z.strictObject({
  key: stringField('key'),
});

export type PresignedUploadInput = z.infer<typeof presignedUploadSchema>;
export type PresignedViewInput = z.infer<typeof presignedViewSchema>;

/** Valida el input; si falla, lanza ValidationError con los mensajes estilo class-validator. */
export const parseInput = <T>(schema: z.ZodType<T>, input: unknown): T => {
  const result = schema.safeParse(input);
  if (result.success) {
    return result.data;
  }

  const messages = result.error.issues.flatMap((issue) =>
    issue.code === 'unrecognized_keys'
      ? issue.keys.map((key) => `property ${key} should not exist`)
      : [issue.message],
  );

  throw new ValidationError(messages);
};
