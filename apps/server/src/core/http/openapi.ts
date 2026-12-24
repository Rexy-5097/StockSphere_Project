import { FastifyInstance, FastifyPluginAsync } from 'fastify';

/**
 * TECHNICAL LIMITATION DOCUMENTATION:
 * Automatic OpenAPI generation (via tools like @fastify/swagger) is not feasible with the
 * current codebase architecture. This is because request payload and query validation is
 * performed procedurally inside route handler closures using Zod's .parse()/.safeParse() methods
 * (e.g., `z.object(...).parse(request.body)`), rather than declaratively using Fastify's native
 * route-level JSON schema validation (`fastify.post('/route', { schema: ... }, handler)`).
 *
 * Consequently, Fastify is unable to introspect route schemas at bootstrap time. To avoid
 * extensive code churn and architectural shifts, we maintain and extend this static OpenAPI 3.0.3
 * schema to document key protected routes and security requirements.
 */
const openApiSchema = {
  openapi: '3.0.3',
  info: {
    title: 'StockSphere Enterprise WMS API',
    description: 'Enterprise Warehouse Management System API Documentation powered by Scalar.',
    version: '1.0.0',
  },
  servers: [
    {
      url: '/api/v1',
      description: 'Local development server',
    },
  ],
  security: [
    {
      BearerAuth: [],
    },
  ],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description:
          'Provide your JWT bearer token in the Authorization header to authenticate requests.',
      },
    },
  },
  paths: {
    '/warehouses': {
      post: {
        summary: 'Create a warehouse',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: { type: 'string' },
                  address: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Created' },
          401: { description: 'Unauthorized - Missing or invalid Bearer token' },
          403: { description: 'Forbidden - Insufficient permissions (requires warehouse.write)' },
        },
      },
      get: {
        summary: 'List all warehouses',
        security: [{ BearerAuth: [] }],
        responses: {
          200: { description: 'Success' },
          401: { description: 'Unauthorized - Missing or invalid Bearer token' },
          403: { description: 'Forbidden - Insufficient permissions (requires warehouse.read)' },
        },
      },
    },
    '/locations': {
      post: {
        summary: 'Create a location bin',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['zoneId', 'code', 'maxVolume', 'maxWeight'],
                properties: {
                  zoneId: { type: 'string', format: 'uuid' },
                  code: { type: 'string' },
                  maxVolume: { type: 'number' },
                  maxWeight: { type: 'number' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Created' },
          401: { description: 'Unauthorized - Missing or invalid Bearer token' },
          403: { description: 'Forbidden - Insufficient permissions (requires warehouse.write)' },
        },
      },
      get: {
        summary: 'List all locations',
        security: [{ BearerAuth: [] }],
        responses: {
          200: { description: 'Success' },
          401: { description: 'Unauthorized' },
          403: { description: 'Forbidden - Insufficient permissions (requires warehouse.read)' },
        },
      },
    },
    '/auth/login': {
      post: {
        summary: 'Authenticate user & generate JWT tokens',
        security: [], // Public endpoint
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Authentication successful',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    accessToken: { type: 'string' },
                    refreshToken: { type: 'string' },
                  },
                },
              },
            },
          },
          401: { description: 'Invalid email or password' },
        },
      },
    },
  },
};

export const openApiPlugin: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  fastify.get('/docs/openapi.json', async () => {
    return openApiSchema;
  });

  fastify.get('/docs', async (request, reply) => {
    reply.type('text/html').send(`
      <!doctype html>
      <html>
        <head>
          <title>StockSphere API Documentation</title>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <style>
            body {
              margin: 0;
            }
          </style>
        </head>
        <body>
          <script
            id="api-reference"
            data-url="/docs/openapi.json"></script>
          <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
        </body>
      </html>
    `);
  });
};
