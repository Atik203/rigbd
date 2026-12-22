import { afterEach, describe, expect, it } from "vitest";

import {
  buildGoogleAuthUrl,
  googleRedirectUri,
  googleWebOrigin,
  sanitizeNextPath,
  signOAuthState,
  verifyOAuthState,
} from "./google-oauth";

describe("Google OAuth helpers", () => {
  const originalOrigin = process.env.WEB_ORIGIN;

  afterEach(() => {
    if (originalOrigin === undefined) delete process.env.WEB_ORIGIN;
    else process.env.WEB_ORIGIN = originalOrigin;
  });

  it("sanitizes post-login redirect targets to same-origin relative paths", () => {
    expect(sanitizeNextPath("/pc-builder?parts=a,b")).toBe("/pc-builder?parts=a,b");
    expect(sanitizeNextPath("/account/builds")).toBe("/account/builds");
    expect(sanitizeNextPath("https://evil.example/steal")).toBe("/catalog");
    expect(sanitizeNextPath("//evil.example/steal")).toBe("/catalog");
    expect(sanitizeNextPath("/\\evil.example")).toBe("/catalog");
    expect(sanitizeNextPath("javascript:alert(1)")).toBe("/catalog");
    expect(sanitizeNextPath("/ok\r\nSet-Cookie: x=1")).toBe("/catalog");
    expect(sanitizeNextPath("")).toBe("/catalog");
    expect(sanitizeNextPath(`/${"a".repeat(600)}`)).toBe("/catalog");
    expect(sanitizeNextPath(undefined, "/")).toBe("/");
  });

  it("derives the callback URL from WEB_ORIGIN without trailing slashes", () => {
    process.env.WEB_ORIGIN = "https://rigbd-web.vercel.app/";
    expect(googleWebOrigin()).toBe("https://rigbd-web.vercel.app");
    expect(googleRedirectUri()).toBe("https://rigbd-web.vercel.app/api/v1/auth/google/callback");
    process.env.WEB_ORIGIN = "http://localhost:3000";
    expect(googleRedirectUri()).toBe("http://localhost:3000/api/v1/auth/google/callback");
  });

  it("builds a Google authorization URL with the required OAuth parameters", () => {
    const url = new URL(
      buildGoogleAuthUrl({
        state: "signed-state",
        redirectUri: "https://rigbd-web.vercel.app/api/v1/auth/google/callback",
        clientId: "client-123.apps.googleusercontent.com",
      }),
    );
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(url.searchParams.get("client_id")).toBe("client-123.apps.googleusercontent.com");
    expect(url.searchParams.get("redirect_uri")).toBe("https://rigbd-web.vercel.app/api/v1/auth/google/callback");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("scope")).toBe("openid email profile");
    expect(url.searchParams.get("state")).toBe("signed-state");
    expect(url.searchParams.get("prompt")).toBe("select_account");
  });

  it("signs and verifies OAuth state (nonce + next) and rejects tampering", () => {
    const token = signOAuthState({ nonce: "nonce-1", next: "/pc-builder?parts=a,b" });
    expect(verifyOAuthState(token)).toEqual({ nonce: "nonce-1", next: "/pc-builder?parts=a,b" });
    // open redirects are neutralised even inside a validly signed state
    const badNext = signOAuthState({ nonce: "nonce-2", next: "//evil.example" });
    expect(verifyOAuthState(badNext)).toEqual({ nonce: "nonce-2", next: "/catalog" });
    expect(verifyOAuthState(`${token}tampered`)).toBeNull();
    expect(verifyOAuthState("")).toBeNull();
    expect(verifyOAuthState(undefined)).toBeNull();
  });
});
