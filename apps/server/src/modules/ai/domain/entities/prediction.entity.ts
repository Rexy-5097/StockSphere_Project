export type PredictionType =
  | 'DEMAND_FORECAST'
  | 'INVENTORY_FORECAST'
  | 'REORDER_POINT'
  | 'EOQ'
  | 'SAFETY_STOCK'
  | 'LEAD_TIME'
  | 'SUPPLIER_RISK'
  | 'ABC_CLASSIFICATION'
  | 'SLOTTING_OPTIMIZATION'
  | 'ANOMALY_DETECTION';

export type PredictionStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';
export type EntityType = 'PRODUCT' | 'SUPPLIER' | 'WAREHOUSE' | 'SKU';

export interface PredictionProps {
  id: string;
  modelVersionId: string | null;
  predictionType: PredictionType;
  entityType: EntityType;
  entityId: string;
  requestedBy: string | null;
  status: PredictionStatus;
  confidenceScore: number | null;
  inputPayload: Record<string, unknown>;
  outputPayload: Record<string, unknown> | null;
  errorMessage: string | null;
  inferenceMs: number | null;
  requestId: string | null;
  completedAt: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export class Prediction {
  private constructor(private readonly props: PredictionProps) {}

  public static create(params: {
    id: string;
    predictionType: PredictionType;
    entityType: EntityType;
    entityId: string;
    inputPayload: Record<string, unknown>;
    requestedBy?: string | null;
    modelVersionId?: string | null;
    requestId?: string | null;
    ttlSeconds?: number;
  }): Prediction {
    const expiresAt = params.ttlSeconds ? new Date(Date.now() + params.ttlSeconds * 1000) : null;

    return new Prediction({
      id: params.id,
      modelVersionId: params.modelVersionId ?? null,
      predictionType: params.predictionType,
      entityType: params.entityType,
      entityId: params.entityId,
      requestedBy: params.requestedBy ?? null,
      status: 'PENDING',
      confidenceScore: null,
      inputPayload: params.inputPayload,
      outputPayload: null,
      errorMessage: null,
      inferenceMs: null,
      requestId: params.requestId ?? null,
      completedAt: null,
      expiresAt,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  public static restore(props: PredictionProps): Prediction {
    return new Prediction(props);
  }

  public getProps(): PredictionProps {
    return { ...this.props };
  }

  // Getters
  public getId(): string {
    return this.props.id;
  }
  public getPredictionType(): PredictionType {
    return this.props.predictionType;
  }
  public getEntityType(): EntityType {
    return this.props.entityType;
  }
  public getEntityId(): string {
    return this.props.entityId;
  }
  public getStatus(): PredictionStatus {
    return this.props.status;
  }
  public getConfidenceScore(): number | null {
    return this.props.confidenceScore;
  }
  public getInputPayload(): Record<string, unknown> {
    return { ...this.props.inputPayload };
  }
  public getOutputPayload(): Record<string, unknown> | null {
    return this.props.outputPayload ? { ...this.props.outputPayload } : null;
  }
  public getErrorMessage(): string | null {
    return this.props.errorMessage;
  }
  public getInferenceMs(): number | null {
    return this.props.inferenceMs;
  }
  public getRequestedBy(): string | null {
    return this.props.requestedBy;
  }
  public getModelVersionId(): string | null {
    return this.props.modelVersionId;
  }
  public getCreatedAt(): Date {
    return this.props.createdAt;
  }
  public getUpdatedAt(): Date {
    return this.props.updatedAt;
  }
  public getCompletedAt(): Date | null {
    return this.props.completedAt;
  }
  public getExpiresAt(): Date | null {
    return this.props.expiresAt;
  }
  public getRequestId(): string | null {
    return this.props.requestId;
  }

  /**
   * Transition: PENDING → RUNNING
   */
  public markRunning(): void {
    if (this.props.status !== 'PENDING') {
      throw new Error(`Cannot mark prediction as RUNNING from status: ${this.props.status}`);
    }
    this.props.status = 'RUNNING';
    this.props.updatedAt = new Date();
  }

  /**
   * Transition: RUNNING → COMPLETED
   * Validates confidence score is between 0 and 1.
   */
  public markCompleted(
    output: Record<string, unknown>,
    confidenceScore: number,
    inferenceMs: number
  ): void {
    if (this.props.status !== 'RUNNING') {
      throw new Error(`Cannot mark prediction as COMPLETED from status: ${this.props.status}`);
    }
    if (confidenceScore < 0 || confidenceScore > 1) {
      throw new Error(`Confidence score must be between 0.0 and 1.0, got: ${confidenceScore}`);
    }
    this.props.status = 'COMPLETED';
    this.props.outputPayload = output;
    this.props.confidenceScore = confidenceScore;
    this.props.inferenceMs = inferenceMs;
    this.props.completedAt = new Date();
    this.props.updatedAt = new Date();
  }

  /**
   * Transition: RUNNING → FAILED
   */
  public markFailed(errorMessage: string): void {
    if (this.props.status !== 'RUNNING' && this.props.status !== 'PENDING') {
      throw new Error(`Cannot mark prediction as FAILED from status: ${this.props.status}`);
    }
    this.props.status = 'FAILED';
    this.props.errorMessage = errorMessage;
    this.props.completedAt = new Date();
    this.props.updatedAt = new Date();
  }

  /**
   * Returns true if this prediction result is still valid (not expired).
   */
  public isValid(now: Date = new Date()): boolean {
    if (this.props.status !== 'COMPLETED') return false;
    if (!this.props.expiresAt) return true;
    return this.props.expiresAt > now;
  }

  /**
   * Returns true if confidence is above the given threshold.
   */
  public isHighConfidence(threshold = 0.75): boolean {
    return (this.props.confidenceScore ?? 0) >= threshold;
  }
}
