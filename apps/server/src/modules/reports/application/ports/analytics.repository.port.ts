import type {
  DashboardMetricsRaw,
  DashboardMovementRaw,
  DashboardTopProduct,
  DashboardRecentActivity,
  InventorySnapshotRow,
  AgingBucketRow,
  TurnoverRow,
  WarehouseSummaryRow,
  UtilizationRow,
  ProductSummaryRow,
  CategoryDistributionRow,
  MovementDayRow,
  AlertRow,
  DeadStockRow,
  VelocityRow,
  AbcRow,
  XyzRow,
  ProductDistributionRow,
  AnalyticsDateFilter,
  WESMetrics,
  SalesMetrics,
} from '../dtos/analytics.dto.js';

/**
 * IAnalyticsRepository — Read-Only Port
 *
 * This interface belongs to the application layer (hexagonal port).
 * Infrastructure adapts to this contract. Use cases depend only on this port.
 * All methods are strictly read-only — no side effects permitted.
 */
export interface IAnalyticsRepository {
  // ── Dashboard ──────────────────────────────────────────────────────────────

  /** Returns dimension counts (products, categories, warehouses) in one query */
  getDashboardCounts(): Promise<DashboardMetricsRaw>;

  /** Returns movement-based analytics metrics for the last 30 days */
  getDashboardMovements(lowStockThreshold: number): Promise<DashboardMovementRaw>;

  /** Returns top 10 products by current stock quantity */
  getDashboardTopProducts(): Promise<DashboardTopProduct[]>;

  /** Returns 10 most recent inventory ledger activities */
  getDashboardRecentActivities(): Promise<DashboardRecentActivity[]>;

  /** Returns overall warehouse utilization percentage */
  getOverallUtilization(): Promise<number>;

  /** Returns inventory turnover ratio for the last 30 days */
  getOverallTurnover(): Promise<number>;

  // ── Inventory ──────────────────────────────────────────────────────────────

  /** Current stock snapshot grouped by product with location count */
  getInventorySnapshot(filters: AnalyticsDateFilter): Promise<InventorySnapshotRow[]>;

  /** Stock grouped into aging buckets (0-30, 31-60, 61-90, 90+ days) */
  getInventoryAging(filters: AnalyticsDateFilter): Promise<AgingBucketRow[]>;

  /** Turnover ratio per product (dispatched / avg inventory) */
  getInventoryTurnover(filters: AnalyticsDateFilter): Promise<TurnoverRow[]>;

  // ── Warehouse ─────────────────────────────────────────────────────────────

  /** Per-warehouse: zone count, location count, SKU count, total quantity */
  getWarehouseSummary(filters: AnalyticsDateFilter): Promise<WarehouseSummaryRow[]>;

  /** Per-warehouse volume and weight utilization percentages */
  getWarehouseUtilization(filters: AnalyticsDateFilter): Promise<UtilizationRow[]>;

  // ── Product & Category ────────────────────────────────────────────────────

  /** Per-product: total quantity, active location count, warehouse spread */
  getProductSummary(filters: AnalyticsDateFilter): Promise<ProductSummaryRow[]>;

  /** Per-category: product count and total inventory quantity */
  getCategoryDistribution(filters: AnalyticsDateFilter): Promise<CategoryDistributionRow[]>;

  /** Distribution of a specific product across warehouse locations */
  getProductDistribution(productId: string): Promise<ProductDistributionRow[]>;

  // ── Movements ─────────────────────────────────────────────────────────────

  /** Daily ledger movement summary (receipts, dispatches, adjustments, net) */
  getStockMovements(filters: AnalyticsDateFilter): Promise<MovementDayRow[]>;

  // ── Alerts ────────────────────────────────────────────────────────────────

  /** Products below the low stock threshold */
  getLowStock(threshold: number, filters: AnalyticsDateFilter): Promise<AlertRow[]>;

  /** Products with zero total quantity */
  getOutOfStock(filters: AnalyticsDateFilter): Promise<AlertRow[]>;

  /** Products with stock > 0 but zero ledger movements in the date range */
  getDeadStock(filters: AnalyticsDateFilter): Promise<DeadStockRow[]>;

  // ── Velocity ──────────────────────────────────────────────────────────────

  /** Products classified as fast-moving (> threshold velocity/day) */
  getFastMovingProducts(filters: AnalyticsDateFilter, threshold: number): Promise<VelocityRow[]>;

  /** Products classified as slow-moving (< threshold velocity/day) */
  getSlowMovingProducts(filters: AnalyticsDateFilter, threshold: number): Promise<VelocityRow[]>;

  // ── Classification ────────────────────────────────────────────────────────

  /** ABC Pareto analysis via cumulative window function */
  getAbcAnalysis(filters: AnalyticsDateFilter): Promise<AbcRow[]>;

  /** XYZ demand variability analysis (coefficient of variation) */
  getXyzAnalysis(filters: AnalyticsDateFilter): Promise<XyzRow[]>;

  // ── Procurement ────────────────────────────────────────────────────────────

  /** Exposes overall spend, PO counts, and status aggregations */
  getProcurementSummary(filters: AnalyticsDateFilter): Promise<{
    totalPO: number;
    totalSpent: number;
    openPO: number;
    completedPO: number;
  }>;

  /** Exposes per-supplier delivery times, value check-in and fill rates */
  getSupplierPerformanceMetrics(filters: AnalyticsDateFilter): Promise<
    {
      supplierId: string;
      legalName: string;
      supplierCode: string;
      totalPO: number;
      totalReceivedValue: number;
      leadTimeDays: number;
      fillRate: number;
    }[]
  >;

  /** Returns performance metrics and counts for WES operations */
  getWESMetrics(filters: AnalyticsDateFilter): Promise<WESMetrics>;

  /** Returns performance metrics, order fulfillments and customer stats for Sales */
  getSalesMetrics(filters: AnalyticsDateFilter): Promise<SalesMetrics>;
}
