import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'crypto';
import { extname } from 'path';
import { storageConfig } from './storage.config';
import { PresignedUrlGenerationError } from './storage.errors';
import { PresignedUploadInput, StorageFolder } from './storage.schemas';

// Misma lógica que backend-chapa-tu-venta/src/storage/s3.service.ts: las keys
// tienen que coincidir porque el backend y las Lambdas de lectura las usan.

export const s3Client = new S3Client({ region: storageConfig.region });

const buildKey = (
  folder: StorageFolder,
  tenantId: string | null,
  userSub: string,
  primaryIdentifier: string | undefined,
  secondaryIdentifier: string | undefined,
  uuid: string,
  ext: string,
): string => {
  // Igual que Nest (user.tenantId!): sin tienda, el prefijo queda "null".
  const tenant = String(tenantId);
  const primary = primaryIdentifier ?? userSub;

  switch (folder) {
    case 'products':
      return `${tenant}/products/${primary}/${uuid}${ext}`;
    case 'variants':
      return `${tenant}/products/${primary}/variants/${secondaryIdentifier ?? uuid}/${uuid}${ext}`;
    case 'avatars':
      return `${tenant}/avatars/${userSub}/${uuid}${ext}`;
    case 'stores':
      return `${tenant}/stores/${primary}/${uuid}${ext}`;
    case 'collections':
      return `${tenant}/collections/${primary}/${uuid}${ext}`;
  }
};

export const generateUploadUrl = async (
  input: PresignedUploadInput,
  user: { sub: string; tenantId: string | null },
): Promise<{ uploadUrl: string; key: string }> => {
  const uuid = randomUUID();
  const key = buildKey(
    input.folder,
    user.tenantId,
    user.sub,
    input.primaryIdentifier,
    input.secondaryIdentifier,
    uuid,
    extname(input.fileName),
  );

  try {
    const command = new PutObjectCommand({
      Bucket: storageConfig.bucketName,
      Key: key,
      ContentType: input.contentType,
    });
    const uploadUrl = await getSignedUrl(s3Client, command, {
      expiresIn: storageConfig.uploadUrlExpiresIn,
    });
    return { uploadUrl, key };
  } catch (error) {
    console.error('Failed to sign S3 upload URL', error);
    throw new PresignedUrlGenerationError();
  }
};

/**
 * URL pública y estable del objeto servido por CloudFront. Al no expirar,
 * CloudFront y el cliente pueden cachear la imagen por su key.
 */
export const buildViewUrl = (key: string): string => {
  const path = key.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
  return `${storageConfig.cloudfrontBaseUrl}/${path}`;
};
