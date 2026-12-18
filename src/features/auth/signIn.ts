import { isRecord } from "~/lib/json";
import { storage } from "~/lib/storage";
import { SUPABASE_URL, supabase } from "~/lib/supabase";

/**
 * Digits in the emailed code. Supabase's OTP length is a project setting, 6 by default and at most 10,
 * so any length in that range is accepted.
 */
export const CODE_MIN = 6;
export const CODE_MAX = 10;

/** Only the digits of a typed or pasted code, at most CODE_MAX of them. */
export const codeDigits = (raw: string): string => raw.replace(/\D/g, "").slice(0, CODE_MAX);

/**
 * The first web address in pasted text, so "Sign in: https://…" still counts as the link. Brackets, quotes
 * and a closing full stop or comma around it are left out.
 */
export const findLink = (raw: string): string | null =>
  /https?:\/\/[^\s<>"'()[\]]+/i.exec(raw)?.[0].replace(/[.,;:!?]+$/, "") ?? null;

/** Whether typed or pasted text is a code: only digits, spaces and dashes, and enough digits. */
export const isWholeCode = (raw: string): boolean =>
  /^[\d\s-]+$/.test(raw.trim()) && codeDigits(raw).length >= CODE_MIN;

/** How long a sent code stays worth reopening on: Supabase's default code lifetime. */
const PENDING_TTL = 60 * 60 * 1000;
export const RESEND_SECONDS = 60;
const PENDING_KEY = "wl-signin-pending";

/**
 * The email a code was last sent to, saved so the code screen comes back when the phone closes the app
 * while the person is in Mail. Null when none was sent in the last hour.
 */
function readPending(raw: string | null, now: number) {
  try {
    const v: unknown = raw ? JSON.parse(raw) : null;
    if (!isRecord(v) || typeof v.email !== "string" || !v.email || typeof v.at !== "number") return null;
    const age = now - v.at;
    return age >= 0 && age < PENDING_TTL ? { email: v.email, age } : null;
  } catch {
    return null;
  }
}

export function readPendingSignIn(raw: string | null, now = Date.now()): string | null {
  return readPending(raw, now)?.email ?? null;
}

export const pendingSignIn = {
  remaining(email: string): number {
    const pending = readPending(storage.get(PENDING_KEY), Date.now());
    return pending?.email.toLowerCase() === email.toLowerCase()
      ? Math.max(0, RESEND_SECONDS - Math.floor(pending.age / 1000))
      : 0;
  },
  get: (): string | null => readPendingSignIn(storage.get(PENDING_KEY)),
  set: (email: string): void => storage.set(PENDING_KEY, JSON.stringify({ email, at: Date.now() })),
  clear: (): void => storage.remove(PENDING_KEY),
};

/** The hosted email template supplies the code. Keep the redirect for legacy link emails. */
export async function sendSignInEmail(email: string): Promise<string | null> {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: location.origin + import.meta.env.BASE_URL },
  });
  if (error)
    return error.status === 429
      ? "Too many requests. Wait before trying again."
      : "Check your email address and connection, then try again.";
  pendingSignIn.set(email);
  return null;
}

/** Signs in with the code from the sign-in email. Works the same in Safari and the home-screen app. */
export async function signInWithCode(email: string, code: string): Promise<string | null> {
  const { error } = await supabase.auth.verifyOtp({ email, token: codeDigits(code), type: "email" });
  if (!error) return null;
  if (error.status === 429) return "Too many attempts. Wait before trying again.";
  return error.code === "otp_expired" || /expired|invalid/i.test(error.message)
    ? "Incorrect or expired code. Try the latest email or request a new code."
    : "Couldn’t verify the code. Check your connection and try again.";
}

const OTP_TYPES = { signup: "signup", invite: "invite" } as const;

/**
 * Signs in with the link from the sign-in email, pasted in: the fallback to the code. Resolves to an
 * error message, or null.
 */
export async function signInWithPastedLink(raw: string): Promise<string | null> {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return "That doesn't look like the link from the email.";
  }
  const access = new URLSearchParams(u.hash.slice(1));
  const accessToken = access.get("access_token");
  const refreshToken = access.get("refresh_token");
  const token = u.searchParams.get("token") ?? u.searchParams.get("token_hash");
  const type = u.searchParams.get("type") ?? "magiclink";
  let message: string | null;
  // Tokens in the address only count from Supabase or this app's own address, never another site.
  const trusted = u.host === new URL(SUPABASE_URL).host || u.host === location.host;
  if (accessToken && refreshToken && trusted) {
    const { error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    message = error?.message ?? null;
  } else if (token && u.host === new URL(SUPABASE_URL).host) {
    const otpType = type in OTP_TYPES ? OTP_TYPES[type as keyof typeof OTP_TYPES] : "magiclink";
    const { error } = await supabase.auth.verifyOtp({ token_hash: token, type: otpType });
    message = error?.message ?? null;
  } else {
    return "That isn't the link from the sign-in email.";
  }
  if (!message) return null;
  return /expired|invalid/i.test(message)
    ? "That link has expired or was already used. Send a new one."
    : "Couldn’t verify the link. Check your connection and try again.";
}
