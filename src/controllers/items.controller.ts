import { NextFunction, Request, Response } from 'express';

import { ItemsService } from '../services/items.service.js';
import { parseItemId, parseListItemsQuery } from '../schemas/items.schema.js';

export function createItemsController(itemsService: ItemsService) {
  return {
    listItems: async (request: Request, response: Response, next: NextFunction) => {
      try {
        const query = parseListItemsQuery(request.query as Record<string, unknown>);
        const result = await itemsService.getItemIds(query);

        response.setHeader('X-Cache', result.cacheStatus.toUpperCase());
        response.status(200).json(result.ids);
      } catch (error) {
        next(error);
      }
    },

    getItem: async (request: Request, response: Response, next: NextFunction) => {
      try {
        const rawId = Array.isArray(request.params.id) ? request.params.id[0] : request.params.id;
        const id = parseItemId(rawId);
        const item = await itemsService.getItemById(id);

        response.status(200).json(item);
      } catch (error) {
        next(error);
      }
    },
  };
}
