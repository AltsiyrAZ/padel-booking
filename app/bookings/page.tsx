import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { cancelBooking } from '@/app/book/actions'
import StatusBadge from '@/components/StatusBadge'
import SubmitButton from '@/components/SubmitButton'
import { formatDayLabel } from '@/lib/slots'
import type { BookingStatus } from '@/lib/types'

type Row = {
  id: string
  booking_date: string
  start_time: string
  end_time: string
  total_price: number
  status: BookingStatus
  notes: string | null
  courts: { name: string; venues: { name: string } | null } | null
}

export default async function MyBookingsPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: bookings } = await supabase
    .from('bookings')
    .select('id, booking_date, start_time, end_time, total_price, status, notes, courts(name, venues(name))')
    .eq('user_id', user.id)
    .order('booking_date', { ascending: false })
    .order('start_time', { ascending: false })
    .returns<Row[]>()

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">My bookings</h1>

      {!bookings?.length ? (
        <div className="surface mt-6 rounded-xl p-6 text-center">
          <p className="text-sm muted">You haven&apos;t booked a court yet.</p>
          <Link
            href="/"
            className="mt-3 inline-block rounded-lg bg-court-600 px-4 py-2 text-sm font-medium text-white hover:bg-court-700"
          >
            Find a court
          </Link>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {bookings.map((b) => {
            const cancellable = b.status === 'pending' || b.status === 'confirmed'
            return (
              <li key={b.id} className="surface rounded-xl p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-medium">{b.courts?.name ?? 'Court'}</h2>
                    <p className="mt-0.5 text-sm muted">
                      {formatDayLabel(b.booking_date)} · {b.start_time.slice(0, 5)}–
                      {b.end_time.slice(0, 5)} · £{Number(b.total_price).toFixed(2)}
                    </p>
                    {b.notes && <p className="mt-1 text-xs muted">“{b.notes}”</p>}
                  </div>
                  <StatusBadge status={b.status} />
                </div>

                {b.status === 'pending' && (
                  <p className="mt-2 text-xs muted">
                    Waiting on the club — you&apos;ll get a WhatsApp message once it&apos;s
                    confirmed.
                  </p>
                )}

                {cancellable && (
                  <form action={cancelBooking} className="mt-3">
                    <input type="hidden" name="booking_id" value={b.id} />
                    <SubmitButton variant="danger">Cancel booking</SubmitButton>
                  </form>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
