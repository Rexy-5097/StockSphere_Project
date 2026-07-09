import { eq, and, sql, asc } from 'drizzle-orm';
import {
  IFileRepository,
  ListFilesParams,
} from '../../domain/repositories/file.repository.interface.js';
import { FileAggregate } from '../../domain/entities/file.entity.js';
import { Folder } from '../../domain/entities/folder.entity.js';
import { FileVersion } from '../../domain/entities/file-version.entity.js';
import { FilePermission, PermissionLevel } from '../../domain/entities/file-permission.entity.js';
import { db } from '../../../../core/database/db.js';
import { getClient } from '../../../../core/database/transaction-context.js';
import { MeasurePerformance } from '../../../../core/http/metrics.js';
import { mapDatabaseException } from '../../../../core/database/database-exception.mapper.js';
import { files, folders, fileVersions, filePermissions, fileAuditHistory } from './file.schema.js';
import {
  FileMapper,
  FileRow,
  FolderRow,
  FileVersionRow,
  FilePermissionRow,
} from './file.mapper.js';

export class FileRepositoryAdapter implements IFileRepository {
  // ─── Files ───────────────────────────────────────────────────────────────

  @MeasurePerformance()
  public async saveFile(file: FileAggregate): Promise<void> {
    try {
      const client = getClient(db);
      const props = file.getProps();
      await client
        .insert(files)
        .values({
          id: props.id,
          folderId: props.folderId,
          ownerId: props.ownerId,
          originalName: props.originalName,
          storedKey: props.storedKey,
          mimeType: props.mimeType,
          sizeBytes: props.sizeBytes,
          checksumSha256: props.checksumSha256,
          status: props.status,
          virusScanStatus: props.virusScanStatus,
          currentVersion: props.currentVersion,
          description: props.description,
          tagsJson: props.tags,
          metadataJson: props.metadata,
          createdAt: props.createdAt,
          updatedAt: props.updatedAt,
          deletedAt: props.deletedAt,
        })
        .onConflictDoUpdate({
          target: files.id,
          set: {
            folderId: props.folderId,
            storedKey: props.storedKey,
            sizeBytes: props.sizeBytes,
            checksumSha256: props.checksumSha256,
            status: props.status,
            virusScanStatus: props.virusScanStatus,
            currentVersion: props.currentVersion,
            description: props.description,
            tagsJson: props.tags,
            metadataJson: props.metadata,
            updatedAt: new Date(),
            deletedAt: props.deletedAt,
          },
        });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findFileById(id: string): Promise<FileAggregate | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(files)
        .where(and(eq(files.id, id), sql`${files.deletedAt} IS NULL`));
      if (!row) return null;
      return FileMapper.toDomainFile(row as FileRow);
    } catch (error) {
      mapDatabaseException(error);
      return null;
    }
  }

