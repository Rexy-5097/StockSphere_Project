import { randomUUID } from 'crypto';
import { IFileRepository } from '../../domain/repositories/file.repository.interface.js';
import { IStorageProvider } from '../../domain/providers/storage-provider.interface.js';
import { FileAggregate } from '../../domain/entities/file.entity.js';
import { FileVersion } from '../../domain/entities/file-version.entity.js';
import {
  FilePermission,
  PermissionLevel,
  PrincipalType,
} from '../../domain/entities/file-permission.entity.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';

export interface UploadFileParams {
  ownerId: string;
  folderId?: string | null;
  originalName: string;
  mimeType: string;
  data: Buffer | NodeJS.ReadableStream;
  description?: string | null;
  tags?: string[];
  metadata?: Record<string, string>;
  changeNote?: string;
}

export interface UpdateFileParams {
  fileId: string;
  ownerId: string;
  data: Buffer | NodeJS.ReadableStream;
  mimeType: string;
  changeNote?: string;
}

export class FileUseCases {
  constructor(
    private readonly repo: IFileRepository,
    private readonly storage: IStorageProvider,
    private readonly txManager: ITransactionManager,
    private readonly uuidGenerator: IUUIDGenerator
  ) {}

  public async uploadFile(params: UploadFileParams): Promise<FileAggregate> {
    return this.txManager.execute(async () => {
      const id = this.uuidGenerator.generate();
      const storedKey = `files/${params.ownerId}/${id}/${params.originalName}`;

      const uploadResult = await this.storage.upload(storedKey, params.data, params.mimeType);

      const file = FileAggregate.create({
        id,
        folderId: params.folderId ?? null,
        ownerId: params.ownerId,
        originalName: params.originalName,
        storedKey: uploadResult.storedKey,
        mimeType: params.mimeType,
        sizeBytes: uploadResult.sizeBytes,
        checksumSha256: uploadResult.checksumSha256,
        description: params.description,
        tags: params.tags,
        metadata: params.metadata,
      });

      file.markAvailable(uploadResult.checksumSha256);

      const version = FileVersion.create({
        id: randomUUID(),
        fileId: id,
        versionNumber: 1,
        storedKey: uploadResult.storedKey,
        sizeBytes: uploadResult.sizeBytes,
        checksumSha256: uploadResult.checksumSha256,
        mimeType: params.mimeType,
        uploadedBy: params.ownerId,
        changeNote: params.changeNote ?? 'Initial upload',
      });

      await this.repo.saveFile(file);
      await this.repo.saveFileVersion(version);
      return file;
    });
  }

  public async uploadNewVersion(params: UpdateFileParams): Promise<FileAggregate> {
    return this.txManager.execute(async () => {
      const file = await this.repo.findFileByIdWithLock(params.fileId);
      if (!file) throw new Error(`File ${params.fileId} not found.`);
      if (file.getOwnerId() !== params.ownerId) throw new Error('Access denied.');

      const newVersionNumber = file.getCurrentVersion() + 1;
      const storedKey = `files/${params.ownerId}/${params.fileId}/v${newVersionNumber}/${file.getOriginalName()}`;

      const uploadResult = await this.storage.upload(storedKey, params.data, params.mimeType);
      file.incrementVersion(
        uploadResult.storedKey,
        uploadResult.sizeBytes,
        uploadResult.checksumSha256
      );

      const version = FileVersion.create({
        id: randomUUID(),
        fileId: params.fileId,
        versionNumber: newVersionNumber,
        storedKey: uploadResult.storedKey,
        sizeBytes: uploadResult.sizeBytes,
        checksumSha256: uploadResult.checksumSha256,
        mimeType: params.mimeType,
        uploadedBy: params.ownerId,
        changeNote: params.changeNote,
      });

      await this.repo.saveFile(file);
      await this.repo.saveFileVersion(version);
      return file;
    });
  }

  public async downloadFile(
    fileId: string,
    _requesterId: string
  ): Promise<{
    stream: NodeJS.ReadableStream;
    contentType: string;
    sizeBytes: number;
    originalName: string;
  }> {
    const file = await this.repo.findFileById(fileId);
    if (!file) throw new Error(`File ${fileId} not found.`);
    if (!file.isAccessible())
      throw new Error(`File ${fileId} is not accessible (status: ${file.getStatus()}).`);

    const result = await this.storage.download(file.getStoredKey());
    return {
      stream: result.stream,
      contentType: file.getMimeType(),
      sizeBytes: file.getSizeBytes(),
      originalName: file.getOriginalName(),
    };
  }

  public async generateSignedUrl(
    fileId: string,
    expiresInSeconds = 3600
  ): Promise<{ url: string; expiresAt: Date }> {
    const file = await this.repo.findFileById(fileId);
    if (!file) throw new Error(`File ${fileId} not found.`);
    if (!file.isAccessible()) throw new Error(`File ${fileId} is not accessible.`);
    return this.storage.generateSignedUrl(file.getStoredKey(), expiresInSeconds);
  }

  public async getMetadata(fileId: string): Promise<FileAggregate> {
    const file = await this.repo.findFileById(fileId);
    if (!file) throw new Error(`File ${fileId} not found.`);
    return file;
  }

