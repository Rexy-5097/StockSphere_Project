import { IFileRepository } from '../../domain/repositories/file.repository.interface.js';
import { Folder } from '../../domain/entities/folder.entity.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';

export class FolderUseCases {
  constructor(
    private readonly repo: IFileRepository,
    private readonly txManager: ITransactionManager,
    private readonly uuidGenerator: IUUIDGenerator
  ) {}

  public async createFolder(params: {
    name: string;
    ownerId: string;
    parentId?: string | null;
    description?: string | null;
  }): Promise<Folder> {
    return this.txManager.execute(async () => {
      if (params.parentId) {
        const parent = await this.repo.findFolderById(params.parentId);
        if (!parent) throw new Error(`Parent folder ${params.parentId} not found.`);
      }
      const folder = Folder.create({
        id: this.uuidGenerator.generate(),
        name: params.name,
        ownerId: params.ownerId,
        parentId: params.parentId ?? null,
        description: params.description ?? null,
      });
      await this.repo.saveFolder(folder);
      return folder;
    });
  }

  public async getFolder(id: string): Promise<Folder> {
    const folder = await this.repo.findFolderById(id);
    if (!folder) throw new Error(`Folder ${id} not found.`);
    return folder;
  }

  public async listFolders(params: {
    parentId?: string | null;
    ownerId?: string;
  }): Promise<Folder[]> {
    return this.repo.listFolders(params.parentId, params.ownerId);
  }

  public async renameFolder(id: string, newName: string): Promise<Folder> {
    return this.txManager.execute(async () => {
      const folder = await this.repo.findFolderById(id);
      if (!folder) throw new Error(`Folder ${id} not found.`);
      folder.rename(newName);
      await this.repo.saveFolder(folder);
      return folder;
    });
  }

  public async moveFolder(id: string, newParentId: string | null): Promise<Folder> {
    return this.txManager.execute(async () => {
      const folder = await this.repo.findFolderById(id);
      if (!folder) throw new Error(`Folder ${id} not found.`);
      if (newParentId === id) throw new Error('A folder cannot be its own parent.');
      folder.move(newParentId);
      await this.repo.saveFolder(folder);
      return folder;
    });
  }

  public async deleteFolder(id: string): Promise<void> {
    return this.txManager.execute(async () => {
      const folder = await this.repo.findFolderById(id);
      if (!folder) throw new Error(`Folder ${id} not found.`);
      folder.softDelete();
      await this.repo.saveFolder(folder);
    });
  }
}
