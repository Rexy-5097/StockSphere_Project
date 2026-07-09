import { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { FulfillmentRepositoryAdapter } from '../../infrastructure/persistence/fulfillment.repository.adapter.js';
import { InventoryRepositoryAdapter } from '../../../inventory/infrastructure/persistence/inventory.repository.adapter.js';
import { DrizzleTransactionManager } from '../../../../core/database/drizzle-transaction.manager.js';
import { UUIDGenerator } from '../../../../core/application/uuid-generator.js';
import {
  EventEmitterEventPublisher,
  RequestContextCurrentUser,
} from '../../../../core/application/event-emitter.publisher.js';
import { requirePermission } from '../../../../core/http/auth.middleware.js';
import { WarehouseExecutionService } from '../../domain/services/warehouse-execution.service.js';

// Use Cases
import { CreatePickListUseCase } from '../../application/usecases/create-pick-list.usecase.js';
import { ReleasePickListUseCase } from '../../application/usecases/release-pick-list.usecase.js';
import { StartPickingUseCase } from '../../application/usecases/start-picking.usecase.js';
import { CompletePickingUseCase } from '../../application/usecases/complete-picking.usecase.js';
import { CancelPickingUseCase } from '../../application/usecases/cancel-picking.usecase.js';
import { CreateReservationUseCase } from '../../application/usecases/create-reservation.usecase.js';
import { ReleaseReservationUseCase } from '../../application/usecases/release-reservation.usecase.js';
import { PackShipmentUseCase } from '../../application/usecases/pack-shipment.usecase.js';
import { DispatchShipmentUseCase } from '../../application/usecases/dispatch-shipment.usecase.js';

import { ApiResponse } from '../../../../core/http/response.js';

export async function pickingRoutes(fastify: FastifyInstance) {
  const fulfillmentRepo = new FulfillmentRepositoryAdapter();
  const inventoryRepo = new InventoryRepositoryAdapter();
  const txManager = new DrizzleTransactionManager();
  const uuidGenerator = new UUIDGenerator();
  const eventPublisher = new EventEmitterEventPublisher();
  const currentUser = new RequestContextCurrentUser();

  const executionService = new WarehouseExecutionService(fulfillmentRepo, uuidGenerator);

  const createPickListUseCase = new CreatePickListUseCase(
    fulfillmentRepo,
    executionService,
    txManager,
    eventPublisher,
    currentUser
  );

  const releasePickListUseCase = new ReleasePickListUseCase(fulfillmentRepo);
  const startPickingUseCase = new StartPickingUseCase(fulfillmentRepo, eventPublisher, currentUser);
  const completePickingUseCase = new CompletePickingUseCase(
    fulfillmentRepo,
    txManager,
    eventPublisher
  );
  const cancelPickingUseCase = new CancelPickingUseCase(fulfillmentRepo, txManager, eventPublisher);

  const createReservationUseCase = new CreateReservationUseCase(
    fulfillmentRepo,
    txManager,
    uuidGenerator,
    eventPublisher,
    currentUser
  );

  const releaseReservationUseCase = new ReleaseReservationUseCase(
    fulfillmentRepo,
    txManager,
    eventPublisher
  );

  const packShipmentUseCase = new PackShipmentUseCase(
    fulfillmentRepo,
    txManager,
    uuidGenerator,
    eventPublisher
  );

  const dispatchShipmentUseCase = new DispatchShipmentUseCase(
    fulfillmentRepo,
    inventoryRepo,
    txManager,
    eventPublisher,
    uuidGenerator,
    currentUser
  );

  const getMeta = (request: FastifyRequest) => {
    const req = request as unknown as Record<string, string | undefined>;
    return {
      requestId: req.requestId || 'unknown',
      correlationId: req.correlationId || 'unknown',
      timestamp: new Date().toISOString(),
    };
  };

  // --- PICK LISTS ---

  const CreatePickListSchema = z.object({
    warehouseId: z.string().uuid(),
    strategy: z.enum(['FIFO', 'FEFO', 'QTY_HIGH', 'DIST_LOW']),
    lines: z
      .array(
        z.object({
          productId: z.string().uuid(),
          quantity: z.number().positive(),
        })
      )
      .min(1),
    currentCoordinates: z
      .object({
        x: z.number(),
        y: z.number(),
        z: z.number(),
      })
      .optional(),
  });

  fastify.post(
    '/picklists',
    { preHandler: requirePermission('fulfillment.write') },
    async (request, reply) => {
      const body = CreatePickListSchema.parse(request.body);
      const result = await createPickListUseCase.execute(body);
      if (!result.isSuccess()) {
        return reply
          .status(400)
          .send(
            ApiResponse.error(
              'CREATE_PICK_LIST_FAILED',
              result.getError().message,
              getMeta(request)
            )
          );
      }
      return reply.status(201).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  fastify.get(
    '/picklists',
    { preHandler: requirePermission('fulfillment.read') },
    async (request, reply) => {
      const query = request.query as { limit?: string; offset?: string };
      const result = await fulfillmentRepo.listPickLists({
        limit: query.limit ? Number(query.limit) : 20,
        offset: query.offset ? Number(query.offset) : 0,
      });
      return reply.status(200).send(ApiResponse.success(result, getMeta(request)));
    }
  );

  fastify.get(
    '/picklists/:id',
    { preHandler: requirePermission('fulfillment.read') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const pickList = await fulfillmentRepo.findPickListById(id);
      if (!pickList) {
        return reply
          .status(404)
          .send(
            ApiResponse.error(
              'PICK_LIST_NOT_FOUND',
              `Pick list with ID: ${id} not found.`,
              getMeta(request)
            )
          );
      }
      return reply.status(200).send(ApiResponse.success(pickList, getMeta(request)));
    }
  );

  fastify.post(
    '/picklists/:id/release',
    { preHandler: requirePermission('fulfillment.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const result = await releasePickListUseCase.execute(id);
      if (!result.isSuccess()) {
        return reply
          .status(400)
          .send(
            ApiResponse.error(
              'RELEASE_PICK_LIST_FAILED',
              result.getError().message,
              getMeta(request)
            )
          );
      }
      return reply.status(200).send(ApiResponse.success({ status: 'RELEASED' }, getMeta(request)));
    }
  );

  fastify.post(
    '/picklists/:id/start',
    { preHandler: requirePermission('fulfillment.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const result = await startPickingUseCase.execute(id);
      if (!result.isSuccess()) {
        return reply
          .status(400)
          .send(
            ApiResponse.error('START_PICKING_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply
        .status(200)
        .send(ApiResponse.success({ status: 'IN_PROGRESS' }, getMeta(request)));
    }
  );

  const CompletePickingSchema = z.object({
    picks: z
      .array(
        z.object({
          taskId: z.string().uuid(),
          quantityPicked: z.number().positive(),
        })
      )
      .min(1),
  });

  fastify.post(
    '/picklists/:id/complete',
    { preHandler: requirePermission('fulfillment.write') },
    async (request, reply) => {
      const { id: pickListId } = request.params as { id: string };
      const body = CompletePickingSchema.parse(request.body);
      const result = await completePickingUseCase.execute({ pickListId, ...body });
      if (!result.isSuccess()) {
        return reply
          .status(400)
          .send(
            ApiResponse.error(
              'COMPLETE_PICKING_FAILED',
              result.getError().message,
              getMeta(request)
            )
          );
      }
      return reply.status(200).send(ApiResponse.success({ status: 'COMPLETED' }, getMeta(request)));
    }
  );

  fastify.post(
    '/picklists/:id/cancel',
    { preHandler: requirePermission('fulfillment.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const result = await cancelPickingUseCase.execute(id);
      if (!result.isSuccess()) {
        return reply
          .status(400)
          .send(
            ApiResponse.error('CANCEL_PICKING_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(200).send(ApiResponse.success({ status: 'CANCELLED' }, getMeta(request)));
    }
  );

  fastify.get(
    '/picklists/:id/tasks',
    { preHandler: requirePermission('fulfillment.read') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const tasks = await fulfillmentRepo.findTasksByPickList(id);
      return reply.status(200).send(ApiResponse.success(tasks, getMeta(request)));
    }
  );

  // --- RESERVATIONS ---

  const CreateReservationSchema = z.object({
    productId: z.string().uuid(),
    quantity: z.number().positive(),
    warehouseId: z.string().uuid(),
    expiresInMinutes: z.number().optional(),
    orderId: z.string().optional(),
  });

  fastify.post(
    '/reservations',
    { preHandler: requirePermission('fulfillment.write') },
    async (request, reply) => {
      const body = CreateReservationSchema.parse(request.body);
      const result = await createReservationUseCase.execute(body);
      if (!result.isSuccess()) {
        return reply
          .status(400)
          .send(
            ApiResponse.error(
              'CREATE_RESERVATION_FAILED',
              result.getError().message,
              getMeta(request)
            )
          );
      }
      return reply.status(201).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  fastify.delete(
    '/reservations/:id',
    { preHandler: requirePermission('fulfillment.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const result = await releaseReservationUseCase.execute(id);
      if (!result.isSuccess()) {
        return reply
          .status(400)
          .send(
            ApiResponse.error(
              'RELEASE_RESERVATION_FAILED',
              result.getError().message,
              getMeta(request)
            )
          );
      }
      return reply.status(200).send(ApiResponse.success({ status: 'RELEASED' }, getMeta(request)));
    }
  );

  fastify.get(
    '/reservations',
    { preHandler: requirePermission('fulfillment.read') },
    async (request, reply) => {
      const query = request.query as { limit?: string; offset?: string };
      const result = await fulfillmentRepo.listReservations({
        limit: query.limit ? Number(query.limit) : 20,
        offset: query.offset ? Number(query.offset) : 0,
      });
      return reply.status(200).send(ApiResponse.success(result, getMeta(request)));
    }
  );

  // --- PACKING & DISPATCH ---

  const CartonItemSchema = z.object({
    productId: z.string().uuid(),
    quantity: z.number().positive(),
  });

  const CartonPackSchema = z.object({
    cartonNumber: z.string().min(1),
    barcode: z.string().min(1),
    labelUrl: z.string().optional(),
    sealNumber: z.string().optional(),
    length: z.number().positive(),
    width: z.number().positive(),
    height: z.number().positive(),
    weight: z.number().positive(),
    contents: z.array(CartonItemSchema).min(1),
  });

  const PackShipmentSchema = z.object({
    shipmentId: z.string().uuid(),
    cartons: z.array(CartonPackSchema).min(1),
  });

  fastify.post(
    '/packing',
    { preHandler: requirePermission('fulfillment.write') },
    async (request, reply) => {
      const body = PackShipmentSchema.parse(request.body);
      const result = await packShipmentUseCase.execute(body);
      if (!result.isSuccess()) {
        return reply
          .status(400)
          .send(
            ApiResponse.error('PACK_SHIPMENT_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  const DispatchShipmentSchema = z.object({
    shipmentId: z.string().uuid(),
    carrier: z.string().min(1),
    trackingNumber: z.string().min(1),
    vehicleNumber: z.string().optional(),
    driverName: z.string().optional(),
    dispatchGate: z.string().optional(),
  });

  fastify.post(
    '/dispatch',
    { preHandler: requirePermission('fulfillment.write') },
    async (request, reply) => {
      const body = DispatchShipmentSchema.parse(request.body);
      const result = await dispatchShipmentUseCase.execute(body);
      if (!result.isSuccess()) {
        return reply
          .status(400)
          .send(
            ApiResponse.error(
              'DISPATCH_SHIPMENT_FAILED',
              result.getError().message,
              getMeta(request)
            )
          );
      }
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );
}
