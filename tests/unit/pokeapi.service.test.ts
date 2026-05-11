import { describe, expect, it } from 'vitest';

import { HttpClient } from '../../src/clients/http.client.js';
import {
  HttpStatusError,
  ItemNotFoundError,
  UpstreamError,
  UpstreamTimeoutAppError,
} from '../../src/lib/errors.js';
import { PokeApiService, extractPokemonIdFromUrl } from '../../src/services/pokeapi.service.js';

function createFakeHttpClient(responses: Record<string, unknown>): HttpClient {
  return {
    async getJson<T>(url: string): Promise<T> {
      const value = responses[url];

      if (value instanceof Error) {
        throw value;
      }

      if (value === undefined) {
        throw new Error(`Unexpected URL: ${url}`);
      }

      return value as T;
    },
  };
}

describe('PokeApiService', () => {
  it('follows pagination for list responses', async () => {
    const service = new PokeApiService({
      baseUrl: 'https://pokeapi.co/api/v2/',
      httpClient: createFakeHttpClient({
        'https://pokeapi.co/api/v2/pokemon': {
          results: [{ name: 'bulbasaur', url: 'https://pokeapi.co/api/v2/pokemon/1/' }],
          next: 'https://pokeapi.co/api/v2/pokemon?offset=1&limit=1',
        },
        'https://pokeapi.co/api/v2/pokemon?offset=1&limit=1': {
          results: [{ name: 'ivysaur', url: 'https://pokeapi.co/api/v2/pokemon/2/' }],
          next: null,
        },
      }),
      timeoutMs: 1_000,
      retryCount: 0,
    });

    await expect(service.listPokemon()).resolves.toEqual([
      { name: 'bulbasaur', url: 'https://pokeapi.co/api/v2/pokemon/1/' },
      { name: 'ivysaur', url: 'https://pokeapi.co/api/v2/pokemon/2/' },
    ]);
  });

  it('maps upstream not found errors', async () => {
    const service = new PokeApiService({
      baseUrl: 'https://pokeapi.co/api/v2/',
      httpClient: createFakeHttpClient({
        'https://pokeapi.co/api/v2/pokemon/9999': new HttpStatusError(
          404,
          'https://pokeapi.co/api/v2/pokemon/9999',
        ),
      }),
      timeoutMs: 1_000,
      retryCount: 0,
    });

    await expect(service.getPokemon(9999)).rejects.toBeInstanceOf(ItemNotFoundError);
  });

  it('passes through upstream timeout errors', async () => {
    const service = new PokeApiService({
      baseUrl: 'https://pokeapi.co/api/v2/',
      httpClient: createFakeHttpClient({
        'https://pokeapi.co/api/v2/pokemon/25': new UpstreamTimeoutAppError(),
      }),
      timeoutMs: 1_000,
      retryCount: 0,
    });

    await expect(service.getPokemon(25)).rejects.toBeInstanceOf(UpstreamTimeoutAppError);
  });

  it('extracts Pokemon ids from PokeAPI URLs', () => {
    expect(extractPokemonIdFromUrl('https://pokeapi.co/api/v2/pokemon/25/')).toBe(25);
  });

  it('rejects malformed list responses', async () => {
    const service = new PokeApiService({
      baseUrl: 'https://pokeapi.co/api/v2/',
      httpClient: createFakeHttpClient({
        'https://pokeapi.co/api/v2/pokemon': { results: 'bad', next: null },
      }),
      timeoutMs: 1_000,
      retryCount: 0,
    });

    await expect(service.listPokemon()).rejects.toBeInstanceOf(UpstreamError);
  });

  it('can fetch species data from the species URL returned by the Pokemon resource', async () => {
    const service = new PokeApiService({
      baseUrl: 'https://pokeapi.co/api/v2/',
      httpClient: createFakeHttpClient({
        'https://pokeapi.co/api/v2/pokemon-species/25/': {
          flavor_text_entries: [
            {
              flavor_text: 'Electricity.\nMouse.',
              language: { name: 'en' },
            },
          ],
        },
      }),
      timeoutMs: 1_000,
      retryCount: 0,
    });

    await expect(service.getSpecies('https://pokeapi.co/api/v2/pokemon-species/25/')).resolves.toEqual(
      {
        description: 'Electricity. Mouse.',
      },
    );
  });
});
