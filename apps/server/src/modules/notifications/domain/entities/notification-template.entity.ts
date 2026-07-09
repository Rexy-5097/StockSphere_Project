export interface NotificationTemplateProps {
  id: string;
  name: string;
  version: number;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  titleTemplate: string;
  contentTemplate: string;
  publishedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export class NotificationTemplate {
  private constructor(private readonly props: NotificationTemplateProps) {}

  public static create(
    props: Omit<NotificationTemplateProps, 'status' | 'publishedAt' | 'createdAt' | 'updatedAt'>
  ): NotificationTemplate {
    return new NotificationTemplate({
      ...props,
      status: 'DRAFT',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  public static restore(props: NotificationTemplateProps): NotificationTemplate {
    return new NotificationTemplate(props);
  }

  public getProps(): NotificationTemplateProps {
    return { ...this.props };
  }

  public getId(): string {
    return this.props.id;
  }

  public getName(): string {
    return this.props.name;
  }

  public getVersion(): number {
    return this.props.version;
  }

  public getStatus(): 'DRAFT' | 'PUBLISHED' | 'ARCHIVED' {
    return this.props.status;
  }

  public getTitleTemplate(): string {
    return this.props.titleTemplate;
  }

  public getContentTemplate(): string {
    return this.props.contentTemplate;
  }

  public getPublishedAt(): Date | undefined {
    return this.props.publishedAt;
  }

  public getCreatedAt(): Date {
    return this.props.createdAt;
  }

  public getUpdatedAt(): Date {
    return this.props.updatedAt;
  }

  public publish(now: Date = new Date()): void {
    if (this.props.status === 'ARCHIVED') {
      throw new Error('Cannot publish an archived template.');
    }
    this.props.status = 'PUBLISHED';
    this.props.publishedAt = now;
    this.props.updatedAt = now;
  }

  public archive(): void {
    this.props.status = 'ARCHIVED';
    this.props.updatedAt = new Date();
  }

  public render(variables: Record<string, string>): { title: string; content: string } {
    const parse = (tmpl: string) => {
      return tmpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key) => {
        return variables[key] !== undefined ? variables[key] : `{{${key}}}`;
      });
    };
    return {
      title: parse(this.props.titleTemplate),
      content: parse(this.props.contentTemplate),
    };
  }
}
