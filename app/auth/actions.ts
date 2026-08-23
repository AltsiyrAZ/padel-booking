'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export type AuthState = { error?: string; notice?: string }

export async function signIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const supabase = await createClient()

  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get('email') ?? '').trim(),
    password: String(formData.get('password') ?? ''),
  })

  if (error) return { error: error.message }

  revalidatePath('/', 'layout')
  redirect('/')
}

export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const supabase = await createClient()

  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  const fullName = String(formData.get('full_name') ?? '').trim()
  const phone = String(formData.get('phone') ?? '').trim()

  if (!fullName) return { error: 'Please enter your name.' }
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
    return {
      error: 'Enter your WhatsApp number in international format, e.g. +447700900123.',
    }
  }
  if (password.length < 8) return { error: 'Password must be at least 8 characters.' }

  // full_name and phone land in raw_user_meta_data, which the
  // handle_new_user() trigger copies into the profiles row.
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName, phone } },
  })

  if (error) return { error: error.message }

  if (!data.session) {
    return { notice: 'Check your email to confirm your account, then sign in.' }
  }

  revalidatePath('/', 'layout')
  redirect('/')
}

export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  revalidatePath('/', 'layout')
  redirect('/')
}
