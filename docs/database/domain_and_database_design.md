# StockSphere Bounded Context Domain & Database Design (Revised Phase 2A)

This document establishes the simplified, logical schemas, domain aggregates, transaction boundaries, index designs, and business rules for the StockSphere Enterprise Warehouse Management Platform.

---

## 1. Domain Analysis (Clean DDD Model)

### 1.1 Bounded Context: IAM

- **Aggregate Root**: `User`
  - _Responsibility_: Manages user identity, status, authentication credentials, and permission profiles.
- **Entities**:
  - `UserSession`: Tracks active tokens, token generation timestamps, and client origin IPs.
- **Value Objects**:
  - `Email`: Ensures email syntax validation.
  - `PasswordHash`: Encapsulates Argon2 secure password storage.
  - `UserRole`: Enum specifying security tiers (e.g., `WMS_ADMIN`, `WAREHOUSE_MANAGER`, `PICKER_PACKER`, `AI_ANALYST`).
- **Domain Services**:
  - `AuthManager`: Validates credentials, issues JWT tokens, and handles token rotation and revocation.
- **Domain Events**:
  - `UserAuthenticatedEvent`: Triggered upon successful login.
  - `UserRoleChangedEvent`: Fired when a user's RBAC scope changes.

### 1.2 Bounded Context: Warehouse

- **Aggregate Root**: `Warehouse`
  - _Responsibility_: Represents the physical warehouse plant containing spatial boundaries.
- **Entities**:
  - `Zone`: Represents physical compartments inside a warehouse (e.g., Cold Storage, Dry Goods, Bulk Pick).
  - `Location` (Bin): The atomic unit of storage (e.g., Aisle-Rack-Shelf-Bin coordinate). Holds size and capacity limits.
- **Value Objects**:
  - `LocationCoordinates`: Coordinates mapping Aisle, Rack, Shelf, and Bin.
  - `StorageDimensions`: Volume measurements (Height, Width, Depth).
  - `TemperatureZone`: Enum specifying thermal characteristics (`AMBIENT`, `CHILLED`, `FROZEN`).
- **Domain Services**:
  - `TopologyValidator`: Ensures layout alterations (adding rack or shelves) do not cross warehouse boundaries.
- **Domain Events**:
  - `WarehouseTopologyModifiedEvent`: Triggered when physical storage structures are updated.

### 1.3 Bounded Context: Product

- **Aggregate Root**: `Product` (Item)
  - _Responsibility_: Represents the catalog definition of products stocked in the WMS.
- **Aggregate Root**: `Category`
  - _Responsibility_: Defines the classification hierarchy of products for search, indexing, and logic separation.
- **Value Objects**:
  - `SKU`: Unique Stock Keeping Unit (strictly formatted alphanumeric).
  - `ProductDimensions`: Master dimensions (Weight, Volume) of a single product unit.
  - `UoM` (Unit of Measure): Standard shipping/storage configurations (`EACH`, `CASE`, `PALLET`).
- **Domain Services**:
  - `ProductCatalogService`: Handles barcode registration, category mapping, and dimensional validation.
- **Domain Events**:
  - `ProductRegisteredEvent`: Fired when a new product is added to the system catalog.
  - `CategoryCreatedEvent`: Fired when a product category is registered.

### 1.4 Bounded Context: Inventory

- **Aggregate Root**: `StockItem` (Batch / Lot)
  - _Responsibility_: Represents the physical stock footprint located in a specific Warehouse Location/Bin.
- **Entities**:
  - `InventoryLedgerEntry`: Immutable history records of all stock movements.
- **Value Objects**:
  - `LotNumber`: Identifies the manufacturing run for shelf-life tracking.
  - `SerialNumber`: Uniquely tracks specific individual units.
  - `StockAdjustmentReason`: Categorized trigger (e.g., `CYCLE_COUNT_DISCREPANCY`, `DAMAGED_GOODS`).
- **Domain Services**:
  - `StockMovementService`: Controls putaway allocations, inventory transfers, and pick routing paths.
