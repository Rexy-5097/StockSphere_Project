import {
  ISmsProvider,
  ProviderSendResult,
} from '../../domain/providers/notification-provider.interface.js';
import { randomUUID } from 'crypto';

export class SmsProvider implements ISmsProvider {
  async sendSms(to: string, content: string): Promise<ProviderSendResult> {
    console.info(`[SmsProvider] Sending SMS to ${to}`);
    void content;
    return { providerMessageId: `sms-${randomUUID()}`, responseCode: '200' };
  }
}
