import {
  Prediction,
  PredictionProps,
  PredictionType,
  PredictionStatus,
  EntityType,
} from '../../domain/entities/prediction.entity.js';
import { ModelVersion, ModelVersionProps } from '../../domain/entities/model-version.entity.js';

export interface PredictionRow {
  id: string;
  modelVersionId: string | null;
  predictionType: string;
  entityType: string;
  entityId: string;
  requestedBy: string | null;
  status: string;
  confidenceScore: number | null;
  inputPayload: unknown;
  outputPayload: unknown;
  errorMessage: string | null;
  inferenceMs: number | null;
  requestId: string | null;
  completedAt: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ModelVersionRow {
  id: string;
  modelName: string;
  version: string;
  description: string | null;
  isActive: boolean;
  activatedAt: Date | null;
  parameters: unknown;
  metrics: unknown;
  createdAt: Date;
  updatedAt: Date;
}

function safeJsonb(val: unknown): Record<string, unknown> | null {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return val as Record<string, unknown>;
  }
  return null;
}

function safeJsonbRequired(val: unknown): Record<string, unknown> {
  return safeJsonb(val) ?? {};
}

export class AiMapper {
  public static toDomainPrediction(row: PredictionRow): Prediction {
    const props: PredictionProps = {
      id: row.id,
      modelVersionId: row.modelVersionId,
      predictionType: row.predictionType as PredictionType,
      entityType: row.entityType as EntityType,
      entityId: row.entityId,
      requestedBy: row.requestedBy,
      status: row.status as PredictionStatus,
      confidenceScore: row.confidenceScore,
      inputPayload: safeJsonbRequired(row.inputPayload),
      outputPayload: safeJsonb(row.outputPayload),
      errorMessage: row.errorMessage,
      inferenceMs: row.inferenceMs,
      requestId: row.requestId,
      completedAt: row.completedAt,
      expiresAt: row.expiresAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
    return Prediction.restore(props);
  }

  public static toDomainModelVersion(row: ModelVersionRow): ModelVersion {
    const props: ModelVersionProps = {
      id: row.id,
      modelName: row.modelName,
      version: row.version,
      description: row.description,
      isActive: row.isActive,
      activatedAt: row.activatedAt,
      parameters: safeJsonb(row.parameters),
      metrics: safeJsonb(row.metrics),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
    return ModelVersion.restore(props);
  }
}
