export interface FileVersionProps {
  id: string;
  fileId: string;
  versionNumber: number;
  storedKey: string;
  sizeBytes: number;
  checksumSha256: string | null;
  mimeType: string;
  uploadedBy: string;
  changeNote: string | null;
  createdAt: Date;
}

export class FileVersion {
  private constructor(private readonly props: FileVersionProps) {}

  public static create(params: {
    id: string;
    fileId: string;
    versionNumber: number;
    storedKey: string;
    sizeBytes: number;
    checksumSha256?: string | null;
    mimeType: string;
    uploadedBy: string;
    changeNote?: string | null;
  }): FileVersion {
    return new FileVersion({
      id: params.id,
      fileId: params.fileId,
      versionNumber: params.versionNumber,
      storedKey: params.storedKey,
      sizeBytes: params.sizeBytes,
      checksumSha256: params.checksumSha256 ?? null,
      mimeType: params.mimeType,
      uploadedBy: params.uploadedBy,
      changeNote: params.changeNote ?? null,
      createdAt: new Date(),
    });
  }

  public static restore(props: FileVersionProps): FileVersion {
    return new FileVersion(props);
  }

  public getProps(): FileVersionProps {
    return { ...this.props };
  }

  public getId(): string {
    return this.props.id;
  }
  public getFileId(): string {
    return this.props.fileId;
  }
  public getVersionNumber(): number {
    return this.props.versionNumber;
  }
  public getStoredKey(): string {
    return this.props.storedKey;
  }
  public getSizeBytes(): number {
    return this.props.sizeBytes;
  }
  public getChecksumSha256(): string | null {
    return this.props.checksumSha256;
  }
  public getMimeType(): string {
    return this.props.mimeType;
  }
  public getUploadedBy(): string {
    return this.props.uploadedBy;
  }
  public getChangeNote(): string | null {
    return this.props.changeNote;
  }
  public getCreatedAt(): Date {
    return this.props.createdAt;
  }
}
