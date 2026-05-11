import { HttpStatusError, UpstreamTimeoutAppError } from '../lib/errors.js';

export type HttpClient = {
  getJson<T>(url: string, options?: HttpRequestOptions): Promise<T>;
};

export type HttpRequestOptions = {
  retryCount?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
};

type FetchLike = typeof fetch;

function createTimeoutSignal(timeoutMs?: number, signal?: AbortSignal): AbortSignal | undefined {
  if (timeoutMs === undefined && signal === undefined) {
    return undefined;
  }

  if (timeoutMs === undefined) {
    return signal;
  }

  const timeoutSignal = AbortSignal.timeout(timeoutMs);

  if (signal === undefined) {
    return timeoutSignal;
  }

  return AbortSignal.any([signal, timeoutSignal]);
}

function isRetryableTransportError(error: unknown): boolean {
  return error instanceof UpstreamTimeoutAppError || error instanceof TypeError;
}

export class FetchHttpClient implements HttpClient {
  constructor(private readonly fetchImpl: FetchLike = fetch) {}

  async getJson<T>(url: string, options: HttpRequestOptions = {}): Promise<T> {
    const retryCount = options.retryCount ?? 0;

    for (let attempt = 0; attempt <= retryCount; attempt += 1) {
      try {
        const response = await this.fetchImpl(url, {
          method: 'GET',
          headers: {
            accept: 'application/json',
          },
          signal: createTimeoutSignal(options.timeoutMs, options.signal),
        });

        if (!response.ok) {
          throw new HttpStatusError(response.status, url);
        }

        return (await response.json()) as T;
      } catch (error) {
        if (error instanceof HttpStatusError) {
          throw error;
        }

        if (
          error instanceof DOMException &&
          (error.name === 'TimeoutError' || error.name === 'AbortError')
        ) {
          const timeoutError = new UpstreamTimeoutAppError();

          if (attempt < retryCount) {
            continue;
          }

          throw timeoutError;
        }

        if (attempt < retryCount && isRetryableTransportError(error)) {
          continue;
        }

        throw error;
      }
    }

    throw new UpstreamTimeoutAppError();
  }
}
