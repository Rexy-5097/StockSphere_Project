import { randomUUID } from 'crypto';
import { IUUIDGenerator } from './uuid.interface.js';

export class UUIDGenerator implements IUUIDGenerator {
  public generate(): string {
    return randomUUID();
  }
}
