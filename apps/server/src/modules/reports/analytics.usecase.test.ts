import { describe, it, expect, vi } from 'vitest';
import type { IAnalyticsRepository } from './application/ports/analytics.repository.port.js';
import { GetExecutiveDashboardUseCase } from './application/usecases/get-executive-dashboard.usecase.js';
import { GetInventoryReportUseCase } from './application/usecases/get-inventory-report.usecase.js';
import {
  GetInventoryAgingUseCase,
  GetInventoryTurnoverUseCase,
} from './application/usecases/get-inventory-analytics.usecase.js';
import {
  GetWarehouseSummaryUseCase,
  GetWarehouseUtilizationUseCase,
} from './application/usecases/get-warehouse-analytics.usecase.js';
import { GetCategoryDistributionUseCase } from './application/usecases/get-product-analytics.usecase.js';
import { GetStockMovementReportUseCase } from './application/usecases/get-stock-movement-report.usecase.js';
import { GetAlertReportUseCase } from './application/usecases/get-alert-report.usecase.js';
import { GetVelocityReportUseCase } from './application/usecases/get-velocity-report.usecase.js';
import {
  GetAbcAnalysisUseCase,
  GetXyzAnalysisUseCase,
} from './application/usecases/get-classification-analysis.usecase.js';
import { CsvExporter } from './infrastructure/export/csv-exporter.js';

// ─── Mock Repository ──────────────────────────────────────────────────────────

