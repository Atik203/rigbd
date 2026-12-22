import { randomBytes } from "node:crypto";

import jwt from "jsonwebtoken";

import { getJwtSecret } from "./env";

/**
 * Google OAuth 2.0 (Authorization Code flow) helpers.
 *
 * The browser talks to the web origin's `/api/v1/auth/google/*` routes (proxied
 * to this API), so the httpOnly auth cookie is set on the web origin — the same
 * place the web app and its API calls live.
 */

export const GOOGLE_STATE_COOKIE = "rigbd_oauth_state";
export const OAUTH_STATE_TTL_SECONDS = 600;
export const GOOGLE_SCOPES = "openid email profile";

const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_ENDPOINT = "https://openidconnect.googleapis.com/v1/userinfo";

export function googleWebOrigin(): string {
  return (process.env.WEB_ORIGIN ?? "http://localhost:3000").replace(/\/+$/, "");
}

export function googleRedirectUri(): string {
  return `${googleWebOrigin()}/api/v1/auth/google/callback`;
}

export function googleOAuthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

/** Only allow same-origin relative paths as post-login redirect targets. */
export function sanitizeNextPath(value: unknown, fallback = "/catalog"): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 512) return fallback;
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) return fallback;
  if (/[\r\n\t]/.test(trimmed)) return fallback;
  return trimmed;
}

export function createOAuthNonce(): string {
  return randomBytes(24).toString("hex");
}

export interface OAuthStatePayload {
  nonce: string;
  next: string;
}

export function signOAuthState(payload: OAuthStatePayload): string {
  return jwt.sign({ nonce: payload.nonce, next: sanitizeNextPath(payload.next) }, getJwtSecret(), {
    expiresIn: OAUTH_STATE_TTL_SECONDS,
  });
}

export function verifyOAuthState(token: unknown): OAuthStatePayload | null {
  if (typeof token !== "string" || !token) return null;
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as { nonce?: unknown; next?: unknown };
    if (typeof decoded.nonce !== "string" || !decoded.nonce) return null;
    return { nonce: decoded.nonce, next: sanitizeNextPath(decoded.next) };
  } catch {
    return null;
  }
}

export function buildGoogleAuthUrl(params: {
  state: string;
  redirectUri: string;
  clientId: string;
  loginHint?: string;
}): string {
  const url = new URL(GOOGLE_AUTH_ENDPOINT);
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", GOOGLE_SCOPES);
  url.searchParams.set("state", params.state);
  url.searchParams.set("prompt", "select_account");
  url.searchParams.set("access_type", "online");
  url.searchParams.set("include_granted_scopes", "true");
  if (params.loginHint) url.searchParams.set("login_hint", params.loginHint);
  return url.toString();
}

export interface GoogleProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
}

export async function exchangeGoogleCode(params: {
  code: string;
  redirectUri: string;
  clientId: string;
  clientSecret: string;
}): Promise<{ accessToken: string }> {
  const res = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: params.code,
      client_id: params.clientId,
      client_secret: params.clientSecret,
      redirect_uri: params.redirectUri,
      grant_type: "authorization_code",
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Google token exchange failed (${res.status}): ${detail.slice(0, 200)}`);
  }
  const body = (await res.json()) as { access_token?: unknown };
  if (typeof body.access_token !== "string" || !body.access_token) {
    throw new Error("Google token exchange returned no access token");
  }
  return { accessToken: body.access_token };
}

export async function fetchGoogleProfile(accessToken: string): Promise<GoogleProfile> {
  const res = await fetch(GOOGLE_USERINFO_ENDPOINT, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Google userinfo failed (${res.status})`);
  const body = (await res.json()) as { sub?: unknown; email?: unknown; email_verified?: unknown; name?: unknown; picture?: unknown };
  if (typeof body.sub !== "string" || !body.sub) throw new Error("Google userinfo missing sub");
  if (typeof body.email !== "string" || !body.email) throw new Error("Google userinfo missing email");
  return {
    sub: body.sub,
    email: body.email.trim().toLowerCase(),
    emailVerified: body.email_verified === true || body.email_verified === "true",
    name: typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 120) : null,
    picture: typeof body.picture === "string" && /^https?:\/\//.test(body.picture) ? body.picture.slice(0, 1000) : null,
  };
}
