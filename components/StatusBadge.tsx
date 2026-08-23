import type { BookingStatus } from '@/lib/types'

const STYLES: Record<BookingStatus, { label: string; className: string }> = {
  pending: {
    label: 'Pending',
    className:
      'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  },
  confirmed: {
    label: 'Confirmed',
    className:
      'bg-court-50 text-court-700 dark:bg-court-950 dark:text-court-300',
  },
  rejected: {
    label: 'Rejected',
    className: 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-[var(--border)]/50 text-[var(--muted)]',
  },
}

export default function StatusBadge({ status }: { status: BookingStatus }) {
  const { label, className } = STYLES[status]
  return (
    <span
      className={`inline-block shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${className}`}
    >
      {label}
    </span>
  )
}
