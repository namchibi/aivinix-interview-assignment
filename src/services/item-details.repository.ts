export type StoredItemDetail = {
  id: number;
  name: string;
  description: string | null;
  types: string[];
  fetchedAtMs: number;
};

export type ItemDetailsRepository = {
  getById(id: number): Promise<StoredItemDetail | null>;
  save(item: StoredItemDetail): Promise<void>;
};

export function createInMemoryItemDetailsRepository(): ItemDetailsRepository {
  const items = new Map<number, StoredItemDetail>();

  return {
    async getById(id) {
      return items.get(id) ?? null;
    },
    async save(item) {
      items.set(item.id, item);
    },
  };
}
