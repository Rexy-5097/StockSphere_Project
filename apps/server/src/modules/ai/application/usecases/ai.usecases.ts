import { Prediction, PredictionType, EntityType } from '../../domain/entities/prediction.entity.js';
import {
  IAIPredictionRepository,
  ListPredictionsParams,
} from '../../domain/repositories/ai.repository.interface.js';
import { IAIService } from '../../domain/services/ai-service.interface.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';

/**
 * AiUseCases
 *
 * All AI use cases follow the same pattern:
 * 1. Create a Prediction record in PENDING state
 * 2. Mark it RUNNING
 * 3. Delegate to IAIService (FastAPI bridge)
 * 4. Mark COMPLETED or FAILED
 * 5. Persist and return the prediction
 *
 * ML logic NEVER belongs here — only orchestration.
 */
export class AiUseCases {
  constructor(
    private readonly repo: IAIPredictionRepository,
    private readonly aiService: IAIService,
    private readonly uuidGenerator: IUUIDGenerator
  ) {}

  // ─── Private helpers ──────────────────────────────────────────────────────

  private createPending(
    type: PredictionType,
    entityType: EntityType,
    entityId: string,
    input: Record<string, unknown>,
    requestedBy?: string
  ): Prediction {
    return Prediction.create({
      id: this.uuidGenerator.generate(),
      predictionType: type,
      entityType,
      entityId,
      inputPayload: input,
      requestedBy: requestedBy ?? null,
      ttlSeconds: 3600, // default 1h cache
    });
  }

  private async run<T extends Record<string, unknown>>(
    prediction: Prediction,
    inferFn: () => Promise<{ output: T; confidence: number }>
  ): Promise<Prediction> {
    prediction.markRunning();
    await this.repo.savePrediction(prediction);

    const start = Date.now();
    try {
      const { output, confidence } = await inferFn();
      const inferenceMs = Date.now() - start;
      prediction.markCompleted(output, confidence, inferenceMs);
    } catch (error) {
      prediction.markFailed((error as Error).message);
    }

    await this.repo.savePrediction(prediction);
    return prediction;
  }

  // ─── Use Cases ────────────────────────────────────────────────────────────

  public async forecastDemand(params: {
    skuId: string;
    warehouseId?: string;
    horizonDays?: number;
    historicalDays?: number;
    requestedBy?: string;
  }): Promise<Prediction> {
    const prediction = this.createPending(
      'DEMAND_FORECAST',
      'SKU',
      params.skuId,
      params as Record<string, unknown>,
      params.requestedBy
    );
    return this.run(prediction, async () => {
      const output = await this.aiService.forecastDemand(params);
      return {
        output: output as unknown as Record<string, unknown>,
        confidence: output.confidenceScore,
      };
    });
  }

  public async forecastInventory(params: {
    skuId: string;
    warehouseId?: string;
    currentStock: number;
    requestedBy?: string;
  }): Promise<Prediction> {
    const prediction = this.createPending(
      'INVENTORY_FORECAST',
      'SKU',
      params.skuId,
      params as Record<string, unknown>,
      params.requestedBy
    );
    return this.run(prediction, async () => {
      const output = await this.aiService.forecastInventory(params);
      return {
        output: output as unknown as Record<string, unknown>,
        confidence: output.confidenceScore,
      };
    });
  }

  public async predictReorderPoint(params: {
    skuId: string;
    warehouseId?: string;
    targetServiceLevel?: number;
    requestedBy?: string;
  }): Promise<Prediction> {
    const prediction = this.createPending(
      'REORDER_POINT',
      'SKU',
      params.skuId,
      params as Record<string, unknown>,
      params.requestedBy
    );
    return this.run(prediction, async () => {
      const output = await this.aiService.predictReorderPoint(params);
      return {
        output: output as unknown as Record<string, unknown>,
        confidence: output.confidenceScore,
      };
    });
  }

  public async recommendEoq(params: {
    skuId: string;
    annualDemandUnits?: number;
    orderingCostUsd?: number;
    holdingCostPct?: number;
    requestedBy?: string;
  }): Promise<Prediction> {
    const prediction = this.createPending(
      'EOQ',
      'SKU',
      params.skuId,
      params as Record<string, unknown>,
      params.requestedBy
    );
    return this.run(prediction, async () => {
      const output = await this.aiService.recommendEoq(params);
      return {
        output: output as unknown as Record<string, unknown>,
        confidence: output.confidenceScore,
      };
    });
  }

