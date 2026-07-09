import { INotificationRepository } from '../../domain/repositories/notification.repository.interface.js';
import { NotificationTemplate } from '../../domain/entities/notification-template.entity.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';

export class TemplateUseCases {
  constructor(
    private readonly repo: INotificationRepository,
    private readonly txManager: ITransactionManager,
    private readonly uuidGenerator: IUUIDGenerator
  ) {}

  public async createTemplate(params: {
    name: string;
    version: number;
    titleTemplate: string;
    contentTemplate: string;
  }): Promise<NotificationTemplate> {
    return this.txManager.execute(async () => {
      const existing = await this.repo.findTemplateByNameAndVersion(params.name, params.version);
      if (existing) {
        throw new Error(`Template ${params.name} v${params.version} already exists.`);
      }
      const template = NotificationTemplate.create({
        id: this.uuidGenerator.generate(),
        name: params.name,
        version: params.version,
        titleTemplate: params.titleTemplate,
        contentTemplate: params.contentTemplate,
      });
      await this.repo.saveTemplate(template);
      return template;
    });
  }

  public async getTemplate(id: string): Promise<NotificationTemplate> {
    const template = await this.repo.findTemplateById(id);
    if (!template) throw new Error(`Template ${id} not found.`);
    return template;
  }

  public async listTemplates(): Promise<NotificationTemplate[]> {
    return this.repo.listTemplates();
  }

  public async listTemplateVersions(name: string): Promise<NotificationTemplate[]> {
    return this.repo.listTemplateVersions(name);
  }

  public async publishTemplate(id: string): Promise<NotificationTemplate> {
    return this.txManager.execute(async () => {
      const template = await this.repo.findTemplateById(id);
      if (!template) throw new Error(`Template ${id} not found.`);
      template.publish();
      await this.repo.saveTemplate(template);
      return template;
    });
  }

  public async archiveTemplate(id: string): Promise<NotificationTemplate> {
    return this.txManager.execute(async () => {
      const template = await this.repo.findTemplateById(id);
      if (!template) throw new Error(`Template ${id} not found.`);
      template.archive();
      await this.repo.saveTemplate(template);
      return template;
    });
  }
}
