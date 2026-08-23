import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { setBookingStatus } from './actions'
import { cancelBooking } from '@/app/book/actions'
import StatusBadge from '@/components/StatusBadge'
import SubmitButton from '@/components/SubmitButton'
import { formatDayLabel } from '@/lib/slots'
import type { BookingStatus } from '@/lib/types'

type StaffBooking = {
  id: string
  booking_date: string
  start_time: string
  end_time: string
  total_price: number
  status: BookingStatus
  notes: string | null
  court_name: string
  venue_name: string
  player_name: string
  player_phone: string
  player_email: string | null
  notification_status: string | null
}

export default async function AdminPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: isStaff } = await supabase.rpc('is_staff')
  if (isStaff !== true) {
    return (
      <div className="surface rounded-xl p-6">
        <h1 className="text-lg font-semibold">Staff only</h1>
        <p className="mt-2 text-sm muted">
          Your account isn&apos;t linked to a venue. Add yourself to{' '}
          <code className="rounded bg-court-50 px-1 dark:bg-court-950">venue_staff</code> — the
          query is at the bottom of{' '}
          <code className="rounded bg-court-50 px-1 dark:bg-court-950">supabase/seed.sql</code>.
        </p>
      </div>
    )
  }

  const { data } = await supabase.rpc('staff_bookings')
  const bookings = (data ?? []) as StaffBooking[]

  const pending = bookings.filter((b) => b.status === 'pending')
  const rest = bookings.filter((b) => b.status !== 'pending')

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Bookings</h1>
      <p className="mt-1 text-sm muted">
        Confirming a booking queues a WhatsApp message to the player.
      </p>

      <h2 className="mt-8 mb-3 text-sm font-semibold uppercase tracking-wide muted">
        Awaiting review ({pending.length})
      </h2>

      {pending.length === 0 ? (
        <p className="surface rounded-xl p-4 text-sm muted">Nothing waiting. All caught up.</p>
      ) : (
        <ul className="space-y-3">
          {pending.map((b) => (
            <li key={b.id} className="surface rounded-xl border-amber-200 p-4 dark:border-amber-900/60">
              <BookingSummary booking={b} />
              <div className="mt-3 flex flex-wrap gap-2">
                <form action={setBookingStatus}>
                  <input type="hidden" name="booking_id" value={b.id} />
                  <input type="hidden" name="status" value="confirmed" />
                  <SubmitButton>Confirm &amp; notify</SubmitButton>
                </form>
                <form action={setBookingStatus}>
                  <input type="hidden" name="booking_id" value={b.id} />
                  <input type="hidden" name="status" value="rejected" />
                  <SubmitButton variant="danger">Reject</SubmitButton>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-8 mb-3 text-sm font-semibold uppercase tracking-wide muted">
        Everything else ({rest.length})
      </h2>

      <ul className="space-y-3">
        {rest.map((b) => (
          <li key={b.id} className="surface rounded-xl p-4">
            <BookingSummary booking={b} />
            {b.status === 'confirmed' && (
              <form action={cancelBooking} className="mt-3">
                <input type="hidden" name="booking_id" value={b.id} />
                <SubmitButton variant="danger">Cancel</SubmitButton>
              </form>
            )}
          </li>
        ))}
      </ul>

      {rest.length === 0 && <p className="text-sm muted">Nothing here yet.</p>}
    </>
  )
}

function BookingSummary({ booking: b }: { booking: StaffBooking }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="font-medium">
          {b.court_name}
          <span className="muted font-normal"> · {formatDayLabel(b.booking_date)}</span>
        </h3>
        <p className="mt-0.5 text-sm muted">
          {b.start_time.slice(0, 5)}–{b.end_time.slice(0, 5)} · £
          {Number(b.total_price).toFixed(2)}
        </p>
        <p className="mt-1 text-sm">
          {b.player_name || 'Unnamed player'}{' '}
          <a href={`https://wa.me/${b.player_phone.replace(/\D/g, '')}`} className="text-court-600 hover:underline">
            {b.player_phone}
          </a>
        </p>
        {b.notes && <p className="mt-1 text-xs muted">“{b.notes}”</p>}
      </div>

      <div className="flex shrink-0 flex-col items-end gap-1">
        <StatusBadge status={b.status} />
        {b.notification_status && (
          <span className="text-[11px] muted">WhatsApp: {b.notification_status}</span>
        )}
      </div>
    </div>
  )
}
