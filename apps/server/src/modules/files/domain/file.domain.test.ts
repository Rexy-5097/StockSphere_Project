import { describe, it, expect } from 'vitest';
import { FileAggregate } from './entities/file.entity.js';
import { Folder } from './entities/folder.entity.js';
import { FileVersion } from './entities/file-version.entity.js';
import { FilePermission } from './entities/file-permission.entity.js';

const makeFile = (
  overrides: Partial<Parameters<typeof FileAggregate.create>[0]> = {}
): FileAggregate =>
  FileAggregate.create({
    id: 'file-1',
    ownerId: 'user-1',
    originalName: 'report.pdf',
    storedKey: 'files/user-1/file-1/report.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 1024,
    ...overrides,
  });

describe('File & Document Domain Tests', () => {
  // ─── FileAggregate ─────────────────────────────────────────────────────────

  describe('FileAggregate', () => {
    it('creates in UPLOADING status with PENDING virus scan', () => {
      const f = makeFile();
      expect(f.getStatus()).toBe('UPLOADING');
      expect(f.getVirusScanStatus()).toBe('PENDING');
      expect(f.getCurrentVersion()).toBe(1);
      expect(f.isAccessible()).toBe(false);
    });

    it('transitions UPLOADING → AVAILABLE on markAvailable', () => {
      const f = makeFile();
      f.markAvailable('abc123checksum');
      expect(f.getStatus()).toBe('AVAILABLE');
      expect(f.getChecksumSha256()).toBe('abc123checksum');
      expect(f.isAccessible()).toBe(true);
    });

    it('throws when marking AVAILABLE from non-UPLOADING status', () => {
      const f = makeFile();
      f.markAvailable('sum');
      expect(() => f.markAvailable('sum2')).toThrow('Cannot mark file AVAILABLE');
    });

    it('archives an AVAILABLE file', () => {
      const f = makeFile();
      f.markAvailable('sum');
      f.archive();
      expect(f.getStatus()).toBe('ARCHIVED');
      expect(f.isAccessible()).toBe(false);
    });

    it('throws when archiving non-AVAILABLE file', () => {
      const f = makeFile();
      expect(() => f.archive()).toThrow('Cannot archive file in status UPLOADING');
    });

    it('restores an ARCHIVED file back to AVAILABLE', () => {
      const f = makeFile();
      f.markAvailable('sum');
      f.archive();
      f.restore();
      expect(f.getStatus()).toBe('AVAILABLE');
    });

    it('throws when restoring a non-ARCHIVED file', () => {
      const f = makeFile();
      f.markAvailable('sum');
      expect(() => f.restore()).toThrow('Cannot restore file in status AVAILABLE');
    });

    it('soft-deletes a file', () => {
      const f = makeFile();
      f.markAvailable('sum');
      f.softDelete();
      expect(f.getStatus()).toBe('DELETED');
      expect(f.getDeletedAt()).toBeInstanceOf(Date);
    });

    it('throws on double soft-delete', () => {
      const f = makeFile();
      f.markAvailable('sum');
      f.softDelete();
      expect(() => f.softDelete()).toThrow('File is already deleted.');
    });

    it('moves a file to a different folder', () => {
      const f = makeFile();
      f.markAvailable('sum');
      f.moveTo('folder-99');
      expect(f.getFolderId()).toBe('folder-99');
    });

    it('throws when moving a non-AVAILABLE file', () => {
      const f = makeFile();
      expect(() => f.moveTo('folder-1')).toThrow('Cannot move file in status UPLOADING');
    });

    it('increments version and updates storedKey and sizeBytes', () => {
      const f = makeFile();
      f.markAvailable('sum-v1');
      f.incrementVersion('files/user-1/file-1/v2/report.pdf', 2048, 'sum-v2');
      expect(f.getCurrentVersion()).toBe(2);
      expect(f.getSizeBytes()).toBe(2048);
      expect(f.getChecksumSha256()).toBe('sum-v2');
    });

    it('updateMetadata patches only provided fields', () => {
      const f = makeFile();
      f.updateMetadata({ description: 'My report', tags: ['finance', 'Q4'] });
      expect(f.getDescription()).toBe('My report');
      expect(f.getTags()).toEqual(['finance', 'Q4']);
    });

    it('isAccessible returns false if virus scan is INFECTED', () => {
      const f = makeFile();
      f.markAvailable('sum');
      f.updateVirusScanStatus('INFECTED');
      expect(f.isAccessible()).toBe(false);
    });

    it('isAccessible returns true for CLEAN scan on AVAILABLE file', () => {
      const f = makeFile();
      f.markAvailable('sum');
      f.updateVirusScanStatus('CLEAN');
      expect(f.isAccessible()).toBe(true);
    });
  });

  // ─── Folder ────────────────────────────────────────────────────────────────

  describe('Folder', () => {
    const makeFolder = (name = 'Documents', parentId: string | null = null) =>
      Folder.create({ id: 'folder-1', name, ownerId: 'user-1', parentId });

    it('creates a folder with correct properties', () => {
      const f = makeFolder();
      expect(f.getName()).toBe('Documents');
      expect(f.getParentId()).toBeNull();
      expect(f.isDeleted()).toBe(false);
    });

    it('throws when creating a folder with empty name', () => {
      expect(() => Folder.create({ id: 'f-1', name: '', ownerId: 'u-1' })).toThrow(
        'Folder name must not be empty.'
      );
    });

    it('renames a folder', () => {
      const f = makeFolder();
      f.rename('Archived Reports');
      expect(f.getName()).toBe('Archived Reports');
    });

    it('moves a folder to a new parent', () => {
      const f = makeFolder();
      f.move('parent-2');
      expect(f.getParentId()).toBe('parent-2');
    });

    it('soft-deletes a folder', () => {
      const f = makeFolder();
      f.softDelete();
      expect(f.isDeleted()).toBe(true);
      expect(f.getDeletedAt()).toBeInstanceOf(Date);
    });

    it('throws on double soft-delete', () => {
      const f = makeFolder();
      f.softDelete();
      expect(() => f.softDelete()).toThrow('Folder is already deleted.');
    });
  });

  // ─── FileVersion ───────────────────────────────────────────────────────────

  describe('FileVersion', () => {
    it('creates an immutable version record', () => {
      const v = FileVersion.create({
        id: 'v-1',
        fileId: 'file-1',
        versionNumber: 2,
        storedKey: 'files/user-1/file-1/v2/report.pdf',
        sizeBytes: 2048,
        checksumSha256: 'abc',
        mimeType: 'application/pdf',
        uploadedBy: 'user-1',
        changeNote: 'Updated figures',
      });
      expect(v.getVersionNumber()).toBe(2);
      expect(v.getChangeNote()).toBe('Updated figures');
    });
  });

  // ─── FilePermission ────────────────────────────────────────────────────────

  describe('FilePermission', () => {
    it('creates a permission and detects hierarchy', () => {
      const p = FilePermission.create({
        id: 'p-1',
        fileId: 'file-1',
        principalId: 'user-2',
        principalType: 'USER',
        permission: 'WRITE',
        grantedBy: 'user-1',
      });
      expect(p.grants('READ')).toBe(true);
      expect(p.grants('WRITE')).toBe(true);
      expect(p.grants('DELETE')).toBe(false);
      expect(p.grants('ADMIN')).toBe(false);
    });

    it('ADMIN grants all permission levels', () => {
      const p = FilePermission.create({
        id: 'p-2',
        fileId: 'file-1',
        principalId: 'user-3',
        principalType: 'ROLE',
        permission: 'ADMIN',
        grantedBy: 'user-1',
      });
      expect(p.grants('READ')).toBe(true);
      expect(p.grants('WRITE')).toBe(true);
      expect(p.grants('DELETE')).toBe(true);
      expect(p.grants('ADMIN')).toBe(true);
    });

    it('detects expired permissions', () => {
      const p = FilePermission.create({
        id: 'p-3',
        fileId: 'file-1',
        principalId: 'user-4',
        principalType: 'USER',
        permission: 'READ',
        grantedBy: 'user-1',
        expiresAt: new Date(Date.now() - 1000),
      });
      expect(p.isActive()).toBe(false);
    });

    it('treats permissions with no expiresAt as always active', () => {
      const p = FilePermission.create({
        id: 'p-4',
        fileId: 'file-1',
        principalId: 'user-5',
        principalType: 'USER',
        permission: 'READ',
      });
      expect(p.isActive()).toBe(true);
    });
  });
});
