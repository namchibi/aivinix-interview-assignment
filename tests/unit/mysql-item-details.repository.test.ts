import { describe, expect, it } from 'vitest';

import {
  MySqlItemDetailsRepository,
} from '../../src/services/mysql-item-details.repository.js';

describe('MySqlItemDetailsRepository', () => {
  it('accepts MySQL rows where JSON is already parsed and bigint is returned as a string', async () => {
    const repository = new MySqlItemDetailsRepository({
      query: async () => [
        [
          {
            pokemon_id: 25,
            name: 'pikachu',
            description: 'Stored electricity.',
            types_json: ['electric'],
            fetched_at_ms: '1710000000000',
          },
        ],
      ],
      execute: async () => [{}, {}],
    } as never);

    await expect(repository.getById(25)).resolves.toEqual({
      id: 25,
      name: 'pikachu',
      description: 'Stored electricity.',
      types: ['electric'],
      fetchedAtMs: 1710000000000,
    });
  });
});