function makeRepo(overrides: Partial<IAnalyticsRepository> = {}): IAnalyticsRepository {
  return {
    getDashboardCounts: vi.fn().mockResolvedValue({
      totalProducts: 42,
      totalCategories: 8,
      totalWarehouses: 3,
      totalUnits: 15000,
      inventoryValue: 450000,
      outOfStockCount: 5,
      lowStockCount: 12,
    }),
    getDashboardMovements: vi.fn().mockResolvedValue({
      fastMovingCount: 10,
      slowMovingCount: 7,
      deadStockCount: 3,
      totalDispatched30d: 8000,
    }),
    getDashboardTopProducts: vi
      .fn()
      .mockResolvedValue([
        { productId: 'p1', sku: 'SKU-001', name: 'Widget A', totalQuantity: 500 },
      ]),
    getDashboardRecentActivities: vi.fn().mockResolvedValue([]),
    getOverallUtilization: vi.fn().mockResolvedValue(72.5),
    getOverallTurnover: vi.fn().mockResolvedValue(4.2),
    getInventorySnapshot: vi
      .fn()
      .mockResolvedValue([
        {
          productId: 'p1',
          sku: 'SKU-001',
          name: 'Widget A',
          categoryName: 'Widgets',
          totalQuantity: 500,
          locationCount: 3,
        },
      ]),
    getInventoryAging: vi.fn().mockResolvedValue([
      { ageBucket: '0-30 days', itemCount: 50, totalQuantity: 8000 },
      { ageBucket: '31-60 days', itemCount: 20, totalQuantity: 3000 },
      { ageBucket: '61-90 days', itemCount: 10, totalQuantity: 1500 },
      { ageBucket: '90+ days', itemCount: 5, totalQuantity: 500 },
    ]),
    getInventoryTurnover: vi
      .fn()
      .mockResolvedValue([
        {
          productId: 'p1',
          sku: 'SKU-001',
          name: 'Widget A',
          avgInventory: 200,
          totalDispatched: 800,
          turnoverRatio: 4.0,
        },
      ]),
    getWarehouseSummary: vi
      .fn()
      .mockResolvedValue([
        {
          warehouseId: 'w1',
          warehouseName: 'Main WH',
          totalZones: 4,
          totalLocations: 120,
          activeSKUs: 35,
          totalQuantity: 9000,
        },
      ]),
    getWarehouseUtilization: vi
      .fn()
      .mockResolvedValue([
        {
          warehouseId: 'w1',
          warehouseName: 'Main WH',
          totalLocations: 120,
          totalVolumeCapacity: 500,
          usedVolume: 360,
          utilizationPct: 72,
          totalWeightCapacity: 10000,
          usedWeight: 6500,
          weightUtilizationPct: 65,
        },
      ]),
    getProductSummary: vi
      .fn()
      .mockResolvedValue([
        {
          productId: 'p1',
          sku: 'SKU-001',
          name: 'Widget A',
          categoryName: 'Widgets',
          totalQuantity: 500,
          locationCount: 3,
          warehouseCount: 2,
        },
      ]),
    getCategoryDistribution: vi.fn().mockResolvedValue([
      { categoryId: 'c1', categoryName: 'Widgets', productCount: 10, totalQuantity: 5000 },
      { categoryId: 'c2', categoryName: 'Gadgets', productCount: 5, totalQuantity: 3000 },
    ]),
    getProductDistribution: vi.fn().mockResolvedValue([]),
    getStockMovements: vi.fn().mockResolvedValue([
      { date: '2025-06-01', receipts: 100, dispatches: 80, adjustments: 5, net: 20 },
      { date: '2025-06-02', receipts: 200, dispatches: 150, adjustments: 0, net: 50 },
    ]),
    getLowStock: vi
      .fn()
      .mockResolvedValue([
        {
          productId: 'p2',
          sku: 'SKU-002',
          name: 'Gadget B',
          categoryName: 'Gadgets',
          totalQuantity: 7,
        },
      ]),
    getOutOfStock: vi
      .fn()
      .mockResolvedValue([
        {
          productId: 'p3',
          sku: 'SKU-003',
          name: 'Tool C',
          categoryName: 'Tools',
          totalQuantity: 0,
        },
      ]),
    getDeadStock: vi
      .fn()
      .mockResolvedValue([
        {
          productId: 'p4',
          sku: 'SKU-004',
          name: 'Old Part',
          categoryName: 'Parts',
          totalQuantity: 200,
          lastMovementDate: '2024-01-01',
        },
      ]),
    getFastMovingProducts: vi
      .fn()
      .mockResolvedValue([
        {
          productId: 'p1',
          sku: 'SKU-001',
          name: 'Widget A',
          totalMoved: 300,
          velocityPerDay: 10,
          velocityClass: 'FAST',
        },
      ]),
    getSlowMovingProducts: vi
      .fn()
      .mockResolvedValue([
        {
          productId: 'p4',
          sku: 'SKU-004',
          name: 'Old Part',
          totalMoved: 2,
          velocityPerDay: 0.07,
          velocityClass: 'SLOW',
        },
      ]),
    getAbcAnalysis: vi.fn().mockResolvedValue([
      {
        productId: 'p1',
        sku: 'SKU-001',
        name: 'Widget A',
        movedQty: 800,
        cumulativePct: 72.5,
        abcClass: 'A',
      },
      {
        productId: 'p2',
        sku: 'SKU-002',
        name: 'Gadget B',
        movedQty: 200,
        cumulativePct: 90.6,
        abcClass: 'B',
      },
      {
        productId: 'p3',
        sku: 'SKU-003',
        name: 'Tool C',
        movedQty: 100,
        cumulativePct: 100,
        abcClass: 'C',
      },
    ]),
    getXyzAnalysis: vi.fn().mockResolvedValue([
      {
        productId: 'p1',
        sku: 'SKU-001',
        name: 'Widget A',
        meanDemand: 100,
        stddevDemand: 10,
        coefficientOfVariation: 0.1,
        xyzClass: 'X',
      },
      {
        productId: 'p2',
        sku: 'SKU-002',
        name: 'Gadget B',
        meanDemand: 50,
        stddevDemand: 40,
        coefficientOfVariation: 0.8,
        xyzClass: 'Y',
      },
      {
        productId: 'p3',
        sku: 'SKU-003',
        name: 'Tool C',
        meanDemand: 20,
        stddevDemand: 30,
        coefficientOfVariation: 1.5,
        xyzClass: 'Z',
      },
    ]),
    getProcurementSummary: vi.fn().mockResolvedValue({
      totalPO: 5,
      totalSpent: 10000,
      openPO: 2,
      completedPO: 3,
    }),
    getSupplierPerformanceMetrics: vi.fn().mockResolvedValue([]),
    getWESMetrics: vi.fn().mockResolvedValue({
      pickAccuracy: 98.5,
      avgPickTime: 120,
      avgPickLines: 4.2,
      cartonsPerShipment: 1.8,
      reservationExpiryRate: 2.1,
      avgDispatchTime: 360,
      operatorProductivity: [],
      warehouseThroughput: 15,
      dockUtilization: { receiptsCount: 10, dispatchesCount: 15 },
      avgTravelDistance: 45,
      openPickTasks: 5,
      completedPickTasks: 45,
      cancelledPickTasks: 2,
    }),
    getSalesMetrics: vi.fn().mockResolvedValue({
      dailyOrders: [],
      orderFulfillmentRate: 95.0,
      perfectOrderPercentage: 90.0,
      averageFulfillmentTime: 86400,
      averagePickingTime: 120,
      averagePackingTime: 300,
      averageShippingTime: 1800,
      onTimeDelivery: 98.0,
      topCustomers: [],
      customerOrderValue: [],
      backorderRate: 5.0,
      returnRate: 1.2,
      orderAging: [],
    }),
    ...overrides,
  };
}

// ─── Executive Dashboard ──────────────────────────────────────────────────────

