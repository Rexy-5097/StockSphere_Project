# Docker backing services health verification

This document details how the health of backing database engines is validated locally using healthchecks and terminal commands.

## 1. Engine Healthcheck Configurations (Docker Compose)

The health of services is automatically validated by Docker daemon using the following tests:

| Service         | Healthcheck Test Command                           | Interval | Timeout | Retries |
| --------------- | -------------------------------------------------- | -------- | ------- | ------- |
| **PostgreSQL**  | `pg_isready -U postgres -d stocksphere`            | 5s       | 5s      | 5       |
| **TimescaleDB** | `pg_isready -U postgres -d stocksphere_timeseries` | 5s       | 5s      | 5       |
| **Redis**       | `redis-cli -a redis_password ping`                 | 5s       | 5s      | 5       |
| **MinIO**       | `curl -f http://localhost:9000/minio/health/live`  | 5s       | 5s      | 5       |

---

## 2. Manual Health Verification Commands

To check the operational readiness of the databases from the host machine:

### A. PostgreSQL Transactional DB

```bash
docker exec -it stocksphere-postgres pg_isready -U postgres -d stocksphere
# Expected output: /var/run/postgresql:5432 - accepting connections
```

### B. TimescaleDB Time-Series DB

```bash
docker exec -it stocksphere-timescaledb pg_isready -U postgres -d stocksphere_timeseries
# Expected output: /var/run/postgresql:5432 - accepting connections
```

### C. Redis Cache & Lock Manager

```bash
docker exec -it stocksphere-redis redis-cli -a redis_password ping
# Expected output: PONG
```

### D. MinIO S3 Object Storage

```bash
curl -I http://localhost:9000/minio/health/live
# Expected output: HTTP/1.1 200 OK (along with headers)
```
