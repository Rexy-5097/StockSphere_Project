// ─── Shared Filter Input ──────────────────────────────────────────────────────

export interface AnalyticsDateFilter {
  from?: string; // ISO8601 — defaults to 30 days ago
  to?: string; // ISO8601 — defaults to now
  warehouseId?: string;
  categoryId?: string;
  productId?: string;
}

// ─── Chart.js-Compatible DTO ──────────────────────────────────────────────────

export interface ChartDataset {
  labels: string[];
  datasets: {
    label: string;
    data: number[];
    backgroundColor?: string[];
    borderColor?: string[];
  }[];
}

export interface AnalyticsResponse<T> {
  summary: T;
  chart: ChartDataset;
  generatedAt: string;
  filters: AnalyticsDateFilter;
}

// ─── Raw Repository Result Types ──────────────────────────────────────────────

export interface DashboardMetricsRaw {
  totalProducts: number;
  totalCategories: number;
  totalWarehouses: number;
  totalUnits: number;
  inventoryValue: number;
  outOfStockCount: number;
  lowStockCount: number;
}

export interface DashboardMovementRaw {
  fastMovingCount: number;
  slowMovingCount: number;
  deadStockCount: number;
  totalDispatched30d: number;
}

export interface DashboardTopProduct {
  productId: string;
  sku: string;
  name: string;
  totalQuantity: number;
}

export interface DashboardRecentActivity {
  id: string;
  transactionTime: string;
  productId: string;
  sku: string;
  adjustmentReason: string;
  quantity: number;
}

export interface InventorySnapshotRow {
  productId: string;
  sku: string;
  name: string;
  categoryName: string;
  totalQuantity: number;
  locationCount: number;
}

export interface AgingBucketRow {
  ageBucket: string;
  itemCount: number;
  totalQuantity: number;
}

export interface TurnoverRow {
  productId: string;
  sku: string;
  name: string;
  avgInventory: number;
  totalDispatched: number;
  turnoverRatio: number;
}

export interface WarehouseSummaryRow {
  warehouseId: string;
  warehouseName: string;
  totalZones: number;
  totalLocations: number;
  activeSKUs: number;
  totalQuantity: number;
}

export interface UtilizationRow {
  warehouseId: string;
  warehouseName: string;
  totalLocations: number;
  totalVolumeCapacity: number;
  usedVolume: number;
  utilizationPct: number;
  totalWeightCapacity: number;
  usedWeight: number;
  weightUtilizationPct: number;
}

export interface ProductSummaryRow {
  productId: string;
  sku: string;
  name: string;
  categoryName: string;
  totalQuantity: number;
  locationCount: number;
  warehouseCount: number;
}

export interface CategoryDistributionRow {
  categoryId: string;
  categoryName: string;
  productCount: number;
  totalQuantity: number;
}

export interface MovementDayRow {
  date: string;
  receipts: number;
  dispatches: number;
  adjustments: number;
  net: number;
}

export interface AlertRow {
  productId: string;
  sku: string;
  name: string;
  categoryName: string;
  totalQuantity: number;
}

export interface DeadStockRow {
  productId: string;
  sku: string;
  name: string;
  categoryName: string;
  totalQuantity: number;
  lastMovementDate: string | null;
}

export interface VelocityRow {
  productId: string;
  sku: string;
  name: string;
  totalMoved: number;
  velocityPerDay: number;
  velocityClass: 'FAST' | 'SLOW';
}

export interface AbcRow {
  productId: string;
  sku: string;
  name: string;
  movedQty: number;
  cumulativePct: number;
  abcClass: 'A' | 'B' | 'C';
}

export interface XyzRow {
  productId: string;
  sku: string;
  name: string;
  meanDemand: number;
  stddevDemand: number;
  coefficientOfVariation: number;
  xyzClass: 'X' | 'Y' | 'Z';
}

export interface ProductDistributionRow {
  warehouseId: string;
  warehouseName: string;
  locationCode: string;
  quantity: number;
  lotNumber: string | null;
}

// ─── Warehouse Utilization Summary ────────────────────────────────────────────

export interface WarehouseUtilizationSummary {
  warehouses: UtilizationRow[];
  overallUtilizationPct: number;
}

// ─── Executive Dashboard Summary ─────────────────────────────────────────────

export interface ExecutiveDashboardSummary {
  totalProducts: number;
  totalCategories: number;
  totalWarehouses: number;
  totalInventoryUnits: number;
  inventoryValue: number;
  lowStockCount: number;
  outOfStockCount: number;
  deadStockCount: number;
  fastMovingCount: number;
  slowMovingCount: number;
  warehouseUtilizationPct: number;
  inventoryTurnover: number;
  topProducts: DashboardTopProduct[];
  recentActivities: DashboardRecentActivity[];
}

export interface WESMetrics {
  pickAccuracy: number;
  avgPickTime: number;
  avgPickLines: number;
  cartonsPerShipment: number;
  reservationExpiryRate: number;
  avgDispatchTime: number;
  operatorProductivity: { operatorId: string; tasksCompleted: number; avgDuration: number }[];
  warehouseThroughput: number;
  dockUtilization: { receiptsCount: number; dispatchesCount: number };
  avgTravelDistance: number;
  openPickTasks: number;
  completedPickTasks: number;
  cancelledPickTasks: number;
}

export interface SalesMetrics {
  dailyOrders: { date: string; count: number }[];
  orderFulfillmentRate: number;
  perfectOrderPercentage: number;
  averageFulfillmentTime: number;
  averagePickingTime: number;
  averagePackingTime: number;
  averageShippingTime: number;
  onTimeDelivery: number;
  topCustomers: { name: string; totalSpend: number }[];
  customerOrderValue: { customerId: string; averageValue: number }[];
  backorderRate: number;
  returnRate: number;
  orderAging: { orderId: string; orderNumber: string; status: string; ageDays: number }[];
}
