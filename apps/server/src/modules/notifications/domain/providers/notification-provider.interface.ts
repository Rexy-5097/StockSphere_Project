export interface ProviderSendResult {
  providerMessageId: string;
  responseCode?: string;
}

export interface IEmailProvider {
  sendEmail(to: string, title: string, content: string): Promise<ProviderSendResult>;
}

export interface ISmsProvider {
  sendSms(to: string, content: string): Promise<ProviderSendResult>;
}

export interface IPushProvider {
  sendPush(token: string, title: string, content: string): Promise<ProviderSendResult>;
}

export interface IWebhookProvider {
  sendWebhook(url: string, payload: Record<string, unknown>): Promise<ProviderSendResult>;
}
