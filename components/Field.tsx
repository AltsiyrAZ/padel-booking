export default function Field({
  label,
  name,
  hint,
  ...rest
}: React.ComponentProps<'input'> & { label: string; name: string; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">{label}</span>
      <input
        {...rest}
        name={name}
        className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none transition-shadow placeholder:text-[var(--muted)] focus:border-court-500 focus:ring-2 focus:ring-court-500/25"
      />
      {hint && <span className="mt-1 block text-xs muted">{hint}</span>}
    </label>
  )
}
