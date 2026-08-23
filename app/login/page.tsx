'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { signIn, type AuthState } from '@/app/auth/actions'
import SubmitButton from '@/components/SubmitButton'
import Field from '@/components/Field'

export default function LoginPage() {
  const [state, action] = useActionState<AuthState, FormData>(signIn, {})

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
      <p className="mt-1 text-sm muted">Welcome back — let&apos;s get you on court.</p>

      <form action={action} className="mt-6 space-y-4">
        <Field label="Email" name="email" type="email" required autoComplete="email" />
        <Field
          label="Password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
        />

        {state.error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
            {state.error}
          </p>
        )}

        <SubmitButton className="w-full">Sign in</SubmitButton>
      </form>

      <p className="mt-4 text-sm muted">
        No account?{' '}
        <Link href="/signup" className="font-medium text-court-600 hover:underline">
          Sign up
        </Link>
      </p>
    </div>
  )
}
