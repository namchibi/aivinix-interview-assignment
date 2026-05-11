import { HttpClient } from '../clients/http.client.js';
import {
  HttpStatusError,
  ItemNotFoundError,
  UpstreamError,
  UpstreamTimeoutAppError,
  ValidationError,
} from '../lib/errors.js';

export type PokeApiListItem = {
  name: string;
  url: string;
};

export type PokeApiPokemon = {
  id: number;
  name: string;
  types: string[];
  speciesUrl: string;
};

export type PokeApiSpecies = {
  description: string | null;
};

type PokeApiServiceOptions = {
  baseUrl: string;
  httpClient: HttpClient;
  timeoutMs: number;
  retryCount: number;
};

type ListResponse = {
  results: unknown[];
  next: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function normalizeDescription(value: string): string {
  return value.replace(/[\f\n\r]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function extractPokemonIdFromUrl(url: string): number {
  const match = /\/pokemon\/(\d+)\/?$/.exec(url);

  if (!match) {
    throw new UpstreamError(`Unable to extract Pokemon id from URL: ${url}`);
  }

  return Number.parseInt(match[1], 10);
}

export class PokeApiService {
  constructor(private readonly options: PokeApiServiceOptions) {}

  private createUrl(path: string): string {
    const baseUrl = this.options.baseUrl.endsWith('/')
      ? this.options.baseUrl
      : `${this.options.baseUrl}/`;

    return new URL(path, baseUrl).toString();
  }

  private async getJson<T>(pathOrUrl: string): Promise<T> {
    const url = /^https?:\/\//.test(pathOrUrl) ? pathOrUrl : this.createUrl(pathOrUrl);

    try {
      return await this.options.httpClient.getJson<T>(url, {
        retryCount: this.options.retryCount,
        timeoutMs: this.options.timeoutMs,
      });
    } catch (error) {
      if (error instanceof UpstreamTimeoutAppError) {
        throw error;
      }

      if (error instanceof HttpStatusError) {
        if (error.status === 404) {
          throw new ItemNotFoundError();
        }

        throw new UpstreamError(`Upstream request failed with status ${error.status}.`);
      }

      if (error instanceof ItemNotFoundError) {
        throw error;
      }

      if (error instanceof Error) {
        throw new UpstreamError(error.message);
      }

      throw new UpstreamError();
    }
  }

  async listPokemon(): Promise<PokeApiListItem[]> {
    const results: PokeApiListItem[] = [];
    let nextUrl: string | null = this.createUrl('pokemon');

    while (nextUrl !== null) {
      const response: ListResponse = await this.getJson<ListResponse>(nextUrl);

      if (!isRecord(response) || !Array.isArray(response.results)) {
        throw new UpstreamError('Upstream list response is malformed.');
      }

      for (const item of response.results) {
        if (
          !isRecord(item) ||
          typeof item.name !== 'string' ||
          typeof item.url !== 'string'
        ) {
          throw new UpstreamError('Upstream list item is malformed.');
        }

        results.push({
          name: item.name,
          url: item.url,
        });
      }

      if (response.next === null) {
        nextUrl = null;
      } else if (typeof response.next === 'string') {
        nextUrl = response.next;
      } else {
        throw new UpstreamError('Upstream pagination metadata is malformed.');
      }
    }

    return results;
  }

  async getPokemon(id: number): Promise<PokeApiPokemon> {
    if (!Number.isInteger(id) || id <= 0) {
      throw new ValidationError('INVALID_ITEM_ID', "Path parameter 'id' must be a positive integer.");
    }

    const response = await this.getJson<Record<string, unknown>>(`pokemon/${id}`);

    if (
      !isRecord(response) ||
      typeof response.id !== 'number' ||
      typeof response.name !== 'string' ||
      !Array.isArray(response.types) ||
      !isRecord(response.species) ||
      typeof response.species.url !== 'string'
    ) {
      throw new UpstreamError('Upstream Pokemon response is malformed.');
    }

    const types = response.types.map((typeEntry) => {
      if (
        !isRecord(typeEntry) ||
        !isRecord(typeEntry.type) ||
        typeof typeEntry.type.name !== 'string'
      ) {
        throw new UpstreamError('Upstream Pokemon types are malformed.');
      }

      return typeEntry.type.name;
    });

    return {
      id: response.id,
      name: response.name,
      types,
      speciesUrl: response.species.url,
    };
  }

  async getSpecies(idOrUrl: number | string): Promise<PokeApiSpecies> {
    const target =
      typeof idOrUrl === 'string'
        ? idOrUrl
        : (() => {
            if (!Number.isInteger(idOrUrl) || idOrUrl <= 0) {
              throw new ValidationError(
                'INVALID_ITEM_ID',
                "Path parameter 'id' must be a positive integer.",
              );
            }

            return `pokemon-species/${idOrUrl}`;
          })();

    const response = await this.getJson<Record<string, unknown>>(target);

    if (!isRecord(response) || !Array.isArray(response.flavor_text_entries)) {
      throw new UpstreamError('Upstream species response is malformed.');
    }

    const englishEntry = response.flavor_text_entries.find((entry) => {
      return (
        isRecord(entry) &&
        typeof entry.flavor_text === 'string' &&
        isRecord(entry.language) &&
        entry.language.name === 'en'
      );
    });

    const description =
      englishEntry && isRecord(englishEntry) && typeof englishEntry.flavor_text === 'string'
        ? normalizeDescription(englishEntry.flavor_text)
        : null;

    return { description };
  }
}
