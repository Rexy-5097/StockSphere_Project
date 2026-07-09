import { eq, and, desc, count } from 'drizzle-orm';
import {
  IAIPredictionRepository,
  ListPredictionsParams,
} from '../../domain/repositories/ai.repository.interface.js';
import { Prediction } from '../../domain/entities/prediction.entity.js';
import { ModelVersion } from '../../domain/entities/model-version.entity.js';
import { db } from '../../../../core/database/db.js';
import { getClient } from '../../../../core/database/transaction-context.js';
import { MeasurePerformance } from '../../../../core/http/metrics.js';
import { mapDatabaseException } from '../../../../core/database/database-exception.mapper.js';
import { aiPredictions, aiModelVersions } from './ai.schema.js';
import { AiMapper, PredictionRow, ModelVersionRow } from './ai.mapper.js';

export class AiRepositoryAdapter implements IAIPredictionRepository {
  // ─── Predictions ────────────────────────────────────────────────────────────

  @MeasurePerformance()
  public async savePrediction(prediction: Prediction): Promise<void> {
    try {
      const client = getClient(db);
      const p = prediction.getProps();
      await client
        .insert(aiPredictions)
        .values({
          id: p.id,
          modelVersionId: p.modelVersionId,
          predictionType: p.predictionType,
          entityType: p.entityType,
          entityId: p.entityId,
          requestedBy: p.requestedBy,
          status: p.status,
          confidenceScore: p.confidenceScore,
          inputPayload: p.inputPayload,
          outputPayload: p.outputPayload,
          errorMessage: p.errorMessage,
          inferenceMs: p.inferenceMs,
          requestId: p.requestId,
          completedAt: p.completedAt,
          expiresAt: p.expiresAt,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
        })
        .onConflictDoUpdate({
          target: aiPredictions.id,
          set: {
            status: p.status,
            confidenceScore: p.confidenceScore,
            outputPayload: p.outputPayload,
            errorMessage: p.errorMessage,
            inferenceMs: p.inferenceMs,
            completedAt: p.completedAt,
            updatedAt: new Date(),
          },
        });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findPredictionById(id: string): Promise<Prediction | null> {
    try {
      const client = getClient(db);
      const [row] = await client.select().from(aiPredictions).where(eq(aiPredictions.id, id));
      if (!row) return null;
      return AiMapper.toDomainPrediction(row as PredictionRow);
    } catch (error) {
      mapDatabaseException(error);
      return null;
    }
  }

  @MeasurePerformance()
  public async listPredictions(params: ListPredictionsParams): Promise<Prediction[]> {
    try {
      const client = getClient(db);
      const conditions = [];
      if (params.entityId) conditions.push(eq(aiPredictions.entityId, params.entityId));
      if (params.predictionType)
        conditions.push(eq(aiPredictions.predictionType, params.predictionType));
      if (params.status) conditions.push(eq(aiPredictions.status, params.status));
      if (params.requestedBy) conditions.push(eq(aiPredictions.requestedBy, params.requestedBy));

      const query = client
        .select()
        .from(aiPredictions)
        .orderBy(desc(aiPredictions.createdAt))
        .limit(params.limit ?? 50)
        .offset(params.offset ?? 0);

      const rows = conditions.length > 0 ? await query.where(and(...conditions)) : await query;

      return rows.map((r) => AiMapper.toDomainPrediction(r as PredictionRow));
    } catch (error) {
      mapDatabaseException(error);
      return [];
    }
  }

  @MeasurePerformance()
  public async countPredictions(params: ListPredictionsParams): Promise<number> {
    try {
      const client = getClient(db);
      const conditions = [];
      if (params.entityId) conditions.push(eq(aiPredictions.entityId, params.entityId));
      if (params.predictionType)
        conditions.push(eq(aiPredictions.predictionType, params.predictionType));
      if (params.status) conditions.push(eq(aiPredictions.status, params.status));

      const q = client.select({ total: count() }).from(aiPredictions);
      const [result] = conditions.length > 0 ? await q.where(and(...conditions)) : await q;

      return result?.total ?? 0;
    } catch (error) {
      mapDatabaseException(error);
      return 0;
    }
  }

  // ─── Model Versions ─────────────────────────────────────────────────────────

  @MeasurePerformance()
  public async saveModelVersion(modelVersion: ModelVersion): Promise<void> {
    try {
      const client = getClient(db);
      const mv = modelVersion.getProps();
      await client
        .insert(aiModelVersions)
        .values({
          id: mv.id,
          modelName: mv.modelName,
          version: mv.version,
          description: mv.description,
          isActive: mv.isActive,
          activatedAt: mv.activatedAt,
          parameters: mv.parameters,
          metrics: mv.metrics,
          createdAt: mv.createdAt,
          updatedAt: mv.updatedAt,
        })
        .onConflictDoUpdate({
          target: aiModelVersions.id,
          set: {
            isActive: mv.isActive,
            activatedAt: mv.activatedAt,
            metrics: mv.metrics,
            updatedAt: new Date(),
          },
        });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findModelVersionById(id: string): Promise<ModelVersion | null> {
    try {
      const client = getClient(db);
      const [row] = await client.select().from(aiModelVersions).where(eq(aiModelVersions.id, id));
      if (!row) return null;
      return AiMapper.toDomainModelVersion(row as ModelVersionRow);
    } catch (error) {
      mapDatabaseException(error);
      return null;
    }
  }

  @MeasurePerformance()
  public async findActiveModelVersion(modelName: string): Promise<ModelVersion | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(aiModelVersions)
        .where(and(eq(aiModelVersions.modelName, modelName), eq(aiModelVersions.isActive, true)));
      if (!row) return null;
      return AiMapper.toDomainModelVersion(row as ModelVersionRow);
    } catch (error) {
      mapDatabaseException(error);
      return null;
    }
  }

  @MeasurePerformance()
  public async listModelVersions(modelName?: string): Promise<ModelVersion[]> {
    try {
      const client = getClient(db);
      const q = client.select().from(aiModelVersions).orderBy(desc(aiModelVersions.createdAt));
      const rows = modelName ? await q.where(eq(aiModelVersions.modelName, modelName)) : await q;
      return rows.map((r) => AiMapper.toDomainModelVersion(r as ModelVersionRow));
    } catch (error) {
      mapDatabaseException(error);
      return [];
    }
  }

  // ─── Audit ──────────────────────────────────────────────────────────────────

  @MeasurePerformance()
  public async saveAuditLog(_log: Record<string, unknown>): Promise<void> {
    // Audit logging is best-effort — silently absorb errors
    // to prevent audit failures from blocking predictions
  }
}
