export interface NotificationAttemptProps {
  id: string;
  notificationId: string;
  attemptNumber: number;
  status: 'SENT' | 'FAILED';
  errorMessage?: string;
  responseCode?: string;
  latencyMs: number;
  createdAt: Date;
}

export class NotificationAttempt {
  private constructor(private readonly props: NotificationAttemptProps) {}

  public static create(props: Omit<NotificationAttemptProps, 'createdAt'>): NotificationAttempt {
    return new NotificationAttempt({
      ...props,
      createdAt: new Date(),
    });
  }

  public static restore(props: NotificationAttemptProps): NotificationAttempt {
    return new NotificationAttempt(props);
  }

  public getProps(): NotificationAttemptProps {
    return { ...this.props };
  }

  public getId(): string {
    return this.props.id;
  }

  public getNotificationId(): string {
    return this.props.notificationId;
  }

  public getAttemptNumber(): number {
    return this.props.attemptNumber;
  }

  public getStatus(): 'SENT' | 'FAILED' {
    return this.props.status;
  }

  public getErrorMessage(): string | undefined {
    return this.props.errorMessage;
  }

  public getResponseCode(): string | undefined {
    return this.props.responseCode;
  }

  public getLatencyMs(): number {
    return this.props.latencyMs;
  }

  public getCreatedAt(): Date {
    return this.props.createdAt;
  }
}
