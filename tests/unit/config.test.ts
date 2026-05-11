import { describe, expect, it } from 'vitest';

import { loadConfig } from '../../src/lib/config.js';
import { ValidationError } from '../../src/lib/errors.js';

describe('loadConfig', () => {
  it('rejects malformed integer environment variables', () => {
    expect(() =>
      loadConfig({
        PORT: '8080abc',
        POKEAPI_BASE_URL: 'https://pokeapi.co/api/v2',
        RATE_LIMIT_WINDOW_MS: '60000',
        RATE_LIMIT_MAX_REQUESTS: '60',
        MYSQL_PORT: '3306',
      }),
    ).toThrowError(ValidationError);
  });
});
