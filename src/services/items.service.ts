import { Logger } from '../lib/logger.js';
import { ValidationError } from '../lib/errors.js';
import { CacheResult } from './cache.service.js';
import { ItemDetailsRepository } from './item-details.repository.js';
import { PokeApiService, extractPokemonIdFromUrl } from './pokeapi.service.js';

export type ItemsCache = {
  get(options?: { forceRefresh?: boolean }): Promise<CacheResult>;
};

export type ItemDetail = {
  id: number;
  name: string;
  description: string | null;
  types: string[];
};

export class ItemsService {
  constructor(
    private readonly pokeApiService: PokeApiService,
    private readonly cache: ItemsCache,
    private readonly itemDetailsRepository: ItemDetailsRepository,
    private readonly options: {
      detailTtlMs: number;
      logger: Logger;
      now?: () => number;
    },
  ) {}

  private getNow(): number {
    return (this.options.now ?? Date.now)();
  }

  private isFresh(fetchedAtMs: number): boolean {
    return this.getNow() - fetchedAtMs <= this.options.detailTtlMs;
  }

  private toItemDetail(cachedItem: {
    id: number;
    name: string;
    description: string | null;
    types: string[];
  }): ItemDetail {
    return {
      id: cachedItem.id,
      name: cachedItem.name,
      description: cachedItem.description,
      types: cachedItem.types,
    };
  }

  private async loadCachedItem(id: number) {
    try {
      return await this.itemDetailsRepository.getById(id);
    } catch (error) {
      this.options.logger.error('Failed to read item detail snapshot from the repository.', error);
      return null;
    }
  }

  private async refreshItemDetail(id: number): Promise<ItemDetail> {
    const pokemon = await this.pokeApiService.getPokemon(id);
    const species = await this.pokeApiService.getSpecies(pokemon.speciesUrl);

    const item = {
      id: pokemon.id,
      name: pokemon.name,
      description: species.description,
      types: pokemon.types,
    };

    try {
      await this.itemDetailsRepository.save({
        ...item,
        fetchedAtMs: this.getNow(),
      });
    } catch (error) {
      this.options.logger.error('Failed to persist item detail snapshot to the repository.', error);
      // The MySQL layer is a persistence optimization, not the source of truth for a successful read.
    }

    return item;
  }

  async refreshItemIds(): Promise<number[]> {
    const items = await this.pokeApiService.listPokemon();
    return items.map((item) => extractPokemonIdFromUrl(item.url));
  }

  async getItemIds(options: {
    limit?: number;
    forceRefresh?: boolean;
  } = {}): Promise<CacheResult> {
    const result = await this.cache.get({ forceRefresh: options.forceRefresh });

    return {
      ids: options.limit === undefined ? result.ids : result.ids.slice(0, options.limit),
      cacheStatus: result.cacheStatus,
    };
  }

  async getItemById(id: number): Promise<ItemDetail> {
    if (!Number.isInteger(id) || id <= 0) {
      throw new ValidationError('INVALID_ITEM_ID', "Path parameter 'id' must be a positive integer.");
    }

    const cachedItem = await this.loadCachedItem(id);

    if (cachedItem !== null && this.isFresh(cachedItem.fetchedAtMs)) {
      return this.toItemDetail(cachedItem);
    }

    try {
      return await this.refreshItemDetail(id);
    } catch (error) {
      if (cachedItem !== null) {
        return this.toItemDetail(cachedItem);
      }

      throw error;
    }
  }
}
