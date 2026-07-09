import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { AiRepositoryAdapter } from '../../infrastructure/persistence/ai.repository.adapter.js';
import { AiHttpClient } from '../../infrastructure/http/ai-http.client.js';
import { FastApiAiService } from '../../infrastructure/http/fastapi-ai.service.js';
import { UUIDGenerator } from '../../../../core/application/uuid-generator.js';
import { AiUseCases } from '../../application/usecases/ai.usecases.js';
import { authenticate, AuthenticatedRequest } from '../../../../core/http/auth.middleware.js';
import type { PredictionType } from '../../domain/entities/prediction.entity.js';

const repo = new AiRepositoryAdapter();
const httpClient = new AiHttpClient();
const aiService = new FastApiAiService(httpClient);
const uuidGenerator = new UUIDGenerator();
const useCases = new AiUseCases(repo, aiService, uuidGenerator);

function predictionToResponse(
  p: ReturnType<typeof useCases.getPredictionById> extends Promise<infer T> ? NonNullable<T> : never
) {
  return {
    id: p.getId(),
    predictionType: p.getPredictionType(),
    entityType: p.getEntityType(),
    entityId: p.getEntityId(),
    status: p.getStatus(),
    confidenceScore: p.getConfidenceScore(),
    output: p.getOutputPayload(),
    errorMessage: p.getErrorMessage(),
    inferenceMs: p.getInferenceMs(),
    requestedBy: p.getRequestedBy(),
    createdAt: p.getCreatedAt(),
    completedAt: p.getCompletedAt(),
    expiresAt: p.getExpiresAt(),
  };
}

