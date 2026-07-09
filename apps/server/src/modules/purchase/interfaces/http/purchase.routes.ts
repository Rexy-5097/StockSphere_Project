import { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { PurchaseRepositoryAdapter } from '../../infrastructure/persistence/purchase.repository.adapter.js';
import { ProductRepositoryAdapter } from '../../../product/infrastructure/persistence/product.repository.adapter.js';
import { InventoryRepositoryAdapter } from '../../../inventory/infrastructure/persistence/inventory.repository.adapter.js';
import { WarehouseRepositoryAdapter } from '../../../warehouse/infrastructure/persistence/warehouse.repository.adapter.js';
import { DrizzleTransactionManager } from '../../../../core/database/drizzle-transaction.manager.js';
import { UUIDGenerator } from '../../../../core/application/uuid-generator.js';
import {
  EventEmitterEventPublisher,
  RequestContextCurrentUser,
} from '../../../../core/application/event-emitter.publisher.js';
import { requirePermission } from '../../../../core/http/auth.middleware.js';
import { GoodsReceiptMatchingDomainService } from '../../domain/services/goods-receipt-matching.domain-service.js';

// Use Cases
import { CreateSupplierUseCase } from '../../application/usecases/create-supplier.usecase.js';
import { GetSupplierUseCase } from '../../application/usecases/get-supplier.usecase.js';
import { UpdateSupplierUseCase } from '../../application/usecases/update-supplier.usecase.js';
import { DeleteSupplierUseCase } from '../../application/usecases/delete-supplier.usecase.js';
import { ListSuppliersUseCase } from '../../application/usecases/list-suppliers.usecase.js';

import { CreatePurchaseOrderUseCase } from '../../application/usecases/create-purchase-order.usecase.js';
import { GetPurchaseOrderUseCase } from '../../application/usecases/get-purchase-order.usecase.js';
import { UpdatePurchaseOrderUseCase } from '../../application/usecases/update-purchase-order.usecase.js';
import { DeletePurchaseOrderUseCase } from '../../application/usecases/delete-purchase-order.usecase.js';
import { ListPurchaseOrdersUseCase } from '../../application/usecases/list-purchase-orders.usecase.js';

import { SubmitPurchaseOrderUseCase } from '../../application/usecases/submit-purchase-order.usecase.js';
import { ApprovePurchaseOrderUseCase } from '../../application/usecases/approve-purchase-order.usecase.js';
import { RejectPurchaseOrderUseCase } from '../../application/usecases/reject-purchase-order.usecase.js';
import { CancelPurchaseOrderUseCase } from '../../application/usecases/cancel-purchase-order.usecase.js';
import { ReopenPurchaseOrderUseCase } from '../../application/usecases/reopen-purchase-order.usecase.js';
import { ReceiveGoodsUseCase } from '../../application/usecases/receive-goods.usecase.js';

import { ApiResponse } from '../../../../core/http/response.js';

export async function purchaseRoutes(fastify: FastifyInstance) {
  const purchaseRepo = new PurchaseRepositoryAdapter();
  const productRepo = new ProductRepositoryAdapter();
  const inventoryRepo = new InventoryRepositoryAdapter();
  const warehouseRepo = new WarehouseRepositoryAdapter();
  const txManager = new DrizzleTransactionManager();
  const uuidGenerator = new UUIDGenerator();
  const eventPublisher = new EventEmitterEventPublisher();
  const currentUser = new RequestContextCurrentUser();
  const matchingService = new GoodsReceiptMatchingDomainService();

  // Instantiate Use Cases
  const createSupplierUseCase = new CreateSupplierUseCase(purchaseRepo, uuidGenerator);
  const getSupplierUseCase = new GetSupplierUseCase(purchaseRepo);
  const updateSupplierUseCase = new UpdateSupplierUseCase(purchaseRepo);
  const deleteSupplierUseCase = new DeleteSupplierUseCase(purchaseRepo);
  const listSuppliersUseCase = new ListSuppliersUseCase(purchaseRepo);

  const createPoUseCase = new CreatePurchaseOrderUseCase(purchaseRepo, productRepo, uuidGenerator);
  const getPoUseCase = new GetPurchaseOrderUseCase(purchaseRepo);
  const updatePoUseCase = new UpdatePurchaseOrderUseCase(purchaseRepo, productRepo, uuidGenerator);
  const deletePoUseCase = new DeletePurchaseOrderUseCase(purchaseRepo);
  const listPosUseCase = new ListPurchaseOrdersUseCase(purchaseRepo);

  const submitPoUseCase = new SubmitPurchaseOrderUseCase(purchaseRepo);
  const approvePoUseCase = new ApprovePurchaseOrderUseCase(purchaseRepo);
  const rejectPoUseCase = new RejectPurchaseOrderUseCase(purchaseRepo);
  const cancelPoUseCase = new CancelPurchaseOrderUseCase(purchaseRepo);
  const reopenPoUseCase = new ReopenPurchaseOrderUseCase(purchaseRepo);

  const receiveGoodsUseCase = new ReceiveGoodsUseCase(
    purchaseRepo,
    inventoryRepo,
    warehouseRepo,
    matchingService,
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

  // --- SUPPLIERS ---

  const SupplierContactSchema = z.object({
    name: z.string().min(1),
    email: z.string().email(),
    phone: z.string().optional(),
    role: z.string().optional(),
  });

  const SupplierAddressSchema = z.object({
    type: z.string(),
    street: z.string(),
    city: z.string(),
    state: z.string().optional(),
    zip: z.string().optional(),
    country: z.string(),
  });

  const CreateSupplierSchema = z.object({
    supplierCode: z.string().min(4),
    legalName: z.string().min(1),
    displayName: z.string().optional(),
    taxNumber: z.string().optional(),
    email: z.string().email().optional(),
    phone: z.string().optional(),
    website: z.string().optional(),
    currency: z.string().optional(),
    paymentTerms: z.string().optional(),
    leadTimeDays: z.number().int().positive().optional(),
    rating: z.number().min(0).max(5).optional(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
    contacts: z.array(SupplierContactSchema).optional(),
    addresses: z.array(SupplierAddressSchema).optional(),
  });

  fastify.post(
    '/suppliers',
    { preHandler: requirePermission('purchase.write') },
    async (request, reply) => {
      const body = CreateSupplierSchema.parse(request.body);
      const result = await createSupplierUseCase.execute(body);
      if (!result.isSuccess()) {
        const status = result.getType() === 'CONFLICT' ? 409 : 400;
        return reply
          .status(status)
          .send(
            ApiResponse.error('CREATE_SUPPLIER_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(201).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  fastify.get(
    '/suppliers/:id',
    { preHandler: requirePermission('purchase.read') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const result = await getSupplierUseCase.execute(id);
      if (!result.isSuccess()) {
        return reply
          .status(404)
          .send(
            ApiResponse.error('SUPPLIER_NOT_FOUND', result.getError().message, getMeta(request))
          );
      }
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  const UpdateSupplierSchema = z.object({
    legalName: z.string().min(1).optional(),
    displayName: z.string().optional(),
    taxNumber: z.string().optional(),
    email: z.string().email().optional(),
    phone: z.string().optional(),
    website: z.string().optional(),
    currency: z.string().optional(),
    paymentTerms: z.string().optional(),
    leadTimeDays: z.number().int().positive().optional(),
    rating: z.number().min(0).max(5).optional(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
    contacts: z.array(SupplierContactSchema).optional(),
    addresses: z.array(SupplierAddressSchema).optional(),
  });

  fastify.patch(
    '/suppliers/:id',
    { preHandler: requirePermission('purchase.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = UpdateSupplierSchema.parse(request.body);
      const result = await updateSupplierUseCase.execute({ id, ...body });
      if (!result.isSuccess()) {
        return reply
          .status(result.getType() === 'NOT_FOUND' ? 404 : 400)
          .send(
            ApiResponse.error('UPDATE_SUPPLIER_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  fastify.delete(
    '/suppliers/:id',
    { preHandler: requirePermission('purchase.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const result = await deleteSupplierUseCase.execute(id);
      if (!result.isSuccess()) {
        return reply
          .status(404)
          .send(
            ApiResponse.error('DELETE_SUPPLIER_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(204).send();
    }
  );

  fastify.get(
    '/suppliers',
    { preHandler: requirePermission('purchase.read') },
    async (request, reply) => {
      const query = request.query as {
        search?: string;
        status?: string;
        page?: string;
        limit?: string;
      };
      const result = await listSuppliersUseCase.execute({
        search: query.search,
        status: query.status,
        page: query.page ? Number(query.page) : undefined,
        limit: query.limit ? Number(query.limit) : undefined,
      });
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  // --- PURCHASE ORDERS ---

  const POLineSchema = z.object({
    productId: z.string().uuid(),
    quantityOrdered: z.number().positive(),
    unitCost: z.number().nonnegative(),
    taxRate: z.number().min(0).max(2).optional(),
    discount: z.number().nonnegative().optional(),
    uom: z.string().default('PCS'),
    currency: z.string().optional(),
    supplierSku: z.string().optional(),
    manufacturerSku: z.string().optional(),
    expectedDelivery: z.string().optional(),
    remarks: z.string().optional(),
  });

  const CreatePOSchema = z.object({
    supplierId: z.string().uuid(),
    poNumber: z.string().min(1),
    lines: z.array(POLineSchema).min(1),
  });

  fastify.post(
    '/purchase-orders',
    { preHandler: requirePermission('purchase.write') },
    async (request, reply) => {
      const body = CreatePOSchema.parse(request.body);
      const result = await createPoUseCase.execute(body);
      if (!result.isSuccess()) {
        const status = result.getType() === 'CONFLICT' ? 409 : 400;
        return reply
          .status(status)
          .send(ApiResponse.error('CREATE_PO_FAILED', result.getError().message, getMeta(request)));
      }
      return reply.status(201).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  fastify.get(
    '/purchase-orders/:id',
    { preHandler: requirePermission('purchase.read') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const result = await getPoUseCase.execute(id);
      if (!result.isSuccess()) {
        return reply
          .status(404)
          .send(ApiResponse.error('PO_NOT_FOUND', result.getError().message, getMeta(request)));
      }
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  const UpdatePOSchema = z.object({
    lines: z.array(POLineSchema).min(1),
  });

  fastify.patch(
    '/purchase-orders/:id',
    { preHandler: requirePermission('purchase.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = UpdatePOSchema.parse(request.body);
      const result = await updatePoUseCase.execute({ id, ...body });
      if (!result.isSuccess()) {
        return reply
          .status(result.getType() === 'NOT_FOUND' ? 404 : 400)
          .send(ApiResponse.error('UPDATE_PO_FAILED', result.getError().message, getMeta(request)));
      }
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  fastify.delete(
    '/purchase-orders/:id',
    { preHandler: requirePermission('purchase.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const result = await deletePoUseCase.execute(id);
      if (!result.isSuccess()) {
        return reply
          .status(result.getType() === 'NOT_FOUND' ? 404 : 400)
          .send(ApiResponse.error('DELETE_PO_FAILED', result.getError().message, getMeta(request)));
      }
      return reply.status(204).send();
    }
  );

  fastify.get(
    '/purchase-orders',
    { preHandler: requirePermission('purchase.read') },
    async (request, reply) => {
      const query = request.query as {
        search?: string;
        status?: string;
        page?: string;
        limit?: string;
      };
      const result = await listPosUseCase.execute({
        search: query.search,
        status: query.status,
        page: query.page ? Number(query.page) : undefined,
        limit: query.limit ? Number(query.limit) : undefined,
      });
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  // --- PO OPERATIONS ---

  const POActionRemarksSchema = z.object({
    remarks: z.string().optional(),
  });

  fastify.post(
    '/purchase-orders/:id/submit',
    { preHandler: requirePermission('purchase.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = POActionRemarksSchema.parse(request.body || {});
      const result = await submitPoUseCase.execute(id, body.remarks);
      if (!result.isSuccess()) {
        return reply
          .status(result.getType() === 'NOT_FOUND' ? 404 : 400)
          .send(ApiResponse.error('SUBMIT_PO_FAILED', result.getError().message, getMeta(request)));
      }
      return reply.status(200).send(ApiResponse.success({ status: 'SUBMITTED' }, getMeta(request)));
    }
  );

  fastify.post(
    '/purchase-orders/:id/approve',
    { preHandler: requirePermission('purchase.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = POActionRemarksSchema.parse(request.body || {});
      const result = await approvePoUseCase.execute(id, body.remarks);
      if (!result.isSuccess()) {
        return reply
          .status(result.getType() === 'NOT_FOUND' ? 404 : 400)
          .send(
            ApiResponse.error('APPROVE_PO_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(200).send(ApiResponse.success({ status: 'APPROVED' }, getMeta(request)));
    }
  );

  fastify.post(
    '/purchase-orders/:id/reject',
    { preHandler: requirePermission('purchase.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = POActionRemarksSchema.parse(request.body || {});
      const result = await rejectPoUseCase.execute(id, body.remarks);
      if (!result.isSuccess()) {
        return reply
          .status(result.getType() === 'NOT_FOUND' ? 404 : 400)
          .send(ApiResponse.error('REJECT_PO_FAILED', result.getError().message, getMeta(request)));
      }
      return reply.status(200).send(ApiResponse.success({ status: 'REJECTED' }, getMeta(request)));
    }
  );

  fastify.post(
    '/purchase-orders/:id/cancel',
    { preHandler: requirePermission('purchase.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = POActionRemarksSchema.parse(request.body || {});
      const result = await cancelPoUseCase.execute(id, body.remarks);
      if (!result.isSuccess()) {
        return reply
          .status(result.getType() === 'NOT_FOUND' ? 404 : 400)
          .send(ApiResponse.error('CANCEL_PO_FAILED', result.getError().message, getMeta(request)));
      }
      return reply.status(200).send(ApiResponse.success({ status: 'CANCELLED' }, getMeta(request)));
    }
  );

  fastify.post(
    '/purchase-orders/:id/reopen',
    { preHandler: requirePermission('purchase.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = POActionRemarksSchema.parse(request.body || {});
      const result = await reopenPoUseCase.execute(id, body.remarks);
      if (!result.isSuccess()) {
        return reply
          .status(result.getType() === 'NOT_FOUND' ? 404 : 400)
          .send(ApiResponse.error('REOPEN_PO_FAILED', result.getError().message, getMeta(request)));
      }
      return reply.status(200).send(ApiResponse.success({ status: 'APPROVED' }, getMeta(request)));
    }
  );

  fastify.get(
    '/purchase-orders/:id/history',
    { preHandler: requirePermission('purchase.read') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const logs = await purchaseRepo.getHistory(id);
      return reply.status(200).send(ApiResponse.success(logs, getMeta(request)));
    }
  );

  // --- GOODS RECEIPT ---

  const ReceiveGoodsLineSchema = z.object({
    purchaseOrderLineId: z.string().uuid(),
    quantityReceived: z.number().positive(),
    locationId: z.string().uuid(),
    lotNumber: z.string().optional(),
    serialNumber: z.string().optional(),
    receivedCondition: z.enum(['GOOD', 'DAMAGED', 'QUARANTINE', 'RETURNED']).default('GOOD'),
  });

  const ReceiveGoodsSchema = z.object({
    warehouseId: z.string().uuid(),
    receiptNumber: z.string().min(1),
    lines: z.array(ReceiveGoodsLineSchema).min(1),
  });

  fastify.post(
    '/purchase-orders/:id/receive',
    { preHandler: requirePermission('purchase.write') },
    async (request, reply) => {
      const { id: purchaseOrderId } = request.params as { id: string };
      const body = ReceiveGoodsSchema.parse(request.body);

      const result = await receiveGoodsUseCase.execute({
        purchaseOrderId,
        warehouseId: body.warehouseId,
        receiptNumber: body.receiptNumber,
        lines: body.lines,
      });

      if (!result.isSuccess()) {
        const code =
          result.getType() === 'VALIDATION' ? 422 : result.getType() === 'NOT_FOUND' ? 404 : 400;
        return reply
          .status(code)
          .send(
            ApiResponse.error('RECEIVE_GOODS_FAILED', result.getError().message, getMeta(request))
          );
      }

      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );
}
