import type { NextFunction, Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { requestIdOf } from "./http";
import { errorHandler } from "./index";

function mockRes(requestId = "req-1") {
  const res = {
    locals: { requestId } as Record<string, unknown>,
    statusCode: 0,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res as unknown as Response & { statusCode: number; body: { ok: boolean; error: Record<string, unknown> } };
}

const req = { method: "GET", path: "/api/v1/example" } as Request;
const next = (() => undefined) as NextFunction;

describe("API error boundary", () => {
  it("hides internal error details and echoes the request id on 500", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const res = mockRes("req-500");
    errorHandler(new Error("connection refused: postgres://user:secret@db"), req, res, next);
    expect(res.statusCode).toBe(500);
    expect(res.body.error.code).toBe("INTERNAL_ERROR");
    expect(res.body.error.message).toBe("Something went wrong. Please try again.");
    expect(res.body.error.requestId).toBe("req-500");
    expect(JSON.stringify(res.body)).not.toContain("secret");
    expect(spy).toHaveBeenCalledWith("[req-500] GET /api/v1/example failed:", expect.any(Error));
    spy.mockRestore();
  });

  it("keeps intentional 4xx API errors with their code and request id", () => {
    const err = Object.assign(new Error("Insufficient permissions"), { statusCode: 403, code: "FORBIDDEN" });
    const res = mockRes("req-403");
    errorHandler(err, req, res, next);
    expect(res.statusCode).toBe(403);
    expect(res.body.error).toEqual({ code: "FORBIDDEN", message: "Insufficient permissions", requestId: "req-403" });
  });

  it("maps Zod validation failures to 400 VALIDATION_ERROR", () => {
    const parsed = z.object({ rating: z.number() }).safeParse({ rating: "five" });
    const res = mockRes();
    errorHandler(parsed.error!, req, res, next);
    expect(res.statusCode).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("falls back to 'unknown' when no request id was set", () => {
    const res = mockRes();
    delete res.locals.requestId;
    expect(requestIdOf(res)).toBe("unknown");
  });
});
