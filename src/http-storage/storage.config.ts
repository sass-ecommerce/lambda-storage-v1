const requireEnv = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

/** Acepta el dominio con o sin esquema: "xxx.cloudfront.net" o "https://xxx.cloudfront.net/". */
const toCloudfrontBaseUrl = (domain: string): string =>
  `https://${domain.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;

/**
 * Se lee al cargar el módulo: si falta una variable, la Lambda falla en el
 * cold start (fail fast), igual que la validación Joi del backend Nest.
 */
export const storageConfig = {
  region: process.env.REGION ?? process.env.AWS_REGION ?? 'us-east-1',
  bucketName: requireEnv('S3_BUCKET_NAME'),
  uploadUrlExpiresIn: Number(process.env.S3_UPLOAD_URL_EXPIRES_IN ?? '900'),
  cloudfrontBaseUrl: toCloudfrontBaseUrl(requireEnv('CLOUDFRONT_DOMAIN')),
  userPoolId: requireEnv('COGNITO_USER_POOL_ID'),
  clientId: requireEnv('COGNITO_CLIENT_ID'),
};
