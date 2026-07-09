import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../../../app.js';
import { randomUUID } from 'crypto';
import { isIntegrationDbAvailable } from '../../../../core/database/test-prerequisites.js';

const hasDb = await isIntegrationDbAvailable();

describe.runIf(hasDb)('Catalog Engine (Product & Category) Integration Tests', () => {
  const app = buildApp();

  beforeAll(async () => {
    await app.ready();
  });

  describe('Category Flow', () => {
    const categoryId = randomUUID();
    const parentId = randomUUID();

    it('should create categories successfully', async () => {
      // 1. Create parent category
      const resParent = await request(app.server)
        .post('/api/v1/categories')
        .send({
          name: `Parent-Cat-${parentId}`,
          description: 'Top-level classification',
        })
        .expect(201);

      expect(resParent.body.success).toBe(true);
      expect(resParent.body.data).toHaveProperty('name', `Parent-Cat-${parentId}`);

      const savedParentId = resParent.body.data.id;

      // 2. Create sub category under parent
      const resSub = await request(app.server)
        .post('/api/v1/categories')
        .send({
          name: `Sub-Cat-${categoryId}`,
          description: 'Sub-level classification',
          parentId: savedParentId,
        })
        .expect(201);

      expect(resSub.body.success).toBe(true);
      expect(resSub.body.data).toHaveProperty('parentId', savedParentId);
    });

    it('should list all categories', async () => {
      const res = await request(app.server).get('/api/v1/categories').expect(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.length).toBeGreaterThan(0);
    });
  });

  describe('Product Flow', () => {
    let activeCategoryId = '';
    const productSku = `SKU-${Date.now()}`;

    beforeAll(async () => {
      // Create classification for products test
      const resCat = await request(app.server)
        .post('/api/v1/categories')
        .send({
          name: `Active-Cat-${randomUUID()}`,
          description: 'Category for product references',
        });
      activeCategoryId = resCat.body.data.id;
    });

    it('should create product successfully', async () => {
      const res = await request(app.server)
        .post('/api/v1/products')
        .send({
          categoryId: activeCategoryId,
          sku: productSku,
          name: 'Integration Product Unit',
          uom: 'CASE',
          unitVolume: 0.125,
          unitWeight: 5.5,
        })
        .expect(201);

      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('sku', productSku);
      expect(res.body.data).toHaveProperty('barcode', `BARCODE-${productSku}`);
      expect(res.body.data).toHaveProperty('qrCode');
    });

    it('should reject creating products with duplicate SKUs', async () => {
      const res = await request(app.server)
        .post('/api/v1/products')
        .send({
          categoryId: activeCategoryId,
          sku: productSku,
          name: 'Duplicate Product Name',
          uom: 'EACH',
          unitVolume: 0.05,
          unitWeight: 1.2,
        })
        .expect(409);

      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('CREATE_PRODUCT_FAILED');
    });

    it('should fetch product details by SKU or ID', async () => {
      // 1. Fetch by SKU
      const resBySku = await request(app.server).get(`/api/v1/products/${productSku}`).expect(200);

      expect(resBySku.body.success).toBe(true);
      expect(resBySku.body.data).toHaveProperty('sku', productSku);

      const productId = resBySku.body.data.id;

      // 2. Fetch by ID
      const resById = await request(app.server).get(`/api/v1/products/${productId}`).expect(200);

      expect(resById.body.success).toBe(true);
      expect(resById.body.data).toHaveProperty('id', productId);
    });

    it('should update product dimensions and fields', async () => {
      const resLookup = await request(app.server).get(`/api/v1/products/${productSku}`);
      const productId = resLookup.body.data.id;

      const resUpdate = await request(app.server)
        .patch(`/api/v1/products/${productId}`)
        .send({
          name: 'Updated Integration Product Unit',
          unitVolume: 0.25,
          unitWeight: 10.0,
        })
        .expect(200);

      expect(resUpdate.body.success).toBe(true);
      expect(resUpdate.body.data).toHaveProperty('name', 'Updated Integration Product Unit');
      expect(resUpdate.body.data.unitVolume).toBe(0.25);
    });

    it('should list products with offset pagination', async () => {
      const res = await request(app.server).get('/api/v1/products?limit=5&page=1').expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('products');
      expect(res.body.data).toHaveProperty('totalCount');
    });

    it('should list products with cursor pagination', async () => {
      const res = await request(app.server)
        .get('/api/v1/products?limit=5&paginationType=cursor')
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('products');
    });

    it('should prevent category deletion if referenced by active products', async () => {
      const res = await request(app.server)
        .delete(`/api/v1/categories/${activeCategoryId}`)
        .expect(409);

      expect(res.body.success).toBe(false);
      expect(res.body.error.message).toContain('active products');
    });

    it('should delete product and cascade clean references', async () => {
      const resLookup = await request(app.server).get(`/api/v1/products/${productSku}`);
      const productId = resLookup.body.data.id;

      await request(app.server).delete(`/api/v1/products/${productId}`).expect(204);

      // Verify clean delete
      await request(app.server).get(`/api/v1/products/${productId}`).expect(404);
    });
  });
});
