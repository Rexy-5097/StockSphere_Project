import {
  IPushProvider,
  ProviderSendResult,
} from '../../domain/providers/notification-provider.interface.js';
import { randomUUID } from 'crypto';

export class PushProvider implements IPushProvider {
  async sendPush(token: string, title: string, content: string): Promise<ProviderSendResult> {
    console.info(`[PushProvider] Sending push to ${token}: ${title}`);
    void content;
    return { providerMessageId: `push-${randomUUID()}`, responseCode: '200' };
  }
}
