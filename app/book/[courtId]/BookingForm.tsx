'use client'

import { useActionState, useState } from 'react'
import Link from 'next/link'
import { createBooking, type BookingState } from '@/app/book/actions'
import SubmitButton from '@/components/SubmitButton'
import type { Slot } from '@/lib/types'

export default function BookingForm({
  courtId,
  date,
  slots,
  pricePerHour,
  slotMinutes,
  isSignedIn,
}: {
  courtId: string
  date: string
  slots: Slot[]
  pricePerHour: number
  slotMinutes: number
  isSignedIn: boolean
}) {
  const [selected, setSelected] = useState<Slot | null>(null)
  const [state, action] = useActionState<BookingState, FormData>(createBooking, {})

  const price = ((pricePerHour * slotMinutes) / 60).toFixed(2)
  const openSlots = slots.filter((s) => s.available).length

  if (state.booking) {
    return (
      <div className="surface mt-6 rounded-xl border-court-300 p-6 dark:border-court-800">
        <h2 className="text-lg font-semibold">Request sent 🎾</h2>
        <p className="mt-2 text-sm muted">
          {state.booking.court} · {state.booking.date} · {state.booking.start}–
          {state.booking.end} · £{state.booking.total}
        </p>
        <p className="mt-3 text-sm">
          Your booking is <strong>pending</strong>. The club will review it and you&apos;ll get
          a WhatsApp message as soon as it&apos;s confirmed.
        </p>
        <div className="mt-4 flex gap-2">
          <Link
            href="/bookings"
            className="rounded-lg bg-court-600 px-4 py-2 text-sm font-medium text-white hover:bg-court-700"
          >
            View my bookings
          </Link>
          <Link
            href="/"
            className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-medium hover:bg-court-50 dark:hover:bg-court-950"
          >
            Book another
          </Link>
        </div>
      </div>
    )
  }

  return (
    <form action={action} className="mt-6">
      <input type="hidden" name="court_id" value={courtId} />
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="start" value={selected?.start ?? ''} />
      <input type="hidden" name="end" value={selected?.end ?? ''} />

      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="text-sm font-semibold">Available times</h2>
        <span className="text-xs muted">
          {openSlots} of {slots.length} free
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {slots.map((slot) => {
          const isSelected = selected?.start === slot.start
          return (
            <button
              key={slot.start}
              type="button"
              disabled={!slot.available}
              onClick={() => setSelected(slot)}
              aria-pressed={isSelected}
              className={`rounded-lg px-3 py-2.5 text-sm transition-all ${
                isSelected
                  ? 'bg-court-600 font-medium text-white ring-2 ring-court-500/40'
                  : slot.available
                    ? 'surface hover:border-court-400 hover:text-court-700 dark:hover:text-court-300'
                    : 'cursor-not-allowed border border-transparent bg-[var(--border)]/40 text-[var(--muted)] line-through'
              }`}
            >
              {slot.start}
              <span className="block text-[11px] opacity-70">
                {slot.available ? `to ${slot.end}` : slot.past ? 'passed' : 'booked'}
              </span>
            </button>
          )
        })}
      </div>

      {slots.length === 0 && (
        <p className="text-sm muted">No slots configured for this day.</p>
      )}

      {state.error && (
        <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
          {state.error}
        </p>
      )}

      <div className="surface mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl p-4">
        <div className="text-sm">
          {selected ? (
            <>
              <span className="font-medium">
                {selected.start}–{selected.end}
              </span>
              <span className="muted"> · {slotMinutes} min · </span>
              <span className="font-semibold text-court-700 dark:text-court-300">£{price}</span>
            </>
          ) : (
            <span className="muted">Pick a time to continue</span>
          )}
        </div>

        {isSignedIn ? (
          <SubmitButton disabled={!selected}>Request booking</SubmitButton>
        ) : (
          <Link
            href="/login"
            className="rounded-lg bg-court-600 px-4 py-2 text-sm font-medium text-white hover:bg-court-700"
          >
            Sign in to book
          </Link>
        )}
      </div>

      <label className="mt-3 block">
        <span className="mb-1 block text-sm font-medium">Notes for the club (optional)</span>
        <textarea
          name="notes"
          rows={2}
          placeholder="Racket hire for 2, first time playing…"
          className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none placeholder:text-[var(--muted)] focus:border-court-500 focus:ring-2 focus:ring-court-500/25"
        />
      </label>
    </form>
  )
}
