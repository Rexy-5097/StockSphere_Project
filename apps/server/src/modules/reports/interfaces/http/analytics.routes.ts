import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import fp from 'fastify-plugin';
import { z } from 'zod';
import { ApiResponse } from '../../../../core/http/response.js';
import { AnalyticsRepositoryAdapter } from '../../infrastructure/persistence/analytics.repository.adapter.js';
import {
  AnalyticsCacheService,
  AnalyticsCacheTTL,
} from '../../infrastructure/cache/analytics.cache.service.js';
import { GetExecutiveDashboardUseCase } from '../../application/usecases/get-executive-dashboard.usecase.js';
import { GetInventoryReportUseCase } from '../../application/usecases/get-inventory-report.usecase.js';
import {
  GetInventoryAgingUseCase,
  GetInventoryTurnoverUseCase,
} from '../../application/usecases/get-inventory-analytics.usecase.js';
import {
  GetWarehouseSummaryUseCase,
  GetWarehouseUtilizationUseCase,
} from '../../application/usecases/get-warehouse-analytics.usecase.js';
import {
  GetProductSummaryUseCase,
  GetCategoryDistributionUseCase,
  GetProductDistributionUseCase,
} from '../../application/usecases/get-product-analytics.usecase.js';
import { GetStockMovementReportUseCase } from '../../application/usecases/get-stock-movement-report.usecase.js';
import { GetAlertReportUseCase } from '../../application/usecases/get-alert-report.usecase.js';
import { GetVelocityReportUseCase } from '../../application/usecases/get-velocity-report.usecase.js';
import {
  GetAbcAnalysisUseCase,
  GetXyzAnalysisUseCase,
} from '../../application/usecases/get-classification-analysis.usecase.js';
import {
  GetExportUseCase,
  type ExportFormat,
  type ExportReport,
} from '../../application/usecases/get-export.usecase.js';
import { AiRepositoryAdapter } from '../../../ai/infrastructure/persistence/ai.repository.adapter.js';
import { requirePermission } from '../../../../core/http/auth.middleware.js';

// ─── Zod Schemas ──────────────────────────────────────────────────────────────

const DateFilterSchema = z.object({
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  warehouseId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  productId: z.string().uuid().optional(),
});

const ExportQuerySchema = DateFilterSchema.extend({
  report: z.enum([
    'inventory',
    'low-stock',
    'out-of-stock',
    'dead-stock',
    'abc-analysis',
    'xyz-analysis',
    'movements',
    'warehouse',
  ]),
  format: z.enum(['csv', 'excel', 'pdf']),
});

const ProductDistributionSchema = z.object({ productId: z.string().uuid() });

// ─── Factory helpers ──────────────────────────────────────────────────────────

function buildMeta(req: FastifyRequest) {
  const reqObj = req as unknown as Record<string, unknown>;
  return {
    requestId: String(reqObj.requestId ?? 'unknown'),
    correlationId: String(reqObj.correlationId ?? 'unknown'),
    timestamp: new Date().toISOString(),
  };
}

// ─── Routes Plugin ────────────────────────────────────────────────────────────

