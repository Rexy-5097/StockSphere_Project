import { EventEmitter } from 'events';
import { IEventPublisher, IDomainEvent } from './event-publisher.interface.js';
import { ICurrentUser } from './current-user.interface.js';
import { requestContextStorage } from '../http/middleware.js';
import { pino } from 'pino';

const logger = pino({ name: 'event-publisher' });

// Global EventEmitter for the in-process modular monolith
export const globalEventEmitter = new EventEmitter();

/**
 * Production-ready in-process Event Publisher using Node.js EventEmitter.
 * Decoupled via constructor injection so it can easily be replaced by
 * Redis Streams, RabbitMQ, Kafka or PostgreSQL LISTEN/NOTIFY in the future.
 */
export class EventEmitterEventPublisher implements IEventPublisher {
  constructor(private readonly emitter: EventEmitter = globalEventEmitter) {}

  public async publish(event: IDomainEvent): Promise<void> {
    logger.info(
      { eventName: event.eventName, occurredAt: event.occurredAt },
      'Publishing domain event'
    );
    this.emitter.emit(event.eventName, event);
  }

  public async publishAll(events: IDomainEvent[]): Promise<void> {
    for (const event of events) {
      await this.publish(event);
    }
  }
}

/**
 * Dynamic Production-ready CurrentUser implementation that resolves the
 * active user session context from AsyncLocalStorage.
 */
export class RequestContextCurrentUser implements ICurrentUser {
  public getId(): string {
    const store = requestContextStorage.getStore();
    if (!store || !store.userId) {
      throw new Error(
        'Active user context not found in request context. Ensure route is authenticated.'
      );
    }
    return store.userId;
  }

  public getRole(): string {
    const store = requestContextStorage.getStore();
    if (!store || !store.userRole) {
      throw new Error(
        'Active user role not found in request context. Ensure route is authenticated.'
      );
    }
    return store.userRole;
  }

  public getEmail(): string {
    const store = requestContextStorage.getStore();
    if (!store || !store.userEmail) {
      throw new Error(
        'Active user email not found in request context. Ensure route is authenticated.'
      );
    }
    return store.userEmail;
  }
}
