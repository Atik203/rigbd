import bcrypt from "bcryptjs";
import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

import { getDb } from "./db";
import { getJwtSecret } from "./env";

/**
 * RigBd is a single-vendor store: `customer` shops, internal team roles run ops.
 * `staff` handles fulfilment/support, `manager` runs catalog & merchandising,
 * `admin` manages team accounts and everything else.
 */
export type Role = "customer" | "staff" | "manager" | "admin";

export const TEAM_ROLES: Role[] = ["staff", "manager", "admin"];

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

export const AUTH_COOKIE = "rigbd_token";
const TOKEN_TTL = "7d";

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signToken(user: AuthUser): string {
  return jwt.sign({ sub: user.id, email: user.email, role: user.role }, getJwtSecret(), {
    expiresIn: TOKEN_TTL,
  });
}

export function setAuthCookie(res: Response, token: string): void {
  res.cookie(AUTH_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE, { path: "/" });
}

function tokenFromRequest(req: Request): string | null {
  const auth = req.headers.authorization;
  if (auth?.startsWith("Bearer ")) return auth.slice(7);
  const raw = req.headers.cookie;
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === AUTH_COOKIE) return decodeURIComponent(v.join("="));
  }
  return null;
}

/**
 * Verify the JWT and reload the user from the database on every request.
 * Role and active-state changes (staff deactivated, promoted, demoted) take
 * effect immediately instead of waiting for the 7-day token to expire.
 */
export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const token = tokenFromRequest(req);
  if (!token) {
    res.status(401).json({ ok: false, error: { code: "UNAUTHORIZED", message: "Login required" } });
    return;
  }
  let sub: string;
  try {
    const payload = jwt.verify(token, getJwtSecret()) as { sub?: string };
    if (!payload.sub) throw new Error("missing subject");
    sub = payload.sub;
  } catch {
    res.status(401).json({ ok: false, error: { code: "UNAUTHORIZED", message: "Invalid or expired token" } });
    return;
  }
  try {
    const sql = getDb();
    const [row] = await sql`select id, name, email, role, is_active from users where id = ${sub}`;
    if (!row || row.is_active !== true) {
      res.status(401).json({ ok: false, error: { code: "UNAUTHORIZED", message: "Account is inactive or no longer exists" } });
      return;
    }
    req.user = {
      id: String(row.id),
      name: String(row.name ?? ""),
      email: String(row.email ?? ""),
      role: String(row.role) as Role,
    };
    next();
  } catch {
    res.status(503).json({ ok: false, error: { code: "AUTH_UNAVAILABLE", message: "Could not verify your session. Try again." } });
  }
}

export function requireRole(...roles: Role[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    void requireAuth(req, res, () => {
      if (!req.user || !roles.includes(req.user.role)) {
        res.status(403).json({ ok: false, error: { code: "FORBIDDEN", message: "Insufficient permissions" } });
        return;
      }
      next();
    });
  };
}
