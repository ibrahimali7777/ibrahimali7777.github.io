import { config } from '../config.js';

export interface OutboundTarget { phoneNumberId: string | null; to: string }

/** Delivers a text message to a customer on a channel. */
export interface Sender {
  sendText(target: OutboundTarget, text: string): Promise<{ id: string | null }>;
}

export class WhatsAppSender implements Sender {
  constructor(private token = config.whatsapp.accessToken, private version = config.whatsapp.graphVersion, private fetchImpl: typeof fetch = fetch) {}
  async sendText(target: OutboundTarget, text: string) {
    if (!target.phoneNumberId) throw new Error('Dealership has no WhatsApp phone_number_id configured');
    if (!this.token) throw new Error('WHATSAPP_ACCESS_TOKEN is not set');
    const res = await this.fetchImpl(`https://graph.facebook.com/${this.version}/${target.phoneNumberId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to: target.to, type: 'text', text: { preview_url: false, body: text.slice(0, 4096) } })
    });
    const body = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string; code?: number } };
    if (!res.ok) throw new Error(`WhatsApp send failed (${res.status}): ${body.error?.message ?? 'unknown error'}`);
    return { id: body.messages?.[0]?.id ?? null };
  }
}

/** Prints instead of sending — for local development without a Meta account. */
export class LogSender implements Sender {
  sent: { target: OutboundTarget; text: string }[] = [];
  async sendText(target: OutboundTarget, text: string) {
    this.sent.push({ target, text });
    console.log(`[outbound → ${target.to}] ${text}`);
    return { id: null };
  }
}