- **Domain Events**:
  - `InventoryAdjustedEvent`: Fired upon inventory adjustment.
  - `StockMovedEvent`: Fired when stock is transferred between bins.

### 1.5 Bounded Context: Purchase

- **Aggregate Root**: `PurchaseOrder` (PO)
  - _Responsibility_: Manages purchase agreements, lines, and validation with vendors.
- **Aggregate Root**: `Supplier`
  - _Responsibility_: Represents the external vendor providing stock. Manages vendor info, contact records, and status.
- **Entities**:
  - `PurchaseOrderLine`: Lists product SKUs, ordered quantity, and unit price.
  - `GoodsReceipt`: Represents the physical receiving action at the loading dock.
  - `GoodsReceiptLine`: Maps received quantity against a specific PO line.
- **Value Objects**:
  - `PurchaseOrderStatus`: Enum lifecycle (`DRAFT`, `SUBMITTED`, `PARTIALLY_RECEIVED`, `RECEIVED`, `CANCELLED`).
  - `SupplierContact`: Detailed contact fields.
- **Domain Services**:
  - `ReceiptProcessor`: Matches received items to Purchase Order lines, verifies lot details, and routes received stock to a staging location.
- **Domain Events**:
  - `PurchaseOrderPlacedEvent`: Fired when a PO is authorized.
  - `GoodsReceiptCreatedEvent`: Fired when inventory is checked in.
  - `PurchaseOrderCompletedEvent`: Fired when all ordered units are checked in.

### 1.6 Bounded Context: Reports

- **Aggregate Root**: `ReportSummary`
  - _Responsibility_: Exposes interfaces for querying derived dashboard metrics.
- **Entities**:
  - `WarehouseCapacityLog`: Time-series logs tracking percentage of capacity utilized.
  - `StockVelocityLog`: Time-series logs tracking SKU throughput.
- **Domain Services**:
  - `DashboardMetricsEngine`: Computes analytical metrics from transactional and log tables.

### 1.7 Bounded Context: AI (Stateless Consumer)

- **Design**: Consumes historical inventory ledgers and purchase trends directly. Does not persist models or executions.
- **Domain Services**:
  - `DemandForecaster`: Aggregates historical data, posts payloads to the Python AI service, and returns predictions directly to the API layer (or reports dashboard) transiently.

---

## 2. Invariants & Business Rules

- **Rule 2.1: Non-Negative Physical Stock**:
  - The total physical quantity of a specific SKU at a specific Location (Bin) can never fall below 0.
- **Rule 2.2: Append-Only Inventory Ledger**:
  - The `InventoryLedgerEntry` table is strictly append-only. Existing ledger records cannot be deleted or modified. Any corrections require compensating entries.
- **Rule 2.3: Location Capacity Limit**:
  - A `Location` (Bin) cannot store items exceeding its defined volume limits (SKU dimensions * quantity <= Bin Volume).
- **Rule 2.4: Cold Storage Rules**:
  - Products requiring `CHILLED` or `FROZEN` storage temperatures must only be assigned to Locations situated in matching Temperature Zones.
- **Rule 2.5: Purchase Order State Machine**:
  - Purchase Orders follow a strictly controlled status path:
    - `DRAFT` ➔ `SUBMITTED` ➔ `PARTIALLY_RECEIVED` (optional) ➔ `RECEIVED` / `CANCELLED`.
    - No inventory check-ins are allowed if a PO is in `DRAFT` or `CANCELLED` state.
- **Rule 2.6: Atomic Goods Receipt Check-in**:
  - Creating a `GoodsReceipt` must atomically:
    1. Verify and update the `PurchaseOrderLine` received quantities.
    2. Write a staging-bound `StockItem` record.
    3. Append an `InventoryLedgerEntry` record.
    4. Transition the `PurchaseOrder` status if all line items are fulfilled.

---

## 3. Logical Database Design

