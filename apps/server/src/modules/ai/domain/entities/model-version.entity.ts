export interface ModelVersionProps {
  id: string;
  modelName: string;
  version: string;
  description: string | null;
  isActive: boolean;
  activatedAt: Date | null;
  parameters: Record<string, unknown> | null;
  metrics: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
}

export class ModelVersion {
  private constructor(private readonly props: ModelVersionProps) {}

  public static create(params: {
    id: string;
    modelName: string;
    version: string;
    description?: string | null;
    parameters?: Record<string, unknown> | null;
    metrics?: Record<string, unknown> | null;
  }): ModelVersion {
    return new ModelVersion({
      id: params.id,
      modelName: params.modelName,
      version: params.version,
      description: params.description ?? null,
      isActive: false,
      activatedAt: null,
      parameters: params.parameters ?? null,
      metrics: params.metrics ?? null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  public static restore(props: ModelVersionProps): ModelVersion {
    return new ModelVersion(props);
  }

  public getProps(): ModelVersionProps {
    return { ...this.props };
  }

  public getId(): string {
    return this.props.id;
  }
  public getModelName(): string {
    return this.props.modelName;
  }
  public getVersion(): string {
    return this.props.version;
  }
  public getDescription(): string | null {
    return this.props.description;
  }
  public isActive(): boolean {
    return this.props.isActive;
  }
  public getActivatedAt(): Date | null {
    return this.props.activatedAt;
  }
  public getParameters(): Record<string, unknown> | null {
    return this.props.parameters;
  }
  public getMetrics(): Record<string, unknown> | null {
    return this.props.metrics;
  }
  public getCreatedAt(): Date {
    return this.props.createdAt;
  }
  public getUpdatedAt(): Date {
    return this.props.updatedAt;
  }

  public activate(): void {
    if (this.props.isActive) {
      throw new Error(
        `Model version ${this.props.modelName}@${this.props.version} is already active.`
      );
    }
    this.props.isActive = true;
    this.props.activatedAt = new Date();
    this.props.updatedAt = new Date();
  }

  public deactivate(): void {
    if (!this.props.isActive) {
      throw new Error(`Model version ${this.props.modelName}@${this.props.version} is not active.`);
    }
    this.props.isActive = false;
    this.props.updatedAt = new Date();
  }

  public updateMetrics(metrics: Record<string, unknown>): void {
    this.props.metrics = metrics;
    this.props.updatedAt = new Date();
  }
}
