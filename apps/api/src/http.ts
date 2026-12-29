import { randomUUID } from "node:crypto";

import type { NextFunction, Request, Response } from "express";

/**
 * Per-request correlation id: echoed on every response as `x-request-id`,
 * exposed on `res.locals.requestId` and included in 5xx error payloads.
 * Generated server-side so clients cannot spoof or inject log values.
 */
export function requestContext(_req: Request, res: Response, next: NextFunction): void {
  const id = randomUUID();
  res.locals.requestId = id;
  res.setHeader("x-request-id", id);
  next();
}

export function requestIdOf(res: Response): string {
  return typeof res.locals.requestId === "string" ? res.locals.requestId : "unknown";
}
