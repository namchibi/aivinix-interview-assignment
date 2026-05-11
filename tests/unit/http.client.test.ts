import { describe, expect, it, vi } from 'vitest';

import { FetchHttpClient } from '../../src/clients/http.client.js';
import { HttpStatusError, UpstreamTimeoutAppError } from '../../src/lib/errors.js';

describe('FetchHttpClient', () => {
  it('maps timeout aborts to UpstreamTimeoutAppError', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new DOMException('Timed out', 'TimeoutError'));
    const client = new FetchHttpClient(fetchImpl);

    await expect(
      client.getJson('https://example.com/data', { timeoutMs: 100, retryCount: 0 }),
    ).rejects.toBeInstanceOf(UpstreamTimeoutAppError);
  });

  it('retries timeout failures up to the configured retry count', async () => {
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new DOMException('Timed out', 'TimeoutError'))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    const client = new FetchHttpClient(fetchImpl);

    await expect(
      client.getJson<{ ok: boolean }>('https://example.com/data', {
        timeoutMs: 100,
        retryCount: 1,
      }),
    ).resolves.toEqual({ ok: true });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('throws HttpStatusError for non-ok HTTP responses', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 500,
      }),
    );
    const client = new FetchHttpClient(fetchImpl);

    await expect(client.getJson('https://example.com/data')).rejects.toBeInstanceOf(
      HttpStatusError,
    );
  });
});
