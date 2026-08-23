import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { buildSlots, todayISO, addDaysISO, formatDayLabel } from '@/lib/slots'
import type { Court, Venue } from '@/lib/types'
import BookingForm from './BookingForm'

export default async function BookCourtPage({
  params,
  searchParams,
}: {
  params: Promise<{ courtId: string }>
  searchParams: Promise<{ date?: string }>
}) {
  const { courtId } = await params
  const { date: dateParam } = await searchParams

  const supabase = await createClient()

  const { data: court } = await supabase
    .from('courts')
    .select('*')
    .eq('id', courtId)
    .maybeSingle<Court>()

  if (!court) notFound()

  const { data: venue } = await supabase
    .from('venues')
    .select('*')
    .eq('id', court.venue_id)
    .maybeSingle<Venue>()

  if (!venue) notFound()

  const today = todayISO()
  const date = dateParam && dateParam >= today ? dateParam : today

  const { data: busy } = await supabase.rpc('court_busy_slots', {
    p_court_id: courtId,
    p_date: date,
  })

  const slots = buildSlots({
    openTime: venue.open_time,
    closeTime: venue.close_time,
    slotMinutes: venue.slot_minutes,
    date,
    taken: (busy ?? []) as { start_time: string; end_time: string }[],
  })

  const { data: { user } } = await supabase.auth.getUser()

  const days = Array.from({ length: 7 }, (_, i) => addDaysISO(today, i))

  return (
    <>
      <Link href="/" className="text-sm muted hover:text-court-600">
        ← All courts
      </Link>

      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{court.name}</h1>
          <p className="mt-0.5 text-sm muted">
            {court.is_indoor ? 'Indoor' : 'Outdoor'}
            {court.surface_type ? ` · ${court.surface_type}` : ''} · {venue.slot_minutes} min
            slots
          </p>
        </div>
        <p className="text-lg font-semibold text-court-700 dark:text-court-300">
          £{Number(court.price_per_hour).toFixed(2)}
          <span className="text-sm font-normal muted">/hr</span>
        </p>
      </div>

      <div className="mt-6 flex gap-2 overflow-x-auto pb-1">
        {days.map((d) => {
          const active = d === date
          return (
            <Link
              key={d}
              href={`/book/${courtId}?date=${d}`}
              scroll={false}
              className={`shrink-0 rounded-lg px-3 py-2 text-sm transition-colors ${
                active
                  ? 'bg-court-600 font-medium text-white'
                  : 'surface hover:border-court-400'
              }`}
            >
              {d === today ? 'Today' : formatDayLabel(d)}
            </Link>
          )
        })}
      </div>

      <BookingForm
        courtId={courtId}
        date={date}
        slots={slots}
        pricePerHour={Number(court.price_per_hour)}
        slotMinutes={venue.slot_minutes}
        isSignedIn={Boolean(user)}
      />
    </>
  )
}
