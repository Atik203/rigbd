import { cn } from "@/lib/utils";

/** Friendly messages for `?error=` codes redirects from the Google OAuth callback. */
const GOOGLE_OAUTH_ERRORS: Record<string, string> = {
  google_denied: "Google sign-in was cancelled.",
  google_state: "Google sign-in session expired or was invalid. Please try again.",
  google_exchange: "We couldn't verify the response from Google. Please try again.",
  google_failed: "Google sign-in failed. Please try again.",
  google_unverified: "Your Google email address isn't verified, so we couldn't sign you in.",
  google_disabled: "This account has been deactivated. Contact RigBd support.",
  google_conflict: "This email is already linked to a different Google account. Sign in with email and password instead.",
  google_unavailable: "Google sign-in isn't configured right now. Use email and password instead.",
};

export function googleOAuthErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  return GOOGLE_OAUTH_ERRORS[code] ?? (code.startsWith("google_") ? GOOGLE_OAUTH_ERRORS.google_failed : null);
}

/** Same-origin relative target only — mirrors the API's sanitizeNextPath. */
export function safeNextPath(value: string | null | undefined, fallback = "/catalog"): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 512) return fallback;
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) return fallback;
  if (/[\r\n\t]/.test(trimmed)) return fallback;
  return trimmed;
}

interface GoogleAuthButtonProps {
  next: string;
  label?: string;
  className?: string;
}

/**
 * Starts the server-side Google Authorization Code flow. A full-page navigation
 * is required because the API issues a 302 to Google and sets the state cookie.
 */
export function GoogleAuthButton({ next, label = "Continue with Google", className }: GoogleAuthButtonProps) {
  return (
    <a
      href={`/api/v1/auth/google/start?next=${encodeURIComponent(safeNextPath(next))}`}
      className={cn(
        "inline-flex h-12 w-full touch-manipulation items-center justify-center gap-2.5 rounded-[var(--radius-control)] border border-border-strong bg-surface-1 px-5 text-[0.95rem] font-semibold text-foreground transition-colors hover:border-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className,
      )}
    >
      <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden="true" focusable="false">
        <path
          fill="#4285F4"
          d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.86c2.26-2.09 3.56-5.17 3.56-8.87z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24z"
        />
        <path fill="#FBBC05" d="M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.79.14-1.57.38-2.29V6.62H1.29A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.98-3.09z" />
        <path
          fill="#EA4335"
          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"
        />
      </svg>
      {label}
    </a>
  );
}
