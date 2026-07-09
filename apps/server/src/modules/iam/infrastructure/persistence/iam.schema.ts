import {
  pgTable,
  varchar,
  boolean,
  uuid,
  timestamp,
  integer,
  jsonb,
  primaryKey,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import {
  primaryKeyHelper,
  fullAuditHelper,
  softDeleteHelper,
} from '../../../../core/database/schema-helpers.js';

/**
 * Organizations Table
 * Supports multi-tenancy.
 */
export const organizations = pgTable('organizations', {
  ...primaryKeyHelper,
  code: varchar('code', { length: 50 }).unique().notNull(),
  legalName: varchar('legal_name', { length: 255 }).notNull(),
  displayName: varchar('display_name', { length: 255 }).notNull(),
  status: varchar('status', { length: 50 }).default('ACTIVE').notNull(), // ACTIVE, SUSPENDED, DELETED
  ...fullAuditHelper,
  ...softDeleteHelper,
});

/**
 * Departments Table
 */
export const departments = pgTable('departments', {
  ...primaryKeyHelper,
  organizationId: uuid('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  description: varchar('description', { length: 1000 }),
  ...fullAuditHelper,
  ...softDeleteHelper,
});

/**
 * Teams Table
 */
export const teams = pgTable('teams', {
  ...primaryKeyHelper,
  departmentId: uuid('department_id')
    .references(() => departments.id, { onDelete: 'cascade' })
    .notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  description: varchar('description', { length: 1000 }),
  ...fullAuditHelper,
  ...softDeleteHelper,
});

/**
 * Users Table
 * Expanded to include detailed account lifecycle, locks, and MFA.
 */
export const users = pgTable('users', {
  ...primaryKeyHelper,
  organizationId: uuid('organization_id').references(() => organizations.id, {
    onDelete: 'set null',
  }),
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  teamId: uuid('team_id').references(() => teams.id, { onDelete: 'set null' }),
  email: varchar('email', { length: 255 }).unique().notNull(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  role: varchar('role', { length: 50 }).default('PICKER_PACKER').notNull(), // Legacy role string
  status: varchar('status', { length: 50 }).default('PENDING_VERIFICATION').notNull(), // INVITED, ACTIVE, SUSPENDED, LOCKED, DISABLED, DELETED
  isActive: boolean('is_active').default(true).notNull(), // Keep for compatibility
  failedLoginAttempts: integer('failed_login_attempts').default(0).notNull(),
  lockoutUntil: timestamp('lockout_until', { withTimezone: true }),
  emailVerified: boolean('email_verified').default(false).notNull(),
  verificationToken: varchar('verification_token', { length: 255 }),
  passwordResetToken: varchar('password_reset_token', { length: 255 }),
  passwordResetExpiresAt: timestamp('password_reset_expires_at', { withTimezone: true }),
  mfaSecret: varchar('mfa_secret', { length: 255 }),
  mfaEnabled: boolean('mfa_enabled').default(false).notNull(),
  mfaBackupCodes: jsonb('mfa_backup_codes'), // array of hashed string codes
  passwordLastChanged: timestamp('password_last_changed', { withTimezone: true }),
  ...fullAuditHelper,
  ...softDeleteHelper,
});

/**
 * User Sessions Table
 * Expanded to support device, IP, last activity and revocation.
 */
export const userSessions = pgTable('user_sessions', {
  ...primaryKeyHelper,
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  organizationId: uuid('organization_id').references(() => organizations.id, {
    onDelete: 'set null',
  }),
  token: varchar('token', { length: 500 }).notNull(),
  ipAddress: varchar('ip_address', { length: 45 }),
  userAgent: varchar('user_agent', { length: 500 }),
  deviceName: varchar('device_name', { length: 255 }),
  lastActivity: timestamp('last_activity', { withTimezone: true }).defaultNow().notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Roles Table
 */
export const roles = pgTable('roles', {
  ...primaryKeyHelper,
  organizationId: uuid('organization_id').references(() => organizations.id, {
    onDelete: 'cascade',
  }),
  name: varchar('name', { length: 100 }).notNull(), // e.g. WMS_ADMIN, CUSTOM_ROLE
  description: varchar('description', { length: 1000 }),
  ...fullAuditHelper,
  ...softDeleteHelper,
});

/**
 * Permissions Table
 */
export const permissions = pgTable('permissions', {
  ...primaryKeyHelper,
  resource: varchar('resource', { length: 100 }).notNull(), // e.g. inventory
  action: varchar('action', { length: 100 }).notNull(), // e.g. read
  slug: varchar('slug', { length: 200 }).unique().notNull(), // resource.action (e.g. inventory.read)
  description: varchar('description', { length: 1000 }),
  ...fullAuditHelper,
  ...softDeleteHelper,
});

/**
 * User Roles Junction Table
 */
export const userRoles = pgTable(
  'user_roles',
  {
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    roleId: uuid('role_id')
      .references(() => roles.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.userId, table.roleId] }),
  })
);

/**
 * Role Permissions Junction Table
 */
export const rolePermissions = pgTable(
  'role_permissions',
  {
    roleId: uuid('role_id')
      .references(() => roles.id, { onDelete: 'cascade' })
      .notNull(),
    permissionId: uuid('permission_id')
      .references(() => permissions.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.roleId, table.permissionId] }),
  })
);

