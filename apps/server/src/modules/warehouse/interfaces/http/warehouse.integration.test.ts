import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../../../app.js';
import { FastifyInstance } from 'fastify';
import { isIntegrationDbAvailable } from '../../../../core/database/test-prerequisites.js';

const hasDb = await isIntegrationDbAvailable();

describe.runIf(hasDb)('Warehouse Module Integration Tests (HTTP API)', () => {
  let app: FastifyInstance;
  let warehouseId: string;
  let zoneId: string;

  beforeAll(async () => {
    app = buildApp();
    await app.ready();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('should create a warehouse successfully (POST /api/v1/warehouses)', async () => {
    const whName = `Integration-Wh-${Date.now()}`;
    const res = await request(app.server)
      .post('/api/v1/warehouses')
      .send({
        name: whName,
        address: '100 Terminal Blvd',
      })
      .expect(201);

    expect(res.body).toHaveProperty('id');
    expect(res.body.name).toBe(whName);
    warehouseId = res.body.id;
  });

  it('should fetch warehouses list (GET /api/v1/warehouses)', async () => {
    const res = await request(app.server).get('/api/v1/warehouses').expect(200);

    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
  });

  it('should fetch a single warehouse details (GET /api/v1/warehouses/:id)', async () => {
    const res = await request(app.server).get(`/api/v1/warehouses/${warehouseId}`).expect(200);

    expect(res.body.id).toBe(warehouseId);
    expect(res.body).toHaveProperty('zones');
  });

  it('should update a warehouse (PATCH /api/v1/warehouses/:id)', async () => {
    const res = await request(app.server)
      .patch(`/api/v1/warehouses/${warehouseId}`)
      .send({
        address: '400 Logistics Rd',
      })
      .expect(200);

    expect(res.body.address).toBe('400 Logistics Rd');
  });

  it('should add a zone to the warehouse (POST /api/v1/warehouses/:id/zones)', async () => {
    const res = await request(app.server)
      .post(`/api/v1/warehouses/${warehouseId}/zones`)
      .send({
        name: 'Cool Freezer Chamber',
        temperatureZone: 'FROZEN',
      })
      .expect(201);

    expect(res.body).toHaveProperty('id');
    expect(res.body.name).toBe('Cool Freezer Chamber');
    expect(res.body.temperatureZone).toBe('FROZEN');
    zoneId = res.body.id;
  });

  it('should create a location under the zone (POST /api/v1/locations)', async () => {
    // Generate a unique layout code: e.g. A01-R01-S01-B99
    const code = `A01-R01-S01-B${Math.floor(Math.random() * 80) + 10}`;
    const res = await request(app.server)
      .post('/api/v1/locations')
      .send({
        zoneId,
        code,
        maxVolume: 25.5,
        maxWeight: 350.0,
      })
      .expect(201);

    expect(res.body).toHaveProperty('id');
    expect(res.body.code).toBe(code);
    expect(res.body.maxVolume).toBe(25.5);
  });

  it('should fetch locations list (GET /api/v1/locations)', async () => {
    const res = await request(app.server).get('/api/v1/locations').expect(200);

    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
  });

  it('should return 400 validation error for invalid coordinate codes', async () => {
    await request(app.server)
      .post('/api/v1/locations')
      .send({
        zoneId,
        code: 'INVALID-CODE',
        maxVolume: 10,
        maxWeight: 100,
      })
      .expect(400);
  });

  it('should delete a warehouse successfully (DELETE /api/v1/warehouses/:id)', async () => {
    await request(app.server).delete(`/api/v1/warehouses/${warehouseId}`).expect(204);

    // Verify it is gone
    await request(app.server).get(`/api/v1/warehouses/${warehouseId}`).expect(404);
  });
});