  public async predictSafetyStock(params: {
    skuId: string;
    warehouseId?: string;
    targetServiceLevel?: number;
    requestedBy?: string;
  }): Promise<Prediction> {
    const prediction = this.createPending(
      'SAFETY_STOCK',
      'SKU',
      params.skuId,
      params as Record<string, unknown>,
      params.requestedBy
    );
    return this.run(prediction, async () => {
      const output = await this.aiService.predictSafetyStock(params);
      return {
        output: output as unknown as Record<string, unknown>,
        confidence: output.confidenceScore,
      };
    });
  }

  public async predictLeadTime(params: {
    supplierId: string;
    skuId: string;
    requestedBy?: string;
  }): Promise<Prediction> {
    const prediction = this.createPending(
      'LEAD_TIME',
      'SUPPLIER',
      params.supplierId,
      params as Record<string, unknown>,
      params.requestedBy
    );
    return this.run(prediction, async () => {
      const output = await this.aiService.predictLeadTime(params);
      return {
        output: output as unknown as Record<string, unknown>,
        confidence: output.confidenceScore,
      };
    });
  }

  public async scoreSupplierRisk(params: {
    supplierId: string;
    requestedBy?: string;
  }): Promise<Prediction> {
    const prediction = this.createPending(
      'SUPPLIER_RISK',
      'SUPPLIER',
      params.supplierId,
      params as Record<string, unknown>,
      params.requestedBy
    );
    return this.run(prediction, async () => {
      const output = await this.aiService.scoreSupplierRisk(params);
      return {
        output: output as unknown as Record<string, unknown>,
        confidence: output.confidenceScore,
      };
    });
  }

  public async classifyAbc(params: {
    skuId: string;
    warehouseId?: string;
    requestedBy?: string;
  }): Promise<Prediction> {
    const prediction = this.createPending(
      'ABC_CLASSIFICATION',
      'SKU',
      params.skuId,
      params as Record<string, unknown>,
      params.requestedBy
    );
    return this.run(prediction, async () => {
      const output = await this.aiService.classifyAbc(params);
      return {
        output: output as unknown as Record<string, unknown>,
        confidence: output.confidenceScore,
      };
    });
  }

  public async optimizeSlotting(params: {
    warehouseId: string;
    limit?: number;
    requestedBy?: string;
  }): Promise<Prediction> {
    const prediction = this.createPending(
      'SLOTTING_OPTIMIZATION',
      'WAREHOUSE',
      params.warehouseId,
      params as Record<string, unknown>,
      params.requestedBy
    );
    return this.run(prediction, async () => {
      const output = await this.aiService.optimizeSlotting(params);
      return {
        output: output as unknown as Record<string, unknown>,
        confidence: output.confidenceScore,
      };
    });
  }

  public async detectAnomalies(params: {
    warehouseId?: string;
    skuId?: string;
    lookbackDays?: number;
    requestedBy?: string;
  }): Promise<Prediction> {
    const entityId = params.warehouseId ?? params.skuId ?? 'global';
    const entityType: EntityType = params.warehouseId
      ? 'WAREHOUSE'
      : params.skuId
        ? 'SKU'
        : 'WAREHOUSE';
    const prediction = this.createPending(
      'ANOMALY_DETECTION',
      entityType,
      entityId,
      params as Record<string, unknown>,
      params.requestedBy
    );
    return this.run(prediction, async () => {
      const output = await this.aiService.detectAnomalies(params);
      return {
        output: output as unknown as Record<string, unknown>,
        confidence: output.confidenceScore,
      };
    });
  }

  public async listPredictions(params: ListPredictionsParams): Promise<Prediction[]> {
    return this.repo.listPredictions(params);
  }

  public async getPredictionHistory(
    entityId: string,
    predictionType?: PredictionType,
    limit = 20
  ): Promise<Prediction[]> {
    return this.repo.listPredictions({ entityId, predictionType, limit });
  }

  public async getPredictionById(id: string): Promise<Prediction | null> {
    return this.repo.findPredictionById(id);
  }

  public async getAiServiceHealth(): Promise<
    {
      status: string;
      version: string;
      circuitState: string;
    } & Record<string, unknown>
  > {
    try {
      const health = await this.aiService.healthCheck();
      return { ...health, circuitState: 'CLOSED' };
    } catch {
      return { status: 'unhealthy', version: 'unknown', circuitState: 'OPEN' };
    }
  }
}
