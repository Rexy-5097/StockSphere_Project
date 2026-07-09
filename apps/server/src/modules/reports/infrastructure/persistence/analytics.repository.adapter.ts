import { sql } from 'drizzle-orm';
import { db as rawDb } from '../../../../core/database/db.js';
import { mapDatabaseException } from '../../../../core/database/database-exception.mapper.js';
import type { IAnalyticsRepository } from '../../application/ports/analytics.repository.port.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
const db = {
  execute: async (...args: any[]): Promise<any> => {
    try {
      return await (rawDb.execute as any)(...args);
    } catch (error) {
      mapDatabaseException(error);
    }
  },
} as unknown as typeof rawDb;
/* eslint-enable @typescript-eslint/no-explicit-any */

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
} from '../../application/dtos/analytics.dto.js';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function resolveFrom(from?: string): Date {
  if (from) return new Date(from);
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return d;
}

function resolveTo(to?: string): Date {
  return to ? new Date(to) : new Date();
}

// ─── Adapter ──────────────────────────────────────────────────────────────────

export class AnalyticsRepositoryAdapter implements IAnalyticsRepository {
  // ── Dashboard — 3 optimized round trips ───────────────────────────────────

  public async getDashboardCounts(): Promise<DashboardMetricsRaw> {
    const [row] = await db.execute<{
      total_products: string;
      total_categories: string;
      total_warehouses: string;
      total_units: string;
      inventory_value: string;
      out_of_stock_count: string;
      low_stock_count: string;
    }>(sql`
      SELECT
        (SELECT COUNT(*) FROM products WHERE deleted_at IS NULL)::int    AS total_products,
        (SELECT COUNT(*) FROM categories WHERE deleted_at IS NULL)::int  AS total_categories,
        (SELECT COUNT(*) FROM warehouses WHERE deleted_at IS NULL)::int  AS total_warehouses,
        COALESCE((
          SELECT SUM(si.quantity) FROM stock_items si
        ), 0)::numeric AS total_units,
        COALESCE((
          SELECT SUM(si.quantity * p.unit_volume)
          FROM stock_items si
          JOIN products p ON p.id = si.product_id
        ), 0)::numeric AS inventory_value,
        (
          SELECT COUNT(*) FROM (
            SELECT product_id FROM stock_items
            GROUP BY product_id
            HAVING SUM(quantity) = 0
          ) z
        )::int AS out_of_stock_count,
        (
          SELECT COUNT(*) FROM (
            SELECT product_id FROM stock_items
            GROUP BY product_id
            HAVING SUM(quantity) > 0 AND SUM(quantity) < 10
          ) l
        )::int AS low_stock_count
    `);

    return {
      totalProducts: Number(row.total_products),
      totalCategories: Number(row.total_categories),
      totalWarehouses: Number(row.total_warehouses),
      totalUnits: Number(row.total_units),
      inventoryValue: Number(row.inventory_value),
      outOfStockCount: Number(row.out_of_stock_count),
      lowStockCount: Number(row.low_stock_count),
    };
  }

  public async getDashboardMovements(_lowStockThreshold: number): Promise<DashboardMovementRaw> {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);

    const [row] = await db.execute<{
      fast_moving_count: string;
      slow_moving_count: string;
      dead_stock_count: string;
      total_dispatched_30d: string;
    }>(sql`
      WITH dispatched AS (
        SELECT product_id, SUM(quantity) AS dispatched_qty
        FROM inventory_ledger
        WHERE adjustment_reason = 'DISPATCH'
          AND transaction_time >= ${cutoff}
        GROUP BY product_id
      ),
      velocity AS (
        SELECT
          product_id,
          dispatched_qty,
          dispatched_qty / 30.0 AS velocity_per_day
        FROM dispatched
      ),
      dead AS (
        SELECT si.product_id
        FROM stock_items si
        WHERE si.quantity > 0
          AND si.product_id NOT IN (
            SELECT DISTINCT product_id FROM inventory_ledger
            WHERE transaction_time >= ${cutoff}
          )
        GROUP BY si.product_id
      )
      SELECT
        COUNT(CASE WHEN v.velocity_per_day > 1.0 THEN 1 END)::int  AS fast_moving_count,
        COUNT(CASE WHEN v.velocity_per_day < 0.1 THEN 1 END)::int  AS slow_moving_count,
        (SELECT COUNT(*) FROM dead)::int                           AS dead_stock_count,
        COALESCE(SUM(v.dispatched_qty), 0)::numeric               AS total_dispatched_30d
      FROM velocity v
    `);