/**
 * IAM Audit History Table
 */
export const iamAuditHistory = pgTable('iam_audit_history', {
  ...primaryKeyHelper,
  actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
  organizationId: uuid('organization_id').references(() => organizations.id, {
    onDelete: 'set null',
  }),
  actionType: varchar('action_type', { length: 100 }).notNull(), // e.g. LOGIN_SUCCESS, PASSWORD_CHANGED
  targetType: varchar('target_type', { length: 100 }), // e.g. user, role, session
  targetId: uuid('target_id'),
  beforeValue: jsonb('before_value'),
  afterValue: jsonb('after_value'),
  ipAddress: varchar('ip_address', { length: 45 }),
  userAgent: varchar('user_agent', { length: 500 }),
  requestId: varchar('request_id', { length: 255 }),
  correlationId: varchar('correlation_id', { length: 255 }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Relationships
 */
export const organizationsRelations = relations(organizations, ({ many }) => ({
  departments: many(departments),
  users: many(users),
  roles: many(roles),
}));

export const departmentsRelations = relations(departments, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [departments.organizationId],
    references: [organizations.id],
  }),
  teams: many(teams),
}));

export const teamsRelations = relations(teams, ({ one }) => ({
  department: one(departments, {
    fields: [teams.departmentId],
    references: [departments.id],
  }),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [users.organizationId],
    references: [organizations.id],
  }),
  department: one(departments, {
    fields: [users.departmentId],
    references: [departments.id],
  }),
  team: one(teams, {
    fields: [users.teamId],
    references: [teams.id],
  }),
  sessions: many(userSessions),
  roles: many(userRoles),
}));

export const userSessionsRelations = relations(userSessions, ({ one }) => ({
  user: one(users, {
    fields: [userSessions.userId],
    references: [users.id],
  }),
  organization: one(organizations, {
    fields: [userSessions.organizationId],
    references: [organizations.id],
  }),
}));

export const rolesRelations = relations(roles, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [roles.organizationId],
    references: [organizations.id],
  }),
  users: many(userRoles),
  permissions: many(rolePermissions),
}));

export const permissionsRelations = relations(permissions, ({ many }) => ({
  roles: many(rolePermissions),
}));

export const userRolesRelations = relations(userRoles, ({ one }) => ({
  user: one(users, {
    fields: [userRoles.userId],
    references: [users.id],
  }),
  role: one(roles, {
    fields: [userRoles.roleId],
    references: [roles.id],
  }),
}));

export const rolePermissionsRelations = relations(rolePermissions, ({ one }) => ({
  role: one(roles, {
    fields: [rolePermissions.roleId],
    references: [roles.id],
  }),
  permission: one(permissions, {
    fields: [rolePermissions.permissionId],
    references: [permissions.id],
  }),
}));
