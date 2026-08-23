'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

/**
 * Confirm or reject a booking.
 *
 * The status write is all this does directly. Everything downstream is the
 * database's job: the bookings_queue_notification trigger writes the WhatsApp
 * message into the notifications outbox. We then poke the Edge Function to
 * drain that outbox — and deliberately ignore whether that poke succeeds,
 * because the message is already durably queued. A provider outage delays the
 * WhatsApp; it must never undo the confirmation.
 */
export async function setBookingStatus(formData: FormData) {
  const id = String(formData.get('booking_id') ?? '')
  const status = String(formData.get('status') ?? '')

  if (!id || !['confirmed', 'rejected'].includes(status)) return

  const supabase = await createClient()

  // The "staff update bookings" RLS policy is what authorises this — a player
  // calling the same action gets zero rows updated.
  const { error } = await supabase.from('bookings').update({ status }).eq('id', id)
  if (error) {
    console.error('[admin] status update failed:', error.message)
    return
  }

  await flushNotifications()

  revalidatePath('/admin')
  revalidatePath('/bookings')
}

/** Ask the send-whatsapp Edge Function to drain the notification outbox. */
export async function flushNotifications() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !key) {
    console.warn('[notify] SUPABASE_SERVICE_ROLE_KEY not set — outbox not flushed')
    return
  }

  try {
    const res = await fetch(`${url}/functions/v1/send-whatsapp`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    })
    if (!res.ok) {
      console.error('[notify] edge function returned', res.status, await res.text())
    }
  } catch (err) {
    console.error('[notify] could not reach edge function:', err)
  }
}
