import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { APIGatewayProxyEvent, APIGatewayProxyEventV2 } from 'aws-lambda';
import { verifyLocalAccessToken } from '../../src/http-storage/local-token.verifier';
import { httpStorage } from '../../src/http-storage';

jest.mock('../../src/http-storage/local-token.verifier', () => ({
  verifyLocalAccessToken: jest.fn(),
}));
jest.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: jest.fn(),
}));

const verifyMock = verifyLocalAccessToken as jest.MockedFunction<typeof verifyLocalAccessToken>;
const signMock = getSignedUrl as jest.MockedFunction<typeof getSignedUrl>;

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
/** Contexto que deja lambda-authorizer-v1 en requestContext.authorizer. */
type AuthorizerContext = Record<string, string>;
const AUTHORIZED: AuthorizerContext = { sub: 'user-sub-1', userId: 'user-1', tenantId: 'tenant-1' };

/** Evento de API Gateway REST (v1), como llega en AWS. */
const restEvent = (
  method: string,
  path: string,
  options: {
    body?: unknown;
    rawBody?: string;
    headers?: Record<string, string>;
    query?: Record<string, string>;
    authorizer?: AuthorizerContext;
  } = {},
): APIGatewayProxyEvent =>
  ({
    httpMethod: method,
    resource: path,
    path,
    headers: options.headers ?? {},
    queryStringParameters: options.query ?? null,
    body: options.rawBody ?? (options.body === undefined ? null : JSON.stringify(options.body)),
    isBase64Encoded: false,
    requestContext: options.authorizer
      ? { authorizer: { principalId: options.authorizer.sub, ...options.authorizer } }
      : {},
  }) as unknown as APIGatewayProxyEvent;

const parse = (result: Awaited<ReturnType<typeof httpStorage>>) => ({
  status: result.statusCode,
  body: JSON.parse(result.body as string),
});

const upload = (body: unknown, authorizer: AuthorizerContext | undefined = AUTHORIZED) =>
  httpStorage(restEvent('POST', '/storage/presigned-upload', { body, authorizer })).then(parse);

const validUpload = {
  folder: 'products',
  fileName: 'foto.JPG',
  contentType: 'image/jpeg',
  primaryIdentifier: 'prod-1',
};

