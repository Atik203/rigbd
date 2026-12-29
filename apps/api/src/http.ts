import { randomUUID } from "node:crypto";

import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";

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

/**
 * Final Express error boundary. Keeps intentional 4xx `apiError` messages and
 * Zod validation errors, but never leaks internal error text to clients: all
 * other errors are logged server-side with the request id and returned as a
 * generic 500 with that id.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: Error, _req: Request, res: Response, _next: NextFunction): void {
  const requestId = requestIdOf(res);
  if (err instanceof ZodError) {
    res.status(400).json({
      ok: false,
      error: { code: "VALIDATION_ERROR", message: err.issues[0]?.message ?? "Validation failed" },
    });
    return;
  }
  const statusCode = (err as { statusCode?: number }).statusCode;
  if (typeof statusCode === "number" && statusCode >= 400 && statusCode < 500) {
    res.status(statusCode).json({
      ok: false,
      error: {
        code: (err as { code?: string }).code ?? "REQUEST_ERROR",
        message: err.message,
        requestId,
      },
    });
    return;
  }
  // Only the server-generated request id + error object: never interpolate
  // request method/path (user-controlled) into log format strings.
  console.error(`[${requestId}] request failed:`, err);
  res.status(500).json({
    ok: false,
    error: {
      code: "INTERNAL_ERROR",
      message: "Something went wrong. Please try again.",
      requestId,
    },
  });
}