describe('GetExecutiveDashboardUseCase', () => {
  it('should return all 15 KPIs with chart dataset', async () => {
    const uc = new GetExecutiveDashboardUseCase(makeRepo());
    const result = await uc.execute();

    expect(result.summary.totalProducts).toBe(42);
    expect(result.summary.totalInventoryUnits).toBe(15000);
    expect(result.summary.warehouseUtilizationPct).toBe(72.5);
    expect(result.summary.inventoryTurnover).toBe(4.2);
    expect(result.summary.topProducts).toHaveLength(1);
    expect(result.chart.labels).toHaveLength(6);
    expect(result.generatedAt).toBeTruthy();
  });

  it('should return zero-safe values when inventory is empty', async () => {
    const repo = makeRepo({
      getDashboardCounts: vi.fn().mockResolvedValue({
        totalProducts: 0,
        totalCategories: 0,
        totalWarehouses: 0,
        totalUnits: 0,
        inventoryValue: 0,
        outOfStockCount: 0,
        lowStockCount: 0,
      }),
      getDashboardMovements: vi.fn().mockResolvedValue({
        fastMovingCount: 0,
        slowMovingCount: 0,
        deadStockCount: 0,
        totalDispatched30d: 0,
      }),
      getDashboardTopProducts: vi.fn().mockResolvedValue([]),
      getDashboardRecentActivities: vi.fn().mockResolvedValue([]),
      getOverallUtilization: vi.fn().mockResolvedValue(0),
      getOverallTurnover: vi.fn().mockResolvedValue(0),
    });
    const uc = new GetExecutiveDashboardUseCase(repo);
    const result = await uc.execute();
    expect(result.summary.totalProducts).toBe(0);
    expect(result.summary.inventoryTurnover).toBe(0);
  });
});

// ─── Inventory Report ─────────────────────────────────────────────────────────

describe('GetInventoryReportUseCase', () => {
  it('should aggregate total quantity across all products', async () => {
    const uc = new GetInventoryReportUseCase(makeRepo());
    const result = await uc.execute({});
    expect(result.summary.totalSKUs).toBe(1);
    expect(result.summary.totalQuantity).toBe(500);
    expect(result.chart.datasets[0].data).toHaveLength(1);
  });
});

// ─── Inventory Aging ─────────────────────────────────────────────────────────

describe('GetInventoryAgingUseCase', () => {
  it('should return 4 age buckets with chart labels', async () => {
    const uc = new GetInventoryAgingUseCase(makeRepo());
    const result = await uc.execute({});
    expect(result.summary.buckets).toHaveLength(4);
    expect(result.chart.labels).toEqual(['0-30 days', '31-60 days', '61-90 days', '90+ days']);
    expect(result.summary.totalItems).toBe(85);
  });
});

// ─── Inventory Turnover ───────────────────────────────────────────────────────

describe('GetInventoryTurnoverUseCase', () => {
  it('should compute average turnover ratio', async () => {
    const uc = new GetInventoryTurnoverUseCase(makeRepo());
    const result = await uc.execute({});
    expect(result.summary.avgTurnover).toBe(4);
    expect(result.chart.datasets[0].label).toBe('Turnover Ratio');
  });
});

// ─── Warehouse Summary ────────────────────────────────────────────────────────

describe('GetWarehouseSummaryUseCase', () => {
  it('should return warehouse list with chart', async () => {
    const uc = new GetWarehouseSummaryUseCase(makeRepo());
    const result = await uc.execute({});
    expect(result.summary.warehouses).toHaveLength(1);
    expect(result.chart.labels).toEqual(['Main WH']);
    expect(result.chart.datasets).toHaveLength(2);
  });
});

// ─── Warehouse Utilization ────────────────────────────────────────────────────

describe('GetWarehouseUtilizationUseCase', () => {
  it('should return per-warehouse utilization with traffic-light colors', async () => {
    const uc = new GetWarehouseUtilizationUseCase(makeRepo());
    const result = await uc.execute({});
    expect(result.summary.overallUtilizationPct).toBe(72);
    // 72% should be amber (#F59E0B)
    expect(result.chart.datasets[0].backgroundColor![0]).toBe('#F59E0B');
  });

  it('should return red color for warehouses >= 90% utilization', async () => {
    const repo = makeRepo({
      getWarehouseUtilization: vi
        .fn()
        .mockResolvedValue([
          {
            warehouseId: 'w1',
            warehouseName: 'Full WH',
            totalLocations: 10,
            totalVolumeCapacity: 100,
            usedVolume: 95,
            utilizationPct: 95,
            totalWeightCapacity: 1000,
            usedWeight: 900,
            weightUtilizationPct: 90,
          },
        ]),
    });
    const uc = new GetWarehouseUtilizationUseCase(repo);
    const result = await uc.execute({});
    expect(result.chart.datasets[0].backgroundColor![0]).toBe('#EF4444');
  });
});

// ─── Category Distribution ────────────────────────────────────────────────────

