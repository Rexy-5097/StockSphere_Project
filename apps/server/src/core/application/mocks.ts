import { ITransactionManager } from './transaction.interface.js';
import { IUUIDGenerator } from './uuid.interface.js';
import { IEventPublisher, IDomainEvent } from './event-publisher.interface.js';
import { ICurrentUser } from './current-user.interface.js';

export class MockTransactionManager implements ITransactionManager {
  public executed = false;
  public rolledBack = false;

  public async execute<T>(work: () => Promise<T>): Promise<T> {
    this.executed = true;
    try {
      return await work();
    } catch (error) {
      this.rolledBack = true;
      throw error;
    }
  }
}

export class MockUUIDGenerator implements IUUIDGenerator {
  private counter = 0;
  constructor(private readonly prefix = 'uuid') {}

  public generate(): string {
    this.counter++;
    return `${this.prefix}-${this.counter}`;
  }
}

export class MockEventPublisher implements IEventPublisher {
  public publishedEvents: IDomainEvent[] = [];

  public async publish(event: IDomainEvent): Promise<void> {
    this.publishedEvents.push(event);
  }

  public async publishAll(events: IDomainEvent[]): Promise<void> {
    this.publishedEvents.push(...events);
  }
}

export class MockCurrentUser implements ICurrentUser {
  constructor(
    private readonly id = 'user-test-id',
    private readonly role = 'PICKER_PACKER',
    private readonly email = 'test@stocksphere.com'
  ) {}

  public getId(): string {
    return this.id;
  }

  public getRole(): string {
    return this.role;
  }

  public getEmail(): string {
    return this.email;
  }
}
