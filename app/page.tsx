import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import type { Court, Venue } from '@/lib/types'

export default async function HomePage() {
  const supabase = await createClient()

  const { data: venue } = await supabase
    .from('venues')
    .select('*')
    .limit(1)
    .maybeSingle<Venue>()

  const { data: courts } = await supabase
    .from('courts')
    .select('*')
    .eq('is_active', true)
    .order('name')
    .returns<Court[]>()

  if (!venue) {
    return (
      <div className="surface rounded-xl p-6">
        <h1 className="text-lg font-semibold">No venue set up yet</h1>
        <p className="mt-2 text-sm muted">
          Run <code className="rounded bg-court-50 px-1 dark:bg-court-950">supabase/seed.sql</code>{' '}
          in the Supabase SQL Editor to create the demo venue and courts.
        </p>
      </div>
    )
  }

  return (
    <>
      <section className="rounded-2xl bg-gradient-to-br from-court-700 to-court-900 p-8 text-white">
        <p className="text-sm font-medium text-court-200">{venue.city}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">{venue.name}</h1>
        <p className="mt-2 max-w-md text-sm text-court-100">
          Pick a court and a time. The club reviews your request and sends a WhatsApp
          message the moment it&apos;s confirmed.
        </p>
        <p className="mt-4 text-xs text-court-200">
          Open {venue.open_time.slice(0, 5)}–{venue.close_time.slice(0, 5)} ·{' '}
          {venue.slot_minutes} min slots
        </p>
      </section>

      <h2 className="mt-8 mb-3 text-lg font-semibold tracking-tight">Choose a court</h2>

      <div className="grid gap-3 sm:grid-cols-2">
        {courts?.map((court) => (
          <Link
            key={court.id}
            href={`/book/${court.id}`}
            className="surface group rounded-xl p-4 transition-all hover:border-court-400 hover:shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-medium group-hover:text-court-700 dark:group-hover:text-court-300">
                  {court.name}
                </h3>
                <p className="mt-0.5 text-xs muted">
                  {court.is_indoor ? 'Indoor' : 'Outdoor'}
                  {court.surface_type ? ` · ${court.surface_type}` : ''}
                </p>
              </div>
              <span className="shrink-0 rounded-lg bg-court-50 px-2 py-1 text-sm font-semibold text-court-700 dark:bg-court-950 dark:text-court-300">
                £{Number(court.price_per_hour).toFixed(2)}
                <span className="text-xs font-normal">/hr</span>
              </span>
            </div>
          </Link>
        ))}
      </div>

      {courts?.length === 0 && (
        <p className="text-sm muted">No courts yet — add some in the Supabase table editor.</p>
      )}
    </>
  )
}
