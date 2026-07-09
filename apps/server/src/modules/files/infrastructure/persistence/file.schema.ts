import {
  pgTable,
  varchar,
  uuid,
  timestamp,
  integer,
  bigint,
  boolean,
  jsonb,
  unique,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import {
  primaryKeyHelper,
  fullAuditHelper,
  softDeleteHelper,
} from '../../../../core/database/schema-helpers.js';

/**
 * Folders Table
 * Hierarchical virtual folder abstraction.
 */
export const folders = pgTable('folders', {
  ...primaryKeyHelper,
  name: varchar('name', { length: 255 }).notNull(),
  parentId: uuid('parent_id'), // nullable = root folder
  ownerId: varchar('owner_id', { length: 100 }).notNull(),
  description: varchar('description', { length: 500 }),
  isDeleted: boolean('is_deleted').default(false).notNull(),
  ...fullAuditHelper,
  ...softDeleteHelper,
});

/**
 * Files Table
 * Core file aggregate — tracks lifecycle, checksum, virus scan, metadata.
 */
export const files = pgTable('files', {
  ...primaryKeyHelper,
  folderId: uuid('folder_id').references(() => folders.id, { onDelete: 'set null' }),
  ownerId: varchar('owner_id', { length: 100 }).notNull(),
  originalName: varchar('original_name', { length: 500 }).notNull(),
  storedKey: varchar('stored_key', { length: 1000 }).notNull(), // S3/MinIO object key or local path
  mimeType: varchar('mime_type', { length: 255 }).notNull(),
  sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
  checksumSha256: varchar('checksum_sha256', { length: 64 }),
  status: varchar('status', { length: 50 }).default('UPLOADING').notNull(), // UPLOADING, AVAILABLE, ARCHIVED, DELETED
  virusScanStatus: varchar('virus_scan_status', { length: 50 }).default('PENDING').notNull(), // PENDING, CLEAN, INFECTED, SKIPPED
  currentVersion: integer('current_version').default(1).notNull(),
  description: varchar('description', { length: 1000 }),
  tagsJson: jsonb('tags_json'), // string[]
  metadataJson: jsonb('metadata_json'), // Record<string, string>
  ...fullAuditHelper,
  ...softDeleteHelper,
});

/**
 * File Versions Table
 * Immutable version history for each file.
 */
export const fileVersions = pgTable(
  'file_versions',
  {
    ...primaryKeyHelper,
    fileId: uuid('file_id')
      .references(() => files.id, { onDelete: 'cascade' })
      .notNull(),
    versionNumber: integer('version_number').notNull(),
    storedKey: varchar('stored_key', { length: 1000 }).notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
    checksumSha256: varchar('checksum_sha256', { length: 64 }),
    mimeType: varchar('mime_type', { length: 255 }).notNull(),
    uploadedBy: varchar('uploaded_by', { length: 100 }).notNull(),
    changeNote: varchar('change_note', { length: 500 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    fileVersionUnique: unique('file_version_unique').on(table.fileId, table.versionNumber),
  })
);

/**
 * File Permissions Table
 * Per-file access control records.
 */
export const filePermissions = pgTable(
  'file_permissions',
  {
    ...primaryKeyHelper,
    fileId: uuid('file_id')
      .references(() => files.id, { onDelete: 'cascade' })
      .notNull(),
    principalId: varchar('principal_id', { length: 100 }).notNull(), // user or role ID
    principalType: varchar('principal_type', { length: 50 }).notNull(), // USER, ROLE
    permission: varchar('permission', { length: 50 }).notNull(), // READ, WRITE, DELETE, ADMIN
    grantedBy: varchar('granted_by', { length: 100 }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    filePrincipalUnique: unique('file_principal_permission_unique').on(
      table.fileId,
      table.principalId,
      table.permission
    ),
  })
);

/**
 * File Audit History Table
 */
export const fileAuditHistory = pgTable('file_audit_history', {
  ...primaryKeyHelper,
  actorId: varchar('actor_id', { length: 100 }),
  actionType: varchar('action_type', { length: 100 }).notNull(),
  targetType: varchar('target_type', { length: 50 }).notNull(), // FILE, FOLDER
  targetId: uuid('target_id').notNull(),
  beforeValue: jsonb('before_value'),
  afterValue: jsonb('after_value'),
  ipAddress: varchar('ip_address', { length: 45 }),
  requestId: varchar('request_id', { length: 255 }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Relations
 */
export const foldersRelations = relations(folders, ({ many, one }) => ({
  files: many(files),
  parent: one(folders, {
    fields: [folders.parentId],
    references: [folders.id],
    relationName: 'folderHierarchy',
  }),
  children: many(folders, { relationName: 'folderHierarchy' }),
}));

export const filesRelations = relations(files, ({ one, many }) => ({
  folder: one(folders, {
    fields: [files.folderId],
    references: [folders.id],
  }),
  versions: many(fileVersions),
  permissions: many(filePermissions),
}));

export const fileVersionsRelations = relations(fileVersions, ({ one }) => ({
  file: one(files, {
    fields: [fileVersions.fileId],
    references: [files.id],
  }),
}));

export const filePermissionsRelations = relations(filePermissions, ({ one }) => ({
  file: one(files, {
    fields: [filePermissions.fileId],
    references: [files.id],
  }),
}));
