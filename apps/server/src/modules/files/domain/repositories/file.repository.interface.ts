import { FileAggregate } from '../entities/file.entity.js';
import { Folder } from '../entities/folder.entity.js';
import { FileVersion } from '../entities/file-version.entity.js';
import { FilePermission, PermissionLevel } from '../entities/file-permission.entity.js';

export interface ListFilesParams {
  folderId?: string | null;
  ownerId?: string;
  status?: string;
  mimeType?: string;
}

export interface IFileRepository {
  // Files
  saveFile(file: FileAggregate): Promise<void>;
  findFileById(id: string): Promise<FileAggregate | null>;
  findFileByIdWithLock(id: string): Promise<FileAggregate | null>;
  listFiles(params: ListFilesParams): Promise<FileAggregate[]>;
  deleteFile(id: string): Promise<void>;

  // Versions
  saveFileVersion(version: FileVersion): Promise<void>;
  listFileVersions(fileId: string): Promise<FileVersion[]>;
  findFileVersionByNumber(fileId: string, versionNumber: number): Promise<FileVersion | null>;

  // Folders
  saveFolder(folder: Folder): Promise<void>;
  findFolderById(id: string): Promise<Folder | null>;
  listFolders(parentId?: string | null, ownerId?: string): Promise<Folder[]>;
  deleteFolder(id: string): Promise<void>;

  // Permissions
  savePermission(permission: FilePermission): Promise<void>;
  findPermission(
    fileId: string,
    principalId: string,
    permission: PermissionLevel
  ): Promise<FilePermission | null>;
  listPermissions(fileId: string): Promise<FilePermission[]>;
  deletePermission(id: string): Promise<void>;

  // Audit
  saveAuditHistory(log: Record<string, unknown>): Promise<void>;
}
