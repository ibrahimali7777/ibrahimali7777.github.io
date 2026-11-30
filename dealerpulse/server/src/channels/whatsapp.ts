import { createHmac, timingSafeEqual } from 'node:crypto';

/** Verifies Meta's X-Hub-Signature-256 header against the raw request body. */
export function verifySignature(rawBody: Buffer, header: string | undefined, appSecret: string): boolean {
  if (!appSecret || !header?.startsWith('sha256=')) return false;
  const expected = createHmac('sha256', appSecret).update(rawBody).digest();
  const given = Buffer.from(header.slice(7), 'hex');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export interface InboundWhatsApp {
  phoneNumberId: string;
  from: string;
  name: string | null;
  messageId: string;
  timestamp: number;
  type: string;
  text: string | null;
}

interface WaPayload {
  object?: string;
  entry?: { changes?: { field?: string; value?: {
    metadata?: { phone_number_id?: string };
    contacts?: { wa_id?: string; profile?: { name?: string } }[];
    messages?: { from: string; id: string; timestamp: string; type: string; text?: { body?: string }; button?: { text?: string }; interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } } }[];
  } }[] }[];
}

/** Extracts customer messages from a webhook payload (status updates are ignored). */
export function parseWebhook(body: unknown): InboundWhatsApp[] {
  const p = body as WaPayload;
  if (p?.object !== 'whatsapp_business_account') return [];
  const out: InboundWhatsApp[] = [];
  for (const entry of p.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const v = change.value;
      const phoneNumberId = v?.metadata?.phone_number_id;
      if (!v || !phoneNumberId) continue;
      for (const m of v.messages ?? []) {
        const contact = v.contacts?.find((c) => c.wa_id === m.from) ?? v.contacts?.[0];
        const text = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? null;
        out.push({ phoneNumberId, from: m.from, name: contact?.profile?.name ?? null, messageId: m.id, timestamp: Number(m.timestamp) * 1000, type: m.type, text });
      }
    }
  }
  return out;
}
