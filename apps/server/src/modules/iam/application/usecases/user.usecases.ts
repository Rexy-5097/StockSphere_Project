import { IIamRepository } from '../../domain/repositories/iam.repository.interface.js';
import { User, UserProps } from '../../domain/entities/user.entity.js';
import { Organization } from '../../domain/entities/organization.entity.js';
import { PasswordService } from '../services/password.service.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';
import { ConflictException, NotFoundException } from '../../../../core/exceptions/index.js';

export class UserUseCases {
  constructor(
    private readonly repo: IIamRepository,
    private readonly passwordService: PasswordService,
    private readonly txManager: ITransactionManager,
    private readonly uuidGenerator: IUUIDGenerator
  ) {}

  // Organizations
  public async createOrganization(params: {
    code: string;
    legalName: string;
    displayName: string;
  }): Promise<Organization> {
    return this.txManager.execute(async () => {
      const existing = await this.repo.findOrganizationByCode(params.code);
      if (existing) {
        throw new ConflictException(`Organization code: ${params.code} already exists.`);
      }

      const org = Organization.create({
        id: this.uuidGenerator.generate(),
        code: params.code,
        legalName: params.legalName,
        displayName: params.displayName,
        status: 'ACTIVE',
      });

      await this.repo.saveOrganization(org);
      return org;
    });
  }

  public async getOrganization(id: string): Promise<Organization> {
    const org = await this.repo.findOrganizationById(id);
    if (!org) {
      throw new NotFoundException(`Organization with ID: ${id} not found.`);
    }
    return org;
  }

  // Users
  public async createUser(params: {
    organizationId?: string;
    departmentId?: string;
    teamId?: string;
    email: string;
    password: string;
    role: string;
  }): Promise<User> {
    return this.txManager.execute(async () => {
      const existing = await this.repo.findUserByEmail(params.email);
      if (existing) {
        throw new ConflictException(`User with email: ${params.email} already exists.`);
      }

      const hashedPassword = this.passwordService.hashPassword(params.password);
      const user = User.create({
        id: this.uuidGenerator.generate(),
        organizationId: params.organizationId,
        departmentId: params.departmentId,
        teamId: params.teamId,
        email: params.email,
        passwordHash: hashedPassword,
        role: params.role,
        status: 'PENDING_VERIFICATION',
        isActive: true,
        failedLoginAttempts: 0,
        emailVerified: false,
        mfaEnabled: false,
      });

      const verificationToken = this.uuidGenerator.generate();
      user.setVerificationToken(verificationToken);

      await this.repo.saveUser(user);
      return user;
    });
  }

  public async getUser(id: string): Promise<User> {
    const user = await this.repo.findUserById(id);
    if (!user) {
      throw new NotFoundException(`User with ID: ${id} not found.`);
    }
    return user;
  }

  public async listUsers(organizationId?: string): Promise<User[]> {
    return this.repo.listUsers(organizationId);
  }

  public async updateUser(
    id: string,
    params: {
      departmentId?: string;
      teamId?: string;
      role?: string;
      status?: UserProps['status'];
    }
  ): Promise<User> {
    return this.txManager.execute(async () => {
      const user = await this.repo.findUserByIdWithLock(id);
      if (!user) {
        throw new NotFoundException(`User with ID: ${id} not found.`);
      }

      if (params.role) {
        user.updateRole(params.role);
      }
      if (params.status) {
        user.updateStatus(params.status);
      }
      user.updateDepartmentAndTeam(params.departmentId, params.teamId);

      await this.repo.saveUser(user);
      return user;
    });
  }

  public async deleteUser(id: string): Promise<void> {
    await this.repo.deleteUser(id);
  }
}
