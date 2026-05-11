import { RequestHandler, Router } from 'express';

type ItemsController = {
  listItems: RequestHandler;
  getItem: RequestHandler;
};

export function createItemsRouter(controller: ItemsController) {
  const router = Router();

  router.get('/', controller.listItems);
  router.get('/:id', controller.getItem);

  return router;
}
