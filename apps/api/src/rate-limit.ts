import type { Request } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";

import type { AuthRequest } from "./auth";

/**
 * Authenticated bucket per user; falls back to an IPv6-safe IP bucket for any
 * route where the limiter runs before `requireAuth`.
 */
function userOrIpKey(req: Request): string {
  const user = (req as AuthRequest).user;
  return user ? `user:${user.id}` : ipKeyGenerator(req.ip ?? "127.0.0.1");
}

function limited(message: string) {
  return {
    ok: false,
    error: { code: "RATE_LIMITED", message },
  } as const;
}

/** Customer return requests: 20 per 10 minutes per signed-in account. */
export const returnRequestLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: userOrIpKey,
  message: limited("Too many return requests. Please wait a few minutes and try again."),
});

/** Team order/returns/refund/notes endpoints: 120 requests per minute per account. */
export const teamOrderActionLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: userOrIpKey,
  message: limited("Too many requests. Please slow down and try again shortly."),
});
