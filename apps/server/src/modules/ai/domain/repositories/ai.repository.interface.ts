import { Prediction, PredictionType } from '../entities/prediction.entity.js';
import { ModelVersion } from '../entities/model-version.entity.js';

export interface ListPredictionsParams {
  entityId?: string;
  predictionType?: PredictionType;
  status?: string;
  requestedBy?: string;
  limit?: number;
  offset?: number;
}

export interface IAIPredictionRepository {
  // Predictions
  savePrediction(prediction: Prediction): Promise<void>;
  findPredictionById(id: string): Promise<Prediction | null>;
  listPredictions(params: ListPredictionsParams): Promise<Prediction[]>;
  countPredictions(params: ListPredictionsParams): Promise<number>;

  // Model Versions
  saveModelVersion(modelVersion: ModelVersion): Promise<void>;
  findModelVersionById(id: string): Promise<ModelVersion | null>;
  findActiveModelVersion(modelName: string): Promise<ModelVersion | null>;
  listModelVersions(modelName?: string): Promise<ModelVersion[]>;

  // Audit log (best-effort)
  saveAuditLog(log: Record<string, unknown>): Promise<void>;
}
