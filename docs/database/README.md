# Database Design & Hybrid Storage Strategy

This directory describes the schema structures, table associations, and time-series hypertables configuration.

## Active Engines

1. **PostgreSQL (OLTP)**: Main transactional ledger (tenants, IAM, orders, locations).
2. **TimescaleDB (Time-Series)**: Fast appending logs for SKU movements and sensor telemetry.
3. **Redis (In-Memory)**: Locking (`redlock` for allocation limits) and fast session caches.
4. **MinIO (Object Store)**: PDF picking sheets, bill of lading documents, and labels storage.
