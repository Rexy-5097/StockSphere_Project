import { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { SalesRepositoryAdapter } from '../../infrastructure/persistence/sales.repository.adapter.js';
import { FulfillmentRepositoryAdapter } from '../../../fulfillment/infrastructure/persistence/fulfillment.repository.adapter.js';
import { InventoryRepositoryAdapter } from '../../../inventory/infrastructure/persistence/inventory.repository.adapter.js';
import { DrizzleTransactionManager } from '../../../../core/database/drizzle-transaction.manager.js';
import { UUIDGenerator } from '../../../../core/application/uuid-generator.js';
import {
  EventEmitterEventPublisher,
  RequestContextCurrentUser,
} from '../../../../core/application/event-emitter.publisher.js';
import { requirePermission } from '../../../../core/http/auth.middleware.js';
import { WarehouseExecutionService } from '../../../fulfillment/domain/services/warehouse-execution.service.js';
import { SalesOrchestrationService } from '../../domain/services/sales-orchestration.service.js';

// Use Cases
import { CreateCustomerUseCase } from '../../application/usecases/create-customer.usecase.js';
import { GetCustomerUseCase } from '../../application/usecases/get-customer.usecase.js';
import { UpdateCustomerUseCase } from '../../application/usecases/update-customer.usecase.js';
import { DeleteCustomerUseCase } from '../../application/usecases/delete-customer.usecase.js';
import { ListCustomersUseCase } from '../../application/usecases/list-customers.usecase.js';

import { CreateSalesOrderUseCase } from '../../application/usecases/create-sales-order.usecase.js';
import { GetSalesOrderUseCase } from '../../application/usecases/get-sales-order.usecase.js';
import { UpdateSalesOrderUseCase } from '../../application/usecases/update-sales-order.usecase.js';
import { DeleteSalesOrderUseCase } from '../../application/usecases/delete-sales-order.usecase.js';
import { ListSalesOrdersUseCase } from '../../application/usecases/list-sales-orders.usecase.js';

import { ConfirmSalesOrderUseCase } from '../../application/usecases/confirm-sales-order.usecase.js';
import { AllocateSalesOrderUseCase } from '../../application/usecases/allocate-sales-order.usecase.js';
import { PickSalesOrderUseCase } from '../../application/usecases/pick-sales-order.usecase.js';
import { PackSalesOrderUseCase } from '../../application/usecases/pack-sales-order.usecase.js';
import { ShipSalesOrderUseCase } from '../../application/usecases/ship-sales-order.usecase.js';
import { DeliverSalesOrderUseCase } from '../../application/usecases/deliver-sales-order.usecase.js';
import { CancelSalesOrderUseCase } from '../../application/usecases/cancel-sales-order.usecase.js';

import { StartPickingUseCase } from '../../../fulfillment/application/usecases/start-picking.usecase.js';
import { CompletePickingUseCase } from '../../../fulfillment/application/usecases/complete-picking.usecase.js';
import { PackShipmentUseCase } from '../../../fulfillment/application/usecases/pack-shipment.usecase.js';
import { DispatchShipmentUseCase } from '../../../fulfillment/application/usecases/dispatch-shipment.usecase.js';
import { CancelPickingUseCase } from '../../../fulfillment/application/usecases/cancel-picking.usecase.js';

import { ApiResponse } from '../../../../core/http/response.js';

export async function salesRoutes(fastify: FastifyInstance) {
  const repo = new SalesRepositoryAdapter();
  const fulfillmentRepo = new FulfillmentRepositoryAdapter();
  const inventoryRepo = new InventoryRepositoryAdapter();
  const txManager = new DrizzleTransactionManager();
  const uuidGenerator = new UUIDGenerator();
  const eventPublisher = new EventEmitterEventPublisher();
  const currentUser = new RequestContextCurrentUser();

  // WES integration dependencies
  const wesService = new WarehouseExecutionService(fulfillmentRepo, uuidGenerator);
  const startPickingUC = new StartPickingUseCase(fulfillmentRepo, eventPublisher, currentUser);
  const completePickingUC = new CompletePickingUseCase(fulfillmentRepo, txManager, eventPublisher);
  const packShipmentUC = new PackShipmentUseCase(
    fulfillmentRepo,
    txManager,
    uuidGenerator,
    eventPublisher
  );
  const dispatchShipmentUC = new DispatchShipmentUseCase(
    fulfillmentRepo,
    inventoryRepo,
    txManager,
    eventPublisher,
    uuidGenerator,
    currentUser
  );
  const cancelPickingUC = new CancelPickingUseCase(fulfillmentRepo, txManager, eventPublisher);

  // Sales Orchestration
  const orchestrationService = new SalesOrchestrationService(
    repo,
    fulfillmentRepo,
    wesService,
    txManager,
    uuidGenerator,
    eventPublisher
  );

  // Customer CRUD
  const createCustomerUC = new CreateCustomerUseCase(repo, uuidGenerator, eventPublisher);
  const getCustomerUC = new GetCustomerUseCase(repo);
  const updateCustomerUC = new UpdateCustomerUseCase(repo);
  const deleteCustomerUC = new DeleteCustomerUseCase(repo);
  const listCustomersUC = new ListCustomersUseCase(repo);

  // Order CRUD
  const createSalesOrderUC = new CreateSalesOrderUseCase(
    repo,
    uuidGenerator,
    eventPublisher,
    currentUser
  );
  const getSalesOrderUC = new GetSalesOrderUseCase(repo);
  const updateSalesOrderUC = new UpdateSalesOrderUseCase(repo);
  const deleteSalesOrderUC = new DeleteSalesOrderUseCase(repo);
  const listSalesOrdersUC = new ListSalesOrdersUseCase(repo);

  // Operations Use Cases
  const confirmSalesOrderUC = new ConfirmSalesOrderUseCase(orchestrationService, currentUser);
  const allocateSalesOrderUC = new AllocateSalesOrderUseCase(orchestrationService, currentUser);
  const pickSalesOrderUC = new PickSalesOrderUseCase(
    repo,
    startPickingUC,
    completePickingUC,
    txManager,
    eventPublisher,
    currentUser
  );
  const packSalesOrderUC = new PackSalesOrderUseCase(
    repo,
    packShipmentUC,
    txManager,
    uuidGenerator,
    eventPublisher,
    currentUser
  );
  const shipSalesOrderUC = new ShipSalesOrderUseCase(
    repo,
    dispatchShipmentUC,
    txManager,
    eventPublisher,
    currentUser
  );
  const deliverSalesOrderUC = new DeliverSalesOrderUseCase(
    repo,
    fulfillmentRepo,
    txManager,
    eventPublisher,
    currentUser
  );
  const cancelSalesOrderUC = new CancelSalesOrderUseCase(
    repo,
    cancelPickingUC,
    txManager,
    eventPublisher,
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

  // --- CUSTOMERS ---

  const CreateCustomerSchema = z.object({
    customerCode: z.string().min(1),
    legalName: z.string().min(1),
    displayName: z.string().min(1),
    email: z.string().email(),
    phone: z.string().optional(),
    billingAddress: z.any(),
    shippingAddresses: z.array(z.any()),
    taxNumber: z.string().optional(),
    creditLimit: z.number().nonnegative(),
    paymentTerms: z.string().optional(),
    contacts: z.array(z.any()),
  });

  fastify.post(
    '/customers',
    { preHandler: requirePermission('sales.write') },
    async (request, reply) => {
      const body = CreateCustomerSchema.parse(request.body);
      const result = await createCustomerUC.execute(body);
      if (!result.isSuccess()) {
        return reply
          .status(400)
          .send(
            ApiResponse.error('CREATE_CUSTOMER_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(201).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  fastify.get(
    '/customers',
    { preHandler: requirePermission('sales.read') },
    async (request, reply) => {
      const query = request.query as { limit?: string; offset?: string };
      const result = await listCustomersUC.execute({
        limit: query.limit ? Number(query.limit) : 20,
        offset: query.offset ? Number(query.offset) : 0,
      });
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  fastify.get(
    '/customers/:id',
    { preHandler: requirePermission('sales.read') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const result = await getCustomerUC.execute(id);
      if (!result.isSuccess()) {
        return reply
          .status(404)
          .send(
            ApiResponse.error('CUSTOMER_NOT_FOUND', result.getError().message, getMeta(request))
          );
      }
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  fastify.patch(
    '/customers/:id',
    { preHandler: requirePermission('sales.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const result = await updateCustomerUC.execute(id, request.body as Record<string, unknown>);
      if (!result.isSuccess()) {
        return reply
          .status(400)
          .send(
            ApiResponse.error('UPDATE_CUSTOMER_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  fastify.delete(
    '/customers/:id',
    { preHandler: requirePermission('sales.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const result = await deleteCustomerUC.execute(id);
      if (!result.isSuccess()) {
        return reply
          .status(400)
          .send(
            ApiResponse.error('DELETE_CUSTOMER_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(200).send(ApiResponse.success({ deleted: true }, getMeta(request)));
    }
  );

  // --- SALES ORDERS ---

  const CreateSalesOrderSchema = z.object({
    customerId: z.string().uuid(),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
    requestedShipDate: z.string().optional(),
    promisedShipDate: z.string().optional(),
    shippingMethod: z.string().optional(),
    paymentMethod: z.string().optional(),
    notes: z.string().optional(),
    lines: z
      .array(
        z.object({
          productId: z.string().uuid(),
          orderedQuantity: z.number().positive(),
          unitPrice: z.number().positive(),
          discount: z.number().min(0).max(1).optional(),
          tax: z.number().min(0).max(1).optional(),
        })
      )
      .min(1),
  });

  fastify.post(
    '/orders',
    { preHandler: requirePermission('sales.write') },
    async (request, reply) => {
      const body = CreateSalesOrderSchema.parse(request.body);
      const result = await createSalesOrderUC.execute(body);
      if (!result.isSuccess()) {
        return reply
          .status(400)
          .send(
            ApiResponse.error('CREATE_ORDER_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(201).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  fastify.get(
    '/orders',
    { preHandler: requirePermission('sales.read') },
    async (request, reply) => {
      const query = request.query as { limit?: string; offset?: string };
      const result = await listSalesOrdersUC.execute({
        limit: query.limit ? Number(query.limit) : 20,
        offset: query.offset ? Number(query.offset) : 0,
      });
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  fastify.get(
    '/orders/:id',
    { preHandler: requirePermission('sales.read') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const result = await getSalesOrderUC.execute(id);
      if (!result.isSuccess()) {
        return reply
          .status(404)
          .send(ApiResponse.error('ORDER_NOT_FOUND', result.getError().message, getMeta(request)));
      }
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  fastify.patch(
    '/orders/:id',
    { preHandler: requirePermission('sales.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const result = await updateSalesOrderUC.execute(id, request.body as Record<string, unknown>);
      if (!result.isSuccess()) {
        return reply
          .status(400)
          .send(
            ApiResponse.error('UPDATE_ORDER_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  fastify.delete(
    '/orders/:id',
    { preHandler: requirePermission('sales.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const result = await deleteSalesOrderUC.execute(id);
      if (!result.isSuccess()) {
        return reply
          .status(400)
          .send(
            ApiResponse.error('DELETE_ORDER_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(200).send(ApiResponse.success({ deleted: true }, getMeta(request)));
    }
  );

  // --- OPERATIONS ---

  fastify.post(
    '/orders/:id/confirm',
    { preHandler: requirePermission('sales.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const result = await confirmSalesOrderUC.execute(id);
      if (!result.isSuccess()) {
        return reply
          .status(400)
          .send(
            ApiResponse.error('CONFIRM_ORDER_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(200).send(ApiResponse.success({ status: 'CONFIRMED' }, getMeta(request)));
    }
  );

  const AllocateOrderSchema = z.object({
    warehouseId: z.string().uuid(),
  });

  fastify.post(
    '/orders/:id/allocate',
    { preHandler: requirePermission('sales.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { warehouseId } = AllocateOrderSchema.parse(request.body);
      const result = await allocateSalesOrderUC.execute({ salesOrderId: id, warehouseId });
      if (!result.isSuccess()) {
        return reply
          .status(400)
          .send(
            ApiResponse.error('ALLOCATE_ORDER_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(200).send(ApiResponse.success({ status: 'ALLOCATED' }, getMeta(request)));
    }
  );

  const PickOrderSchema = z.object({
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
    '/orders/:id/pick',
    { preHandler: requirePermission('sales.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { picks } = PickOrderSchema.parse(request.body);
      const result = await pickSalesOrderUC.execute({ salesOrderId: id, picks });
      if (!result.isSuccess()) {
        return reply
          .status(400)
          .send(
            ApiResponse.error('PICK_ORDER_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(200).send(ApiResponse.success({ status: 'PICKED' }, getMeta(request)));
    }
  );

  const CartonPackSchema = z.object({
    cartonNumber: z.string().min(1),
    barcode: z.string().min(1),
    labelUrl: z.string().optional(),
    sealNumber: z.string().optional(),
    length: z.number().positive(),
    width: z.number().positive(),
    height: z.number().positive(),
    weight: z.number().positive(),
    contents: z
      .array(
        z.object({
          productId: z.string().uuid(),
          quantity: z.number().positive(),
        })
      )
      .min(1),
  });

  const PackOrderSchema = z.object({
    cartons: z.array(CartonPackSchema).min(1),
  });

  fastify.post(
    '/orders/:id/pack',
    { preHandler: requirePermission('sales.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { cartons } = PackOrderSchema.parse(request.body);
      const result = await packSalesOrderUC.execute({ salesOrderId: id, cartons });
      if (!result.isSuccess()) {
        return reply
          .status(400)
          .send(
            ApiResponse.error('PACK_ORDER_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(200).send(ApiResponse.success({ status: 'PACKED' }, getMeta(request)));
    }
  );

  const ShipOrderSchema = z.object({
    carrier: z.string().min(1),
    trackingNumber: z.string().min(1),
    vehicleNumber: z.string().optional(),
    driverName: z.string().optional(),
    dispatchGate: z.string().optional(),
  });

  fastify.post(
    '/orders/:id/ship',
    { preHandler: requirePermission('sales.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = ShipOrderSchema.parse(request.body);
      const result = await shipSalesOrderUC.execute({ salesOrderId: id, ...body });
      if (!result.isSuccess()) {
        return reply
          .status(400)
          .send(
            ApiResponse.error('SHIP_ORDER_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(200).send(ApiResponse.success({ status: 'SHIPPED' }, getMeta(request)));
    }
  );

  const DeliverOrderSchema = z.object({
    receiverName: z.string().min(1),
    receiverSignature: z.string().min(1),
    proofOfDelivery: z.string().optional(),
  });

  fastify.post(
    '/orders/:id/deliver',
    { preHandler: requirePermission('sales.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = DeliverOrderSchema.parse(request.body);
      const result = await deliverSalesOrderUC.execute({ salesOrderId: id, ...body });
      if (!result.isSuccess()) {
        return reply
          .status(400)
          .send(
            ApiResponse.error('DELIVER_ORDER_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(200).send(ApiResponse.success({ status: 'DELIVERED' }, getMeta(request)));
    }
  );

  fastify.post(
    '/orders/:id/cancel',
    { preHandler: requirePermission('sales.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const result = await cancelSalesOrderUC.execute(id);
      if (!result.isSuccess()) {
        return reply
          .status(400)
          .send(
            ApiResponse.error('CANCEL_ORDER_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(200).send(ApiResponse.success({ status: 'CANCELLED' }, getMeta(request)));
    }
  );

  fastify.get(
    '/orders/:id/history',
    { preHandler: requirePermission('sales.read') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const history = await repo.getHistory(id);
      return reply.status(200).send(ApiResponse.success(history, getMeta(request)));
    }
  );
}
