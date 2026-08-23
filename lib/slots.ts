import type { Slot } from './types'

/** "09:30:00" or "09:30" -> 570 */
export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

/** 570 -> "09:30" */
export function toHHMM(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** Today in the browser/server's local timezone, as "YYYY-MM-DD". */
export function todayISO(): string {
  const now = new Date()
  const offset = now.getTimezoneOffset() * 60_000
  return new Date(now.getTime() - offset).toISOString().slice(0, 10)
}

export function addDaysISO(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() + days)
  const offset = d.getTimezoneOffset() * 60_000
  return new Date(d.getTime() - offset).toISOString().slice(0, 10)
}

export function formatDayLabel(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

/**
 * Builds the slot grid for one court on one day.
 *
 * `taken` is the list of live (pending or confirmed) bookings for that court
 * and date. A slot is unavailable if it overlaps any of them — the same
 * half-open [start, end) rule the database exclusion constraint uses, so the
 * UI and the constraint always agree.
 */
export function buildSlots(opts: {
  openTime: string
  closeTime: string
  slotMinutes: number
  date: string
  taken: { start_time: string; end_time: string }[]
  now?: Date
}): Slot[] {
  const { openTime, closeTime, slotMinutes, date, taken } = opts
  const now = opts.now ?? new Date()

  const open = toMinutes(openTime)
  const close = toMinutes(closeTime)

  const busy = taken.map((b) => [toMinutes(b.start_time), toMinutes(b.end_time)] as const)

  const isToday = date === todayISO()
  const nowMinutes = now.getHours() * 60 + now.getMinutes()

  const slots: Slot[] = []
  for (let start = open; start + slotMinutes <= close; start += slotMinutes) {
    const end = start + slotMinutes
    const overlaps = busy.some(([bStart, bEnd]) => start < bEnd && end > bStart)
    const past = isToday && start <= nowMinutes

    slots.push({
      start: toHHMM(start),
      end: toHHMM(end),
      available: !overlaps && !past,
      past,
    })
  }

  return slots
}