beforeEach(() => {
  verifyMock.mockReset();
  signMock.mockReset();
  delete process.env.IS_OFFLINE;
  verifyMock.mockResolvedValue({ sub: 'user-sub-1', userId: 'user-1', tenantId: 'tenant-1' });
  signMock.mockResolvedValue('https://s3.example/signed');
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('POST /storage/presigned-upload', () => {
  it('devuelve la URL firmada y la key del producto', async () => {
    const { status, body } = await upload(validUpload);

    expect(status).toBe(200);
    expect(body.code).toBe(200);
    expect(body.message).toBe('Presigned upload URL generated');
    expect(body.data.uploadUrl).toBe('https://s3.example/signed');
    expect(body.data.key).toMatch(new RegExp(`^tenant-1/products/prod-1/${UUID}\\.JPG$`));
    // En AWS el token ya lo validó el authorizer: la Lambda no lo vuelve a validar.
    expect(verifyMock).not.toHaveBeenCalled();

    const command = signMock.mock.calls[0][1] as PutObjectCommand;
    expect(command.input).toMatchObject({
      Bucket: 'ctv-bucket-products-test-01',
      Key: body.data.key,
      ContentType: 'image/jpeg',
    });
    expect(signMock.mock.calls[0][2]).toEqual({ expiresIn: 900 });
  });

  it.each([
    [
      'variants',
      { primaryIdentifier: 'prod-1', secondaryIdentifier: 'var-9' },
      `tenant-1/products/prod-1/variants/var-9/${UUID}\\.png`,
    ],
    [
      'variants sin variante',
      { primaryIdentifier: 'prod-1' },
      `tenant-1/products/prod-1/variants/(${UUID})/\\1\\.png`,
    ],
    ['avatars', { primaryIdentifier: 'ignorado' }, `tenant-1/avatars/user-sub-1/${UUID}\\.png`],
    ['stores', { primaryIdentifier: 'store-1' }, `tenant-1/stores/store-1/${UUID}\\.png`],
    ['collections', {}, `tenant-1/collections/user-sub-1/${UUID}\\.png`],
  ])('arma la key de %s igual que Nest', async (folder, ids, pattern) => {
    const { status, body } = await upload({
      folder: folder.split(' ')[0],
      fileName: 'a.png',
      contentType: 'image/png',
      ...ids,
    });

    expect(status).toBe(200);
    expect(body.data.key).toMatch(new RegExp(`^${pattern}$`));
  });

  it('sin tienda (tenantId vacío en el contexto) usa el prefijo "null", como Nest', async () => {
    const { body } = await upload(validUpload, {
      sub: 'user-sub-1',
      userId: 'user-1',
      tenantId: '',
    });

    expect(body.data.key).toMatch(/^null\/products\/prod-1\//);
  });

  it('responde 401 sin contexto del authorizer, aunque traiga un Bearer', async () => {
    const result = await httpStorage(
      restEvent('POST', '/storage/presigned-upload', {
        body: validUpload,
        headers: { Authorization: 'Bearer valid-token' },
      }),
    ).then(parse);

    expect(result.status).toBe(401);
    expect(result.body).toEqual({ code: 401, message: 'Invalid or expired token', errors: null });
    expect(verifyMock).not.toHaveBeenCalled();
    expect(signMock).not.toHaveBeenCalled();
  });

  it('valida el body con los mensajes de class-validator', async () => {
    const { status, body } = await upload({
      folder: 'docs',
      fileName: 'archivo.pdf',
      contentType: 'application/pdf',
      extra: true,
    });

    expect(status).toBe(400);
    expect(body.code).toBe(400);
    expect(body.message).toBe('Validation failed');
    expect(body.errors).toEqual(
      expect.arrayContaining([
        'folder must be one of the following values: products, variants, avatars, stores, collections',
        'fileName must have a valid image extension',
        'contentType must be one of the following values: image/jpeg, image/png, image/webp, image/heic, image/heif',
        'property extra should not exist',
      ]),
    );
  });

  it('responde 400 con un JSON inválido', async () => {
    const result = await httpStorage(
      restEvent('POST', '/storage/presigned-upload', { rawBody: '{nope', authorizer: AUTHORIZED }),
    ).then(parse);

    expect(result.status).toBe(400);
    expect(result.body.message).toBe('Invalid JSON body');
  });

  it('responde 500 con código 50 si no se puede firmar', async () => {
    signMock.mockRejectedValue(new Error('AccessDenied'));

    const { status, body } = await upload(validUpload);

    expect(status).toBe(500);
    expect(body).toEqual({ code: 50, message: 'Failed to generate presigned URL', errors: null });
  });
});

describe('GET /storage/presigned-view', () => {
  const view = (query?: Record<string, string>) =>
    httpStorage(restEvent('GET', '/storage/presigned-view', { query })).then(parse);

  it('es pública y devuelve la URL de CloudFront con cada segmento codificado', async () => {
    const { status, body } = await view({ key: '/tenant-1/products/mi producto/ñ.jpg' });

    expect(status).toBe(200);
    expect(body).toEqual({
      code: 200,
      message: 'Presigned view URL generated',
      data: { viewUrl: 'https://d123.cloudfront.net/tenant-1/products/mi%20producto/%C3%B1.jpg' },
    });
    expect(verifyMock).not.toHaveBeenCalled();
  });

  it('responde 400 sin key', async () => {
    const { status, body } = await view();

    expect(status).toBe(400);
    expect(body.errors).toEqual(['key must be a string']);
  });
});

describe('router', () => {
  it('atiende la ruta /admin de la API única con el usuario del authorizer', async () => {
    const { status, body } = await httpStorage(
      restEvent('POST', '/admin/storage/presigned-upload', {
        body: validUpload,
        authorizer: AUTHORIZED,
      }),
    ).then(parse);

    expect(status).toBe(200);
    expect(body.data.key).toMatch(/^tenant-1\/products\/prod-1\//);
  });

  it('exige el usuario del authorizer también en /admin', async () => {
    const { status } = await httpStorage(
      restEvent('POST', '/admin/storage/presigned-upload', { body: validUpload }),
    ).then(parse);

    expect(status).toBe(401);
  });

  it('responde 404 en una ruta desconocida', async () => {
    const { status, body } = await httpStorage(restEvent('GET', '/storage/otra')).then(parse);

    expect(status).toBe(404);
    expect(body.message).toBe('Cannot GET /storage/otra');
  });
});

describe('serverless-offline (HTTP API v2, sin authorizer)', () => {
  const offlineUpload = (headers: Record<string, string>) =>
    httpStorage({
      routeKey: 'POST /storage/presigned-upload',
      headers,
      body: JSON.stringify(validUpload),
      isBase64Encoded: false,
    } as unknown as APIGatewayProxyEventV2).then(parse);

  beforeEach(() => {
    process.env.IS_OFFLINE = 'true';
  });

  it('valida el Bearer token localmente', async () => {
    const { status, body } = await offlineUpload({ authorization: 'Bearer valid-token' });

    expect(status).toBe(200);
    expect(verifyMock).toHaveBeenCalledWith('valid-token');
    expect(body.data.key).toMatch(/^tenant-1\/products\/prod-1\//);
  });

  it('responde 401 sin token', async () => {
    const { status } = await offlineUpload({});

    expect(status).toBe(401);
    expect(verifyMock).not.toHaveBeenCalled();
  });

  it('responde 401 si el token no es válido', async () => {
    verifyMock.mockRejectedValue(new Error('Token expired'));

    const { status } = await offlineUpload({ authorization: 'Bearer expired-token' });

    expect(status).toBe(401);
    expect(signMock).not.toHaveBeenCalled();
  });

  it('fuera de local nunca valida el token en la Lambda', async () => {
    delete process.env.IS_OFFLINE;

    const { status } = await offlineUpload({ authorization: 'Bearer valid-token' });

    expect(status).toBe(401);
    expect(verifyMock).not.toHaveBeenCalled();
  });
});
