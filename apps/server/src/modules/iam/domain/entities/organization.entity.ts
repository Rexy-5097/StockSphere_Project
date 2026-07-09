export interface OrganizationProps {
  id: string;
  code: string;
  legalName: string;
  displayName: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'DELETED';
  createdAt?: Date;
  updatedAt?: Date;
}

export class Organization {
  private constructor(private readonly props: OrganizationProps) {
    this.validate();
  }

  public static create(props: OrganizationProps): Organization {
    return new Organization({
      ...props,
      createdAt: props.createdAt || new Date(),
      updatedAt: props.updatedAt || new Date(),
    });
  }

  private validate(): void {
    if (!this.props.code || this.props.code.trim().length === 0) {
      throw new Error('Organization code cannot be empty.');
    }
    if (!this.props.legalName || this.props.legalName.trim().length === 0) {
      throw new Error('Organization legal name cannot be empty.');
    }
  }

  public getId(): string {
    return this.props.id;
  }

  public getCode(): string {
    return this.props.code;
  }

  public getLegalName(): string {
    return this.props.legalName;
  }

  public getDisplayName(): string {
    return this.props.displayName;
  }

  public getStatus(): 'ACTIVE' | 'SUSPENDED' | 'DELETED' {
    return this.props.status;
  }

  public getCreatedAt(): Date {
    return this.props.createdAt!;
  }

  public getUpdatedAt(): Date {
    return this.props.updatedAt!;
  }

  public suspend(): void {
    this.props.status = 'SUSPENDED';
    this.props.updatedAt = new Date();
  }

  public activate(): void {
    this.props.status = 'ACTIVE';
    this.props.updatedAt = new Date();
  }

  public delete(): void {
    this.props.status = 'DELETED';
    this.props.updatedAt = new Date();
  }

  public updateDetails(legalName?: string, displayName?: string): void {
    if (legalName) this.props.legalName = legalName;
    if (displayName) this.props.displayName = displayName;
    this.validate();
    this.props.updatedAt = new Date();
  }
}
