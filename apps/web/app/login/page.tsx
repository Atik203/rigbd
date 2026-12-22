"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertTriangle, LoaderCircle } from "lucide-react";

import { GoogleAuthButton, googleOAuthErrorMessage, safeNextPath } from "@/components/auth/google-auth-button";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [oauthError, setOauthError] = useState<string | null>(null);
  const [nextPath, setNextPath] = useState("/catalog");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const next = safeNextPath(params.get("next"));
    const message = googleOAuthErrorMessage(params.get("error"));
    // Hydration-safe: URL parameters are only read on the client.
    Promise.resolve().then(() => {
      setNextPath(next);
      setOauthError(message);
    });
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiClient("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      const target = safeNextPath(new URLSearchParams(window.location.search).get("next"));
      router.push(target);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  const registerHref = nextPath !== "/catalog" ? `/register?next=${encodeURIComponent(nextPath)}` : "/register";

  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-md flex-col justify-center px-4 py-12 sm:py-16">
      <div className="rounded-[var(--radius-card)] border border-border-strong bg-card p-5 sm:p-7">
        <p className="tag text-primary">Account</p>
        <h1 className="mt-1 font-display text-4xl tracking-tight">Welcome back</h1>
        <p className="mt-1 text-sm text-muted-foreground">Sign in to check out, track orders and save PC builds.</p>

        {oauthError ? (
          <p
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-[var(--radius)] border border-destructive/50 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {oauthError}
          </p>
        ) : null}

        <GoogleAuthButton next={nextPath} className="mt-5" />
        <p className="mt-1.5 text-center text-[11px] leading-relaxed text-muted-foreground">
          New to RigBd? Continue with Google and a customer account is created automatically.
        </p>

        <div className="my-5 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          <span className="h-px flex-1 bg-border" aria-hidden="true" />
          or sign in with email
          <span className="h-px flex-1 bg-border" aria-hidden="true" />
        </div>

        <form onSubmit={submit} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Email
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field"
              placeholder="you@example.com"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Password
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="field"
            />
          </label>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <Button type="submit" disabled={busy} size="lg" className="mt-1 w-full">
            {busy ? (
              <>
                <LoaderCircle className="animate-spin" aria-hidden="true" /> Signing in…
              </>
            ) : (
              "Sign in"
            )}
          </Button>
        </form>

        <p className="mt-4 text-center text-sm text-muted-foreground">
          New to RigBd?{" "}
          <Link href={registerHref} className="font-semibold text-primary-ink underline underline-offset-4">
            Create an account
          </Link>
        </p>
      </div>
      <p className="mt-3 text-center text-[11px] text-muted-foreground">
        We only receive your name, email address and profile picture from Google — never your Google password.
      </p>
    </main>
  );
}