export async function aiRoutes(fastify: FastifyInstance) {
  // ─── Health ──────────────────────────────────────────────────────────────

  fastify.get('/ai/health', async () => {
    const health = await useCases.getAiServiceHealth();
    return { data: health };
  });

  // ─── Demand Forecast ─────────────────────────────────────────────────────

  fastify.post('/ai/forecast/demand', { preHandler: authenticate }, async (request) => {
    const schema = z.object({
      skuId: z.string().min(1),
      warehouseId: z.string().uuid().optional(),
      horizonDays: z.number().int().min(1).max(365).default(30),
      historicalDays: z.number().int().min(7).max(730).default(90),
    });
    const parsed = schema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    const prediction = await useCases.forecastDemand({ ...parsed, requestedBy: req.user?.userId });
    return { data: predictionToResponse(prediction) };
  });

  // ─── Inventory Forecast ───────────────────────────────────────────────────

  fastify.post('/ai/forecast/inventory', { preHandler: authenticate }, async (request) => {
    const schema = z.object({
      skuId: z.string().min(1),
      warehouseId: z.string().uuid().optional(),
      currentStock: z.number().min(0),
    });
    const parsed = schema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    const prediction = await useCases.forecastInventory({
      ...parsed,
      requestedBy: req.user?.userId,
    });
    return { data: predictionToResponse(prediction) };
  });

  // ─── Reorder Point ────────────────────────────────────────────────────────

  fastify.post('/ai/predict/reorder-point', { preHandler: authenticate }, async (request) => {
    const schema = z.object({
      skuId: z.string().min(1),
      warehouseId: z.string().uuid().optional(),
      targetServiceLevel: z.number().min(0.5).max(0.9999).default(0.95),
    });
    const parsed = schema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    const prediction = await useCases.predictReorderPoint({
      ...parsed,
      requestedBy: req.user?.userId,
    });
    return { data: predictionToResponse(prediction) };
  });

  // ─── EOQ ─────────────────────────────────────────────────────────────────

  fastify.post('/ai/predict/eoq', { preHandler: authenticate }, async (request) => {
    const schema = z.object({
      skuId: z.string().min(1),
      annualDemandUnits: z.number().positive().optional(),
      orderingCostUsd: z.number().positive().optional(),
      holdingCostPct: z.number().min(0.01).max(1).optional(),
    });
    const parsed = schema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    const prediction = await useCases.recommendEoq({ ...parsed, requestedBy: req.user?.userId });
    return { data: predictionToResponse(prediction) };
  });

  // ─── Safety Stock ─────────────────────────────────────────────────────────

  fastify.post('/ai/predict/safety-stock', { preHandler: authenticate }, async (request) => {
    const schema = z.object({
      skuId: z.string().min(1),
      warehouseId: z.string().uuid().optional(),
      targetServiceLevel: z.number().min(0.5).max(0.9999).default(0.95),
    });
    const parsed = schema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    const prediction = await useCases.predictSafetyStock({
      ...parsed,
      requestedBy: req.user?.userId,
    });
    return { data: predictionToResponse(prediction) };
  });

  // ─── Lead Time ────────────────────────────────────────────────────────────

  fastify.post('/ai/predict/lead-time', { preHandler: authenticate }, async (request) => {
    const schema = z.object({
      supplierId: z.string().min(1),
      skuId: z.string().min(1),
    });
    const parsed = schema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    const prediction = await useCases.predictLeadTime({ ...parsed, requestedBy: req.user?.userId });
    return { data: predictionToResponse(prediction) };
  });

  // ─── Supplier Risk ────────────────────────────────────────────────────────

  fastify.post('/ai/predict/supplier-risk', { preHandler: authenticate }, async (request) => {
    const schema = z.object({
      supplierId: z.string().min(1),
    });
    const parsed = schema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    const prediction = await useCases.scoreSupplierRisk({
      ...parsed,
      requestedBy: req.user?.userId,
    });
    return { data: predictionToResponse(prediction) };
  });

  // ─── ABC Classification ───────────────────────────────────────────────────

  fastify.post('/ai/predict/abc-classification', { preHandler: authenticate }, async (request) => {
    const schema = z.object({
      skuId: z.string().min(1),
      warehouseId: z.string().uuid().optional(),
    });
    const parsed = schema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    const prediction = await useCases.classifyAbc({ ...parsed, requestedBy: req.user?.userId });
    return { data: predictionToResponse(prediction) };
  });

  // ─── Slotting Optimization ────────────────────────────────────────────────

  fastify.post('/ai/optimize/slotting', { preHandler: authenticate }, async (request) => {
    const schema = z.object({
      warehouseId: z.string().uuid(),
      limit: z.number().int().min(1).max(100).default(20),
    });
    const parsed = schema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    const prediction = await useCases.optimizeSlotting({
      ...parsed,
      requestedBy: req.user?.userId,
    });
    return { data: predictionToResponse(prediction) };
  });

  // ─── Anomaly Detection ────────────────────────────────────────────────────

  fastify.post('/ai/detect/anomalies', { preHandler: authenticate }, async (request) => {
    const schema = z.object({
      warehouseId: z.string().uuid().optional(),
      skuId: z.string().optional(),
      lookbackDays: z.number().int().min(1).max(365).default(30),
    });
    const parsed = schema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    const prediction = await useCases.detectAnomalies({ ...parsed, requestedBy: req.user?.userId });
    return { data: predictionToResponse(prediction) };
  });

  // ─── Prediction History ───────────────────────────────────────────────────

  fastify.get('/ai/predictions', { preHandler: authenticate }, async (request) => {
    const schema = z.object({
      entityId: z.string().optional(),
      predictionType: z
        .enum([
          'DEMAND_FORECAST',
          'INVENTORY_FORECAST',
          'REORDER_POINT',
          'EOQ',
          'SAFETY_STOCK',
          'LEAD_TIME',
          'SUPPLIER_RISK',
          'ABC_CLASSIFICATION',
          'SLOTTING_OPTIMIZATION',
          'ANOMALY_DETECTION',
        ])
        .optional(),
      status: z.enum(['PENDING', 'RUNNING', 'COMPLETED', 'FAILED']).optional(),
      limit: z.coerce.number().int().min(1).max(100).default(20),
      offset: z.coerce.number().int().min(0).default(0),
    });
    const parsed = schema.parse(request.query);
    const predictions = await useCases.listPredictions({
      entityId: parsed.entityId,
      predictionType: parsed.predictionType as PredictionType | undefined,
      status: parsed.status,
      limit: parsed.limit,
      offset: parsed.offset,
    });
    return {
      data: predictions.map((p) => predictionToResponse(p)),
      meta: { limit: parsed.limit, offset: parsed.offset, count: predictions.length },
    };
  });

  fastify.get('/ai/predictions/:id', { preHandler: authenticate }, async (request) => {
    const schema = z.object({ id: z.string().uuid() });
    const { id } = schema.parse(request.params);
    const prediction = await useCases.getPredictionById(id);
    if (!prediction) {
      return { data: null, error: 'Prediction not found' };
    }
    return { data: predictionToResponse(prediction) };
  });

  fastify.get(
    '/ai/predictions/history/:entityId',
    { preHandler: authenticate },
    async (request) => {
      const paramsSchema = z.object({ entityId: z.string().min(1) });
      const querySchema = z.object({
        predictionType: z
          .enum([
            'DEMAND_FORECAST',
            'INVENTORY_FORECAST',
            'REORDER_POINT',
            'EOQ',
            'SAFETY_STOCK',
            'LEAD_TIME',
            'SUPPLIER_RISK',
            'ABC_CLASSIFICATION',
            'SLOTTING_OPTIMIZATION',
            'ANOMALY_DETECTION',
          ])
          .optional(),
        limit: z.coerce.number().int().min(1).max(100).default(20),
      });
      const { entityId } = paramsSchema.parse(request.params);
      const { predictionType, limit } = querySchema.parse(request.query);

      const predictions = await useCases.getPredictionHistory(
        entityId,
        predictionType as PredictionType | undefined,
        limit
      );
      return { data: predictions.map((p) => predictionToResponse(p)) };
    }
  );
}