  @MeasurePerformance()
  public async findFileByIdWithLock(id: string): Promise<FileAggregate | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(files)
        .where(and(eq(files.id, id), sql`${files.deletedAt} IS NULL`))
        .for('update');
      if (!row) return null;
      return FileMapper.toDomainFile(row as FileRow);
    } catch (error) {
      mapDatabaseException(error);
      return null;
    }
  }

  @MeasurePerformance()
  public async listFiles(params: ListFilesParams): Promise<FileAggregate[]> {
    try {
      const client = getClient(db);
      const conditions = [sql`${files.deletedAt} IS NULL`];
      if (params.folderId !== undefined) {
        conditions.push(
          params.folderId === null
            ? sql`${files.folderId} IS NULL`
            : eq(files.folderId, params.folderId)
        );
      }
      if (params.ownerId) conditions.push(eq(files.ownerId, params.ownerId));
      if (params.status) conditions.push(eq(files.status, params.status));
      if (params.mimeType) conditions.push(eq(files.mimeType, params.mimeType));

      const rows = await client
        .select()
        .from(files)
        .where(and(...conditions))
        .orderBy(asc(files.originalName));
      return rows.map((r) => FileMapper.toDomainFile(r as FileRow));
    } catch (error) {
      mapDatabaseException(error);
      return [];
    }
  }

  @MeasurePerformance()
  public async deleteFile(id: string): Promise<void> {
    try {
      const client = getClient(db);
      await client
        .update(files)
        .set({ status: 'DELETED', deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(files.id, id));
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  // ─── Versions ────────────────────────────────────────────────────────────

  @MeasurePerformance()
  public async saveFileVersion(version: FileVersion): Promise<void> {
    try {
      const client = getClient(db);
      const props = version.getProps();
      await client
        .insert(fileVersions)
        .values({
          id: props.id,
          fileId: props.fileId,
          versionNumber: props.versionNumber,
          storedKey: props.storedKey,
          sizeBytes: props.sizeBytes,
          checksumSha256: props.checksumSha256,
          mimeType: props.mimeType,
          uploadedBy: props.uploadedBy,
          changeNote: props.changeNote,
          createdAt: props.createdAt,
        })
        .onConflictDoNothing();
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async listFileVersions(fileId: string): Promise<FileVersion[]> {
    try {
      const client = getClient(db);
      const rows = await client
        .select()
        .from(fileVersions)
        .where(eq(fileVersions.fileId, fileId))
        .orderBy(asc(fileVersions.versionNumber));
      return rows.map((r) => FileMapper.toDomainFileVersion(r as FileVersionRow));
    } catch (error) {
      mapDatabaseException(error);
      return [];
    }
  }

  @MeasurePerformance()
  public async findFileVersionByNumber(
    fileId: string,
    versionNumber: number
  ): Promise<FileVersion | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(fileVersions)
        .where(and(eq(fileVersions.fileId, fileId), eq(fileVersions.versionNumber, versionNumber)));
      if (!row) return null;
      return FileMapper.toDomainFileVersion(row as FileVersionRow);
    } catch (error) {
      mapDatabaseException(error);
      return null;
    }
  }

  // ─── Folders ─────────────────────────────────────────────────────────────

  @MeasurePerformance()
  public async saveFolder(folder: Folder): Promise<void> {
    try {
      const client = getClient(db);
      const props = folder.getProps();
      await client
        .insert(folders)
        .values({
          id: props.id,
          name: props.name,
          parentId: props.parentId,
          ownerId: props.ownerId,
          description: props.description,
          isDeleted: props.isDeleted,
          createdAt: props.createdAt,
          updatedAt: props.updatedAt,
          deletedAt: props.deletedAt,
        })
        .onConflictDoUpdate({
          target: folders.id,
          set: {
            name: props.name,
            parentId: props.parentId,
            description: props.description,
            isDeleted: props.isDeleted,
            updatedAt: new Date(),
            deletedAt: props.deletedAt,
          },
        });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findFolderById(id: string): Promise<Folder | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(folders)
        .where(and(eq(folders.id, id), sql`${folders.deletedAt} IS NULL`));
      if (!row) return null;
      return FileMapper.toDomainFolder(row as FolderRow);
    } catch (error) {
      mapDatabaseException(error);
      return null;
    }
  }

  @MeasurePerformance()
  public async listFolders(parentId?: string | null, ownerId?: string): Promise<Folder[]> {
    try {
      const client = getClient(db);
      const conditions = [sql`${folders.deletedAt} IS NULL`];
      if (parentId !== undefined) {
        conditions.push(
          parentId === null ? sql`${folders.parentId} IS NULL` : eq(folders.parentId, parentId)
        );
      }
      if (ownerId) conditions.push(eq(folders.ownerId, ownerId));

      const rows = await client
        .select()
        .from(folders)
        .where(and(...conditions))
        .orderBy(asc(folders.name));
      return rows.map((r) => FileMapper.toDomainFolder(r as FolderRow));
    } catch (error) {
      mapDatabaseException(error);
      return [];
    }
  }

  @MeasurePerformance()
  public async deleteFolder(id: string): Promise<void> {
    try {
      const client = getClient(db);
      await client
        .update(folders)
        .set({ isDeleted: true, deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(folders.id, id));
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  // ─── Permissions ─────────────────────────────────────────────────────────

  @MeasurePerformance()
  public async savePermission(permission: FilePermission): Promise<void> {
    try {
      const client = getClient(db);
      const props = permission.getProps();
      await client
        .insert(filePermissions)
        .values({
          id: props.id,
          fileId: props.fileId,
          principalId: props.principalId,
          principalType: props.principalType,
          permission: props.permission,
          grantedBy: props.grantedBy,
          expiresAt: props.expiresAt,
          createdAt: props.createdAt,
        })
        .onConflictDoNothing();
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findPermission(
    fileId: string,
    principalId: string,
    permission: PermissionLevel
  ): Promise<FilePermission | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(filePermissions)
        .where(
          and(
            eq(filePermissions.fileId, fileId),
            eq(filePermissions.principalId, principalId),
            eq(filePermissions.permission, permission)
          )
        );
      if (!row) return null;
      return FileMapper.toDomainPermission(row as FilePermissionRow);
    } catch (error) {
      mapDatabaseException(error);
      return null;
    }
  }

  @MeasurePerformance()
  public async listPermissions(fileId: string): Promise<FilePermission[]> {
    try {
      const client = getClient(db);
      const rows = await client
        .select()
        .from(filePermissions)
        .where(eq(filePermissions.fileId, fileId));
      return rows.map((r) => FileMapper.toDomainPermission(r as FilePermissionRow));
    } catch (error) {
      mapDatabaseException(error);
      return [];
    }
  }

  @MeasurePerformance()
  public async deletePermission(id: string): Promise<void> {
    try {
      const client = getClient(db);
      await client.delete(filePermissions).where(eq(filePermissions.id, id));
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  // ─── Audit ───────────────────────────────────────────────────────────────

  @MeasurePerformance()
  public async saveAuditHistory(log: Record<string, unknown>): Promise<void> {
    try {
      const client = getClient(db);
      await client.insert(fileAuditHistory).values({
        id: log.id as string,
        actorId: (log.actorId as string) || null,
        actionType: log.actionType as string,
        targetType: log.targetType as string,
        targetId: log.targetId as string,
        beforeValue: log.beforeValue || null,
        afterValue: log.afterValue || null,
        ipAddress: (log.ipAddress as string) || null,
        requestId: (log.requestId as string) || null,
        createdAt: new Date(),
      });
    } catch (error) {
      mapDatabaseException(error);
    }
  }
}