```mermaid
erDiagram
    %% IAM Bounded Context
    USERS {
        uuid id PK
        varchar email UK
        varchar password_hash
        varchar role
        boolean is_active
        timestamp created_at
        timestamp updated_at
    }
    USER_SESSIONS {
        uuid id PK
        uuid user_id FK
        varchar token
        timestamp expires_at
        timestamp created_at
    }

    %% Warehouse Bounded Context
    WAREHOUSES {
        uuid id PK
        varchar name UK
        varchar address
        timestamp created_at
    }
    ZONES {
        uuid id PK
        uuid warehouse_id FK
        varchar name
        varchar temperature_zone
        timestamp created_at
    }
    LOCATIONS {
        uuid id PK
        uuid zone_id FK
        varchar code UK "Aisle-Rack-Shelf-Bin"
        decimal max_volume
        decimal max_weight
        timestamp created_at
    }

    %% Product Bounded Context
    CATEGORIES {
        uuid id PK
        varchar name UK
        varchar description
        uuid parent_id FK
        timestamp created_at
    }
    PRODUCTS {
        uuid id PK
        uuid category_id FK
        varchar sku UK
        varchar name
        varchar uom
        decimal unit_volume
        decimal unit_weight
        timestamp created_at
    }

    %% Inventory Bounded Context
    STOCK_ITEMS {
        uuid id PK
        uuid location_id FK
        uuid product_id FK
        decimal quantity
        varchar lot_number
        varchar serial_number
        timestamp received_date
    }
    INVENTORY_LEDGER {
        uuid id PK
        timestamp transaction_time
        uuid product_id
        uuid source_location_id
        uuid destination_location_id
        decimal quantity
        varchar adjustment_reason
        uuid user_id
    }

    %% Purchase Bounded Context
    SUPPLIERS {
        uuid id PK
        varchar name UK
        varchar contact_info
        timestamp created_at
    }
    PURCHASE_ORDERS {
        uuid id PK
        uuid supplier_id FK
        varchar po_number UK
        varchar status
        timestamp created_at
        timestamp updated_at
    }
    PURCHASE_ORDER_LINES {
        uuid id PK
        uuid purchase_order_id FK
        uuid product_id FK
        decimal quantity_ordered
        decimal quantity_received
        decimal unit_price
    }
    GOODS_RECEIPTS {
        uuid id PK
        uuid purchase_order_id FK
        uuid user_id FK
        varchar receipt_number UK
        timestamp received_at
    }
    GOODS_RECEIPT_LINES {
        uuid id PK
        uuid goods_receipt_id FK
        uuid purchase_order_line_id FK
        decimal quantity_received
        varchar lot_number
        varchar serial_number
    }

    %% Reports Bounded Context
    CAPACITY_UTILIZATION_LOGS {
        uuid id PK
        uuid warehouse_id FK
        decimal utilization_percentage
        timestamp log_time
    }
    STOCK_VELOCITY_LOGS {
        uuid id PK
        uuid product_id FK
        decimal daily_throughput
        timestamp log_time
    }

    %% Relationships
    USERS ||--o{ USER_SESSIONS : owns
    WAREHOUSES ||--o{ ZONES : contains
    ZONES ||--o{ LOCATIONS : contains
    LOCATIONS ||--o{ STOCK_ITEMS : hosts
    CATEGORIES ||--o{ CATEGORIES : parent
    CATEGORIES ||--o{ PRODUCTS : classifies
    PRODUCTS ||--o{ STOCK_ITEMS : describes
    PURCHASE_ORDERS ||--o{ PURCHASE_ORDER_LINES : contains
    PURCHASE_ORDER_LINES }o--|| PRODUCTS : targets
    SUPPLIERS ||--o{ PURCHASE_ORDERS : receives
    PURCHASE_ORDERS ||--o{ GOODS_RECEIPTS : validates
    GOODS_RECEIPTS ||--o{ GOODS_RECEIPT_LINES : details
    GOODS_RECEIPT_LINES }o--|| GOODS_RECEIPT : categorizes
    GOODS_RECEIPT_LINES }o--|| PURCHASE_ORDER_LINES : references
```

### 3.1 Logical Relationship Schemas & Ownership

