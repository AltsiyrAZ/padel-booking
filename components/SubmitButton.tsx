'use client'

import { useFormStatus } from 'react-dom'

export default function SubmitButton({
  children,
  className = '',
  variant = 'primary',
  ...rest
}: React.ComponentProps<'button'> & { variant?: 'primary' | 'ghost' | 'danger' }) {
  const { pending } = useFormStatus()

  const styles = {
    primary: 'bg-court-600 text-white hover:bg-court-700',
    ghost:
      'border border-[var(--border)] hover:bg-court-50 hover:text-court-700 dark:hover:bg-court-950',
    danger:
      'border border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40',
  }[variant]

  return (
    <button
      {...rest}
      type={rest.type ?? 'submit'}
      disabled={pending || rest.disabled}
      className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${styles} ${className}`}
    >
      {pending ? 'Working…' : children}
    </button>
  )
}
