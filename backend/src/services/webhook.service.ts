import { createHmac } from 'node:crypto';
import { getEnv } from '../config/env.js';

interface WebhookPayload {
  event: string;
  saleId: string;
  status: string;
  nfse?: {
    numero: string;
    codigoVerificacao: string;
    protocol: string;
  } | null;
  error?: string | null;
  timestamp: string;
}

export async function dispatchWebhook(payload: WebhookPayload): Promise<void> {
  const env = getEnv();
  const webhookUrl = env.WEBHOOK_URL;

  if (!webhookUrl) {
    return; // No webhook configured, skip
  }

  const body = JSON.stringify(payload);
  const timestamp = Date.now().toString();
  const signature = createHmac('sha256', env.JWT_SECRET)
    .update(`${timestamp}.${body}`)
    .digest('hex');

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Signature': signature,
        'X-Webhook-Timestamp': timestamp,
        'X-Webhook-Event': payload.event,
      },
      body,
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      console.warn(`Webhook delivery failed: ${response.status} ${response.statusText}`);
    }
  } catch (error) {
    // Webhook delivery is fire-and-forget - log but don't throw
    console.warn('Webhook delivery error:', error instanceof Error ? error.message : error);
  }
}
