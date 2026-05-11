import { ValidationError } from '../lib/errors.js';

export type ListItemsQuery = {
  limit?: number;
  forceRefresh: boolean;
};

export function parseListItemsQuery(query: Record<string, unknown>): ListItemsQuery {
  let limit: number | undefined;

  if (query.limit !== undefined) {
    if (typeof query.limit !== 'string') {
      throw new ValidationError('INVALID_QUERY', "Query parameter 'limit' must be a positive integer.");
    }

    const parsed = Number.parseInt(query.limit, 10);

    if (!Number.isFinite(parsed) || parsed <= 0 || String(parsed) !== query.limit) {
      throw new ValidationError('INVALID_QUERY', "Query parameter 'limit' must be a positive integer.");
    }

    limit = parsed;
  }

  let forceRefresh = false;

  if (query.forceRefresh !== undefined) {
    if (query.forceRefresh !== 'true' && query.forceRefresh !== 'false') {
      throw new ValidationError(
        'INVALID_QUERY',
        "Query parameter 'forceRefresh' must be 'true' or 'false'.",
      );
    }

    forceRefresh = query.forceRefresh === 'true';
  }

  return {
    limit,
    forceRefresh,
  };
}

export function parseItemId(value: string | undefined): number {
  if (value === undefined) {
    throw new ValidationError('INVALID_ITEM_ID', "Path parameter 'id' must be a positive integer.");
  }

  const parsed = Number.parseInt(value, 10);

  if (!Number.isFinite(parsed) || parsed <= 0 || String(parsed) !== value) {
    throw new ValidationError('INVALID_ITEM_ID', "Path parameter 'id' must be a positive integer.");
  }

  return parsed;
}
