import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { Readable } from 'stream';
import { FileRepositoryAdapter } from '../../infrastructure/persistence/file.repository.adapter.js';
import { LocalStorageProvider } from '../../infrastructure/storage/local.storage.provider.js';
import { DrizzleTransactionManager } from '../../../../core/database/drizzle-transaction.manager.js';
import { UUIDGenerator } from '../../../../core/application/uuid-generator.js';
import { FileUseCases } from '../../application/usecases/file.usecases.js';
import { FolderUseCases } from '../../application/usecases/folder.usecases.js';
import { authenticate, AuthenticatedRequest } from '../../../../core/http/auth.middleware.js';

// Infrastructure
const repo = new FileRepositoryAdapter();
const storage = new LocalStorageProvider();
const txManager = new DrizzleTransactionManager();
const uuidGenerator = new UUIDGenerator();

// Use Cases
const fileUseCases = new FileUseCases(repo, storage, txManager, uuidGenerator);
const folderUseCases = new FolderUseCases(repo, txManager, uuidGenerator);

export async function fileRoutes(fastify: FastifyInstance) {
  // ─── Files ────────────────────────────────────────────────────────────────

  /**
   * POST /files
   * Upload a file. Accepts JSON body with base64-encoded content for simplicity.
   * In production, use multipart via @fastify/multipart.
   */
  fastify.post('/files', { preHandler: authenticate }, async (request) => {
    const schema = z.object({
      originalName: z.string().min(1).max(500),
      mimeType: z.string().min(1),
      contentBase64: z.string().min(1),
      folderId: z.string().uuid().optional().nullable(),
      description: z.string().max(1000).optional().nullable(),
      tags: z.array(z.string()).max(20).optional(),
      metadata: z.record(z.string()).optional(),
    });
    const parsed = schema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    const ownerId = req.user!.userId;

    const data = Buffer.from(parsed.contentBase64, 'base64');

    const file = await fileUseCases.uploadFile({
      ownerId,
      folderId: parsed.folderId ?? null,
      originalName: parsed.originalName,
      mimeType: parsed.mimeType,
      data,
      description: parsed.description,
      tags: parsed.tags,
      metadata: parsed.metadata,
    });

    return {
      data: {
        id: file.getId(),
        originalName: file.getOriginalName(),
        mimeType: file.getMimeType(),
        sizeBytes: file.getSizeBytes(),
        checksumSha256: file.getChecksumSha256(),
        status: file.getStatus(),
        currentVersion: file.getCurrentVersion(),
        folderId: file.getFolderId(),
        createdAt: file.getCreatedAt(),
      },
    };
  });

  /**
   * POST /files/:id/versions
   * Upload a new version of an existing file.
   */
  fastify.post('/files/:id/versions', { preHandler: authenticate }, async (request) => {
    const paramsSchema = z.object({ id: z.string().uuid() });
    const bodySchema = z.object({
      mimeType: z.string().min(1),
      contentBase64: z.string().min(1),
      changeNote: z.string().max(500).optional(),
    });
    const { id } = paramsSchema.parse(request.params);
    const parsed = bodySchema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    const ownerId = req.user!.userId;

    const data = Buffer.from(parsed.contentBase64, 'base64');
    const file = await fileUseCases.uploadNewVersion({
      fileId: id,
      ownerId,
      data,
      mimeType: parsed.mimeType,
      changeNote: parsed.changeNote,
    });

    return {
      data: {
        id: file.getId(),
        currentVersion: file.getCurrentVersion(),
        sizeBytes: file.getSizeBytes(),
        checksumSha256: file.getChecksumSha256(),
        updatedAt: file.getUpdatedAt(),
      },
    };
  });

  /**
   * GET /files
   * List files with optional filters.
   */
  fastify.get('/files', { preHandler: authenticate }, async (request) => {
    const schema = z.object({
      folderId: z.string().uuid().optional(),
      status: z.enum(['UPLOADING', 'AVAILABLE', 'ARCHIVED', 'DELETED']).optional(),
      mimeType: z.string().optional(),
    });
    const parsed = schema.parse(request.query);
    const req = request as unknown as AuthenticatedRequest;
    const ownerId = req.user!.userId;

    const list = await fileUseCases.listFiles({
      folderId: parsed.folderId,
      ownerId,
      status: parsed.status,
      mimeType: parsed.mimeType,
    });

    return {
      data: list.map((f) => ({
        id: f.getId(),
        originalName: f.getOriginalName(),
        mimeType: f.getMimeType(),
        sizeBytes: f.getSizeBytes(),
        status: f.getStatus(),
        virusScanStatus: f.getVirusScanStatus(),
        currentVersion: f.getCurrentVersion(),
        folderId: f.getFolderId(),
        tags: f.getTags(),
        createdAt: f.getCreatedAt(),
        updatedAt: f.getUpdatedAt(),
      })),
    };
  });

  /**
   * GET /files/:id
   * Get file metadata.
   */
  fastify.get('/files/:id', { preHandler: authenticate }, async (request) => {
    const schema = z.object({ id: z.string().uuid() });
    const { id } = schema.parse(request.params);
    const file = await fileUseCases.getMetadata(id);

    return {
      data: {
        id: file.getId(),
        originalName: file.getOriginalName(),
        mimeType: file.getMimeType(),
        sizeBytes: file.getSizeBytes(),
        checksumSha256: file.getChecksumSha256(),
        status: file.getStatus(),
        virusScanStatus: file.getVirusScanStatus(),
        currentVersion: file.getCurrentVersion(),
        folderId: file.getFolderId(),
        ownerId: file.getOwnerId(),
        description: file.getDescription(),
        tags: file.getTags(),
        metadata: file.getMetadata(),
        createdAt: file.getCreatedAt(),
        updatedAt: file.getUpdatedAt(),
      },
    };
  });

  /**
   * GET /files/:id/versions
   * List all versions of a file.
   */
  fastify.get('/files/:id/versions', { preHandler: authenticate }, async (request) => {
    const schema = z.object({ id: z.string().uuid() });
    const { id } = schema.parse(request.params);
    const versions = await fileUseCases.listFileVersions(id);

    return {
      data: versions.map((v) => ({
        id: v.getId(),
        versionNumber: v.getVersionNumber(),
        sizeBytes: v.getSizeBytes(),
        checksumSha256: v.getChecksumSha256(),
        mimeType: v.getMimeType(),
        uploadedBy: v.getUploadedBy(),
        changeNote: v.getChangeNote(),
        createdAt: v.getCreatedAt(),
      })),
    };
  });

  /**
   * GET /files/:id/signed-url
   * Generate a pre-signed download URL.
   */
  fastify.get('/files/:id/signed-url', { preHandler: authenticate }, async (request) => {
    const paramsSchema = z.object({ id: z.string().uuid() });
    const querySchema = z.object({
      expiresInSeconds: z.coerce.number().int().min(60).max(86400).default(3600),
    });
    const { id } = paramsSchema.parse(request.params);
    const { expiresInSeconds } = querySchema.parse(request.query);
    const result = await fileUseCases.generateSignedUrl(id, expiresInSeconds);

    return { data: { url: result.url, expiresAt: result.expiresAt } };
  });

  /**
   * GET /files/:id/download
   * Stream file content directly.
   */
  fastify.get('/files/:id/download', { preHandler: authenticate }, async (request, reply) => {
    const schema = z.object({ id: z.string().uuid() });
    const { id } = schema.parse(request.params);
    const req = request as unknown as AuthenticatedRequest;
    const result = await fileUseCases.downloadFile(id, req.user!.userId);

    void reply.header('Content-Type', result.contentType);
    void reply.header('Content-Disposition', `attachment; filename="${result.originalName}"`);
    void reply.header('Content-Length', String(result.sizeBytes));
    return reply.send(Readable.from(result.stream as NodeJS.ReadableStream));
  });

  /**
   * PATCH /files/:id/metadata
   * Update file description, tags, and metadata.
   */
  fastify.patch('/files/:id/metadata', { preHandler: authenticate }, async (request) => {
    const paramsSchema = z.object({ id: z.string().uuid() });
    const bodySchema = z.object({
      description: z.string().max(1000).nullable().optional(),
      tags: z.array(z.string().max(50)).max(20).optional(),
      metadata: z.record(z.string()).optional(),
    });
    const { id } = paramsSchema.parse(request.params);
    const parsed = bodySchema.parse(request.body);
    const file = await fileUseCases.updateMetadata(id, parsed);

    return {
      data: {
        id: file.getId(),
        description: file.getDescription(),
        tags: file.getTags(),
        metadata: file.getMetadata(),
        updatedAt: file.getUpdatedAt(),
      },
    };
  });

  /**
   * POST /files/:id/archive
   * Archive an available file.
   */
  fastify.post('/files/:id/archive', { preHandler: authenticate }, async (request) => {
    const schema = z.object({ id: z.string().uuid() });
    const { id } = schema.parse(request.params);
    const file = await fileUseCases.archiveFile(id);
    return { data: { id: file.getId(), status: file.getStatus() } };
  });

  /**
   * POST /files/:id/restore
   * Restore an archived file.
   */
  fastify.post('/files/:id/restore', { preHandler: authenticate }, async (request) => {
    const schema = z.object({ id: z.string().uuid() });
    const { id } = schema.parse(request.params);
    const file = await fileUseCases.restoreFile(id);
    return { data: { id: file.getId(), status: file.getStatus() } };
  });

  /**
   * POST /files/:id/move
   * Move a file to a different folder.
   */
  fastify.post('/files/:id/move', { preHandler: authenticate }, async (request) => {
    const paramsSchema = z.object({ id: z.string().uuid() });
    const bodySchema = z.object({ folderId: z.string().uuid().nullable() });
    const { id } = paramsSchema.parse(request.params);
    const { folderId } = bodySchema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    const file = await fileUseCases.moveFile(id, folderId, req.user!.userId);
    return { data: { id: file.getId(), folderId: file.getFolderId() } };
  });

  /**
   * POST /files/:id/copy
   * Copy a file (optionally to a different folder).
   */
  fastify.post('/files/:id/copy', { preHandler: authenticate }, async (request) => {
    const paramsSchema = z.object({ id: z.string().uuid() });
    const bodySchema = z.object({ folderId: z.string().uuid().nullable().default(null) });
    const { id } = paramsSchema.parse(request.params);
    const { folderId } = bodySchema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    const copy = await fileUseCases.copyFile(id, folderId, req.user!.userId);
    return {
      data: {
        id: copy.getId(),
        originalName: copy.getOriginalName(),
        folderId: copy.getFolderId(),
      },
    };
  });

  /**
   * DELETE /files/:id
   * Soft-delete a file.
   */
  fastify.delete('/files/:id', { preHandler: authenticate }, async (request) => {
    const schema = z.object({ id: z.string().uuid() });
    const { id } = schema.parse(request.params);
    const req = request as unknown as AuthenticatedRequest;
    await fileUseCases.deleteFile(id, req.user!.userId);
    return { data: { id, deleted: true } };
  });

  // ─── Permissions ──────────────────────────────────────────────────────────

  /**
   * POST /files/:id/permissions
   * Grant a permission on a file.
   */
  fastify.post('/files/:id/permissions', { preHandler: authenticate }, async (request) => {
    const paramsSchema = z.object({ id: z.string().uuid() });
    const bodySchema = z.object({
      principalId: z.string().min(1),
      principalType: z.enum(['USER', 'ROLE']),
      permission: z.enum(['READ', 'WRITE', 'DELETE', 'ADMIN']),
      expiresAt: z.string().datetime().optional().nullable(),
    });
    const { id } = paramsSchema.parse(request.params);
    const parsed = bodySchema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;

    const perm = await fileUseCases.grantPermission({
      fileId: id,
      principalId: parsed.principalId,
      principalType: parsed.principalType,
      permission: parsed.permission,
      grantedBy: req.user!.userId,
      expiresAt: parsed.expiresAt ? new Date(parsed.expiresAt) : null,
    });

    return {
      data: {
        id: perm.getId(),
        fileId: perm.getFileId(),
        principalId: perm.getPrincipalId(),
        permission: perm.getPermission(),
        expiresAt: perm.getExpiresAt(),
      },
    };
  });

  /**
   * GET /files/:id/permissions
   * List all permissions on a file.
   */
  fastify.get('/files/:id/permissions', { preHandler: authenticate }, async (request) => {
    const schema = z.object({ id: z.string().uuid() });
    const { id } = schema.parse(request.params);
    const perms = await fileUseCases.listPermissions(id);
    return {
      data: perms.map((p) => ({
        id: p.getId(),
        principalId: p.getPrincipalId(),
        principalType: p.getPrincipalType(),
        permission: p.getPermission(),
        grantedBy: p.getGrantedBy(),
        expiresAt: p.getExpiresAt(),
        isActive: p.isActive(),
      })),
    };
  });

  /**
   * DELETE /files/:fileId/permissions/:permId
   * Revoke a specific permission.
   */
  fastify.delete(
    '/files/:fileId/permissions/:permId',
    { preHandler: authenticate },
    async (request) => {
      const schema = z.object({ fileId: z.string().uuid(), permId: z.string().uuid() });
      const { permId } = schema.parse(request.params);
      await fileUseCases.revokePermission(permId);
      return { data: { id: permId, revoked: true } };
    }
  );

  // ─── Folders ──────────────────────────────────────────────────────────────

  /**
   * POST /folders
   * Create a new folder.
   */
  fastify.post('/folders', { preHandler: authenticate }, async (request) => {
    const schema = z.object({
      name: z.string().min(1).max(255),
      parentId: z.string().uuid().optional().nullable(),
      description: z.string().max(500).optional().nullable(),
    });
    const parsed = schema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    const folder = await folderUseCases.createFolder({
      name: parsed.name,
      ownerId: req.user!.userId,
      parentId: parsed.parentId,
      description: parsed.description,
    });

    return {
      data: {
        id: folder.getId(),
        name: folder.getName(),
        parentId: folder.getParentId(),
        ownerId: folder.getOwnerId(),
        description: folder.getDescription(),
        createdAt: folder.getCreatedAt(),
      },
    };
  });

  /**
   * GET /folders
   * List folders (optionally filter by parentId).
   */
  fastify.get('/folders', { preHandler: authenticate }, async (request) => {
    const schema = z.object({
      parentId: z.string().uuid().optional(),
    });
    const parsed = schema.parse(request.query);
    const req = request as unknown as AuthenticatedRequest;
    const list = await folderUseCases.listFolders({
      parentId: parsed.parentId,
      ownerId: req.user!.userId,
    });

    return {
      data: list.map((f) => ({
        id: f.getId(),
        name: f.getName(),
        parentId: f.getParentId(),
        description: f.getDescription(),
        createdAt: f.getCreatedAt(),
        updatedAt: f.getUpdatedAt(),
      })),
    };
  });

  /**
   * GET /folders/:id
   * Get a specific folder.
   */
  fastify.get('/folders/:id', { preHandler: authenticate }, async (request) => {
    const schema = z.object({ id: z.string().uuid() });
    const { id } = schema.parse(request.params);
    const folder = await folderUseCases.getFolder(id);

    return {
      data: {
        id: folder.getId(),
        name: folder.getName(),
        parentId: folder.getParentId(),
        ownerId: folder.getOwnerId(),
        description: folder.getDescription(),
        createdAt: folder.getCreatedAt(),
        updatedAt: folder.getUpdatedAt(),
      },
    };
  });

  /**
   * PATCH /folders/:id
   * Rename a folder.
   */
  fastify.patch('/folders/:id', { preHandler: authenticate }, async (request) => {
    const paramsSchema = z.object({ id: z.string().uuid() });
    const bodySchema = z.object({ name: z.string().min(1).max(255) });
    const { id } = paramsSchema.parse(request.params);
    const { name } = bodySchema.parse(request.body);
    const folder = await folderUseCases.renameFolder(id, name);
    return {
      data: { id: folder.getId(), name: folder.getName(), updatedAt: folder.getUpdatedAt() },
    };
  });

  /**
   * POST /folders/:id/move
   * Move a folder to a new parent.
   */
  fastify.post('/folders/:id/move', { preHandler: authenticate }, async (request) => {
    const paramsSchema = z.object({ id: z.string().uuid() });
    const bodySchema = z.object({ parentId: z.string().uuid().nullable() });
    const { id } = paramsSchema.parse(request.params);
    const { parentId } = bodySchema.parse(request.body);
    const folder = await folderUseCases.moveFolder(id, parentId);
    return { data: { id: folder.getId(), parentId: folder.getParentId() } };
  });

  /**
   * DELETE /folders/:id
   * Soft-delete a folder.
   */
  fastify.delete('/folders/:id', { preHandler: authenticate }, async (request) => {
    const schema = z.object({ id: z.string().uuid() });
    const { id } = schema.parse(request.params);
    await folderUseCases.deleteFolder(id);
    return { data: { id, deleted: true } };
  });
}
