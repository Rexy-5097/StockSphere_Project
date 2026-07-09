import {
  FileAggregate,
  FileProps,
  FileStatus,
  VirusScanStatus,
} from '../../domain/entities/file.entity.js';
import { Folder, FolderProps } from '../../domain/entities/folder.entity.js';
import { FileVersion, FileVersionProps } from '../../domain/entities/file-version.entity.js';
import {
  FilePermission,
  FilePermissionProps,
  PermissionLevel,
  PrincipalType,
} from '../../domain/entities/file-permission.entity.js';

export interface FileRow {
  id: string;
  folderId: string | null;
  ownerId: string;
  originalName: string;
  storedKey: string;
  mimeType: string;
  sizeBytes: number;
  checksumSha256: string | null;
  status: string;
  virusScanStatus: string;
  currentVersion: number;
  description: string | null;
  tagsJson: unknown;
  metadataJson: unknown;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export interface FolderRow {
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

export interface FileVersionRow {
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

export interface FilePermissionRow {
  id: string;
  fileId: string;
  principalId: string;
  principalType: string;
  permission: string;
  grantedBy: string | null;
  expiresAt: Date | null;
  createdAt: Date;
}

export class FileMapper {
  public static toDomainFile(row: FileRow): FileAggregate {
    const tags = Array.isArray(row.tagsJson) ? (row.tagsJson as string[]) : [];
    const metadata =
      row.metadataJson && typeof row.metadataJson === 'object' && !Array.isArray(row.metadataJson)
        ? (row.metadataJson as Record<string, string>)
        : {};

    const props: FileProps = {
      id: row.id,
      folderId: row.folderId,
      ownerId: row.ownerId,
      originalName: row.originalName,
      storedKey: row.storedKey,
      mimeType: row.mimeType,
      sizeBytes: row.sizeBytes,
      checksumSha256: row.checksumSha256,
      status: row.status as FileStatus,
      virusScanStatus: row.virusScanStatus as VirusScanStatus,
      currentVersion: row.currentVersion,
      description: row.description,
      tags,
      metadata,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      deletedAt: row.deletedAt,
    };
    return FileAggregate.restore(props);
  }

  public static toDomainFolder(row: FolderRow): Folder {
    const props: FolderProps = {
      id: row.id,
      name: row.name,
      parentId: row.parentId,
      ownerId: row.ownerId,
      description: row.description,
      isDeleted: row.isDeleted,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      deletedAt: row.deletedAt,
    };
    return Folder.restore(props);
  }

  public static toDomainFileVersion(row: FileVersionRow): FileVersion {
    const props: FileVersionProps = {
      id: row.id,
      fileId: row.fileId,
      versionNumber: row.versionNumber,
      storedKey: row.storedKey,
      sizeBytes: row.sizeBytes,
      checksumSha256: row.checksumSha256,
      mimeType: row.mimeType,
      uploadedBy: row.uploadedBy,
      changeNote: row.changeNote,
      createdAt: row.createdAt,
    };
    return FileVersion.restore(props);
  }

  public static toDomainPermission(row: FilePermissionRow): FilePermission {
    const props: FilePermissionProps = {
      id: row.id,
      fileId: row.fileId,
      principalId: row.principalId,
      principalType: row.principalType as PrincipalType,
      permission: row.permission as PermissionLevel,
      grantedBy: row.grantedBy,
      expiresAt: row.expiresAt,
      createdAt: row.createdAt,
    };
    return FilePermission.restore(props);
  }
}
