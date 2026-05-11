export const openApiDocument = {
  openapi: '3.1.0',
  info: {
    title: 'AiVinix Interview Assignment API',
    version: '1.0.0',
    description: 'Express.js API backed by PokeAPI with in-memory stale-while-revalidate caching.',
  },
  paths: {
    '/items': {
      get: {
        summary: 'List item ids',
        parameters: [
          {
            in: 'query',
            name: 'limit',
            required: false,
            schema: {
              type: 'integer',
              minimum: 1,
            },
            description: 'Optional maximum number of ids to return.',
          },
          {
            in: 'query',
            name: 'forceRefresh',
            required: false,
            schema: {
              type: 'boolean',
            },
            description: 'Force a foreground refresh before responding.',
          },
        ],
        responses: {
          '200': {
            description: 'Array of Pokemon ids.',
            headers: {
              'X-Cache': {
                description: 'Cache result metadata.',
                schema: {
                  type: 'string',
                  enum: ['HIT', 'MISS', 'STALE'],
                },
              },
            },
            content: {
              'application/json': {
                schema: {
                  type: 'array',
                  items: {
                    type: 'integer',
                  },
                },
                example: [1, 2, 3, 4, 5],
              },
            },
          },
          '400': {
            description: 'Invalid query parameters.',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
                example: {
                  error: {
                    code: 'INVALID_QUERY',
                    message: "Query parameter 'limit' must be a positive integer.",
                  },
                },
              },
            },
          },
          '503': {
            description: 'No usable cached value is available.',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
              },
            },
          },
          '429': {
            description: 'Too many requests.',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
              },
            },
          },
        },
      },
    },
    '/items/{id}': {
      get: {
        summary: 'Get item detail',
        parameters: [
          {
            in: 'path',
            name: 'id',
            required: true,
            schema: {
              type: 'integer',
              minimum: 1,
            },
          },
        ],
        responses: {
          '200': {
            description: 'Selected item fields.',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ItemDetail',
                },
                example: {
                  id: 25,
                  name: 'pikachu',
                  description:
                    'When several of these Pokemon gather, their electricity could build and cause lightning storms.',
                  types: ['electric'],
                },
              },
            },
          },
          '400': {
            description: 'Invalid item id.',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
              },
            },
          },
          '404': {
            description: 'Item not found.',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
              },
            },
          },
          '502': {
            description: 'Upstream API error.',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
              },
            },
          },
          '504': {
            description: 'Upstream timeout.',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
              },
            },
          },
          '429': {
            description: 'Too many requests.',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ErrorResponse',
                },
              },
            },
          },
        },
      },
    },
  },
  components: {
    schemas: {
      ItemDetail: {
        type: 'object',
        required: ['id', 'name', 'description', 'types'],
        additionalProperties: false,
        properties: {
          id: { type: 'integer' },
          name: { type: 'string' },
          description: { type: ['string', 'null'] },
          types: {
            type: 'array',
            items: { type: 'string' },
          },
        },
      },
      ErrorResponse: {
        type: 'object',
        required: ['error'],
        additionalProperties: false,
        properties: {
          error: {
            type: 'object',
            required: ['code', 'message'],
            additionalProperties: false,
            properties: {
              code: { type: 'string' },
              message: { type: 'string' },
            },
          },
        },
      },
    },
  },
} as const;