    return {
      fastMovingCount: Number(row.fast_moving_count),
      slowMovingCount: Number(row.slow_moving_count),
      deadStockCount: Number(row.dead_stock_count),
      totalDispatched30d: Number(row.total_dispatched_30d),
    };
  }

  public async getDashboardTopProducts(): Promise<DashboardTopProduct[]> {
    const rows = await db.execute<{
      product_id: string;
      sku: string;
      name: string;
      total_quantity: string;
    }>(sql`
      SELECT si.product_id, p.sku, p.name,
        SUM(si.quantity)::numeric AS total_quantity
      FROM stock_items si
      JOIN products p ON p.id = si.product_id
      WHERE p.deleted_at IS NULL
      GROUP BY si.product_id, p.sku, p.name
      ORDER BY total_quantity DESC
      LIMIT 10
    `);

    return rows.map((r) => ({
      productId: r.product_id,
      sku: r.sku,
      name: r.name,
      totalQuantity: Number(r.total_quantity),
    }));
  }

  public async getDashboardRecentActivities(): Promise<DashboardRecentActivity[]> {
    const rows = await db.execute<{
      id: string;
      transaction_time: string;
      product_id: string;
      sku: string;
      adjustment_reason: string;
      quantity: string;
    }>(sql`
      SELECT il.id, il.transaction_time, il.product_id, p.sku,
        il.adjustment_reason, il.quantity::numeric AS quantity
      FROM inventory_ledger il
      JOIN products p ON p.id = il.product_id
      ORDER BY il.transaction_time DESC
      LIMIT 10
    `);

    return rows.map((r) => ({
      id: r.id,
      transactionTime: r.transaction_time,
      productId: r.product_id,
      sku: r.sku,
      adjustmentReason: r.adjustment_reason,
      quantity: Number(r.quantity),
    }));
  }

  public async getOverallUtilization(): Promise<number> {
    const [row] = await db.execute<{ utilization_pct: string }>(sql`
      SELECT ROUND(
        COALESCE(SUM(si.quantity * p.unit_volume), 0) /
        NULLIF(SUM(l.max_volume), 0) * 100, 2
      )::numeric AS utilization_pct
      FROM warehouses w
      JOIN zones z ON z.warehouse_id = w.id
      JOIN locations l ON l.zone_id = z.id
      LEFT JOIN stock_items si ON si.location_id = l.id
      LEFT JOIN products p ON p.id = si.product_id
      WHERE w.deleted_at IS NULL AND l.deleted_at IS NULL
    `);
    return Number(row?.utilization_pct ?? 0);
  }

  public async getOverallTurnover(): Promise<number> {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);

    const [row] = await db.execute<{ turnover: string }>(sql`
      WITH avg_inv AS (
        SELECT AVG(quantity)::numeric AS avg_qty FROM stock_items
      ),
      dispatched AS (
        SELECT COALESCE(SUM(quantity), 0)::numeric AS total FROM inventory_ledger
        WHERE adjustment_reason = 'DISPATCH' AND transaction_time >= ${cutoff}
      )
      SELECT ROUND(d.total / NULLIF(a.avg_qty, 0), 2)::numeric AS turnover
      FROM avg_inv a, dispatched d
    `);
    return Number(row?.turnover ?? 0);
  }

  // ── Inventory ─────────────────────────────────────────────────────────────

  public async getInventorySnapshot(filters: AnalyticsDateFilter): Promise<InventorySnapshotRow[]> {
    const rows = await db.execute<{
      product_id: string;
      sku: string;
      name: string;
      category_name: string;
      total_quantity: string;
      location_count: string;
    }>(sql`
      SELECT
        p.id AS product_id, p.sku, p.name,
        c.name AS category_name,
        COALESCE(SUM(si.quantity), 0)::numeric AS total_quantity,
        COUNT(DISTINCT si.location_id)::int     AS location_count
      FROM products p
      JOIN categories c ON c.id = p.category_id
      LEFT JOIN stock_items si ON si.product_id = p.id
      WHERE p.deleted_at IS NULL
        AND (${filters.categoryId ? sql`p.category_id = ${filters.categoryId}` : sql`TRUE`})
      GROUP BY p.id, p.sku, p.name, c.name
      ORDER BY total_quantity DESC
    `);

    return rows.map((r) => ({
      productId: r.product_id,
      sku: r.sku,
      name: r.name,
      categoryName: r.category_name,
      totalQuantity: Number(r.total_quantity),
      locationCount: Number(r.location_count),
    }));
  }

  public async getInventoryAging(_filters: AnalyticsDateFilter): Promise<AgingBucketRow[]> {
    const rows = await db.execute<{
      age_bucket: string;
      item_count: string;
      total_quantity: string;
    }>(sql`
      SELECT
        CASE
          WHEN NOW() - received_date <= INTERVAL '30 days' THEN '0-30 days'
          WHEN NOW() - received_date <= INTERVAL '60 days' THEN '31-60 days'
          WHEN NOW() - received_date <= INTERVAL '90 days' THEN '61-90 days'
          ELSE '90+ days'
        END AS age_bucket,
        COUNT(DISTINCT si.id)::int         AS item_count,
        COALESCE(SUM(si.quantity), 0)::numeric AS total_quantity
      FROM stock_items si
      WHERE si.quantity > 0
      GROUP BY age_bucket
      ORDER BY MIN(NOW() - received_date)
    `);

    return rows.map((r) => ({
      ageBucket: r.age_bucket,
      itemCount: Number(r.item_count),
      totalQuantity: Number(r.total_quantity),
    }));
  }

  public async getInventoryTurnover(filters: AnalyticsDateFilter): Promise<TurnoverRow[]> {
    const from = resolveFrom(filters.from);
    const to = resolveTo(filters.to);

    const rows = await db.execute<{
      product_id: string;
      sku: string;
      name: string;
      avg_inventory: string;
      total_dispatched: string;
      turnover_ratio: string;
    }>(sql`
      WITH avg_inv AS (
        SELECT product_id, AVG(quantity)::numeric AS avg_qty
        FROM stock_items
        GROUP BY product_id
      ),
      dispatched AS (
        SELECT product_id, SUM(quantity)::numeric AS total_qty
        FROM inventory_ledger
        WHERE adjustment_reason = 'DISPATCH'
          AND transaction_time BETWEEN ${from} AND ${to}
        GROUP BY product_id
      )
      SELECT
        p.id AS product_id, p.sku, p.name,
        COALESCE(a.avg_qty, 0)       AS avg_inventory,
        COALESCE(d.total_qty, 0)     AS total_dispatched,
        ROUND(COALESCE(d.total_qty, 0) / NULLIF(a.avg_qty, 0), 2) AS turnover_ratio
      FROM products p
      LEFT JOIN avg_inv a ON a.product_id = p.id
      LEFT JOIN dispatched d ON d.product_id = p.id
      WHERE p.deleted_at IS NULL
      ORDER BY turnover_ratio DESC NULLS LAST
    `);

    return rows.map((r) => ({
      productId: r.product_id,
      sku: r.sku,
      name: r.name,
      avgInventory: Number(r.avg_inventory),
      totalDispatched: Number(r.total_dispatched),
      turnoverRatio: Number(r.turnover_ratio),
    }));
  }

  // ── Warehouse ─────────────────────────────────────────────────────────────

  public async getWarehouseSummary(_filters: AnalyticsDateFilter): Promise<WarehouseSummaryRow[]> {
    const rows = await db.execute<{
      warehouse_id: string;
      warehouse_name: string;
      total_zones: string;
      total_locations: string;
      active_skus: string;
      total_quantity: string;
    }>(sql`
      SELECT
        w.id AS warehouse_id, w.name AS warehouse_name,
        COUNT(DISTINCT z.id)::int         AS total_zones,
        COUNT(DISTINCT l.id)::int         AS total_locations,
        COUNT(DISTINCT si.product_id)::int AS active_skus,
        COALESCE(SUM(si.quantity), 0)::numeric AS total_quantity
      FROM warehouses w
      LEFT JOIN zones z ON z.warehouse_id = w.id AND z.deleted_at IS NULL
      LEFT JOIN locations l ON l.zone_id = z.id AND l.deleted_at IS NULL
      LEFT JOIN stock_items si ON si.location_id = l.id
      WHERE w.deleted_at IS NULL
      GROUP BY w.id, w.name
      ORDER BY total_quantity DESC
    `);

    return rows.map((r) => ({
      warehouseId: r.warehouse_id,
      warehouseName: r.warehouse_name,
      totalZones: Number(r.total_zones),
      totalLocations: Number(r.total_locations),
      activeSKUs: Number(r.active_skus),
      totalQuantity: Number(r.total_quantity),
    }));
  }

  public async getWarehouseUtilization(_filters: AnalyticsDateFilter): Promise<UtilizationRow[]> {
    const rows = await db.execute<{
      warehouse_id: string;
      warehouse_name: string;
      total_locations: string;
      total_volume_capacity: string;
      used_volume: string;
      utilization_pct: string;
      total_weight_capacity: string;
      used_weight: string;
      weight_utilization_pct: string;
    }>(sql`
      SELECT
        w.id AS warehouse_id, w.name AS warehouse_name,
        COUNT(DISTINCT l.id)::int                       AS total_locations,
        COALESCE(SUM(l.max_volume), 0)::numeric         AS total_volume_capacity,
        COALESCE(SUM(si.quantity * p.unit_volume), 0)::numeric AS used_volume,
        ROUND(
          COALESCE(SUM(si.quantity * p.unit_volume), 0) /
          NULLIF(SUM(l.max_volume), 0) * 100, 2
        )::numeric AS utilization_pct,
        COALESCE(SUM(l.max_weight), 0)::numeric         AS total_weight_capacity,
        COALESCE(SUM(si.quantity * p.unit_weight), 0)::numeric AS used_weight,
        ROUND(
          COALESCE(SUM(si.quantity * p.unit_weight), 0) /
          NULLIF(SUM(l.max_weight), 0) * 100, 2
        )::numeric AS weight_utilization_pct
      FROM warehouses w
      JOIN zones z ON z.warehouse_id = w.id AND z.deleted_at IS NULL
      JOIN locations l ON l.zone_id = z.id AND l.deleted_at IS NULL
      LEFT JOIN stock_items si ON si.location_id = l.id
      LEFT JOIN products p ON p.id = si.product_id AND p.deleted_at IS NULL
      WHERE w.deleted_at IS NULL
      GROUP BY w.id, w.name
      ORDER BY utilization_pct DESC
    `);

    return rows.map((r) => ({
      warehouseId: r.warehouse_id,
      warehouseName: r.warehouse_name,
      totalLocations: Number(r.total_locations),
      totalVolumeCapacity: Number(r.total_volume_capacity),
      usedVolume: Number(r.used_volume),
      utilizationPct: Number(r.utilization_pct),
      totalWeightCapacity: Number(r.total_weight_capacity),
      usedWeight: Number(r.used_weight),
      weightUtilizationPct: Number(r.weight_utilization_pct),
    }));
  }

  // ── Product & Category ────────────────────────────────────────────────────

  public async getProductSummary(filters: AnalyticsDateFilter): Promise<ProductSummaryRow[]> {
    const rows = await db.execute<{
      product_id: string;
      sku: string;
      name: string;
      category_name: string;
      total_quantity: string;
      location_count: string;
      warehouse_count: string;
    }>(sql`
      SELECT
        p.id AS product_id, p.sku, p.name, c.name AS category_name,
        COALESCE(SUM(si.quantity), 0)::numeric  AS total_quantity,
        COUNT(DISTINCT si.location_id)::int      AS location_count,
        COUNT(DISTINCT z.warehouse_id)::int      AS warehouse_count
      FROM products p
      JOIN categories c ON c.id = p.category_id
      LEFT JOIN stock_items si ON si.product_id = p.id
      LEFT JOIN locations l ON l.id = si.location_id
      LEFT JOIN zones z ON z.id = l.zone_id
      WHERE p.deleted_at IS NULL
        AND (${filters.categoryId ? sql`p.category_id = ${filters.categoryId}` : sql`TRUE`})
      GROUP BY p.id, p.sku, p.name, c.name
      ORDER BY total_quantity DESC
    `);

    return rows.map((r) => ({
      productId: r.product_id,
      sku: r.sku,
      name: r.name,
      categoryName: r.category_name,
      totalQuantity: Number(r.total_quantity),
      locationCount: Number(r.location_count),
      warehouseCount: Number(r.warehouse_count),
    }));
  }

  public async getCategoryDistribution(
    _filters: AnalyticsDateFilter
  ): Promise<CategoryDistributionRow[]> {
    const rows = await db.execute<{
      category_id: string;
      category_name: string;
      product_count: string;
      total_quantity: string;
    }>(sql`
      SELECT
        c.id AS category_id, c.name AS category_name,
        COUNT(DISTINCT p.id)::int           AS product_count,
        COALESCE(SUM(si.quantity), 0)::numeric AS total_quantity
      FROM categories c
      LEFT JOIN products p ON p.category_id = c.id AND p.deleted_at IS NULL
      LEFT JOIN stock_items si ON si.product_id = p.id
      WHERE c.deleted_at IS NULL
      GROUP BY c.id, c.name
      ORDER BY total_quantity DESC
    `);

    return rows.map((r) => ({
      categoryId: r.category_id,
      categoryName: r.category_name,
      productCount: Number(r.product_count),
      totalQuantity: Number(r.total_quantity),
    }));
  }

  public async getProductDistribution(productId: string): Promise<ProductDistributionRow[]> {
    const rows = await db.execute<{
      warehouse_id: string;
      warehouse_name: string;
      location_code: string;
      quantity: string;
      lot_number: string | null;
    }>(sql`
      SELECT
        w.id AS warehouse_id, w.name AS warehouse_name,
        l.code AS location_code,
        si.quantity::numeric AS quantity,
        si.lot_number
      FROM stock_items si
      JOIN locations l ON l.id = si.location_id
      JOIN zones z ON z.id = l.zone_id
      JOIN warehouses w ON w.id = z.warehouse_id
      WHERE si.product_id = ${productId}
        AND si.quantity > 0
      ORDER BY w.name, l.code
    `);

    return rows.map((r) => ({
      warehouseId: r.warehouse_id,
      warehouseName: r.warehouse_name,
      locationCode: r.location_code,
      quantity: Number(r.quantity),
      lotNumber: r.lot_number,
    }));
  }

  // ── Stock Movements ───────────────────────────────────────────────────────

  public async getStockMovements(filters: AnalyticsDateFilter): Promise<MovementDayRow[]> {
    const from = resolveFrom(filters.from);
    const to = resolveTo(filters.to);

    const rows = await db.execute<{
      date: string;
      receipts: string;
      dispatches: string;
      adjustments: string;
      net: string;
    }>(sql`
      SELECT
        DATE(transaction_time AT TIME ZONE 'UTC') AS date,
        SUM(CASE WHEN adjustment_reason = 'RECEIPT' THEN quantity ELSE 0 END)::numeric     AS receipts,
        SUM(CASE WHEN adjustment_reason = 'DISPATCH' THEN quantity ELSE 0 END)::numeric    AS dispatches,
        SUM(CASE WHEN adjustment_reason NOT IN ('RECEIPT','DISPATCH','RELOCATION') THEN quantity ELSE 0 END)::numeric AS adjustments,
        SUM(CASE
          WHEN adjustment_reason = 'RECEIPT' THEN quantity
          WHEN adjustment_reason = 'DISPATCH' THEN -quantity
          ELSE 0
        END)::numeric AS net
      FROM inventory_ledger
      WHERE transaction_time BETWEEN ${from} AND ${to}
      GROUP BY DATE(transaction_time AT TIME ZONE 'UTC')
      ORDER BY date ASC
    `);

    return rows.map((r) => ({
      date: r.date,
      receipts: Number(r.receipts),
      dispatches: Number(r.dispatches),
      adjustments: Number(r.adjustments),
      net: Number(r.net),
    }));
  }

  // ── Alerts ────────────────────────────────────────────────────────────────

  public async getLowStock(threshold: number, filters: AnalyticsDateFilter): Promise<AlertRow[]> {
    const rows = await db.execute<{
      product_id: string;
      sku: string;
      name: string;
      category_name: string;
      total_quantity: string;
    }>(sql`
      SELECT
        p.id AS product_id, p.sku, p.name, c.name AS category_name,
        SUM(si.quantity)::numeric AS total_quantity
      FROM stock_items si
      JOIN products p ON p.id = si.product_id AND p.deleted_at IS NULL
      JOIN categories c ON c.id = p.category_id
      WHERE (${filters.categoryId ? sql`p.category_id = ${filters.categoryId}` : sql`TRUE`})
      GROUP BY p.id, p.sku, p.name, c.name
      HAVING SUM(si.quantity) > 0 AND SUM(si.quantity) < ${threshold}
      ORDER BY total_quantity ASC
    `);

    return rows.map((r) => ({
      productId: r.product_id,
      sku: r.sku,
      name: r.name,
      categoryName: r.category_name,
      totalQuantity: Number(r.total_quantity),
    }));
  }

  public async getOutOfStock(filters: AnalyticsDateFilter): Promise<AlertRow[]> {
    const rows = await db.execute<{
      product_id: string;
      sku: string;
      name: string;
      category_name: string;
      total_quantity: string;
    }>(sql`
      SELECT
        p.id AS product_id, p.sku, p.name, c.name AS category_name,
        COALESCE(SUM(si.quantity), 0)::numeric AS total_quantity
      FROM products p
      JOIN categories c ON c.id = p.category_id
      LEFT JOIN stock_items si ON si.product_id = p.id
      WHERE p.deleted_at IS NULL
        AND (${filters.categoryId ? sql`p.category_id = ${filters.categoryId}` : sql`TRUE`})
      GROUP BY p.id, p.sku, p.name, c.name
      HAVING COALESCE(SUM(si.quantity), 0) = 0
      ORDER BY p.name
    `);

    return rows.map((r) => ({
      productId: r.product_id,
      sku: r.sku,
      name: r.name,
      categoryName: r.category_name,
      totalQuantity: 0,
    }));
  }

  public async getDeadStock(filters: AnalyticsDateFilter): Promise<DeadStockRow[]> {
    const from = resolveFrom(filters.from);
    const to = resolveTo(filters.to);

    const rows = await db.execute<{
      product_id: string;
      sku: string;
      name: string;
      category_name: string;
      total_quantity: string;
      last_movement_date: string | null;
    }>(sql`
      WITH moved_products AS (
        SELECT DISTINCT product_id
        FROM inventory_ledger
        WHERE transaction_time BETWEEN ${from} AND ${to}
      ),
      last_move AS (
        SELECT product_id, MAX(transaction_time) AS last_movement_date
        FROM inventory_ledger
        GROUP BY product_id
      )
      SELECT
        p.id AS product_id, p.sku, p.name, c.name AS category_name,
        SUM(si.quantity)::numeric AS total_quantity,
        lm.last_movement_date::text
      FROM products p
      JOIN categories c ON c.id = p.category_id
      JOIN stock_items si ON si.product_id = p.id
      LEFT JOIN moved_products mp ON mp.product_id = p.id
      LEFT JOIN last_move lm ON lm.product_id = p.id
      WHERE p.deleted_at IS NULL
        AND mp.product_id IS NULL  -- no movement in the period
      GROUP BY p.id, p.sku, p.name, c.name, lm.last_movement_date
      HAVING SUM(si.quantity) > 0
      ORDER BY total_quantity DESC
    `);

    return rows.map((r) => ({
      productId: r.product_id,
      sku: r.sku,
      name: r.name,
      categoryName: r.category_name,
      totalQuantity: Number(r.total_quantity),
      lastMovementDate: r.last_movement_date ?? null,
    }));
  }

  // ── Velocity ──────────────────────────────────────────────────────────────

  private async getVelocityRows(
    filters: AnalyticsDateFilter,
    threshold: number,
    direction: 'fast' | 'slow'
  ): Promise<VelocityRow[]> {
    const from = resolveFrom(filters.from);
    const to = resolveTo(filters.to);
    const days = Math.max(
      1,
      Math.ceil((resolveTo(filters.to).getTime() - resolveFrom(filters.from).getTime()) / 86400000)
    );

    const havingClause =
      direction === 'fast'
        ? sql`SUM(il.quantity) / ${days}::numeric > ${threshold}`
        : sql`SUM(il.quantity) / ${days}::numeric < ${threshold}`;

    const rows = await db.execute<{
      product_id: string;
      sku: string;
      name: string;
      total_moved: string;
      velocity_per_day: string;
    }>(sql`
      SELECT
        p.id AS product_id, p.sku, p.name,
        SUM(il.quantity)::numeric AS total_moved,
        ROUND(SUM(il.quantity) / ${days}::numeric, 4) AS velocity_per_day
      FROM inventory_ledger il
      JOIN products p ON p.id = il.product_id AND p.deleted_at IS NULL
      WHERE il.adjustment_reason = 'DISPATCH'
        AND il.transaction_time BETWEEN ${from} AND ${to}
      GROUP BY p.id, p.sku, p.name
      HAVING ${havingClause}
      ORDER BY velocity_per_day ${direction === 'fast' ? sql`DESC` : sql`ASC`}
    `);

    return rows.map((r) => ({
      productId: r.product_id,
      sku: r.sku,
      name: r.name,
      totalMoved: Number(r.total_moved),
      velocityPerDay: Number(r.velocity_per_day),
      velocityClass: direction === 'fast' ? 'FAST' : 'SLOW',
    }));
  }

  public async getFastMovingProducts(
    filters: AnalyticsDateFilter,
    threshold: number
  ): Promise<VelocityRow[]> {
    return this.getVelocityRows(filters, threshold, 'fast');
  }

  public async getSlowMovingProducts(
    filters: AnalyticsDateFilter,
    threshold: number
  ): Promise<VelocityRow[]> {
    return this.getVelocityRows(filters, threshold, 'slow');
  }

  // ── ABC Analysis ──────────────────────────────────────────────────────────

  public async getAbcAnalysis(filters: AnalyticsDateFilter): Promise<AbcRow[]> {
    const from = resolveFrom(filters.from);
    const to = resolveTo(filters.to);

    const rows = await db.execute<{
      product_id: string;
      sku: string;
      name: string;
      moved_qty: string;
      cumulative_pct: string;
      abc_class: string;
    }>(sql`
      WITH product_value AS (
        SELECT
          il.product_id,
          SUM(il.quantity) AS moved_qty
        FROM inventory_ledger il
        WHERE il.adjustment_reason = 'DISPATCH'
          AND il.transaction_time BETWEEN ${from} AND ${to}
        GROUP BY il.product_id
      ),
      ranked AS (
        SELECT
          pv.product_id,
          pv.moved_qty,
          SUM(pv.moved_qty) OVER (ORDER BY pv.moved_qty DESC ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cumulative_qty,
          SUM(pv.moved_qty) OVER ()                                                                            AS total_qty
        FROM product_value pv
      )
      SELECT
        r.product_id,
        p.sku,
        p.name,
        r.moved_qty::numeric,
        ROUND((r.cumulative_qty / NULLIF(r.total_qty, 0)) * 100, 2)::numeric AS cumulative_pct,
        CASE
          WHEN r.cumulative_qty / NULLIF(r.total_qty, 0) <= 0.80 THEN 'A'
          WHEN r.cumulative_qty / NULLIF(r.total_qty, 0) <= 0.95 THEN 'B'
          ELSE 'C'
        END AS abc_class
      FROM ranked r
      JOIN products p ON p.id = r.product_id
      ORDER BY r.moved_qty DESC
    `);

    return rows.map((r) => ({
      productId: r.product_id,
      sku: r.sku,
      name: r.name,
      movedQty: Number(r.moved_qty),
      cumulativePct: Number(r.cumulative_pct),
      abcClass: r.abc_class as 'A' | 'B' | 'C',
    }));
  }

  // ── XYZ Analysis ─────────────────────────────────────────────────────────

  public async getXyzAnalysis(filters: AnalyticsDateFilter): Promise<XyzRow[]> {
    const from = resolveFrom(filters.from);
    const to = resolveTo(filters.to);

    const rows = await db.execute<{
      product_id: string;
      sku: string;
      name: string;
      mean_demand: string;
      stddev_demand: string;
      coefficient_of_variation: string;
      xyz_class: string;
    }>(sql`
      WITH weekly_demand AS (
        SELECT
          il.product_id,
          DATE_TRUNC('week', il.transaction_time) AS week,
          SUM(il.quantity)                         AS weekly_qty
        FROM inventory_ledger il
        WHERE il.adjustment_reason = 'DISPATCH'
          AND il.transaction_time BETWEEN ${from} AND ${to}
        GROUP BY il.product_id, DATE_TRUNC('week', il.transaction_time)
      ),
      stats AS (
        SELECT
          product_id,
          AVG(weekly_qty)::numeric    AS mean_demand,
          STDDEV(weekly_qty)::numeric AS stddev_demand
        FROM weekly_demand
        GROUP BY product_id
      )
      SELECT
        s.product_id,
        p.sku,
        p.name,
        ROUND(s.mean_demand, 4)   AS mean_demand,
        ROUND(COALESCE(s.stddev_demand, 0), 4) AS stddev_demand,
        ROUND(COALESCE(s.stddev_demand, 0) / NULLIF(s.mean_demand, 0), 4) AS coefficient_of_variation,
        CASE
          WHEN s.mean_demand = 0 THEN 'Z'
          WHEN COALESCE(s.stddev_demand, 0) / NULLIF(s.mean_demand, 0) < 0.5  THEN 'X'
          WHEN COALESCE(s.stddev_demand, 0) / NULLIF(s.mean_demand, 0) < 1.0  THEN 'Y'
          ELSE 'Z'
        END AS xyz_class
      FROM stats s
      JOIN products p ON p.id = s.product_id AND p.deleted_at IS NULL
      ORDER BY coefficient_of_variation ASC
    `);

    return rows.map((r) => ({
      productId: r.product_id,
      sku: r.sku,
      name: r.name,
      meanDemand: Number(r.mean_demand),
      stddevDemand: Number(r.stddev_demand),
      coefficientOfVariation: Number(r.coefficient_of_variation),
      xyzClass: r.xyz_class as 'X' | 'Y' | 'Z',
    }));
  }

  public async getProcurementSummary(filters: AnalyticsDateFilter): Promise<{
    totalPO: number;
    totalSpent: number;
    openPO: number;
    completedPO: number;
  }> {
    const from = resolveFrom(filters.from);
    const to = resolveTo(filters.to);

    const [row] = await db.execute<{
      total_po: number;
      total_spent: string;
      open_po: number;
      completed_po: number;
    }>(sql`
      SELECT 
        COUNT(po.id)::int AS total_po,
        COALESCE(SUM(pol.quantity_ordered * pol.unit_cost), 0)::numeric AS total_spent,
        COUNT(CASE WHEN po.status IN ('SUBMITTED', 'APPROVED', 'PARTIALLY_RECEIVED') THEN 1 END)::int AS open_po,
        COUNT(CASE WHEN po.status = 'COMPLETED' THEN 1 END)::int AS completed_po
      FROM purchase_orders po
      LEFT JOIN purchase_order_lines pol ON pol.purchase_order_id = po.id
      WHERE po.deleted_at IS NULL
        AND po.created_at BETWEEN ${from} AND ${to}
    `);

    return {
      totalPO: row?.total_po || 0,
      totalSpent: Number(row?.total_spent || 0),
      openPO: row?.open_po || 0,
      completedPO: row?.completed_po || 0,
    };
  }

  public async getSupplierPerformanceMetrics(filters: AnalyticsDateFilter): Promise<
    {
      supplierId: string;
      legalName: string;
      supplierCode: string;
      totalPO: number;
      totalReceivedValue: number;
      leadTimeDays: number;
      fillRate: number;
    }[]
  > {
    const from = resolveFrom(filters.from);
    const to = resolveTo(filters.to);

    const rows = await db.execute<{
      supplier_id: string;
      legal_name: string;
      supplier_code: string;
      total_po: number;
      total_received_value: string;
      avg_lead_time_days: string;
      fill_rate: string;
    }>(sql`
      SELECT 
        s.id AS supplier_id,
        s.legal_name,
        s.supplier_code,
        COUNT(DISTINCT po.id)::int AS total_po,
        COALESCE(SUM(pol.quantity_received * pol.unit_cost), 0)::numeric AS total_received_value,
        COALESCE(AVG(EXTRACT(EPOCH FROM (gr.received_at - po.created_at)) / 86400), 0)::numeric AS avg_lead_time_days,
        COALESCE(SUM(pol.quantity_received) / NULLIF(SUM(pol.quantity_ordered), 0), 0)::numeric AS fill_rate
      FROM suppliers s
      LEFT JOIN purchase_orders po ON po.supplier_id = s.id AND po.deleted_at IS NULL
      LEFT JOIN purchase_order_lines pol ON pol.purchase_order_id = po.id
      LEFT JOIN goods_receipts gr ON gr.purchase_order_id = po.id
      WHERE s.deleted_at IS NULL
        AND s.created_at BETWEEN ${from} AND ${to}
      GROUP BY s.id, s.legal_name, s.supplier_code
    `);

    return rows.map((r) => ({
      supplierId: r.supplier_id,
      legalName: r.legal_name,
      supplierCode: r.supplier_code,
      totalPO: r.total_po,
      totalReceivedValue: Number(r.total_received_value),
      leadTimeDays: Number(r.avg_lead_time_days),
      fillRate: Number(r.fill_rate),
    }));
  }

  public async getWESMetrics(filters: AnalyticsDateFilter): Promise<WESMetrics> {
    const from = resolveFrom(filters.from);
    const to = resolveTo(filters.to);

    const [countsRow] = await db.execute<{
      open_tasks: number;
      completed_tasks: number;
      cancelled_tasks: number;
      avg_pick_time: string | number;
      pick_accuracy: string | number;
    }>(sql`
      SELECT
        COUNT(CASE WHEN status = 'PENDING' THEN 1 END)::int AS open_tasks,
        COUNT(CASE WHEN status = 'PICKED' THEN 1 END)::int AS completed_tasks,
        COUNT(CASE WHEN status = 'CANCELLED' THEN 1 END)::int AS cancelled_tasks,
        COALESCE(AVG(duration), 0)::numeric AS avg_pick_time,
        COALESCE(SUM(quantity_picked) / NULLIF(SUM(quantity), 0), 0)::numeric AS pick_accuracy
      FROM pick_tasks
      WHERE created_at BETWEEN ${from} AND ${to}
    `);

    const [pickListRow] = await db.execute<{
      avg_lines: string | number;
    }>(sql`
      WITH list_counts AS (
        SELECT pick_list_id, COUNT(*) AS lines_count
        FROM pick_tasks
        GROUP BY pick_list_id
      )
      SELECT COALESCE(AVG(lines_count), 0)::numeric AS avg_lines FROM list_counts
    `);

    const [cartonRow] = await db.execute<{
      avg_cartons: string | number;
    }>(sql`
      WITH carton_counts AS (
        SELECT shipment_id, COUNT(*) AS carton_count
        FROM cartons
        GROUP BY shipment_id
      )
      SELECT COALESCE(AVG(carton_count), 0)::numeric AS avg_cartons FROM carton_counts
    `);

    const [expiryRow] = await db.execute<{
      expiry_rate: string | number;
    }>(sql`
      SELECT
        COALESCE(
          COUNT(CASE WHEN status = 'RELEASED' AND expires_at < NOW() THEN 1 END)::numeric / 
          NULLIF(COUNT(*), 0)::numeric, 
          0
        )::numeric AS expiry_rate
      FROM stock_reservations
      WHERE reserved_at BETWEEN ${from} AND ${to}
    `);

    const [dispatchTimeRow] = await db.execute<{
      avg_dispatch_seconds: string | number;
    }>(sql`
      SELECT 
        COALESCE(AVG(EXTRACT(EPOCH FROM (dispatch_time - updated_at))), 0)::numeric AS avg_dispatch_seconds
      FROM shipments
      WHERE status = 'DISPATCHED'
        AND dispatch_time BETWEEN ${from} AND ${to}
    `);

    const operatorRows = await db.execute<{
      operator_id: string | null;
      tasks_completed: number;
      avg_duration: string | number;
    }>(sql`
      SELECT 
        assigned_to AS operator_id,
        COUNT(*)::int AS tasks_completed,
        COALESCE(AVG(duration), 0)::numeric AS avg_duration
      FROM pick_tasks
      WHERE status = 'PICKED'
        AND completed_at BETWEEN ${from} AND ${to}
      GROUP BY assigned_to
    `);

    const [throughputRow] = await db.execute<{
      dispatched_shipments: number;
    }>(sql`
      SELECT COUNT(*)::int AS dispatched_shipments
      FROM shipments
      WHERE status = 'DISPATCHED'
        AND dispatch_time BETWEEN ${from} AND ${to}
    `);

    const [dockRow] = await db.execute<{
      receipts: number;
      dispatches: number;
    }>(sql`
      SELECT
        (SELECT COUNT(*) FROM goods_receipts WHERE received_at BETWEEN ${from} AND ${to})::int AS receipts,
        (SELECT COUNT(*) FROM shipments WHERE status = 'DISPATCHED' AND dispatch_time BETWEEN ${from} AND ${to})::int AS dispatches
    `);

    const [travelRow] = await db.execute<{
      avg_distance: string | number;
    }>(sql`
      SELECT
        COALESCE(AVG(ABS(l.x) + ABS(l.y) + ABS(l.z)), 0)::numeric AS avg_distance
      FROM pick_tasks pt
      JOIN locations l ON l.id = pt.source_location_id
      WHERE pt.created_at BETWEEN ${from} AND ${to}
    `);

    return {
      pickAccuracy: Number(countsRow?.pick_accuracy || 0) * 100,
      avgPickTime: Number(countsRow?.avg_pick_time || 0),
      avgPickLines: Number(pickListRow?.avg_lines || 0),
      cartonsPerShipment: Number(cartonRow?.avg_cartons || 0),
      reservationExpiryRate: Number(expiryRow?.expiry_rate || 0) * 100,
      avgDispatchTime: Number(dispatchTimeRow?.avg_dispatch_seconds || 0),
      operatorProductivity: operatorRows.map((r) => ({
        operatorId: r.operator_id || 'unassigned',
        tasksCompleted: Number(r.tasks_completed),
        avgDuration: Number(r.avg_duration),
      })),
      warehouseThroughput: Number(throughputRow?.dispatched_shipments || 0),
      dockUtilization: {
        receiptsCount: Number(dockRow?.receipts || 0),
        dispatchesCount: Number(dockRow?.dispatches || 0),
      },
      avgTravelDistance: Number(travelRow?.avg_distance || 0),
      openPickTasks: Number(countsRow?.open_tasks || 0),
      completedPickTasks: Number(countsRow?.completed_tasks || 0),
      cancelledPickTasks: Number(countsRow?.cancelled_tasks || 0),
    };
  }

  public async getSalesMetrics(filters: AnalyticsDateFilter): Promise<SalesMetrics> {
    const from = resolveFrom(filters.from);
    const to = resolveTo(filters.to);

    const dailyOrders = await db.execute<{
      order_date: string;
      count: number;
    }>(sql`
      SELECT 
        DATE_TRUNC('day', created_at)::text AS order_date, 
        COUNT(*)::int AS count 
      FROM sales_orders 
      WHERE created_at BETWEEN ${from} AND ${to}
      GROUP BY order_date
      ORDER BY order_date
    `);

    const [rateRow] = await db.execute<{
      fulfillment_rate: string | number;
      perfect_order_pct: string | number;
      avg_fulfillment_time: string | number;
      backorder_rate: string | number;
    }>(sql`
      SELECT 
        COALESCE(COUNT(CASE WHEN status = 'DELIVERED' THEN 1 END)::numeric / NULLIF(COUNT(*), 0)::numeric, 0)::numeric * 100 AS fulfillment_rate,
        COALESCE(COUNT(CASE WHEN status = 'DELIVERED' THEN 1 END)::numeric / NULLIF(COUNT(*), 0)::numeric, 0)::numeric * 100 AS perfect_order_pct,
        COALESCE(AVG(EXTRACT(EPOCH FROM (updated_at - created_at))), 0)::numeric AS avg_fulfillment_time,
        COALESCE(COUNT(CASE WHEN status = 'BACKORDERED' THEN 1 END)::numeric / NULLIF(COUNT(*), 0)::numeric, 0)::numeric * 100 AS backorder_rate
      FROM sales_orders
      WHERE created_at BETWEEN ${from} AND ${to}
    `);

    const [pickingRow] = await db.execute<{
      avg_picking_time: string | number;
    }>(sql`
      SELECT COALESCE(AVG(duration), 0)::numeric AS avg_picking_time FROM pick_tasks
    `);

    const [packingRow] = await db.execute<{
      avg_packing_time: string | number;
    }>(sql`
      SELECT 
        COALESCE(AVG(EXTRACT(EPOCH FROM (dispatch_time - created_at))), 0)::numeric AS avg_packing_time 
      FROM shipments
    `);

    const [shippingRow] = await db.execute<{
      avg_shipping_time: string | number;
      on_time_delivery: string | number;
    }>(sql`
      SELECT 
        COALESCE(AVG(EXTRACT(EPOCH FROM (actual_delivery - dispatch_time))), 0)::numeric AS avg_shipping_time,
        COALESCE(COUNT(CASE WHEN actual_delivery <= estimated_delivery THEN 1 END)::numeric / NULLIF(COUNT(*), 0)::numeric, 0)::numeric * 100 AS on_time_delivery
      FROM shipments
      WHERE status = 'DELIVERED'
    `);

    const topCustomers = await db.execute<{
      legal_name: string;
      total_spend: string | number;
    }>(sql`
      SELECT 
        c.legal_name, 
        SUM(so.total_amount)::numeric AS total_spend 
      FROM sales_orders so 
      JOIN customers c ON c.id = so.customer_id 
      GROUP BY c.id, c.legal_name 
      ORDER BY total_spend DESC 
      LIMIT 10
    `);

    const customerValues = await db.execute<{
      customer_id: string;
      avg_value: string | number;
    }>(sql`
      SELECT 
        customer_id, 
        AVG(total_amount)::numeric AS avg_value 
      FROM sales_orders 
      GROUP BY customer_id
    `);

    const [returnRow] = await db.execute<{
      return_rate: string | number;
    }>(sql`
      SELECT 
        COALESCE(SUM(returned_quantity) / NULLIF(SUM(ordered_quantity), 0), 0)::numeric * 100 AS return_rate
      FROM sales_order_lines
    `);

    const agingOrders = await db.execute<{
      id: string;
      order_number: string;
      status: string;
      age_days: number;
    }>(sql`
      SELECT 
        id, 
        order_number, 
        status, 
        EXTRACT(DAY FROM (NOW() - created_at))::int AS age_days 
      FROM sales_orders 
      WHERE status NOT IN ('DELIVERED', 'CANCELLED')
      ORDER BY age_days DESC
    `);

    return {
      dailyOrders: dailyOrders.map((d) => ({ date: d.order_date, count: d.count })),
      orderFulfillmentRate: Number(rateRow?.fulfillment_rate || 0),
      perfectOrderPercentage: Number(rateRow?.perfect_order_pct || 0),
      averageFulfillmentTime: Number(rateRow?.avg_fulfillment_time || 0),
      averagePickingTime: Number(pickingRow?.avg_picking_time || 0),
      averagePackingTime: Number(packingRow?.avg_packing_time || 0),
      averageShippingTime: Number(shippingRow?.avg_shipping_time || 0),
      onTimeDelivery: Number(shippingRow?.on_time_delivery || 0),
      topCustomers: topCustomers.map((tc) => ({
        name: tc.legal_name,
        totalSpend: Number(tc.total_spend),
      })),
      customerOrderValue: customerValues.map((cv) => ({
        customerId: cv.customer_id,
        averageValue: Number(cv.avg_value),
      })),
      backorderRate: Number(rateRow?.backorder_rate || 0),
      returnRate: Number(returnRow?.return_rate || 0),
      orderAging: agingOrders.map((o) => ({
        orderId: o.id,
        orderNumber: o.order_number,
        status: o.status,
        ageDays: o.age_days,
      })),
    };
  }
}