async function analyticsRoutes(fastify: FastifyInstance) {
  const repo = new AnalyticsRepositoryAdapter();
  const cache = new AnalyticsCacheService();

  const dashboard = new GetExecutiveDashboardUseCase(repo);
  const inventoryReport = new GetInventoryReportUseCase(repo);
  const agingUC = new GetInventoryAgingUseCase(repo);
  const turnoverUC = new GetInventoryTurnoverUseCase(repo);
  const warehouseSummaryUC = new GetWarehouseSummaryUseCase(repo);
  const warehouseUtilUC = new GetWarehouseUtilizationUseCase(repo);
  const productSummaryUC = new GetProductSummaryUseCase(repo);
  const categoryDistUC = new GetCategoryDistributionUseCase(repo);
  const productDistUC = new GetProductDistributionUseCase(repo);
  const movementsUC = new GetStockMovementReportUseCase(repo);
  const alertUC = new GetAlertReportUseCase(repo);
  const velocityUC = new GetVelocityReportUseCase(repo);
  const abcUC = new GetAbcAnalysisUseCase(repo);
  const xyzUC = new GetXyzAnalysisUseCase(repo);
  const exportUC = new GetExportUseCase(repo);

  // ── GET /analytics/dashboard ──────────────────────────────────────────────
  fastify.get(
    '/analytics/dashboard',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const cacheKey = cache.buildKey('dashboard', {});
      const result = await cache.cacheAside(cacheKey, AnalyticsCacheTTL.DASHBOARD, () =>
        dashboard.execute()
      );
      return reply.code(200).send(ApiResponse.success(result, buildMeta(req)));
    }
  );

  // ── GET /analytics/inventory ──────────────────────────────────────────────
  fastify.get(
    '/analytics/inventory',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const filters = DateFilterSchema.parse(req.query);
      const cacheKey = cache.buildKey('inventory', filters);
      const result = await cache.cacheAside(cacheKey, AnalyticsCacheTTL.STANDARD, () =>
        inventoryReport.execute(filters)
      );
      return reply.code(200).send(ApiResponse.success(result, buildMeta(req)));
    }
  );

  // ── GET /analytics/inventory-aging ────────────────────────────────────────
  fastify.get(
    '/analytics/inventory-aging',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const filters = DateFilterSchema.parse(req.query);
      const cacheKey = cache.buildKey('inventory-aging', filters);
      const result = await cache.cacheAside(cacheKey, AnalyticsCacheTTL.HEAVY, () =>
        agingUC.execute(filters)
      );
      return reply.code(200).send(ApiResponse.success(result, buildMeta(req)));
    }
  );

  // ── GET /analytics/inventory-turnover ─────────────────────────────────────
  fastify.get(
    '/analytics/inventory-turnover',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const filters = DateFilterSchema.parse(req.query);
      const cacheKey = cache.buildKey('inventory-turnover', filters);
      const result = await cache.cacheAside(cacheKey, AnalyticsCacheTTL.HEAVY, () =>
        turnoverUC.execute(filters)
      );
      return reply.code(200).send(ApiResponse.success(result, buildMeta(req)));
    }
  );

  // ── GET /analytics/warehouse ──────────────────────────────────────────────
  fastify.get(
    '/analytics/warehouse',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const filters = DateFilterSchema.parse(req.query);
      const cacheKey = cache.buildKey('warehouse', filters);
      const result = await cache.cacheAside(cacheKey, AnalyticsCacheTTL.STANDARD, () =>
        warehouseSummaryUC.execute(filters)
      );
      return reply.code(200).send(ApiResponse.success(result, buildMeta(req)));
    }
  );

  // ── GET /analytics/warehouse-utilization ─────────────────────────────────
  fastify.get(
    '/analytics/warehouse-utilization',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const filters = DateFilterSchema.parse(req.query);
      const cacheKey = cache.buildKey('warehouse-util', filters);
      const result = await cache.cacheAside(cacheKey, AnalyticsCacheTTL.STANDARD, () =>
        warehouseUtilUC.execute(filters)
      );
      return reply.code(200).send(ApiResponse.success(result, buildMeta(req)));
    }
  );

  // ── GET /analytics/products ───────────────────────────────────────────────
  fastify.get(
    '/analytics/products',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const filters = DateFilterSchema.parse(req.query);
      const cacheKey = cache.buildKey('products', filters);
      const result = await cache.cacheAside(cacheKey, AnalyticsCacheTTL.STANDARD, () =>
        productSummaryUC.execute(filters)
      );
      return reply.code(200).send(ApiResponse.success(result, buildMeta(req)));
    }
  );

  // ── GET /analytics/categories ─────────────────────────────────────────────
  fastify.get(
    '/analytics/categories',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const filters = DateFilterSchema.parse(req.query);
      const cacheKey = cache.buildKey('categories', filters);
      const result = await cache.cacheAside(cacheKey, AnalyticsCacheTTL.STANDARD, () =>
        categoryDistUC.execute(filters)
      );
      return reply.code(200).send(ApiResponse.success(result, buildMeta(req)));
    }
  );

  // ── GET /analytics/product-distribution ──────────────────────────────────
  fastify.get(
    '/analytics/product-distribution',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { productId } = ProductDistributionSchema.parse(req.query);
      const cacheKey = cache.buildKey('product-dist', { productId });
      const result = await cache.cacheAside(cacheKey, AnalyticsCacheTTL.STANDARD, () =>
        productDistUC.execute(productId)
      );
      return reply.code(200).send(ApiResponse.success(result, buildMeta(req)));
    }
  );

  // ── GET /analytics/movements ──────────────────────────────────────────────
  fastify.get(
    '/analytics/movements',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const filters = DateFilterSchema.parse(req.query);
      const cacheKey = cache.buildKey('movements', filters);
      const result = await cache.cacheAside(cacheKey, AnalyticsCacheTTL.STANDARD, () =>
        movementsUC.execute(filters)
      );
      return reply.code(200).send(ApiResponse.success(result, buildMeta(req)));
    }
  );

  // ── GET /analytics/low-stock ──────────────────────────────────────────────
  fastify.get(
    '/analytics/low-stock',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const filters = DateFilterSchema.parse(req.query);
      const threshold = Number((req.query as Record<string, unknown>).threshold ?? 10);
      const cacheKey = cache.buildKey('low-stock', { ...filters, threshold });
      const result = await cache.cacheAside(cacheKey, AnalyticsCacheTTL.DASHBOARD, () =>
        alertUC.executeLowStock(filters, threshold)
      );
      return reply.code(200).send(ApiResponse.success(result, buildMeta(req)));
    }
  );

  // ── GET /analytics/out-of-stock ───────────────────────────────────────────
  fastify.get(
    '/analytics/out-of-stock',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const filters = DateFilterSchema.parse(req.query);
      const cacheKey = cache.buildKey('out-of-stock', filters);
      const result = await cache.cacheAside(cacheKey, AnalyticsCacheTTL.DASHBOARD, () =>
        alertUC.executeOutOfStock(filters)
      );
      return reply.code(200).send(ApiResponse.success(result, buildMeta(req)));
    }
  );

  // ── GET /analytics/dead-stock ─────────────────────────────────────────────
  fastify.get(
    '/analytics/dead-stock',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const filters = DateFilterSchema.parse(req.query);
      const cacheKey = cache.buildKey('dead-stock', filters);
      const result = await cache.cacheAside(cacheKey, AnalyticsCacheTTL.HEAVY, () =>
        alertUC.executeDeadStock(filters)
      );
      return reply.code(200).send(ApiResponse.success(result, buildMeta(req)));
    }
  );

  // ── GET /analytics/fast-moving ────────────────────────────────────────────
  fastify.get(
    '/analytics/fast-moving',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const filters = DateFilterSchema.parse(req.query);
      const threshold = Number((req.query as Record<string, unknown>).threshold ?? 1.0);
      const cacheKey = cache.buildKey('fast-moving', { ...filters, threshold });
      const result = await cache.cacheAside(cacheKey, AnalyticsCacheTTL.HEAVY, () =>
        velocityUC.executeFastMoving(filters, threshold)
      );
      return reply.code(200).send(ApiResponse.success(result, buildMeta(req)));
    }
  );

  // ── GET /analytics/slow-moving ────────────────────────────────────────────
  fastify.get(
    '/analytics/slow-moving',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const filters = DateFilterSchema.parse(req.query);
      const threshold = Number((req.query as Record<string, unknown>).threshold ?? 0.1);
      const cacheKey = cache.buildKey('slow-moving', { ...filters, threshold });
      const result = await cache.cacheAside(cacheKey, AnalyticsCacheTTL.HEAVY, () =>
        velocityUC.executeSlowMoving(filters, threshold)
      );
      return reply.code(200).send(ApiResponse.success(result, buildMeta(req)));
    }
  );

  // ── GET /analytics/abc-analysis ───────────────────────────────────────────
  fastify.get(
    '/analytics/abc-analysis',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const filters = DateFilterSchema.parse(req.query);
      const cacheKey = cache.buildKey('abc', filters);
      const result = await cache.cacheAside(cacheKey, AnalyticsCacheTTL.HEAVY, () =>
        abcUC.execute(filters)
      );
      return reply.code(200).send(ApiResponse.success(result, buildMeta(req)));
    }
  );

  // ── GET /analytics/xyz-analysis ───────────────────────────────────────────
  fastify.get(
    '/analytics/xyz-analysis',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const filters = DateFilterSchema.parse(req.query);
      const cacheKey = cache.buildKey('xyz', filters);
      const result = await cache.cacheAside(cacheKey, AnalyticsCacheTTL.HEAVY, () =>
        xyzUC.execute(filters)
      );
      return reply.code(200).send(ApiResponse.success(result, buildMeta(req)));
    }
  );

  // ── GET /analytics/supplier-performance ──────────────────────────────────
  fastify.get(
    '/analytics/supplier-performance',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const filters = DateFilterSchema.parse(req.query);
      const cacheKey = cache.buildKey('supplier-performance', filters);
      const result = await cache.cacheAside(cacheKey, AnalyticsCacheTTL.HEAVY, () =>
        repo.getSupplierPerformanceMetrics(filters)
      );
      return reply.code(200).send(ApiResponse.success(result, buildMeta(req)));
    }
  );

  // ── GET /analytics/procurement/summary ──────────────────────────────────
  fastify.get(
    '/analytics/procurement/summary',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const filters = DateFilterSchema.parse(req.query);
      const cacheKey = cache.buildKey('procurement-summary', filters);
      const result = await cache.cacheAside(cacheKey, AnalyticsCacheTTL.HEAVY, () =>
        repo.getProcurementSummary(filters)
      );
      return reply.code(200).send(ApiResponse.success(result, buildMeta(req)));
    }
  );

  // ── GET /analytics/wes ──────────────────────────────────────────────────
  fastify.get(
    '/analytics/wes',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const filters = DateFilterSchema.parse(req.query);
      const cacheKey = cache.buildKey('wes-metrics', filters);
      const result = await cache.cacheAside(cacheKey, AnalyticsCacheTTL.HEAVY, () =>
        repo.getWESMetrics(filters)
      );
      return reply.code(200).send(ApiResponse.success(result, buildMeta(req)));
    }
  );

  // ── GET /analytics/sales ────────────────────────────────────────────────
  fastify.get(
    '/analytics/sales',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const filters = DateFilterSchema.parse(req.query);
      const cacheKey = cache.buildKey('sales-metrics', filters);
      const result = await cache.cacheAside(cacheKey, AnalyticsCacheTTL.HEAVY, () =>
        repo.getSalesMetrics(filters)
      );
      return reply.code(200).send(ApiResponse.success(result, buildMeta(req)));
    }
  );

  // ── GET /analytics/ai-insights ───────────────────────────────────────────
  fastify.get(
    '/analytics/ai-insights',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const aiRepo = new AiRepositoryAdapter();
      const recentPredictions = await aiRepo.listPredictions({ limit: 20 });
      const anomalies = recentPredictions.filter(
        (p) => p.getPredictionType() === 'ANOMALY_DETECTION'
      );
      const forecasts = recentPredictions.filter(
        (p) => p.getPredictionType() === 'DEMAND_FORECAST'
      );

      const result = {
        totalInsights: recentPredictions.length,
        anomaliesCount: anomalies.length,
        demandForecastsCount: forecasts.length,
        insights: recentPredictions.map((p) => ({
          id: p.getId(),
          type: p.getPredictionType(),
          entityType: p.getEntityType(),
          entityId: p.getEntityId(),
          status: p.getStatus(),
          confidenceScore: p.getConfidenceScore(),
          createdAt: p.getCreatedAt(),
        })),
      };

      return reply.code(200).send(ApiResponse.success(result, buildMeta(req)));
    }
  );

  // ── GET /analytics/export ─────────────────────────────────────────────────
  fastify.get(
    '/analytics/export',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const query = ExportQuerySchema.parse(req.query);
      const { buffer, filename, mimeType } = await exportUC.execute({
        report: query.report as ExportReport,
        format: query.format as ExportFormat,
        filters: {
          from: query.from,
          to: query.to,
          warehouseId: query.warehouseId,
          categoryId: query.categoryId,
          productId: query.productId,
        },
      });

      return reply
        .header('Content-Type', mimeType)
        .header('Content-Disposition', `attachment; filename="${filename}"`)
        .header('Content-Length', buffer.length)
        .send(buffer);
    }
  );
}

export default fp(analyticsRoutes, { name: 'analytics-routes' });
