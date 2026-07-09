import {
  IWebhookProvider,
  ProviderSendResult,
} from '../../domain/providers/notification-provider.interface.js';
import { randomUUID } from 'crypto';

export class WebhookProvider implements IWebhookProvider {
  async sendWebhook(url: string, payload: Record<string, unknown>): Promise<ProviderSendResult> {
    console.info(`[WebhookProvider] Sending webhook to ${url}`, payload);
    return { providerMessageId: `webhook-${randomUUID()}`, responseCode: '200' };
  }
}
