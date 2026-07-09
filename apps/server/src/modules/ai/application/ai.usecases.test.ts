import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AiUseCases } from '../application/usecases/ai.usecases.js';
import type { IAIPredictionRepository } from '../domain/repositories/ai.repository.interface.js';
import type { IAIService } from '../domain/services/ai-service.interface.js';
import type { IUUIDGenerator } from '../../../core/application/uuid.interface.js';

// ─── Mocks ───────────────────────────────────────────────────────────────────

const mockRepo: IAIPredictionRepository = {
  savePrediction: vi.fn(),
  findPredictionById: vi.fn(),
  listPredictions: vi.fn(),
  countPredictions: vi.fn(),
  saveModelVersion: vi.fn(),
  findModelVersionById: vi.fn(),
  findActiveModelVersion: vi.fn(),
  listModelVersions: vi.fn(),
  saveAuditLog: vi.fn(),
};

const mockAiService: IAIService = {
  forecastDemand: vi.fn(),
  forecastInventory: vi.fn(),
  predictReorderPoint: vi.fn(),
  recommendEoq: vi.fn(),
  predictSafetyStock: vi.fn(),
  predictLeadTime: vi.fn(),
  scoreSupplierRisk: vi.fn(),
  classifyAbc: vi.fn(),
  optimizeSlotting: vi.fn(),
  detectAnomalies: vi.fn(),
  healthCheck: vi.fn(),
};

