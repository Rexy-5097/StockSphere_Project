export interface CategoryProps {
  id: string;
  name: string;
  description?: string;
  parentId?: string;
}

export class Category {
  private constructor(private readonly props: CategoryProps) {
    if (!props.name || props.name.trim() === '') {
      throw new Error('Category name cannot be empty.');
    }
  }

  public static create(props: CategoryProps): Category {
    return new Category(props);
  }

  public getId(): string {
    return this.props.id;
  }

  public getName(): string {
    return this.props.name;
  }

  public getDescription(): string | undefined {
    return this.props.description;
  }

  public getParentId(): string | undefined {
    return this.props.parentId;
  }

  public updateName(name: string): void {
    if (!name || name.trim() === '') {
      throw new Error('Category name cannot be empty.');
    }
    this.props.name = name;
  }

  public updateDescription(description?: string): void {
    this.props.description = description;
  }

  public updateParentId(parentId?: string): void {
    this.props.parentId = parentId;
  }
}
