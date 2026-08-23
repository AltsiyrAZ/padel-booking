'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import type { Booking } from '@/lib/types'

export type BookingState = {
  error?: string
  booking?: { court: string; date: string; start: string; end: string; total: string }
}

export async function createBooking(
  _prev: BookingState,
  formData: FormData
): Promise<BookingState> {
  const courtId = String(formData.get('court_id') ?? '')
  const date = String(formData.get('date') ?? '')
  const start = String(formData.get('start') ?? '')
  const end = String(formData.get('end') ?? '')
  const notes = String(formData.get('notes') ?? '')

  if (!courtId || !date || !start || !end) {
    return { error: 'Please pick a time slot first.' }
  }

  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Please sign in to book.' }

  // All validation, pricing and the overlap check happen inside the database
  // function — the client never gets to name its own price.
  const { data, error } = await supabase.rpc('create_booking', {
    p_court_id: courtId,
    p_date: date,
    p_start: start,
    p_end: end,
    p_notes: notes,
  })

  if (error) return { error: error.message }

  const booking = data as Booking

  const { data: court } = await supabase
    .from('courts')
    .select('name')
    .eq('id', courtId)
    .maybeSingle<{ name: string }>()

  revalidatePath('/bookings')
  revalidatePath(`/book/${courtId}`)

  return {
    booking: {
      court: court?.name ?? 'Court',
      date,
      start: start.slice(0, 5),
      end: end.slice(0, 5),
      total: Number(booking.total_price).toFixed(2),
    },
  }
}

export async function cancelBooking(formData: FormData) {
  const id = String(formData.get('booking_id') ?? '')
  if (!id) return

  const supabase = await createClient()
  await supabase.rpc('cancel_booking', { p_booking_id: id })

  revalidatePath('/bookings')
  revalidatePath('/admin')
}
