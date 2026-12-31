import { useEffect, useState } from 'react';
import type { AuthError, Session } from '@supabase/supabase-js';
import { getSupabaseClient } from './supabase';

interface AuthResult {
  ok: boolean;
  error?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

export function isValidEmail(input: string): boolean {
  return EMAIL_PATTERN.test(normalizeEmail(input));
}

function authErrorCopy(error: AuthError | Error | null | undefined, fallback: string): string {
  const code = (error as { code?: string } | null | undefined)?.code ?? '';
  const message = (error?.message ?? '').toLowerCase();
  if (
    code === 'email_address_invalid' ||
    message.includes('invalid email') ||
    message.includes('unable to validate email')
  ) {
    return 'Enter a valid email address.';
  }
  if (
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit' ||
    message.includes('rate limit') ||
    message.includes('too many')
  ) {
    return 'Too many tries. Wait a minute, then try again.';
  }
  if (
    code === 'otp_expired' ||
    code === 'otp_disabled' ||
    message.includes('expired') ||
    message.includes('invalid token') ||
    message.includes('invalid otp')
  ) {
    return 'That code is wrong or expired. Check the code, or send a new one.';
  }
  if (
    code === 'email_address_not_authorized' ||
    message.includes('email address not authorized')
  ) {
    return 'This email cannot get a code yet. The project email sender only sends to team emails.';
  }
  if (
    code === 'signup_disabled' ||
    message.includes('signups not allowed') ||
    message.includes('signup is disabled')
  ) {
    return 'New accounts are turned off right now. Try another sign-in method later.';
  }
  if (
    message.includes('failed to fetch') ||
    message.includes('network') ||
    message.includes('fetch failed') ||
    message.includes('load failed')
  ) {
    return 'Could not reach the server. Check your connection and try again.';
  }
  return fallback;
}

/** Sends a one-time email code. Creates the account if this email is new. */
export async function sendEmailCode(input: string): Promise<AuthResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Sign-in is not connected yet.' };
  const email = normalizeEmail(input);
  if (!isValidEmail(email)) return { ok: false, error: 'Enter a valid email address.' };
  try {
    const { error } = await client.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true },
    });
    if (error) return { ok: false, error: authErrorCopy(error, 'Could not send the code. Try again.') };
    return { ok: true };
  } catch (error) {
    return { ok: false, error: authErrorCopy(error as Error, 'Could not send the code. Try again.') };
  }
}

/** Checks the one-time email code and saves the session. */
export async function verifyEmailCode(input: string, token: string): Promise<AuthResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Sign-in is not connected yet.' };
  const email = normalizeEmail(input);
  if (!isValidEmail(email)) return { ok: false, error: 'Enter a valid email address.' };
  const cleanToken = token.replace(/\D/g, '');
  if (cleanToken.length !== 6) return { ok: false, error: 'Enter the 6-digit code.' };
  try {
    const { error } = await client.auth.verifyOtp({ email, token: cleanToken, type: 'email' });
    if (error) return { ok: false, error: authErrorCopy(error, 'Could not check the code. Try again.') };
    return { ok: true };
  } catch (error) {
    return { ok: false, error: authErrorCopy(error as Error, 'Could not check the code. Try again.') };
  }
}

/** Sends a code to add an email to the current guest account. Supabase keeps the same user id and games. */
export async function addEmailToGuest(input: string): Promise<AuthResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Sign-in is not connected yet.' };
  const email = normalizeEmail(input);
  if (!isValidEmail(email)) return { ok: false, error: 'Enter a valid email address.' };
  try {
    const { error } = await client.auth.updateUser({ email });
    if (error) return { ok: false, error: authErrorCopy(error, 'Could not send the code. Try again.') };
    return { ok: true };
  } catch (error) {
    return { ok: false, error: authErrorCopy(error as Error, 'Could not send the code. Try again.') };
  }
}

/** Checks the 6-digit code that confirms the guest's new email. The same account becomes permanent. */
export async function verifyGuestEmailCode(input: string, token: string): Promise<AuthResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Sign-in is not connected yet.' };
  const email = normalizeEmail(input);
  if (!isValidEmail(email)) return { ok: false, error: 'Enter a valid email address.' };
  const cleanToken = token.replace(/\D/g, '');
  if (cleanToken.length !== 6) return { ok: false, error: 'Enter the 6-digit code.' };
  try {
    const { error } = await client.auth.verifyOtp({ email, token: cleanToken, type: 'email_change' });
    if (error) return { ok: false, error: authErrorCopy(error, 'Could not check the code. Try again.') };
    return { ok: true };
  } catch (error) {
    return { ok: false, error: authErrorCopy(error as Error, 'Could not check the code. Try again.') };
  }
}

export async function getCurrentSession(): Promise<Session | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data } = await client.auth.getSession();
    return data.session;
  } catch {
    return null;
  }
}

export async function signOut(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client.auth.signOut({ scope: 'local' });
  } catch {
    // Local session may already be gone.
  }
}

interface AuthSessionState {
  session: Session | null;
  loading: boolean;
  configured: boolean;
}

/** Reads the saved session and follows sign-in and sign-out changes. */
export function useAuthSession(): AuthSessionState {
  const client = getSupabaseClient();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(client));

  useEffect(() => {
    if (!client) return;
    let active = true;
    client.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setSession(data.session);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    const { data } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setLoading(false);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [client]);

  return { session, loading, configured: Boolean(client) };
}
