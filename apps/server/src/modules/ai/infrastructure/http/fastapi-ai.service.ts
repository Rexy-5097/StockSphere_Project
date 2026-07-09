import { IAIService } from '../../domain/services/ai-service.interface.js';
import type {
  DemandForecastOutput,
  InventoryForecastOutput,
  ReorderPointOutput,
  EoqOutput,
  SafetyStockOutput,
  LeadTimePredictionOutput,
  SupplierRiskOutput,
  AbcClassificationOutput,
  SlottingOptimizationOutput,
  AnomalyDetectionOutput,
} from '../../domain/services/ai-service.interface.js';
import { AiHttpClient } from './ai-http.client.js';

/**
 * FastApiAiService
 *
 * Infrastructure adapter implementing the IAIService domain port.
 * Delegates all ML inference to the FastAPI microservice via AiHttpClient.
 * No business logic here — only typed DTO mapping.
 */
export class FastApiAiService implements IAIService {
  constructor(private readonly client: AiHttpClient) {}

  public async forecastDemand(params: {
    skuId: string;
    warehouseId?: string;
    horizonDays?: number;
    historicalDays?: number;
  }): Promise<DemandForecastOutput> {
    return this.client.post<typeof params, DemandForecastOutput>('/forecast/demand', params);
  }

  public async forecastInventory(params: {
    skuId: string;
    warehouseId?: string;
    currentStock: number;
  }): Promise<InventoryForecastOutput> {
    return this.client.post<typeof params, InventoryForecastOutput>('/forecast/inventory', params);
  }

  public async predictReorderPoint(params: {
    skuId: string;
    warehouseId?: string;
    targetServiceLevel?: number;
  }): Promise<ReorderPointOutput> {
    return this.client.post<typeof params, ReorderPointOutput>('/predict/reorder-point', params);
  }

  public async recommendEoq(params: {
    skuId: string;
    annualDemandUnits?: number;
    orderingCostUsd?: number;
    holdingCostPct?: number;
  }): Promise<EoqOutput> {
    return this.client.post<typeof params, EoqOutput>('/predict/eoq', params);
  }

  public async predictSafetyStock(params: {
    skuId: string;
    warehouseId?: string;
    targetServiceLevel?: number;
  }): Promise<SafetyStockOutput> {
    return this.client.post<typeof params, SafetyStockOutput>('/predict/safety-stock', params);
  }

  public async predictLeadTime(params: {
    supplierId: string;
    skuId: string;
  }): Promise<LeadTimePredictionOutput> {
    return this.client.post<typeof params, LeadTimePredictionOutput>('/predict/lead-time', params);
  }

  public async scoreSupplierRisk(params: { supplierId: string }): Promise<SupplierRiskOutput> {
    return this.client.post<typeof params, SupplierRiskOutput>('/predict/supplier-risk', params);
  }

  public async classifyAbc(params: {
    skuId: string;
    warehouseId?: string;
  }): Promise<AbcClassificationOutput> {
    return this.client.post<typeof params, AbcClassificationOutput>(
      '/predict/abc-classification',
      params
    );
  }

  public async optimizeSlotting(params: {
    warehouseId: string;
    limit?: number;
  }): Promise<SlottingOptimizationOutput> {
    return this.client.post<typeof params, SlottingOptimizationOutput>(
      '/optimize/slotting',
      params
    );
  }

  public async detectAnomalies(params: {
    warehouseId?: string;
    skuId?: string;
    lookbackDays?: number;
  }): Promise<AnomalyDetectionOutput> {
    return this.client.post<typeof params, AnomalyDetectionOutput>('/detect/anomalies', params);
  }

  public async healthCheck(): Promise<{ status: string; version: string }> {
    return this.client.get<{ status: string; version: string }>('/health');
  }
}
