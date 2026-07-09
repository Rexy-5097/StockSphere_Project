import { FastifyInstance, FastifyPluginAsync, FastifyReply } from 'fastify';
import { z } from 'zod';
import { Result } from '../../../../core/application/result.js';
import { WarehouseRepositoryAdapter } from '../../infrastructure/persistence/warehouse.repository.adapter.js';
import { UUIDGenerator } from '../../../../core/application/uuid-generator.js';
import { requirePermission } from '../../../../core/http/auth.middleware.js';

// Import Use Cases
import { CreateWarehouseUseCase } from '../../application/usecases/create-warehouse.usecase.js';
import { ListWarehousesUseCase } from '../../application/usecases/list-warehouses.usecase.js';
import { GetWarehouseUseCase } from '../../application/usecases/get-warehouse.usecase.js';
import { UpdateWarehouseUseCase } from '../../application/usecases/update-warehouse.usecase.js';
import { DeleteWarehouseUseCase } from '../../application/usecases/delete-warehouse.usecase.js';
import { CreateZoneUseCase } from '../../application/usecases/create-zone.usecase.js';
import { CreateLocationUseCase } from '../../application/usecases/create-location.usecase.js';
import { ListLocationsUseCase } from '../../application/usecases/list-locations.usecase.js';

// Validation Schemas
const CreateWarehouseSchema = z.object({
  name: z.string().min(1, 'Warehouse name is required'),
  address: z.string().optional(),
});

const UpdateWarehouseSchema = z.object({
  name: z.string().min(1).optional(),
  address: z.string().optional(),
});

const CreateZoneSchema = z.object({
  name: z.string().min(1, 'Zone name is required'),
  temperatureZone: z.enum(['AMBIENT', 'CHILLED', 'FROZEN']),
});

const CreateLocationSchema = z.object({
  zoneId: z.string().uuid('Invalid zone ID format'),
  code: z.string().min(1, 'Location code is required'),
  maxVolume: z.number().positive('Max volume must be greater than zero'),
  maxWeight: z.number().positive('Max weight must be greater than zero'),
});

// Result mapping helper
function sendResponse<T>(result: Result<T>, reply: FastifyReply, successCode = 200) {
  if (result.isSuccess()) {
    return reply.status(successCode).send(result.getValue());
  }

  const err = result.getError();
  const message = err instanceof Error ? err.message : String(err);

  switch (result.getType()) {
    case 'NOT_FOUND':
      return reply.status(404).send({ statusCode: 404, error: 'Not Found', message });
    case 'CONFLICT':
      return reply.status(409).send({ statusCode: 409, error: 'Conflict', message });
    case 'VALIDATION':
      return reply.status(400).send({ statusCode: 400, error: 'Bad Request', message });
    case 'UNAUTHORIZED':
      return reply.status(401).send({ statusCode: 401, error: 'Unauthorized', message });
    default:
      return reply.status(500).send({ statusCode: 500, error: 'Internal Server Error', message });
  }
}

export const warehouseRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const repo = new WarehouseRepositoryAdapter();
  const uuidGen = new UUIDGenerator();

  // Instantiate Use Cases
  const createWhUseCase = new CreateWarehouseUseCase(repo, uuidGen);
  const listWhUseCase = new ListWarehousesUseCase(repo);
  const getWhUseCase = new GetWarehouseUseCase(repo);
  const updateWhUseCase = new UpdateWarehouseUseCase(repo);
  const deleteWhUseCase = new DeleteWarehouseUseCase(repo);
  const createZoneUseCase = new CreateZoneUseCase(repo, uuidGen);
  const createLocUseCase = new CreateLocationUseCase(repo, uuidGen);
  const listLocUseCase = new ListLocationsUseCase(repo);

  // POST /warehouses
  fastify.post(
    '/warehouses',
    { preHandler: requirePermission('warehouse.write') },
    async (request, reply) => {
      const parse = CreateWarehouseSchema.safeParse(request.body);
      if (!parse.success) {
        return reply
          .status(400)
          .send({ statusCode: 400, error: 'Bad Request', message: parse.error.errors[0].message });
      }
      const result = await createWhUseCase.execute(parse.data);
      return sendResponse(result, reply, 201);
    }
  );

  // GET /warehouses
  fastify.get(
    '/warehouses',
    { preHandler: requirePermission('warehouse.read') },
    async (request, reply) => {
      const result = await listWhUseCase.execute();
      return sendResponse(result, reply);
    }
  );

  // GET /warehouses/:id
  fastify.get(
    '/warehouses/:id',
    { preHandler: requirePermission('warehouse.read') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const result = await getWhUseCase.execute(id);
      return sendResponse(result, reply);
    }
  );

  // PATCH /warehouses/:id
  fastify.patch(
    '/warehouses/:id',
    { preHandler: requirePermission('warehouse.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const parse = UpdateWarehouseSchema.safeParse(request.body);
      if (!parse.success) {
        return reply
          .status(400)
          .send({ statusCode: 400, error: 'Bad Request', message: parse.error.errors[0].message });
      }
      const result = await updateWhUseCase.execute({ id, ...parse.data });
      return sendResponse(result, reply);
    }
  );

  // DELETE /warehouses/:id
  fastify.delete(
    '/warehouses/:id',
    { preHandler: requirePermission('warehouse.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const result = await deleteWhUseCase.execute(id);
      if (result.isSuccess()) {
        return reply.status(204).send();
      }
      return sendResponse(result, reply);
    }
  );

  // POST /warehouses/:id/zones
  fastify.post(
    '/warehouses/:id/zones',
    { preHandler: requirePermission('warehouse.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const parse = CreateZoneSchema.safeParse(request.body);
      if (!parse.success) {
        return reply
          .status(400)
          .send({ statusCode: 400, error: 'Bad Request', message: parse.error.errors[0].message });
      }
      const result = await createZoneUseCase.execute({ warehouseId: id, ...parse.data });
      return sendResponse(result, reply, 201);
    }
  );

  // POST /locations
  fastify.post(
    '/locations',
    { preHandler: requirePermission('warehouse.write') },
    async (request, reply) => {
      const parse = CreateLocationSchema.safeParse(request.body);
      if (!parse.success) {
        return reply
          .status(400)
          .send({ statusCode: 400, error: 'Bad Request', message: parse.error.errors[0].message });
      }
      const result = await createLocUseCase.execute(parse.data);
      return sendResponse(result, reply, 201);
    }
  );

  // GET /locations
  fastify.get(
    '/locations',
    { preHandler: requirePermission('warehouse.read') },
    async (request, reply) => {
      const result = await listLocUseCase.execute();
      return sendResponse(result, reply);
    }
  );
};
