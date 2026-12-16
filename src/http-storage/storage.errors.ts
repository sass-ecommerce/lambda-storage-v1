import { ApiError } from '../common';

// Mismos códigos de negocio y status HTTP que
// backend-chapa-tu-venta/src/storage/exceptions/storage.exceptions.ts

export class PresignedUrlGenerationError extends ApiError {
  constructor() {
    super(50, 'Failed to generate presigned URL', null, 500);
  }
}

/** Equivale al UnauthorizedException que lanza el CognitoJwtGuard de Nest. */
export class UnauthorizedError extends ApiError {
  constructor() {
    super(401, 'Invalid or expired token', null, 401);
  }
}

/** Equivale a la respuesta del ValidationPipe de Nest. */
export class ValidationError extends ApiError {
  constructor(messages: string[]) {
    super(400, 'Validation failed', messages, 400);
  }
}

export class InvalidJsonBodyError extends ApiError {
  constructor() {
    super(400, 'Invalid JSON body', null, 400);
  }
}

export class RouteNotFoundError extends ApiError {
  constructor(method: string, path: string) {
    super(404, `Cannot ${method} ${path}`, null, 404);
  }
}
