export interface PermissionProps {
  id: string;
  resource: string; // e.g. inventory, orders, warehouse
  action: string; // e.g. read, write, delete, approve
  slug: string; // resource.action
  description?: string;
  createdAt?: Date;
}

export class Permission {
  private constructor(private readonly props: PermissionProps) {
    this.validate();
  }

  public static create(props: Omit<PermissionProps, 'slug'>): Permission {
    const slug = `${props.resource.toLowerCase().trim()}.${props.action.toLowerCase().trim()}`;
    return new Permission({
      ...props,
      slug,
      createdAt: props.createdAt || new Date(),
    });
  }

  public static createWithSlug(props: PermissionProps): Permission {
    return new Permission(props);
  }

  private validate(): void {
    if (!this.props.resource || this.props.resource.trim().length === 0) {
      throw new Error('Permission resource cannot be empty.');
    }
    if (!this.props.action || this.props.action.trim().length === 0) {
      throw new Error('Permission action cannot be empty.');
    }
    const expectedSlug = `${this.props.resource.toLowerCase().trim()}.${this.props.action.toLowerCase().trim()}`;
    if (this.props.slug !== expectedSlug) {
      throw new Error(
        `Permission slug must match resource.action. Got: ${this.props.slug}, Expected: ${expectedSlug}`
      );
    }
  }

  public getId(): string {
    return this.props.id;
  }

  public getResource(): string {
    return this.props.resource;
  }

  public getAction(): string {
    return this.props.action;
  }

  public getSlug(): string {
    return this.props.slug;
  }

  public getDescription(): string | undefined {
    return this.props.description;
  }

  public getCreatedAt(): Date {
    return this.props.createdAt!;
  }
}