  public async updateMetadata(
    fileId: string,
    params: {
      description?: string | null;
      tags?: string[];
      metadata?: Record<string, string>;
    }
  ): Promise<FileAggregate> {
    return this.txManager.execute(async () => {
      const file = await this.repo.findFileByIdWithLock(fileId);
      if (!file) throw new Error(`File ${fileId} not found.`);
      file.updateMetadata(params);
      await this.repo.saveFile(file);
      return file;
    });
  }

  public async archiveFile(fileId: string): Promise<FileAggregate> {
    return this.txManager.execute(async () => {
      const file = await this.repo.findFileByIdWithLock(fileId);
      if (!file) throw new Error(`File ${fileId} not found.`);
      file.archive();
      await this.repo.saveFile(file);
      return file;
    });
  }

  public async restoreFile(fileId: string): Promise<FileAggregate> {
    return this.txManager.execute(async () => {
      const file = await this.repo.findFileByIdWithLock(fileId);
      if (!file) throw new Error(`File ${fileId} not found.`);
      file.restore();
      await this.repo.saveFile(file);
      return file;
    });
  }

  public async deleteFile(fileId: string, ownerId: string): Promise<void> {
    return this.txManager.execute(async () => {
      const file = await this.repo.findFileByIdWithLock(fileId);
      if (!file) throw new Error(`File ${fileId} not found.`);
      if (file.getOwnerId() !== ownerId) throw new Error('Access denied.');
      file.softDelete();
      await this.repo.saveFile(file);
      await this.storage.delete(file.getStoredKey()).catch(() => {
        // Storage delete is best-effort; DB soft-delete is authoritative
      });
    });
  }

  public async moveFile(
    fileId: string,
    targetFolderId: string | null,
    ownerId: string
  ): Promise<FileAggregate> {
    return this.txManager.execute(async () => {
      const file = await this.repo.findFileByIdWithLock(fileId);
      if (!file) throw new Error(`File ${fileId} not found.`);
      if (file.getOwnerId() !== ownerId) throw new Error('Access denied.');
      file.moveTo(targetFolderId);
      await this.repo.saveFile(file);
      return file;
    });
  }

  public async copyFile(
    fileId: string,
    targetFolderId: string | null,
    ownerId: string
  ): Promise<FileAggregate> {
    return this.txManager.execute(async () => {
      const original = await this.repo.findFileById(fileId);
      if (!original) throw new Error(`File ${fileId} not found.`);
      if (!original.isAccessible()) throw new Error(`File ${fileId} is not accessible.`);

      const newId = this.uuidGenerator.generate();
      const newKey = `files/${ownerId}/${newId}/${original.getOriginalName()}`;

      const copyResult = await this.storage.copy(original.getStoredKey(), newKey);

      const copy = FileAggregate.create({
        id: newId,
        folderId: targetFolderId ?? null,
        ownerId,
        originalName: original.getOriginalName(),
        storedKey: copyResult.storedKey,
        mimeType: original.getMimeType(),
        sizeBytes: copyResult.sizeBytes,
        checksumSha256: copyResult.checksumSha256,
        description: original.getDescription(),
        tags: original.getTags(),
        metadata: original.getMetadata(),
      });
      copy.markAvailable(copyResult.checksumSha256);

      const version = FileVersion.create({
        id: randomUUID(),
        fileId: newId,
        versionNumber: 1,
        storedKey: copyResult.storedKey,
        sizeBytes: copyResult.sizeBytes,
        checksumSha256: copyResult.checksumSha256,
        mimeType: original.getMimeType(),
        uploadedBy: ownerId,
        changeNote: `Copied from file ${fileId}`,
      });

      await this.repo.saveFile(copy);
      await this.repo.saveFileVersion(version);
      return copy;
    });
  }

  public async listFiles(params: {
    folderId?: string | null;
    ownerId?: string;
    status?: string;
    mimeType?: string;
  }): Promise<FileAggregate[]> {
    return this.repo.listFiles(params);
  }

  public async listFileVersions(fileId: string): Promise<FileVersion[]> {
    return this.repo.listFileVersions(fileId);
  }

  public async grantPermission(params: {
    fileId: string;
    principalId: string;
    principalType: PrincipalType;
    permission: PermissionLevel;
    grantedBy: string;
    expiresAt?: Date | null;
  }): Promise<FilePermission> {
    return this.txManager.execute(async () => {
      const file = await this.repo.findFileById(params.fileId);
      if (!file) throw new Error(`File ${params.fileId} not found.`);

      const permission = FilePermission.create({
        id: this.uuidGenerator.generate(),
        fileId: params.fileId,
        principalId: params.principalId,
        principalType: params.principalType,
        permission: params.permission,
        grantedBy: params.grantedBy,
        expiresAt: params.expiresAt,
      });
      await this.repo.savePermission(permission);
      return permission;
    });
  }

  public async listPermissions(fileId: string): Promise<FilePermission[]> {
    return this.repo.listPermissions(fileId);
  }

  public async revokePermission(permissionId: string): Promise<void> {
    await this.repo.deletePermission(permissionId);
  }
}
