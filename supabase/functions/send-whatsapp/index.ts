// ============================================================================
// send-whatsapp — drains the notifications outbox.
//
// The database trigger queues a row whenever a booking is confirmed, rejected
// or cancelled. This function picks up everything still 'queued', hands it to
// the configured sender, and records the outcome.
//
// It is idempotent-ish and safe to call repeatedly: rows already marked 'sent'
// are skipped, so a retry never double-messages a player.
//
// Deploy:  supabase functions deploy send-whatsapp
// ============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { getSender } from './providers.ts'

const MAX_ATTEMPTS = 3
const BATCH_SIZE = 25

Deno.serve(async (req) => {
  // Service-role only. Without this check anyone who knows the URL could
  // trigger sends against your provider account.
  const auth = req.headers.get('Authorization') ?? ''
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

  if (auth !== `Bearer ${serviceKey}`) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey)
  const send = getSender()

  const { data: queued, error } = await supabase
    .from('notifications')
    .select('id, to_phone, body, attempts')
    .eq('status', 'queued')
    .lt('attempts', MAX_ATTEMPTS)
    .order('created_at', { ascending: true })
    .limit(BATCH_SIZE)

  if (error) {
    return Response.json({ error: error.message }, { status: 500 })
  }

  let sent = 0
  let failed = 0

  for (const row of queued ?? []) {
    const result = await send(row.to_phone, row.body)
    const attempts = row.attempts + 1

    if (result.ok) {
      sent++
      await supabase
        .from('notifications')
        .update({
          status: 'sent',
          provider: result.provider,
          provider_message_id: result.messageId,
          attempts,
          sent_at: new Date().toISOString(),
          error: null,
        })
        .eq('id', row.id)
    } else {
      failed++
      // Stay 'queued' until we run out of attempts, so a transient provider
      // blip gets retried on the next flush instead of silently dropping the
      // player's confirmation.
      await supabase
        .from('notifications')
        .update({
          status: attempts >= MAX_ATTEMPTS ? 'failed' : 'queued',
          provider: result.provider,
          attempts,
          error: result.error,
        })
        .eq('id', row.id)
    }
  }

  return Response.json({ processed: queued?.length ?? 0, sent, failed })
})
