import { Pool, RowDataPacket } from 'mysql2/promise';

import { ItemDetailsRepository, StoredItemDetail } from './item-details.repository.js';

type SqlExecutor = Pick<Pool, 'execute'>;
type SqlQueryExecutor = Pick<Pool, 'query' | 'execute'>;

type ItemDetailRow = RowDataPacket & {
  pokemon_id: number;
  name: string;
  description: string | null;
  types_json: unknown;
  fetched_at_ms: number | string;
};

function parseTypesJson(value: unknown): string[] | null {
  let parsedValue = value;

  if (typeof value === 'string') {
    try {
      parsedValue = JSON.parse(value) as unknown;
    } catch {
      return null;
    }
  }

  if (!Array.isArray(parsedValue) || parsedValue.some((entry) => typeof entry !== 'string')) {
    return null;
  }

  return parsedValue;
}

function parseFetchedAtMs(value: number | string): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string') {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

export async function initializeItemDetailsSchema(pool: SqlExecutor): Promise<void> {
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS pokemon_item_details (
      pokemon_id INT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      description TEXT NULL,
      types_json JSON NOT NULL,
      fetched_at_ms BIGINT NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);
}

export class MySqlItemDetailsRepository implements ItemDetailsRepository {
  constructor(private readonly pool: SqlQueryExecutor) {}

  async getById(id: number): Promise<StoredItemDetail | null> {
    const [rows] = await this.pool.query<ItemDetailRow[]>(
      `
        SELECT pokemon_id, name, description, types_json, fetched_at_ms
        FROM pokemon_item_details
        WHERE pokemon_id = ?
      `,
      [id],
    );

    const row = rows[0];

    if (row === undefined) {
      return null;
    }

    const parsedTypes = parseTypesJson(row.types_json);
    const fetchedAtMs = parseFetchedAtMs(row.fetched_at_ms);

    if (parsedTypes === null || fetchedAtMs === null) {
      return null;
    }

    return {
      id: row.pokemon_id,
      name: row.name,
      description: row.description,
      types: parsedTypes,
      fetchedAtMs,
    };
  }

  async save(item: StoredItemDetail): Promise<void> {
    await this.pool.execute(
      `
        INSERT INTO pokemon_item_details (pokemon_id, name, description, types_json, fetched_at_ms)
        VALUES (?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          name = VALUES(name),
          description = VALUES(description),
          types_json = VALUES(types_json),
          fetched_at_ms = VALUES(fetched_at_ms)
      `,
      [item.id, item.name, item.description, JSON.stringify(item.types), item.fetchedAtMs],
    );
  }
}