const mockUuid: IUUIDGenerator = {
  generate: vi.fn().mockReturnValue('test-uuid'),
};

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('AiUseCases', () => {
  let useCases: AiUseCases;

  beforeEach(() => {
    vi.clearAllMocks();
    useCases = new AiUseCases(
      mockRepo as IAIPredictionRepository,
      mockAiService as IAIService,
      mockUuid
    );
  });

  describe('forecastDemand', () => {
    it('creates a COMPLETED prediction when AI service succeeds', async () => {
      vi.mocked(mockAiService.forecastDemand).mockResolvedValue({
        skuId: 'sku-1',
        forecastHorizonDays: 30,
        forecast: [
          {
            date: '2026-07-10',
            predictedQty: 150,
            lower80: 130,
            upper80: 170,
            lower95: 115,
            upper95: 185,
          },
        ],
        confidenceScore: 0.89,
        modelVersion: 'prophet-v1',
      });

      const result = await useCases.forecastDemand({ skuId: 'sku-1', horizonDays: 30 });

      expect(result.getStatus()).toBe('COMPLETED');
      expect(result.getConfidenceScore()).toBe(0.89);
      expect(result.getPredictionType()).toBe('DEMAND_FORECAST');
      expect(result.getEntityId()).toBe('sku-1');
      expect(mockRepo.savePrediction).toHaveBeenCalledTimes(2); // RUNNING + COMPLETED
    });

    it('creates a FAILED prediction when AI service throws', async () => {
      vi.mocked(mockAiService.forecastDemand).mockRejectedValue(new Error('AI service timeout'));

      const result = await useCases.forecastDemand({ skuId: 'sku-2', horizonDays: 7 });

      expect(result.getStatus()).toBe('FAILED');
      expect(result.getErrorMessage()).toBe('AI service timeout');
      expect(mockRepo.savePrediction).toHaveBeenCalledTimes(2);
    });
  });

  describe('forecastInventory', () => {
    it('returns COMPLETED prediction with days-of-supply output', async () => {
      vi.mocked(mockAiService.forecastInventory).mockResolvedValue({
        skuId: 'sku-3',
        currentStock: 500,
        projectedStockout: '2026-08-10',
        daysOfSupply: 32,
        safetyStockLevel: 50,
        confidenceScore: 0.91,
      });

      const result = await useCases.forecastInventory({ skuId: 'sku-3', currentStock: 500 });
      expect(result.getStatus()).toBe('COMPLETED');
      expect(result.getPredictionType()).toBe('INVENTORY_FORECAST');
    });
  });

  describe('predictReorderPoint', () => {
    it('returns COMPLETED reorder point prediction', async () => {
      vi.mocked(mockAiService.predictReorderPoint).mockResolvedValue({
        skuId: 'sku-4',
        reorderPoint: 250,
        averageDailyDemand: 25,
        leadTimeDays: 7,
        safetyStock: 75,
        confidenceScore: 0.93,
      });

      const result = await useCases.predictReorderPoint({ skuId: 'sku-4' });
      expect(result.getStatus()).toBe('COMPLETED');
      expect(result.getPredictionType()).toBe('REORDER_POINT');
    });
  });

  describe('recommendEoq', () => {
    it('returns COMPLETED EOQ recommendation', async () => {
      vi.mocked(mockAiService.recommendEoq).mockResolvedValue({
        skuId: 'sku-5',
        eoqUnits: 300,
        annualDemand: 3000,
        orderingCostPerOrder: 50,
        holdingCostPerUnitPerYear: 2.5,
        totalAnnualCost: 750,
        confidenceScore: 0.97,
      });

      const result = await useCases.recommendEoq({ skuId: 'sku-5' });
      expect(result.getStatus()).toBe('COMPLETED');
      expect(result.getPredictionType()).toBe('EOQ');
    });
  });

  describe('predictSafetyStock', () => {
    it('returns COMPLETED safety stock prediction', async () => {
      vi.mocked(mockAiService.predictSafetyStock).mockResolvedValue({
        skuId: 'sku-6',
        safetyStockUnits: 87,
        demandVariability: 12.4,
        leadTimeVariability: 2.1,
        serviceLevel: 0.95,
        confidenceScore: 0.85,
      });

      const result = await useCases.predictSafetyStock({ skuId: 'sku-6' });
      expect(result.getStatus()).toBe('COMPLETED');
      expect(result.getPredictionType()).toBe('SAFETY_STOCK');
    });
  });

  describe('predictLeadTime', () => {
    it('returns COMPLETED lead time prediction with SUPPLIER entity type', async () => {
      vi.mocked(mockAiService.predictLeadTime).mockResolvedValue({
        supplierId: 'sup-1',
        skuId: 'sku-7',
        predictedLeadTimeDays: 8.5,
        minDays: 6,
        maxDays: 12,
        confidenceScore: 0.82,
      });

      const result = await useCases.predictLeadTime({ supplierId: 'sup-1', skuId: 'sku-7' });
      expect(result.getStatus()).toBe('COMPLETED');
      expect(result.getEntityType()).toBe('SUPPLIER');
      expect(result.getEntityId()).toBe('sup-1');
    });
  });

  describe('scoreSupplierRisk', () => {
    it('returns COMPLETED supplier risk score', async () => {
      vi.mocked(mockAiService.scoreSupplierRisk).mockResolvedValue({
        supplierId: 'sup-2',
        riskScore: 0.65,
        riskLevel: 'HIGH',
        riskFactors: ['late_deliveries', 'single_source_dependency'],
        confidenceScore: 0.88,
      });

      const result = await useCases.scoreSupplierRisk({ supplierId: 'sup-2' });
      expect(result.getStatus()).toBe('COMPLETED');
      expect(result.getPredictionType()).toBe('SUPPLIER_RISK');
    });
  });

  describe('classifyAbc', () => {
    it('returns COMPLETED ABC classification', async () => {
      vi.mocked(mockAiService.classifyAbc).mockResolvedValue({
        skuId: 'sku-8',
        category: 'A',
        annualValue: 85000,
        cumulativePercentage: 15.4,
        confidenceScore: 0.96,
      });

      const result = await useCases.classifyAbc({ skuId: 'sku-8' });
      expect(result.getStatus()).toBe('COMPLETED');
      expect(result.getPredictionType()).toBe('ABC_CLASSIFICATION');
    });
  });

  describe('optimizeSlotting', () => {
    it('returns COMPLETED slotting optimization with WAREHOUSE entity type', async () => {
      vi.mocked(mockAiService.optimizeSlotting).mockResolvedValue({
        warehouseId: 'wh-1',
        recommendations: [],
        confidenceScore: 0.79,
      });

      const result = await useCases.optimizeSlotting({ warehouseId: 'wh-1' });
      expect(result.getStatus()).toBe('COMPLETED');
      expect(result.getEntityType()).toBe('WAREHOUSE');
      expect(result.getPredictionType()).toBe('SLOTTING_OPTIMIZATION');
    });
  });

  describe('detectAnomalies', () => {
    it('returns COMPLETED anomaly detection with warehouse scope', async () => {
      vi.mocked(mockAiService.detectAnomalies).mockResolvedValue({
        warehouseId: 'wh-2',
        skuId: null,
        anomalies: [
          {
            entityId: 'wh-2',
            entityType: 'WAREHOUSE',
            anomalyType: 'stock_spike',
            severity: 'HIGH',
            detectedAt: new Date().toISOString(),
            description: 'test',
            value: 500,
            expectedRange: [100, 300],
          },
        ],
        totalAnomaliesFound: 1,
        confidenceScore: 0.84,
      });

      const result = await useCases.detectAnomalies({ warehouseId: 'wh-2' });
      expect(result.getStatus()).toBe('COMPLETED');
      expect(result.getPredictionType()).toBe('ANOMALY_DETECTION');
    });

    it('handles global anomaly detection (no warehouse or SKU)', async () => {
      vi.mocked(mockAiService.detectAnomalies).mockResolvedValue({
        warehouseId: null,
        skuId: null,
        anomalies: [],
        totalAnomaliesFound: 0,
        confidenceScore: 0.82,
      });

      const result = await useCases.detectAnomalies({});
      expect(result.getStatus()).toBe('COMPLETED');
      expect(result.getEntityId()).toBe('global');
    });
  });

  describe('listPredictions', () => {
    it('delegates to repository with params', async () => {
      vi.mocked(mockRepo.listPredictions).mockResolvedValue([]);
      const results = await useCases.listPredictions({
        predictionType: 'DEMAND_FORECAST',
        limit: 10,
      });
      expect(mockRepo.listPredictions).toHaveBeenCalledWith({
        predictionType: 'DEMAND_FORECAST',
        limit: 10,
      });
      expect(results).toEqual([]);
    });
  });

  describe('getPredictionHistory', () => {
    it('queries by entityId and type', async () => {
      vi.mocked(mockRepo.listPredictions).mockResolvedValue([]);
      await useCases.getPredictionHistory('sku-1', 'DEMAND_FORECAST', 5);
      expect(mockRepo.listPredictions).toHaveBeenCalledWith({
        entityId: 'sku-1',
        predictionType: 'DEMAND_FORECAST',
        limit: 5,
      });
    });
  });

  describe('getAiServiceHealth', () => {
    it('returns healthy status when AI service is reachable', async () => {
      vi.mocked(mockAiService.healthCheck).mockResolvedValue({
        status: 'healthy',
        version: '2.0.0',
      });
      const health = await useCases.getAiServiceHealth();
      expect(health.status).toBe('healthy');
      expect(health.version).toBe('2.0.0');
    });

    it('returns unhealthy when AI service throws', async () => {
      vi.mocked(mockAiService.healthCheck).mockRejectedValue(new Error('Connection refused'));
      const health = await useCases.getAiServiceHealth();
      expect(health.status).toBe('unhealthy');
      expect(health.circuitState).toBe('OPEN');
    });
  });
});
