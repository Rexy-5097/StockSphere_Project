import { describe, it, expect, beforeEach, vi } from 'vitest';
import { FileUseCases } from '../../application/usecases/file.usecases.js';
import { FolderUseCases } from '../../application/usecases/folder.usecases.js';
import { FileAggregate } from '../../domain/entities/file.entity.js';
import { Folder } from '../../domain/entities/folder.entity.js';
import { FileVersion } from '../../domain/entities/file-version.entity.js';
import { FilePermission } from '../../domain/entities/file-permission.entity.js';
import { IFileRepository } from '../../domain/repositories/file.repository.interface.js';
import {
  IStorageProvider,
  StorageUploadResult,
  StorageDownloadResult,
  SignedUrlResult,
} from '../../domain/providers/storage-provider.interface.js';
import { Readable } from 'stream';

describe('File Use Cases Tests', () => {
  let mockRepo: IFileRepository;
  let mockStorage: IStorageProvider;
  let fileUseCases: FileUseCases;
  let folderUseCases: FolderUseCases;

  const txManager = { execute: async <T>(fn: () => Promise<T>) => fn() };
  const uuidGenerator = { generate: () => crypto.randomUUID() };

  beforeEach(() => {
    interface TestStore {
      files: Map<string, FileAggregate>;
      folders: Map<string, Folder>;
      versions: FileVersion[];
      permissions: FilePermission[];
    }

    const store: TestStore = {
      files: new Map(),
      folders: new Map(),
      versions: [],
      permissions: [],
    };

    mockRepo = {
      saveFile: vi.fn().mockImplementation(async (f: FileAggregate) => {
        store.files.set(f.getId(), f);
      }),
      findFileById: vi.fn().mockImplementation(async (id: string) => store.files.get(id) ?? null),
      findFileByIdWithLock: vi
        .fn()
        .mockImplementation(async (id: string) => store.files.get(id) ?? null),
      listFiles: vi.fn().mockImplementation(async () => Array.from(store.files.values())),
      deleteFile: vi.fn().mockImplementation(async (id: string) => {
        store.files.delete(id);
      }),
      saveFileVersion: vi.fn().mockImplementation(async (v: FileVersion) => {
        store.versions.push(v);
      }),
      listFileVersions: vi
        .fn()
        .mockImplementation(async (fileId: string) =>
          store.versions.filter((v) => v.getFileId() === fileId)
        ),
      findFileVersionByNumber: vi
        .fn()
        .mockImplementation(
          async (fileId: string, vNum: number) =>
            store.versions.find((v) => v.getFileId() === fileId && v.getVersionNumber() === vNum) ??
            null
        ),
      saveFolder: vi.fn().mockImplementation(async (f: Folder) => {
        store.folders.set(f.getId(), f);
      }),
      findFolderById: vi
        .fn()
        .mockImplementation(async (id: string) => store.folders.get(id) ?? null),
      listFolders: vi.fn().mockImplementation(async () => Array.from(store.folders.values())),
      deleteFolder: vi.fn().mockImplementation(async (id: string) => {
        store.folders.delete(id);
      }),
      savePermission: vi.fn().mockImplementation(async (p: FilePermission) => {
        store.permissions.push(p);
      }),
      findPermission: vi.fn().mockResolvedValue(null),
      listPermissions: vi
        .fn()
        .mockImplementation(async (fileId: string) =>
          store.permissions.filter((p) => p.getFileId() === fileId)
        ),
      deletePermission: vi.fn().mockImplementation(async (id: string) => {
        const idx = store.permissions.findIndex((p) => p.getId() === id);
        if (idx > -1) store.permissions.splice(idx, 1);
      }),
      saveAuditHistory: vi.fn(),
    };

    const uploadResult: StorageUploadResult = {
      storedKey: 'files/user-1/file-id/report.pdf',
      sizeBytes: 512,
      checksumSha256: 'deadbeef00112233',
    };

    const downloadResult: StorageDownloadResult = {
      stream: Readable.from(['hello world']),
      contentType: 'application/pdf',
      sizeBytes: 11,
    };

    const signedUrlResult: SignedUrlResult = {
      url: 'https://storage.example.com/signed/report.pdf?token=xyz',
      expiresAt: new Date(Date.now() + 3600_000),
    };

    mockStorage = {
      upload: vi.fn().mockResolvedValue(uploadResult),
      download: vi.fn().mockResolvedValue(downloadResult),
      delete: vi.fn().mockResolvedValue(undefined),
      copy: vi
        .fn()
        .mockResolvedValue({ ...uploadResult, storedKey: 'files/user-1/copy-id/report.pdf' }),
      generateSignedUrl: vi.fn().mockResolvedValue(signedUrlResult),
      exists: vi.fn().mockResolvedValue(true),
    };

    fileUseCases = new FileUseCases(mockRepo, mockStorage, txManager, uuidGenerator);
    folderUseCases = new FolderUseCases(mockRepo, txManager, uuidGenerator);
  });

  // ─── File Use Cases ────────────────────────────────────────────────────────

  describe('uploadFile', () => {
    it('uploads a file, marks it AVAILABLE, and saves a version', async () => {
      const file = await fileUseCases.uploadFile({
        ownerId: 'user-1',
        originalName: 'report.pdf',
        mimeType: 'application/pdf',
        data: Buffer.from('pdf content'),
      });

      expect(file.getStatus()).toBe('AVAILABLE');
      expect(file.getChecksumSha256()).toBe('deadbeef00112233');
      expect(file.getCurrentVersion()).toBe(1);
      expect(mockStorage.upload).toHaveBeenCalledTimes(1);
      expect(mockRepo.saveFile).toHaveBeenCalledTimes(1);
      expect(mockRepo.saveFileVersion).toHaveBeenCalledTimes(1);
    });

    it('sets folderId on the uploaded file', async () => {
      const file = await fileUseCases.uploadFile({
        ownerId: 'user-1',
        folderId: 'folder-abc',
        originalName: 'doc.pdf',
        mimeType: 'application/pdf',
        data: Buffer.from('data'),
      });
      expect(file.getFolderId()).toBe('folder-abc');
    });
  });

  describe('uploadNewVersion', () => {
    it('bumps the version counter on second upload', async () => {
      const file = await fileUseCases.uploadFile({
        ownerId: 'user-1',
        originalName: 'report.pdf',
        mimeType: 'application/pdf',
        data: Buffer.from('v1'),
      });

      const updated = await fileUseCases.uploadNewVersion({
        fileId: file.getId(),
        ownerId: 'user-1',
        data: Buffer.from('v2 content'),
        mimeType: 'application/pdf',
        changeNote: 'Updated Q4 numbers',
      });

      expect(updated.getCurrentVersion()).toBe(2);
    });

    it('throws if ownerId does not match', async () => {
      const file = await fileUseCases.uploadFile({
        ownerId: 'user-1',
        originalName: 'report.pdf',
        mimeType: 'application/pdf',
        data: Buffer.from('v1'),
      });

      await expect(
        fileUseCases.uploadNewVersion({
          fileId: file.getId(),
          ownerId: 'attacker-99',
          data: Buffer.from('evil'),
          mimeType: 'application/pdf',
        })
      ).rejects.toThrow('Access denied.');
    });
  });

  describe('archiveFile / restoreFile', () => {
    it('archives and restores a file', async () => {
      const file = await fileUseCases.uploadFile({
        ownerId: 'user-1',
        originalName: 'report.pdf',
        mimeType: 'application/pdf',
        data: Buffer.from('data'),
      });

      const archived = await fileUseCases.archiveFile(file.getId());
      expect(archived.getStatus()).toBe('ARCHIVED');

      const restored = await fileUseCases.restoreFile(archived.getId());
      expect(restored.getStatus()).toBe('AVAILABLE');
    });
  });

  describe('deleteFile', () => {
    it('soft-deletes a file', async () => {
      const file = await fileUseCases.uploadFile({
        ownerId: 'user-1',
        originalName: 'tmp.pdf',
        mimeType: 'application/pdf',
        data: Buffer.from('data'),
      });
      await fileUseCases.deleteFile(file.getId(), 'user-1');
      expect(file.getStatus()).toBe('DELETED');
    });

    it('throws when a different user tries to delete', async () => {
      const file = await fileUseCases.uploadFile({
        ownerId: 'user-1',
        originalName: 'tmp.pdf',
        mimeType: 'application/pdf',
        data: Buffer.from('data'),
      });
      await expect(fileUseCases.deleteFile(file.getId(), 'evil-user')).rejects.toThrow(
        'Access denied.'
      );
    });
  });

  describe('generateSignedUrl', () => {
    it('returns a signed URL for an accessible file', async () => {
      const file = await fileUseCases.uploadFile({
        ownerId: 'user-1',
        originalName: 'report.pdf',
        mimeType: 'application/pdf',
        data: Buffer.from('data'),
      });
      const result = await fileUseCases.generateSignedUrl(file.getId(), 900);
      expect(result.url).toContain('signed');
      expect(result.expiresAt).toBeInstanceOf(Date);
    });
  });

  describe('moveFile / copyFile', () => {
    it('moves a file to a new folder', async () => {
      const file = await fileUseCases.uploadFile({
        ownerId: 'user-1',
        originalName: 'doc.pdf',
        mimeType: 'application/pdf',
        data: Buffer.from('data'),
      });
      const moved = await fileUseCases.moveFile(file.getId(), 'folder-new', 'user-1');
      expect(moved.getFolderId()).toBe('folder-new');
    });

    it('copies a file and creates a new record', async () => {
      const file = await fileUseCases.uploadFile({
        ownerId: 'user-1',
        originalName: 'original.pdf',
        mimeType: 'application/pdf',
        data: Buffer.from('data'),
      });
      const copy = await fileUseCases.copyFile(file.getId(), 'folder-copy', 'user-1');
      expect(copy.getId()).not.toBe(file.getId());
      expect(copy.getOriginalName()).toBe('original.pdf');
    });
  });

  describe('updateMetadata', () => {
    it('updates description and tags', async () => {
      const file = await fileUseCases.uploadFile({
        ownerId: 'user-1',
        originalName: 'doc.pdf',
        mimeType: 'application/pdf',
        data: Buffer.from('data'),
      });
      const updated = await fileUseCases.updateMetadata(file.getId(), {
        description: 'Annual financial report',
        tags: ['finance', '2024'],
      });
      expect(updated.getDescription()).toBe('Annual financial report');
      expect(updated.getTags()).toContain('finance');
    });
  });

  describe('grantPermission / listPermissions', () => {
    it('grants and lists a permission on a file', async () => {
      const file = await fileUseCases.uploadFile({
        ownerId: 'user-1',
        originalName: 'classified.pdf',
        mimeType: 'application/pdf',
        data: Buffer.from('data'),
      });

      await fileUseCases.grantPermission({
        fileId: file.getId(),
        principalId: 'user-2',
        principalType: 'USER',
        permission: 'READ',
        grantedBy: 'user-1',
      });

      const perms = await fileUseCases.listPermissions(file.getId());
      expect(perms).toHaveLength(1);
      expect(perms[0].grants('READ')).toBe(true);
      expect(perms[0].grants('WRITE')).toBe(false);
    });
  });

  // ─── Folder Use Cases ─────────────────────────────────────────────────────

  describe('FolderUseCases', () => {
    it('creates a root folder', async () => {
      const folder = await folderUseCases.createFolder({
        name: 'Reports',
        ownerId: 'user-1',
      });
      expect(folder.getName()).toBe('Reports');
      expect(folder.getParentId()).toBeNull();
    });

    it('creates a nested folder', async () => {
      const parent = await folderUseCases.createFolder({ name: 'Year 2024', ownerId: 'user-1' });
      const child = await folderUseCases.createFolder({
        name: 'Q1',
        ownerId: 'user-1',
        parentId: parent.getId(),
      });
      expect(child.getParentId()).toBe(parent.getId());
    });

    it('throws if parent folder does not exist', async () => {
      await expect(
        folderUseCases.createFolder({
          name: 'Orphan',
          ownerId: 'user-1',
          parentId: 'nonexistent-id',
        })
      ).rejects.toThrow('not found');
    });

    it('renames a folder', async () => {
      const folder = await folderUseCases.createFolder({ name: 'Old Name', ownerId: 'user-1' });
      const renamed = await folderUseCases.renameFolder(folder.getId(), 'New Name');
      expect(renamed.getName()).toBe('New Name');
    });

    it('deletes a folder', async () => {
      const folder = await folderUseCases.createFolder({ name: 'To Delete', ownerId: 'user-1' });
      await folderUseCases.deleteFolder(folder.getId());
      expect(folder.isDeleted()).toBe(true);
    });

    it('throws when a folder cannot be its own parent', async () => {
      const folder = await folderUseCases.createFolder({ name: 'Self', ownerId: 'user-1' });
      await expect(folderUseCases.moveFolder(folder.getId(), folder.getId())).rejects.toThrow(
        'A folder cannot be its own parent.'
      );
    });
  });
});