describe('GetCategoryDistributionUseCase', () => {
  it('should return category breakdown with chart', async () => {
    const uc = new GetCategoryDistributionUseCase(makeRepo());
    const result = await uc.execute({});
    expect(result.summary.totalCategories).toBe(2);
    expect(result.summary.totalQuantity).toBe(8000);
    expect(result.chart.labels).toEqual(['Widgets', 'Gadgets']);
  });
});

// ─── Stock Movement Report ────────────────────────────────────────────────────

describe('GetStockMovementReportUseCase', () => {
  it('should sum totals across days', async () => {
    const uc = new GetStockMovementReportUseCase(makeRepo());
    const result = await uc.execute({});
    expect(result.summary.totalReceipts).toBe(300);
    expect(result.summary.totalDispatches).toBe(230);
    expect(result.summary.totalNet).toBe(70);
    expect(result.chart.datasets).toHaveLength(3);
  });
});

// ─── Alert Report ─────────────────────────────────────────────────────────────

describe('GetAlertReportUseCase', () => {
  const uc = new GetAlertReportUseCase(makeRepo());

  it('executeLowStock should return items below threshold', async () => {
    const result = await uc.executeLowStock({}, 10);
    expect(result.summary.count).toBe(1);
    expect(result.summary.threshold).toBe(10);
    expect(result.summary.items[0].sku).toBe('SKU-002');
  });

  it('executeOutOfStock should return zero-quantity products', async () => {
    const result = await uc.executeOutOfStock({});
    expect(result.summary.count).toBe(1);
    expect(result.summary.items[0].sku).toBe('SKU-003');
  });

  it('executeDeadStock should include lastMovementDate', async () => {
    const result = await uc.executeDeadStock({});
    expect(result.summary.totalDeadQuantity).toBe(200);
    expect(result.summary.items[0].lastMovementDate).toBe('2024-01-01');
  });
});

// ─── Velocity Report ──────────────────────────────────────────────────────────

describe('GetVelocityReportUseCase', () => {
  const uc = new GetVelocityReportUseCase(makeRepo());

  it('executeFastMoving should return FAST-classified products', async () => {
    const result = await uc.executeFastMoving({}, 1.0);
    expect(result.summary.items[0].velocityClass).toBe('FAST');
    expect(result.summary.items[0].velocityPerDay).toBe(10);
  });

  it('executeSlowMoving should return SLOW-classified products', async () => {
    const result = await uc.executeSlowMoving({}, 0.1);
    expect(result.summary.items[0].velocityClass).toBe('SLOW');
    expect(result.summary.items[0].velocityPerDay).toBeLessThan(0.1);
  });
});

// ─── ABC Analysis ─────────────────────────────────────────────────────────────

describe('GetAbcAnalysisUseCase', () => {
  it('should split products into A, B, C classes', async () => {
    const uc = new GetAbcAnalysisUseCase(makeRepo());
    const result = await uc.execute({});
    expect(result.summary.classA.count).toBe(1);
    expect(result.summary.classB.count).toBe(1);
    expect(result.summary.classC.count).toBe(1);
    expect(result.chart.labels[0]).toContain('Class A');
  });
});

// ─── XYZ Analysis ─────────────────────────────────────────────────────────────

describe('GetXyzAnalysisUseCase', () => {
  it('should split products into X, Y, Z classes', async () => {
    const uc = new GetXyzAnalysisUseCase(makeRepo());
    const result = await uc.execute({});
    expect(result.summary.classX.count).toBe(1);
    expect(result.summary.classY.count).toBe(1);
    expect(result.summary.classZ.count).toBe(1);
    expect(result.chart.labels[0]).toContain('Class X');
  });
});

// ─── CSV Exporter ─────────────────────────────────────────────────────────────

describe('CsvExporter', () => {
  it('should produce RFC 4180 compliant CSV', () => {
    const csv = CsvExporter.export(
      ['sku', 'name', 'quantity'],
      [
        { sku: 'SKU-001', name: 'Widget A', quantity: 100 },
        { sku: 'SKU-002', name: 'Gadget, Pro', quantity: 50 },
        { sku: 'SKU-003', name: 'Tool "X"', quantity: 25 },
      ]
    );
    const lines = csv.split('\r\n');
    expect(lines[0]).toBe('sku,name,quantity');
    expect(lines[2]).toContain('"Gadget, Pro"'); // comma in field → quoted
    expect(lines[3]).toContain('"Tool ""X"""'); // quote in field → doubled
  });

  it('should handle empty rows gracefully', () => {
    const csv = CsvExporter.export(['sku', 'name'], []);
    expect(csv).toBe('sku,name\r\n');
  });

  it('should handle null/undefined field values as empty strings', () => {
    const csv = CsvExporter.export(['sku', 'qty'], [{ sku: 'SKU-X', qty: null }]);
    expect(csv).toBe('sku,qty\r\nSKU-X,');
  });
});
