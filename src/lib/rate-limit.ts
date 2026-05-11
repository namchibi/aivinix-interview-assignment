import { NextFunction, Request, Response } from 'express';

import { RateLimitExceededError } from './errors.js';

type RateLimitOptions = {
  windowMs: number;
  maxRequests: number;
  now?: () => number;
};

type RequestBucket = {
  count: number;
  resetAt: number;
};

export function createRateLimitMiddleware(options: RateLimitOptions) {
  const now = options.now ?? Date.now;
  const buckets = new Map<string, RequestBucket>();

  return function rateLimitMiddleware(request: Request, response: Response, next: NextFunction) {
    const timestamp = now();
    const key = request.ip || request.socket.remoteAddress || 'unknown';
    const current = buckets.get(key);

    if (current === undefined || timestamp >= current.resetAt) {
      buckets.set(key, {
        count: 1,
        resetAt: timestamp + options.windowMs,
      });
      next();
      return;
    }

    if (current.count >= options.maxRequests) {
      response.setHeader(
        'Retry-After',
        String(Math.max(1, Math.ceil((current.resetAt - timestamp) / 1000))),
      );
      next(new RateLimitExceededError());
      return;
    }

    current.count += 1;
    next();
  };
}
