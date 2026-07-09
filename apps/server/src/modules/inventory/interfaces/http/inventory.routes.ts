import { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { InventoryRepositoryAdapter } from '../../infrastructure/persistence/inventory.repository.adapter.js';
import { WarehouseRepositoryAdapter } from '../../../warehouse/infrastructure/persistence/warehouse.repository.adapter.js';
import { ProductRepositoryAdapter } from '../../../product/infrastructure/persistence/product.repository.adapter.js';
import { DrizzleTransactionManager } from '../../../../core/database/drizzle-transaction.manager.js';

import { StockInUseCase } from '../../application/usecases/stock-in.usecase.js';
import { StockOutUseCase } from '../../application/usecases/stock-out.usecase.js';
import { AdjustInventoryUseCase } from '../../application/usecases/adjust-inventory.usecase.js';
import { CycleCountUseCase } from '../../application/usecases/cycle-count.usecase.js';
import { TransferInventoryUseCase } from '../../application/usecases/transfer-inventory.usecase.js';
import { GetInventoryDashboardUseCase } from '../../application/usecases/get-inventory-dashboard.usecase.js';
import { StockMovementDomainService } from '../../domain/services/stock-movement.domain-service.js';
import { UUIDGenerator } from '../../../../core/application/uuid-generator.js';
import {
  EventEmitterEventPublisher,
  RequestContextCurrentUser,
} from '../../../../core/application/event-emitter.publisher.js';
import { requirePermission } from '../../../../core/http/auth.middleware.js';

import { ApiResponse } from '../../../../core/http/response.js';

/** Helper to extract request meta for ApiResponse envelopes */
function getMeta(request: unknown) {
  const r = request as Record<string, unknown>;
  return {
    requestId: (r.requestId as string) || 'unknown',
    correlationId: (r.correlationId as string) || 'unknown',
    timestamp: new Date().toISOString(),
  };
}

/** Shared status mapper for Result types → HTTP status codes */
function resultStatus(type: string): number {
  switch (type) {
    case 'NOT_FOUND':
      return 404;
    case 'CONFLICT':
      return 409;
    case 'UNAUTHORIZED':
      return 401;
    default:
      return 400;
  }
}

// ─── Zod Schemas ──────────────────────────────────────────────────────────────

const StockInSchema = z.object({
  productId: z.string().uuid(),
  locationId: z.string().uuid(),
  quantity: z.number().int().positive(),
  lotNumber: z.string().max(100).optional(),
  serialNumber: z.string().max(100).optional(),
  userId: z.string().uuid().optional(),
});

const StockOutSchema = z.object({
  productId: z.string().uuid(),
  locationId: z.string().uuid(),
  quantity: z.number().int().positive(),
  userId: z.string().uuid().optional(),
});

const AdjustSchema = z.object({
  productId: z.string().uuid(),
  locationId: z.string().uuid(),
  quantity: z
    .number()
    .int()
    .refine((n) => n !== 0, { message: 'Quantity must be non-zero' }),
  adjustmentReason: z.string().min(1).max(150),
  userId: z.string().uuid().optional(),
});

const TransferSchema = z.object({
  productId: z.string().uuid(),
  sourceLocationId: z.string().uuid(),
  destinationLocationId: z.string().uuid(),
  quantity: z.number().int().positive(),
});

const CycleCountSchema = z.object({
  productId: z.string().uuid(),
  locationId: z.string().uuid(),
  actualQuantity: z.number().int().min(0),
  userId: z.string().uuid().optional(),
});

const ListInventoryQuerySchema = z.object({
  productId: z.string().uuid().optional(),
  locationId: z.string().uuid().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  cursor: z.string().optional(),
  paginationType: z.enum(['offset', 'cursor']).default('offset'),
});

const HistoryQuerySchema = z.object({
  productId: z.string().uuid().optional(),
  sourceLocationId: z.string().uuid().optional(),
  destinationLocationId: z.string().uuid().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

const LowStockQuerySchema = z.object({
  threshold: z.coerce.number().int().positive().default(10),
});

const DashboardQuerySchema = z.object({
  lowStockThreshold: z.coerce.number().int().positive().default(10),
});

// ─── Route Registration ────────────────────────────────────────────────────────

export async function inventoryRoutes(fastify: FastifyInstance) {
  // Infrastructure adapters
  const inventoryRepo = new InventoryRepositoryAdapter();
  const warehouseRepo = new WarehouseRepositoryAdapter();
  const productRepo = new ProductRepositoryAdapter();
  const txManager = new DrizzleTransactionManager();
  const domainService = new StockMovementDomainService();
  const uuidGenerator = new UUIDGenerator();
  const eventPublisher = new EventEmitterEventPublisher();
  const currentUser = new RequestContextCurrentUser();

  // Use-case instances
  const stockInUseCase = new StockInUseCase(inventoryRepo, warehouseRepo, productRepo, txManager);
  const stockOutUseCase = new StockOutUseCase(inventoryRepo, warehouseRepo, productRepo, txManager);
  const adjustUseCase = new AdjustInventoryUseCase(
    inventoryRepo,
    warehouseRepo,
    productRepo,
    txManager
  );
  const cycleCountUseCase = new CycleCountUseCase(
    inventoryRepo,
    warehouseRepo,
    productRepo,
    txManager
  );
  const transferUseCase = new TransferInventoryUseCase(
    inventoryRepo,
    warehouseRepo,
    productRepo,
    domainService,
    txManager,
    eventPublisher,
    uuidGenerator,
    currentUser
  );
  const dashboardUseCase = new GetInventoryDashboardUseCase(inventoryRepo, productRepo);

  // ── POST /inventory/in ─────────────────────────────────────────────────────
  fastify.post(
    '/inventory/in',
    { preHandler: requirePermission('inventory.write') },
    async (request, reply) => {
      const body = StockInSchema.parse(request.body);
      const result = await stockInUseCase.execute(body);
      if (!result.isSuccess()) {
        return reply
          .status(resultStatus(result.getType()))
          .send(ApiResponse.error('STOCK_IN_FAILED', result.getError().message, getMeta(request)));
      }
      return reply.status(201).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  // ── POST /inventory/out ────────────────────────────────────────────────────
  fastify.post(
    '/inventory/out',
    { preHandler: requirePermission('inventory.write') },
    async (request, reply) => {
      const body = StockOutSchema.parse(request.body);
      const result = await stockOutUseCase.execute(body);
      if (!result.isSuccess()) {
        return reply
          .status(resultStatus(result.getType()))
          .send(ApiResponse.error('STOCK_OUT_FAILED', result.getError().message, getMeta(request)));
      }
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  // ── POST /inventory/adjust ─────────────────────────────────────────────────
  fastify.post(
    '/inventory/adjust',
    { preHandler: requirePermission('inventory.write') },
    async (request, reply) => {
      const body = AdjustSchema.parse(request.body);
      const result = await adjustUseCase.execute(body);
      if (!result.isSuccess()) {
        return reply
          .status(resultStatus(result.getType()))
          .send(ApiResponse.error('ADJUST_FAILED', result.getError().message, getMeta(request)));
      }
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  // ── POST /inventory/transfer ───────────────────────────────────────────────
  fastify.post(
    '/inventory/transfer',
    { preHandler: requirePermission('inventory.write') },
    async (request, reply) => {
      const body = TransferSchema.parse(request.body);
      const result = await transferUseCase.execute(body);
      if (!result.isSuccess()) {
        return reply
          .status(resultStatus(result.getType()))
          .send(ApiResponse.error('TRANSFER_FAILED', result.getError().message, getMeta(request)));
      }
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  // ── POST /inventory/cycle-count ────────────────────────────────────────────
  fastify.post(
    '/inventory/cycle-count',
    { preHandler: requirePermission('inventory.write') },
    async (request, reply) => {
      const body = CycleCountSchema.parse(request.body);
      const result = await cycleCountUseCase.execute(body);
      if (!result.isSuccess()) {
        return reply
          .status(resultStatus(result.getType()))
          .send(
            ApiResponse.error('CYCLE_COUNT_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  // ── GET /inventory ─────────────────────────────────────────────────────────
  fastify.get(
    '/inventory',
    { preHandler: requirePermission('inventory.read') },
    async (request, reply) => {
      const query = ListInventoryQuerySchema.parse(request.query);
      const { paginationType, page, limit, cursor, productId, locationId } = query;

      if (paginationType === 'cursor') {
        const result = await inventoryRepo.findStockItemsByCursor({ cursor, limit });
        return reply.status(200).send(
          ApiResponse.success(
            {
              items: result.items.map(mapStockItem),
              nextCursor: result.nextCursor,
            },
            getMeta(request)
          )
        );
      }

      const offset = (page - 1) * limit;
      const result = await inventoryRepo.findStockItems({ productId, locationId, limit, offset });
      const totalPages = Math.ceil(result.totalCount / limit);

      return reply.status(200).send(
        ApiResponse.success(
          {
            items: result.items.map(mapStockItem),
            pagination: { page, limit, totalCount: result.totalCount, totalPages },
          },
          getMeta(request)
        )
      );
    }
  );

  // ── GET /inventory/history ─────────────────────────────────────────────────
  fastify.get(
    '/inventory/history',
    { preHandler: requirePermission('inventory.read') },
    async (request, reply) => {
      const query = HistoryQuerySchema.parse(request.query);
      const { page, limit, productId, sourceLocationId, destinationLocationId } = query;
      const offset = (page - 1) * limit;

      const result = await inventoryRepo.findLedger({
        productId,
        sourceLocationId,
        destinationLocationId,
        limit,
        offset,
      });

      const totalPages = Math.ceil(result.totalCount / limit);

      return reply.status(200).send(
        ApiResponse.success(
          {
            entries: result.entries.map(mapLedgerEntry),
            pagination: { page, limit, totalCount: result.totalCount, totalPages },
          },
          getMeta(request)
        )
      );
    }
  );

  // ── GET /inventory/low-stock ───────────────────────────────────────────────
  fastify.get(
    '/inventory/low-stock',
    { preHandler: requirePermission('inventory.read') },
    async (request, reply) => {
      const { threshold } = LowStockQuerySchema.parse(request.query);
      const items = await inventoryRepo.findLowStock(threshold);
      return reply
        .status(200)
        .send(ApiResponse.success({ threshold, count: items.length, items }, getMeta(request)));
    }
  );

  // ── GET /inventory/out-of-stock ────────────────────────────────────────────
  fastify.get(
    '/inventory/out-of-stock',
    { preHandler: requirePermission('inventory.read') },
    async (request, reply) => {
      const items = await inventoryRepo.findOutOfStock();
      return reply
        .status(200)
        .send(ApiResponse.success({ count: items.length, items }, getMeta(request)));
    }
  );

  // ── GET /inventory/dashboard ───────────────────────────────────────────────
  fastify.get(
    '/inventory/dashboard',
    { preHandler: requirePermission('inventory.read') },
    async (request, reply) => {
      const { lowStockThreshold } = DashboardQuerySchema.parse(request.query);
      const result = await dashboardUseCase.execute(lowStockThreshold);
      if (!result.isSuccess()) {
        return reply
          .status(500)
          .send(ApiResponse.error('DASHBOARD_FAILED', result.getError().message, getMeta(request)));
      }
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );
}

// ─── Response Mappers ─────────────────────────────────────────────────────────

function mapStockItem(item: import('../../domain/entities/stock-item.entity.js').StockItem) {
  return {
    id: item.getId(),
    productId: item.getProductId(),
    locationId: item.getLocationId(),
    quantity: item.getQuantity(),
    lotNumber: item.getLotNumber(),
    serialNumber: item.getSerialNumber(),
    receivedDate: item.getReceivedDate().toISOString(),
  };
}

function mapLedgerEntry(
  entry: import('../../domain/entities/inventory-ledger-entry.entity.js').InventoryLedgerEntry
) {
  return {
    id: entry.getId(),
    transactionTime: entry.getTransactionTime().toISOString(),
    productId: entry.getProductId(),
    sourceLocationId: entry.getSourceLocationId(),
    destinationLocationId: entry.getDestinationLocationId(),
    quantity: entry.getQuantity(),
    adjustmentReason: entry.getAdjustmentReason(),
    userId: entry.getUserId(),
  };
}
