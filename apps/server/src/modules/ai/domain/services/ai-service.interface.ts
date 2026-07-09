/**
 * Typed DTOs for every AI service input and output.
 * These are pure data structures — no business logic.
 */

export interface DemandForecastPoint {
  date: string; // ISO date
  predictedQty: number;
  lower80: number;
  upper80: number;
  lower95: number;
  upper95: number;
}

export interface DemandForecastOutput {
  skuId: string;
  forecastHorizonDays: number;
  forecast: DemandForecastPoint[];
  confidenceScore: number;
  modelVersion: string;
}

export interface InventoryForecastOutput {
  skuId: string;
  currentStock: number;
  projectedStockout: string | null; // ISO date or null if no stockout predicted
  daysOfSupply: number;
  safetyStockLevel: number;
  confidenceScore: number;
}

export interface ReorderPointOutput {
  skuId: string;
  reorderPoint: number;
  averageDailyDemand: number;
  leadTimeDays: number;
  safetyStock: number;
  confidenceScore: number;
}

export interface EoqOutput {
  skuId: string;
  eoqUnits: number;
  annualDemand: number;
  orderingCostPerOrder: number;
  holdingCostPerUnitPerYear: number;
  totalAnnualCost: number;
  confidenceScore: number;
}

export interface SafetyStockOutput {
  skuId: string;
  safetyStockUnits: number;
  demandVariability: number;
  leadTimeVariability: number;
  serviceLevel: number;
  confidenceScore: number;
}

export interface LeadTimePredictionOutput {
  supplierId: string;
  skuId: string;
  predictedLeadTimeDays: number;
  minDays: number;
  maxDays: number;
  confidenceScore: number;
}

export interface SupplierRiskOutput {
  supplierId: string;
  riskScore: number; // 0.0 – 1.0 (1.0 = highest risk)
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  riskFactors: string[];
  confidenceScore: number;
}

export interface AbcClassificationOutput {
  skuId: string;
  category: 'A' | 'B' | 'C';
  annualValue: number;
  cumulativePercentage: number;
  confidenceScore: number;
}

export interface SlottingOptimizationOutput {
  warehouseId: string;
  recommendations: Array<{
    skuId: string;
    currentLocation: string | null;
    recommendedLocation: string;
    reason: string;
    estimatedPickTimeReductionSeconds: number;
  }>;
  confidenceScore: number;
}

export interface AnomalyDetectionOutput {
  warehouseId: string | null;
  skuId: string | null;
  anomalies: Array<{
    entityId: string;
    entityType: string;
    anomalyType: string;
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    detectedAt: string;
    description: string;
    value: number;
    expectedRange: [number, number];
  }>;
  totalAnomaliesFound: number;
  confidenceScore: number;
}

/**
 * IAIService
 *
 * Domain port for the AI inference layer.
 * All implementations must call the FastAPI bridge — never do ML in this layer.
 */
export interface IAIService {
  forecastDemand(params: {
    skuId: string;
    warehouseId?: string;
    horizonDays?: number;
    historicalDays?: number;
  }): Promise<DemandForecastOutput>;

  forecastInventory(params: {
    skuId: string;
    warehouseId?: string;
    currentStock: number;
  }): Promise<InventoryForecastOutput>;

  predictReorderPoint(params: {
    skuId: string;
    warehouseId?: string;
    targetServiceLevel?: number;
  }): Promise<ReorderPointOutput>;

  recommendEoq(params: {
    skuId: string;
    annualDemandUnits?: number;
    orderingCostUsd?: number;
    holdingCostPct?: number;
  }): Promise<EoqOutput>;

  predictSafetyStock(params: {
    skuId: string;
    warehouseId?: string;
    targetServiceLevel?: number;
  }): Promise<SafetyStockOutput>;

  predictLeadTime(params: { supplierId: string; skuId: string }): Promise<LeadTimePredictionOutput>;

  scoreSupplierRisk(params: { supplierId: string }): Promise<SupplierRiskOutput>;

  classifyAbc(params: { skuId: string; warehouseId?: string }): Promise<AbcClassificationOutput>;

  optimizeSlotting(params: {
    warehouseId: string;
    limit?: number;
  }): Promise<SlottingOptimizationOutput>;

  detectAnomalies(params: {
    warehouseId?: string;
    skuId?: string;
    lookbackDays?: number;
  }): Promise<AnomalyDetectionOutput>;

  healthCheck(): Promise<{ status: string; version: string }>;
}
