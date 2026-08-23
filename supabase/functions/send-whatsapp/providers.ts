// ============================================================================
// WhatsApp senders.
//
// Everything in the app talks to `getSender()` and nothing else. Switching
// from the console stub to a real provider is one env var — no other file in
// the project changes.
// ============================================================================

export type SendResult =
  | { ok: true; provider: string; messageId: string }
  | { ok: false; provider: string; error: string }

export type Sender = (to: string, body: string) => Promise<SendResult>

// ---------------------------------------------------------------------------
// console — the default. Costs nothing, needs no account, no card.
//
// Doesn't hit the network: it logs the message and reports success, so the
// whole booking -> confirm -> notify flow is exercised end to end and every
// message is visible in the notifications table and the function logs.
// ---------------------------------------------------------------------------
const consoleSender: Sender = async (to, body) => {
  console.log(`\n--- WhatsApp (stub) -> ${to} ---\n${body}\n--- end ---\n`)
  return {
    ok: true,
    provider: 'console',
    messageId: `stub_${crypto.randomUUID()}`,
  }
}

// ---------------------------------------------------------------------------
// twilio — set WHATSAPP_PROVIDER=twilio plus:
//   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_WHATSAPP_FROM
// TWILIO_WHATSAPP_FROM is the sandbox number, e.g. whatsapp:+14155238886
// ---------------------------------------------------------------------------
const twilioSender: Sender = async (to, body) => {
  const sid = Deno.env.get('TWILIO_ACCOUNT_SID')
  const token = Deno.env.get('TWILIO_AUTH_TOKEN')
  const from = Deno.env.get('TWILIO_WHATSAPP_FROM')

  if (!sid || !token || !from) {
    return { ok: false, provider: 'twilio', error: 'Twilio env vars are not set' }
  }

  const res = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${btoa(`${sid}:${token}`)}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        From: from,
        To: `whatsapp:${to}`,
        Body: body,
      }),
    }
  )

  const json = await res.json().catch(() => ({}))
  if (!res.ok) {
    return { ok: false, provider: 'twilio', error: json.message ?? `HTTP ${res.status}` }
  }
  return { ok: true, provider: 'twilio', messageId: json.sid }
}

// ---------------------------------------------------------------------------
// meta — WhatsApp Cloud API. Set WHATSAPP_PROVIDER=meta plus:
//   META_PHONE_NUMBER_ID, META_ACCESS_TOKEN
//
// Note: outside a 24h customer-service window Meta only allows pre-approved
// template messages, not the free-form text below. Fine while a player has
// just messaged you; for cold confirmations you need an approved template.
// ---------------------------------------------------------------------------
const metaSender: Sender = async (to, body) => {
  const phoneId = Deno.env.get('META_PHONE_NUMBER_ID')
  const token = Deno.env.get('META_ACCESS_TOKEN')

  if (!phoneId || !token) {
    return { ok: false, provider: 'meta', error: 'Meta env vars are not set' }
  }

  const res = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: to.replace(/\D/g, ''),
      type: 'text',
      text: { body },
    }),
  })

  const json = await res.json().catch(() => ({}))
  if (!res.ok) {
    return {
      ok: false,
      provider: 'meta',
      error: json?.error?.message ?? `HTTP ${res.status}`,
    }
  }
  return { ok: true, provider: 'meta', messageId: json.messages?.[0]?.id ?? 'unknown' }
}

export function getSender(): Sender {
  switch (Deno.env.get('WHATSAPP_PROVIDER')) {
    case 'twilio':
      return twilioSender
    case 'meta':
      return metaSender
    default:
      return consoleSender
  }
}
