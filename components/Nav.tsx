import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { signOut } from '@/app/auth/actions'

export default async function Nav() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  let isStaff = false
  if (user) {
    const { data } = await supabase.rpc('is_staff')
    isStaff = data === true
  }

  return (
    <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--bg)]/85 backdrop-blur">
      <nav className="mx-auto flex w-full max-w-5xl items-center gap-4 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <span
            aria-hidden
            className="grid h-7 w-7 place-items-center rounded-lg bg-court-600 text-sm text-white"
          >
            P
          </span>
          Padel Pro Arena
        </Link>

        <div className="ml-auto flex items-center gap-1 text-sm">
          {user ? (
            <>
              <Link
                href="/bookings"
                className="rounded-lg px-3 py-1.5 muted transition-colors hover:bg-court-50 hover:text-court-700 dark:hover:bg-court-950"
              >
                My bookings
              </Link>
              {isStaff && (
                <Link
                  href="/admin"
                  className="rounded-lg px-3 py-1.5 muted transition-colors hover:bg-court-50 hover:text-court-700 dark:hover:bg-court-950"
                >
                  Admin
                </Link>
              )}
              <form action={signOut}>
                <button
                  type="submit"
                  className="rounded-lg px-3 py-1.5 muted transition-colors hover:bg-court-50 hover:text-court-700 dark:hover:bg-court-950"
                >
                  Sign out
                </button>
              </form>
            </>
          ) : (
            <>
              <Link href="/login" className="rounded-lg px-3 py-1.5 muted hover:text-court-700">
                Sign in
              </Link>
              <Link
                href="/signup"
                className="rounded-lg bg-court-600 px-3 py-1.5 font-medium text-white transition-colors hover:bg-court-700"
              >
                Sign up
              </Link>
            </>
          )}
        </div>
      </nav>
    </header>
  )
}
