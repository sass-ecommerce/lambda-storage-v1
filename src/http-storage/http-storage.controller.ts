import {
  APIGatewayProxyEvent,
  APIGatewayProxyEventV2,
  APIGatewayProxyStructuredResultV2,
} from 'aws-lambda';
import { errorResponse, successResponse } from '../common';
import { CognitoUser, verifyAccessToken } from './access-token.verifier';
import { InvalidJsonBodyError, RouteNotFoundError, UnauthorizedError } from './storage.errors';
import { parseInput, presignedUploadSchema, presignedViewSchema } from './storage.schemas';
import * as storageService from './storage.service';

/** REST API (v1) en AWS; HTTP API (v2) con serverless-offline en local. */
export type StorageEvent = APIGatewayProxyEvent | APIGatewayProxyEventV2;
type StorageResult = APIGatewayProxyStructuredResultV2;
type RouteHandler = (event: StorageEvent) => Promise<StorageResult>;

const getRoute = (event: StorageEvent): { method: string; path: string } => {
  if ('httpMethod' in event) {
    return { method: event.httpMethod, path: event.resource };
  }
  const [method, path] = event.routeKey.split(' ');
  return { method, path };
};

const getBody = (event: StorageEvent): unknown => {
  if (!event.body) {
    return {};
  }
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;
  try {
    return JSON.parse(raw);
  } catch {
    throw new InvalidJsonBodyError();
  }
};

const getQuery = (event: StorageEvent): Record<string, string | undefined> =>
  event.queryStringParameters ?? {};

/** Mismo criterio que ExtractJwt.fromAuthHeaderAsBearerToken de passport-jwt. */
const getBearerToken = (event: StorageEvent): string | null => {
  const header = Object.entries(event.headers ?? {}).find(
    ([name]) => name.toLowerCase() === 'authorization',
  )?.[1];
  const match = header?.match(/^Bearer\s+(\S+)$/i);
  return match ? match[1] : null;
};

/** Equivale al CognitoJwtGuard de Nest en las rutas que no son @Public(). */
const authenticate = async (event: StorageEvent): Promise<CognitoUser> => {
  const token = getBearerToken(event);
  if (!token) {
    throw new UnauthorizedError();
  }
  try {
    return await verifyAccessToken(token);
  } catch (error) {
    console.warn(
      `Cognito JWT validation failed: ${error instanceof Error ? error.message : error}`,
    );
    throw new UnauthorizedError();
  }
};

// Mismas respuestas que backend-chapa-tu-venta/src/storage/storage.controller.ts.
const routes: Record<string, RouteHandler> = {
  'POST /storage/presigned-upload': async (event) => {
    const user = await authenticate(event);
    const input = parseInput(presignedUploadSchema, getBody(event));
    const data = await storageService.generateUploadUrl(input, user);
    return successResponse(200, 'Presigned upload URL generated', data);
  },

  // Pública, como @Public() en Nest.
  'GET /storage/presigned-view': async (event) => {
    const { key } = parseInput(presignedViewSchema, getQuery(event));
    return successResponse(200, 'Presigned view URL generated', {
      viewUrl: storageService.buildViewUrl(key),
    });
  },
};

export const httpStorage = async (event: StorageEvent): Promise<StorageResult> => {
  const { method, path } = getRoute(event);

  try {
    const handler = routes[`${method} ${path}`];
    if (!handler) {
      throw new RouteNotFoundError(method, path);
    }
    return await handler(event);
  } catch (error) {
    const response = errorResponse(error);
    const logMessage = `${method} ${path} - Status: ${response.statusCode}`;
    if ((response.statusCode ?? 500) >= 500) {
      console.error(logMessage, error);
    } else {
      console.warn(logMessage);
    }
    return response;
  }
};
