export interface NotificationProps {
  id: string;
  recipientId: string;
  recipientContact: string;
  channel: 'EMAIL' | 'SMS' | 'PUSH' | 'WEBHOOK';
  title: string;
  content: string;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL';
  sendAt: Date;
  expiresAt?: Date;
  timezone: string;
  status: 'PENDING' | 'PROCESSING' | 'SENT' | 'FAILED' | 'CANCELLED';
  retryCount: number;
  maxRetries: number;
  lastAttemptAt?: Date;
  providerMessageId?: string;
  processingNode?: string;
  sentBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

export class Notification {
  private constructor(private readonly props: NotificationProps) {}

  public static create(
    props: Omit<NotificationProps, 'id' | 'status' | 'retryCount' | 'createdAt' | 'updatedAt'> & {
      id: string;
    }
  ): Notification {
    return new Notification({
      ...props,
      status: 'PENDING',
      retryCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  public static restore(props: NotificationProps): Notification {
    return new Notification(props);
  }

  public getProps(): NotificationProps {
    return { ...this.props };
  }

  public getId(): string {
    return this.props.id;
  }

  public getRecipientId(): string {
    return this.props.recipientId;
  }

  public getRecipientContact(): string {
    return this.props.recipientContact;
  }

  public getChannel(): 'EMAIL' | 'SMS' | 'PUSH' | 'WEBHOOK' {
    return this.props.channel;
  }

  public getTitle(): string {
    return this.props.title;
  }

  public getContent(): string {
    return this.props.content;
  }

  public getPriority(): 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL' {
    return this.props.priority;
  }

  public getSendAt(): Date {
    return this.props.sendAt;
  }

  public getExpiresAt(): Date | undefined {
    return this.props.expiresAt;
  }

  public getTimezone(): string {
    return this.props.timezone;
  }

  public getStatus(): 'PENDING' | 'PROCESSING' | 'SENT' | 'FAILED' | 'CANCELLED' {
    return this.props.status;
  }

  public getRetryCount(): number {
    return this.props.retryCount;
  }

  public getMaxRetries(): number {
    return this.props.maxRetries;
  }

  public getLastAttemptAt(): Date | undefined {
    return this.props.lastAttemptAt;
  }

  public getProviderMessageId(): string | undefined {
    return this.props.providerMessageId;
  }

  public getProcessingNode(): string | undefined {
    return this.props.processingNode;
  }

  public getSentBy(): string | undefined {
    return this.props.sentBy;
  }

  public getCreatedAt(): Date {
    return this.props.createdAt;
  }

  public getUpdatedAt(): Date {
    return this.props.updatedAt;
  }

  public canSend(now: Date = new Date()): boolean {
    if (this.props.status !== 'PENDING') {
      return false;
    }
    if (this.props.sendAt > now) {
      return false;
    }
    if (this.props.expiresAt && this.props.expiresAt < now) {
      return false;
    }
    return true;
  }

  public markProcessing(nodeId: string): void {
    if (this.props.status !== 'PENDING') {
      throw new Error(`Cannot transition notification to PROCESSING from ${this.props.status}`);
    }
    this.props.status = 'PROCESSING';
    this.props.processingNode = nodeId;
    this.props.updatedAt = new Date();
  }

  public markSent(providerMessageId: string, sender: string): void {
    if (this.props.status !== 'PROCESSING') {
      throw new Error(`Cannot transition notification to SENT from ${this.props.status}`);
    }
    this.props.status = 'SENT';
    this.props.providerMessageId = providerMessageId;
    this.props.sentBy = sender;
    this.props.updatedAt = new Date();
  }

  public markFailed(errorMessage: string, now: Date = new Date()): void {
    if (this.props.status !== 'PROCESSING') {
      throw new Error(`Cannot transition notification to FAILED/RETRY from ${this.props.status}`);
    }
    this.props.retryCount += 1;
    this.props.lastAttemptAt = now;

    if (this.props.retryCount >= this.props.maxRetries) {
      this.props.status = 'FAILED';
    } else {
      // Calculate backoff for next send attempt: 2^retryCount * 2 seconds
      const backoffSeconds = Math.pow(2, this.props.retryCount) * 2;
      this.props.sendAt = new Date(now.getTime() + backoffSeconds * 1000);
      this.props.status = 'PENDING';
    }
    this.props.updatedAt = new Date();
  }

  public cancel(): void {
    if (this.props.status !== 'PENDING') {
      throw new Error(`Cannot cancel notification in status ${this.props.status}`);
    }
    this.props.status = 'CANCELLED';
    this.props.updatedAt = new Date();
  }

  public retry(sendAt: Date = new Date()): void {
    if (this.props.status !== 'FAILED') {
      throw new Error(`Cannot trigger retry for notification in status ${this.props.status}`);
    }
    this.props.status = 'PENDING';
    this.props.retryCount = 0;
    this.props.sendAt = sendAt;
    this.props.updatedAt = new Date();
  }
}
