export type FileStatus = 'UPLOADING' | 'AVAILABLE' | 'ARCHIVED' | 'DELETED';
export type VirusScanStatus = 'PENDING' | 'CLEAN' | 'INFECTED' | 'SKIPPED';

export interface FileProps {
  id: string;
  folderId: string | null;
  ownerId: string;
  originalName: string;
  storedKey: string;
  mimeType: string;
  sizeBytes: number;
  checksumSha256: string | null;
  status: FileStatus;
  virusScanStatus: VirusScanStatus;
  currentVersion: number;
  description: string | null;
  tags: string[];
  metadata: Record<string, string>;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export class FileAggregate {
  private constructor(private readonly props: FileProps) {}

  public static create(params: {
    id: string;
    folderId?: string | null;
    ownerId: string;
    originalName: string;
    storedKey: string;
    mimeType: string;
    sizeBytes: number;
    checksumSha256?: string | null;
    description?: string | null;
    tags?: string[];
    metadata?: Record<string, string>;
  }): FileAggregate {
    return new FileAggregate({
      id: params.id,
      folderId: params.folderId ?? null,
      ownerId: params.ownerId,
      originalName: params.originalName,
      storedKey: params.storedKey,
      mimeType: params.mimeType,
      sizeBytes: params.sizeBytes,
      checksumSha256: params.checksumSha256 ?? null,
      status: 'UPLOADING',
      virusScanStatus: 'PENDING',
      currentVersion: 1,
      description: params.description ?? null,
      tags: params.tags ?? [],
      metadata: params.metadata ?? {},
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    });
  }

  public static restore(props: FileProps): FileAggregate {
    return new FileAggregate(props);
  }

  public getProps(): FileProps {
    return { ...this.props };
  }

  // Getters
  public getId(): string {
    return this.props.id;
  }
  public getFolderId(): string | null {
    return this.props.folderId;
  }
  public getOwnerId(): string {
    return this.props.ownerId;
  }
  public getOriginalName(): string {
    return this.props.originalName;
  }
  public getStoredKey(): string {
    return this.props.storedKey;
  }
  public getMimeType(): string {
    return this.props.mimeType;
  }
  public getSizeBytes(): number {
    return this.props.sizeBytes;
  }
  public getChecksumSha256(): string | null {
    return this.props.checksumSha256;
  }
  public getStatus(): FileStatus {
    return this.props.status;
  }
  public getVirusScanStatus(): VirusScanStatus {
    return this.props.virusScanStatus;
  }
  public getCurrentVersion(): number {
    return this.props.currentVersion;
  }
  public getDescription(): string | null {
    return this.props.description;
  }
  public getTags(): string[] {
    return [...this.props.tags];
  }
  public getMetadata(): Record<string, string> {
    return { ...this.props.metadata };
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

  /**
   * Marks the file as AVAILABLE after successful upload + checksum verification.
   */
  public markAvailable(checksumSha256: string): void {
    if (this.props.status !== 'UPLOADING') {
      throw new Error(`Cannot mark file AVAILABLE from status ${this.props.status}`);
    }
    this.props.status = 'AVAILABLE';
    this.props.checksumSha256 = checksumSha256;
    this.props.updatedAt = new Date();
  }

  /**
   * Archives the file — it remains stored but is no longer active.
   */
  public archive(): void {
    if (this.props.status !== 'AVAILABLE') {
      throw new Error(`Cannot archive file in status ${this.props.status}`);
    }
    this.props.status = 'ARCHIVED';
    this.props.updatedAt = new Date();
  }

  /**
   * Restores an archived file back to AVAILABLE.
   */
  public restore(): void {
    if (this.props.status !== 'ARCHIVED') {
      throw new Error(`Cannot restore file in status ${this.props.status}`);
    }
    this.props.status = 'AVAILABLE';
    this.props.updatedAt = new Date();
  }

  /**
   * Soft-deletes the file.
   */
  public softDelete(): void {
    if (this.props.status === 'DELETED') {
      throw new Error('File is already deleted.');
    }
    this.props.status = 'DELETED';
    this.props.deletedAt = new Date();
    this.props.updatedAt = new Date();
  }

  /**
   * Moves the file to a different folder (or root if folderId is null).
   */
  public moveTo(folderId: string | null): void {
    if (this.props.status !== 'AVAILABLE') {
      throw new Error(`Cannot move file in status ${this.props.status}`);
    }
    this.props.folderId = folderId;
    this.props.updatedAt = new Date();
  }

  /**
   * Bumps the version counter when a new version is uploaded.
   */
  public incrementVersion(
    newStoredKey: string,
    newSizeBytes: number,
    checksumSha256: string | null
  ): void {
    if (this.props.status !== 'AVAILABLE') {
      throw new Error(`Cannot version file in status ${this.props.status}`);
    }
    this.props.storedKey = newStoredKey;
    this.props.sizeBytes = newSizeBytes;
    this.props.checksumSha256 = checksumSha256;
    this.props.currentVersion += 1;
    this.props.updatedAt = new Date();
  }

  /**
   * Updates descriptive metadata.
   */
  public updateMetadata(params: {
    description?: string | null;
    tags?: string[];
    metadata?: Record<string, string>;
  }): void {
    if (params.description !== undefined) this.props.description = params.description;
    if (params.tags !== undefined) this.props.tags = params.tags;
    if (params.metadata !== undefined) this.props.metadata = params.metadata;
    this.props.updatedAt = new Date();
  }

  /**
   * Updates the virus scan status.
   */
  public updateVirusScanStatus(status: VirusScanStatus): void {
    this.props.virusScanStatus = status;
    this.props.updatedAt = new Date();
  }

  /**
   * Returns true if the file is accessible to end users.
   */
  public isAccessible(): boolean {
    return this.props.status === 'AVAILABLE' && this.props.virusScanStatus !== 'INFECTED';
  }
}
