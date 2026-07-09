import {
  pgTable,
  varchar,
  uuid,
  timestamp,
  integer,
  doublePrecision,
  jsonb,
  boolean,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import {
  primaryKeyHelper,
  auditTimestampsHelper,
} from '../../../../core/database/schema-helpers.js';

/**
 * AI Model Versions Table
 * Tracks which model version produced each prediction for reproducibility.
 */
export const aiModelVersions = pgTable('ai_model_versions', {
  ...primaryKeyHelper,
  modelName: varchar('model_name', { length: 100 }).notNull(), // e.g. 'demand_prophet', 'reorder_xgboost'
  version: varchar('version', { length: 50 }).notNull(),
  description: varchar('description', { length: 500 }),
  isActive: boolean('is_active').default(false).notNull(),
  activatedAt: timestamp('activated_at', { withTimezone: true }),
  parameters: jsonb('parameters'), // hyperparameters JSON
  metrics: jsonb('metrics'), // training metrics JSON
  ...auditTimestampsHelper,
});

/**
 * AI Predictions Table
 * Core persistence for all prediction results.
 */
export const aiPredictions = pgTable('ai_predictions', {
  ...primaryKeyHelper,
  modelVersionId: uuid('model_version_id').references(() => aiModelVersions.id, {
    onDelete: 'set null',
  }),
  predictionType: varchar('prediction_type', { length: 100 }).notNull(),
  // e.g. DEMAND_FORECAST, INVENTORY_FORECAST, REORDER_POINT, EOQ, SAFETY_STOCK,
  //      LEAD_TIME, SUPPLIER_RISK, ABC_CLASSIFICATION, SLOTTING_OPTIMIZATION, ANOMALY_DETECTION
  entityType: varchar('entity_type', { length: 50 }).notNull(), // PRODUCT, SUPPLIER, WAREHOUSE, SKU
  entityId: varchar('entity_id', { length: 100 }).notNull(), // the ID being predicted for
  requestedBy: varchar('requested_by', { length: 100 }),
  status: varchar('status', { length: 50 }).default('PENDING').notNull(),
  // PENDING, RUNNING, COMPLETED, FAILED
  confidenceScore: doublePrecision('confidence_score'), // 0.0 – 1.0
  inputPayload: jsonb('input_payload').notNull(), // serialized request inputs
  outputPayload: jsonb('output_payload'), // serialized prediction results
  errorMessage: varchar('error_message', { length: 1000 }),
  inferenceMs: integer('inference_ms'), // wall-clock inference time
  requestId: varchar('request_id', { length: 255 }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  ...auditTimestampsHelper,
});

/**
 * AI Inference Jobs Table
 * Background job tracking for async prediction requests.
 */
export const aiInferenceJobs = pgTable('ai_inference_jobs', {
  ...primaryKeyHelper,
  predictionId: uuid('prediction_id')
    .references(() => aiPredictions.id, { onDelete: 'cascade' })
    .notNull(),
  jobType: varchar('job_type', { length: 100 }).notNull(),
  status: varchar('status', { length: 50 }).default('QUEUED').notNull(),
  // QUEUED, RUNNING, COMPLETED, FAILED, RETRYING
  attemptCount: integer('attempt_count').default(0).notNull(),
  maxAttempts: integer('max_attempts').default(3).notNull(),
  scheduledAt: timestamp('scheduled_at', { withTimezone: true }).defaultNow().notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  errorMessage: varchar('error_message', { length: 1000 }),
  workerNode: varchar('worker_node', { length: 100 }),
  ...auditTimestampsHelper,
});

/**
 * Relations
 */
export const aiModelVersionsRelations = relations(aiModelVersions, ({ many }) => ({
  predictions: many(aiPredictions),
}));

export const aiPredictionsRelations = relations(aiPredictions, ({ one, many }) => ({
  modelVersion: one(aiModelVersions, {
    fields: [aiPredictions.modelVersionId],
    references: [aiModelVersions.id],
  }),
  jobs: many(aiInferenceJobs),
}));

export const aiInferenceJobsRelations = relations(aiInferenceJobs, ({ one }) => ({
  prediction: one(aiPredictions, {
    fields: [aiInferenceJobs.predictionId],
    references: [aiPredictions.id],
  }),
}));
