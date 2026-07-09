import { describe, it, expect } from 'vitest';
import { Prediction } from './entities/prediction.entity.js';
import { ModelVersion } from './entities/model-version.entity.js';

describe('AI Domain Tests', () => {
  // ─── Prediction Entity ─────────────────────────────────────────────────────

  describe('Prediction entity', () => {
    const makePrediction = () =>
      Prediction.create({
        id: 'pred-1',
        predictionType: 'DEMAND_FORECAST',
        entityType: 'SKU',
        entityId: 'sku-001',
        inputPayload: { skuId: 'sku-001', horizonDays: 30 },
        requestedBy: 'user-1',
      });

    it('creates in PENDING status', () => {
      const p = makePrediction();
      expect(p.getStatus()).toBe('PENDING');
      expect(p.getConfidenceScore()).toBeNull();
      expect(p.getOutputPayload()).toBeNull();
    });

    it('transitions PENDING → RUNNING', () => {
      const p = makePrediction();
      p.markRunning();
      expect(p.getStatus()).toBe('RUNNING');
    });

    it('throws when marking RUNNING from non-PENDING status', () => {
      const p = makePrediction();
      p.markRunning();
      expect(() => p.markRunning()).toThrow('Cannot mark prediction as RUNNING');
    });

    it('transitions RUNNING → COMPLETED with output and confidence', () => {
      const p = makePrediction();
      p.markRunning();
      p.markCompleted({ forecast: [] }, 0.92, 145);
      expect(p.getStatus()).toBe('COMPLETED');
      expect(p.getConfidenceScore()).toBe(0.92);
      expect(p.getInferenceMs()).toBe(145);
      expect(p.getCompletedAt()).toBeInstanceOf(Date);
    });

    it('throws when confidence score is outside 0–1', () => {
      const p = makePrediction();
      p.markRunning();
      expect(() => p.markCompleted({}, 1.5, 100)).toThrow(
        'Confidence score must be between 0.0 and 1.0'
      );
      expect(() => p.markCompleted({}, -0.1, 100)).toThrow(
        'Confidence score must be between 0.0 and 1.0'
      );
    });

    it('transitions RUNNING → FAILED', () => {
      const p = makePrediction();
      p.markRunning();
      p.markFailed('AI service timeout');
      expect(p.getStatus()).toBe('FAILED');
      expect(p.getErrorMessage()).toBe('AI service timeout');
    });

    it('throws when trying to complete a non-RUNNING prediction', () => {
      const p = makePrediction();
      expect(() => p.markCompleted({}, 0.9, 100)).toThrow('Cannot mark prediction as COMPLETED');
    });

    it('isValid returns false for non-COMPLETED predictions', () => {
      const p = makePrediction();
      expect(p.isValid()).toBe(false);
      p.markRunning();
      expect(p.isValid()).toBe(false);
    });

    it('isValid returns true for completed non-expired predictions', () => {
      const p = makePrediction();
      p.markRunning();
      p.markCompleted({ data: 'ok' }, 0.88, 200);
      expect(p.isValid()).toBe(true);
    });

    it('isValid returns false for expired predictions', () => {
      const p = Prediction.create({
        id: 'pred-expired',
        predictionType: 'EOQ',
        entityType: 'SKU',
        entityId: 'sku-2',
        inputPayload: {},
        ttlSeconds: 0, // Already expired
      });
      p.markRunning();
      p.markCompleted({}, 0.9, 50);
      // Manually inject a past expiresAt via restore
      const props = p.getProps();
      props.expiresAt = new Date(Date.now() - 1000);
      const expired = Prediction.restore(props);
      expect(expired.isValid()).toBe(false);
    });

    it('isHighConfidence returns true above threshold', () => {
      const p = makePrediction();
      p.markRunning();
      p.markCompleted({}, 0.88, 100);
      expect(p.isHighConfidence(0.75)).toBe(true);
      expect(p.isHighConfidence(0.95)).toBe(false);
    });

    it('preserves inputPayload immutably', () => {
      const p = makePrediction();
      const payload = p.getInputPayload();
      payload['injected'] = 'evil';
      expect(p.getInputPayload()['injected']).toBeUndefined();
    });

    it('restore round-trips all props', () => {
      const p = makePrediction();
      p.markRunning();
      p.markCompleted({ items: [1, 2] }, 0.91, 300);
      const restored = Prediction.restore(p.getProps());
      expect(restored.getId()).toBe('pred-1');
      expect(restored.getStatus()).toBe('COMPLETED');
      expect(restored.getConfidenceScore()).toBe(0.91);
    });

    it('markFailed from PENDING status is allowed', () => {
      const p = makePrediction();
      p.markFailed('queue error');
      expect(p.getStatus()).toBe('FAILED');
    });
  });

  // ─── ModelVersion Entity ───────────────────────────────────────────────────

  describe('ModelVersion entity', () => {
    const makeModelVersion = () =>
      ModelVersion.create({
        id: 'mv-1',
        modelName: 'demand_prophet',
        version: '1.1.5',
        description: 'Prophet demand forecasting model',
      });

    it('creates in inactive state', () => {
      const mv = makeModelVersion();
      expect(mv.isActive()).toBe(false);
      expect(mv.getActivatedAt()).toBeNull();
    });

    it('activates a model version', () => {
      const mv = makeModelVersion();
      mv.activate();
      expect(mv.isActive()).toBe(true);
      expect(mv.getActivatedAt()).toBeInstanceOf(Date);
    });

    it('throws when activating already-active model', () => {
      const mv = makeModelVersion();
      mv.activate();
      expect(() => mv.activate()).toThrow('already active');
    });

    it('deactivates an active model version', () => {
      const mv = makeModelVersion();
      mv.activate();
      mv.deactivate();
      expect(mv.isActive()).toBe(false);
    });

    it('throws when deactivating an inactive model', () => {
      const mv = makeModelVersion();
      expect(() => mv.deactivate()).toThrow('not active');
    });

    it('updates model metrics', () => {
      const mv = makeModelVersion();
      mv.updateMetrics({ mae: 12.5, rmse: 18.2 });
      expect(mv.getMetrics()).toEqual({ mae: 12.5, rmse: 18.2 });
    });

    it('restore round-trips all props', () => {
      const mv = makeModelVersion();
      mv.activate();
      const restored = ModelVersion.restore(mv.getProps());
      expect(restored.getId()).toBe('mv-1');
      expect(restored.isActive()).toBe(true);
      expect(restored.getModelName()).toBe('demand_prophet');
    });
  });
});
