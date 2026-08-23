'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { signUp, type AuthState } from '@/app/auth/actions'
import SubmitButton from '@/components/SubmitButton'
import Field from '@/components/Field'

export default function SignupPage() {
  const [state, action] = useActionState<AuthState, FormData>(signUp, {})

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="text-2xl font-semibold tracking-tight">Create your account</h1>
      <p className="mt-1 text-sm muted">
        We send booking confirmations to your WhatsApp number.
      </p>

      <form action={action} className="mt-6 space-y-4">
        <Field label="Full name" name="full_name" required autoComplete="name" />
        <Field
          label="WhatsApp number"
          name="phone"
          type="tel"
          required
          placeholder="+447700900123"
          hint="International format, starting with +"
          autoComplete="tel"
        />
        <Field label="Email" name="email" type="email" required autoComplete="email" />
        <Field
          label="Password"
          name="password"
          type="password"
          required
          minLength={8}
          hint="At least 8 characters"
          autoComplete="new-password"
        />

        {state.error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
            {state.error}
          </p>
        )}
        {state.notice && (
          <p className="rounded-lg bg-court-50 px-3 py-2 text-sm text-court-800 dark:bg-court-950 dark:text-court-200">
            {state.notice}
          </p>
        )}

        <SubmitButton className="w-full">Create account</SubmitButton>
      </form>

      <p className="mt-4 text-sm muted">
        Already have an account?{' '}
        <Link href="/login" className="font-medium text-court-600 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  )
}
