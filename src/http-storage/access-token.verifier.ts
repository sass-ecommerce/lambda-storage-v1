import { CognitoJwtVerifier } from 'aws-jwt-verify';
import { storageConfig } from './storage.config';

/** Usuario autenticado, como el CognitoUser que arma CognitoJwtStrategy en Nest. */
export interface CognitoUser {
  sub: string;
  /** Claim que agrega el trigger pre-token; null si el usuario aún no creó su tienda. */
  tenantId: string | null;
}

type AccessTokenVerifier = ReturnType<typeof createVerifier>;

const createVerifier = () =>
  CognitoJwtVerifier.create({
    userPoolId: storageConfig.userPoolId,
    tokenUse: 'access',
    clientId: storageConfig.clientId,
  });

// Se crea una vez por contenedor: el JWKS queda en caché entre invocaciones.
let verifier: AccessTokenVerifier | undefined;

/**
 * Valida firma, issuer, expiración, token_use=access y client_id: los mismos
 * chequeos que hacen CognitoJwtStrategy y CognitoJwtGuard en Nest.
 * Lanza si el token no es válido.
 */
export const verifyAccessToken = async (token: string): Promise<CognitoUser> => {
  verifier ??= createVerifier();
  const payload = await verifier.verify(token);
  const tenantId = payload.tenantId;
  return {
    sub: payload.sub,
    tenantId: typeof tenantId === 'string' && tenantId ? tenantId : null,
  };
};
