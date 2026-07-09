import {
  IEmailProvider,
  ProviderSendResult,
} from '../../domain/providers/notification-provider.interface.js';
import { randomUUID } from 'crypto';

export class EmailProvider implements IEmailProvider {
  async sendEmail(to: string, title: string, content: string): Promise<ProviderSendResult> {
    // Simulated SES/SMTP provider — swap for real implementation
    console.info(`[EmailProvider] Sending to ${to}: ${title}`);
    void content;
    return { providerMessageId: `email-${randomUUID()}`, responseCode: '250' };
  }
}
