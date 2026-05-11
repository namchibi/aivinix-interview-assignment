export class AppError extends Error {
  constructor(
    public readonly code: string,
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class ValidationError extends AppError {
  constructor(code: string, message: string) {
    super(code, 400, message);
  }
}

export class ItemNotFoundError extends AppError {
  constructor(message = 'Item not found') {
    super('ITEM_NOT_FOUND', 404, message);
  }
}

export class UpstreamTimeoutAppError extends AppError {
  constructor(message = 'Upstream request timed out') {
    super('UPSTREAM_TIMEOUT', 504, message);
  }
}

export class UpstreamError extends AppError {
  constructor(message = 'Upstream request failed') {
    super('UPSTREAM_ERROR', 502, message);
  }
}

export class CacheUnavailableError extends AppError {
  constructor(message = 'Cached items are unavailable') {
    super('CACHE_UNAVAILABLE', 503, message);
  }
}

export class RateLimitExceededError extends AppError {
  constructor(message = 'Too many requests. Please try again later.') {
    super('RATE_LIMIT_EXCEEDED', 429, message);
  }
}

export class HttpStatusError extends Error {
  constructor(
    public readonly status: number,
    public readonly url: string,
    message = `Request failed with status ${status}`,
  ) {
    super(message);
    this.name = 'HttpStatusError';
  }
}

export function toErrorResponse(error: unknown) {
  if (error instanceof AppError) {
    return {
      statusCode: error.statusCode,
      body: {
        error: {
          code: error.code,
          message: error.message,
        },
      },
    };
  }

  return {
    statusCode: 500,
    body: {
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected internal error occurred.',
      },
    },
  };
}
