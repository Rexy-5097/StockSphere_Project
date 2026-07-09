export interface FolderProps {
  id: string;
  name: string;
  parentId: string | null;
  ownerId: string;
  description: string | null;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export class Folder {
  private constructor(private readonly props: FolderProps) {}

  public static create(params: {
    id: string;
    name: string;
    ownerId: string;
    parentId?: string | null;
    description?: string | null;
  }): Folder {
    if (!params.name || params.name.trim().length === 0) {
      throw new Error('Folder name must not be empty.');
    }
    return new Folder({
      id: params.id,
      name: params.name.trim(),
      parentId: params.parentId ?? null,
      ownerId: params.ownerId,
      description: params.description ?? null,
      isDeleted: false,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    });
  }

  public static restore(props: FolderProps): Folder {
    return new Folder(props);
  }

  public getProps(): FolderProps {
    return { ...this.props };
  }

  public getId(): string {
    return this.props.id;
  }
  public getName(): string {
    return this.props.name;
  }
  public getParentId(): string | null {
    return this.props.parentId;
  }
  public getOwnerId(): string {
    return this.props.ownerId;
  }
  public getDescription(): string | null {
    return this.props.description;
  }
  public isDeleted(): boolean {
    return this.props.isDeleted;
  }
  public getCreatedAt(): Date {
    return this.props.createdAt;
  }
  public getUpdatedAt(): Date {
    return this.props.updatedAt;
  }
  public getDeletedAt(): Date | null {
    return this.props.deletedAt;
  }

  public rename(newName: string): void {
    if (!newName || newName.trim().length === 0) {
      throw new Error('Folder name must not be empty.');
    }
    this.props.name = newName.trim();
    this.props.updatedAt = new Date();
  }

  public updateDescription(description: string | null): void {
    this.props.description = description;
    this.props.updatedAt = new Date();
  }

  public move(newParentId: string | null): void {
    if (this.props.isDeleted) {
      throw new Error('Cannot move a deleted folder.');
    }
    this.props.parentId = newParentId;
    this.props.updatedAt = new Date();
  }

  public softDelete(): void {
    if (this.props.isDeleted) {
      throw new Error('Folder is already deleted.');
    }
    this.props.isDeleted = true;
    this.props.deletedAt = new Date();
    this.props.updatedAt = new Date();
  }
}