1. **Warehouse / Location Ownership**: `Warehouse` strictly owns `Zones`. `Zone` strictly owns `Locations` (Bins). Deleting a parent cascades deletion down the hierarchy.
2. **Category Ownership**: A hierarchical self-referential relationship on `parent_id` structures classifications.
3. **Soft Delete Policy**:
   - Users, Products, Categories, Suppliers, Locations, and Warehouses support Soft Deletion (`deleted_at` field). This protects historical audit logs and ledger transactions from database constraint failure.
4. **Immutable Entities**:
   - `InventoryLedger` is an append-only transaction ledger.
   - `GoodsReceipt` and `GoodsReceiptLine` are historical transaction logs and are immutable.

---

## 4. Transaction Boundaries & Design

- **Tx 4.1: Goods Receipt Inbound Receiving**:
  - _Operations_: Add `GoodsReceipt` & `GoodsReceiptLine`, update `PurchaseOrderLine.quantity_received`, create/increment `StockItem` in staging location, and write `InventoryLedgerEntry`.
  - _Reason_: Ensures database consistency. The PO lines received amounts must reflect staging inventory and ledger movements atomically.
- **Tx 4.2: Inventory Stock Bin-to-Bin Relocation**:
  - _Operations_: Deduct quantity from `StockItem` in Bin A, upsert `StockItem` in Bin B, and append `InventoryLedgerEntry`.
  - _Reason_: Avoids phantom stock gaps.

---

## 5. Indexing Strategy

### 5.1 Primary & Unique Keys

- All tables utilize standard UUID v4 primary keys to ease indexing and support portability.
- Unique constraints:
  - `LOCATIONS.code`: `Aisle-Rack-Shelf-Bin` layout string.
  - `PURCHASE_ORDERS.po_number`: Strict purchase order identifier.
  - `PRODUCTS.sku`: Item SKU code.
  - `CATEGORIES.name`: Category identifier name.
  - `SUPPLIERS.name`: Supplier organization name.

### 5.2 Performance Composite & Search Indexes

1. **Composite Inventory Lookup**:
   - Index: `idx_stock_lookup` on `STOCK_ITEMS (product_id, location_id)`.
   - _Rationale_: Speeds up checking if a product exists in a bin when updating quantities.
2. **Order Line Lookup**:
   - Index: `idx_po_lines` on `PURCHASE_ORDER_LINES (purchase_order_id, product_id)`.
   - _Rationale_: Essential for resolving line-item validation during goods receipts check-ins.
3. **Time-Series Query Optimization**:
   - Index: `idx_ledger_time_sku` on `INVENTORY_LEDGER (product_id, transaction_time DESC)`.
   - _Rationale_: Speeds up calculation of daily SKU velocities and forecasting aggregates.

---

## 6. Derived Business Metrics (Dashboard & Reports)

To drive the analytics interfaces, the WMS computes:

1. **Inventory Turnover Rate (ITR)**:
   - _Calculation_: `Total Dispatched Value (over period) / Average Inventory Value (over period)`.
   - _Usage_: Measure how efficiently stock is cleared and replenished.
2. **Stockout Frequency**:
   - _Calculation_: `Count of SKUs with Quantity = 0 / Total Registered SKUs`.
   - _Usage_: Tracks replenishment latency.
3. **Warehouse Capacity Utilization**:
   - _Calculation_: `Sum(StockItem.quantity * Product.unit_volume) / Sum(Location.max_volume)`.
   - _Usage_: Highlights space optimization requirements.
4. **Order Receipt Accuracy (Fill Rate)**:
   - _Calculation_: `Count of GoodsReceiptLines matching PO Quantity / Total PO Lines`.
   - _Usage_: Evaluates supplier delivery performance.

---

## 7. Future Scope (Warehouse Execution System - WES)

- **Stock Allocation (`StockAllocation`)**: Temporary pick reservations are deferred. In V1, inventory is decremented synchronously when a shipment is processed. Future WES extensions will restore `StockAllocation` for wave picking and staging operations.
