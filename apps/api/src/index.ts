import cors from "cors";
import type { Request, Response } from "express";
import express from "express";
import helmet from "helmet";

import { env } from "./env";
import { errorHandler, requestContext } from "./http";
import { registerStripeWebhook } from "./payments";
import { registerRoutes } from "./routes";

export const app = express();

// One reverse proxy in front (Vercel), so `req.ip` is the forwarded client IP
// (used for per-IP rate-limit buckets on the returns/refunds endpoints).
app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(requestContext);
app.use(helmet());
app.use(
  cors({
    origin: env.webOrigin,
    credentials: true,
  }),
);
registerStripeWebhook(app);
app.use(express.json({ limit: "100kb" }));

const health = (_req: Request, res: Response) => {
  res.json({
    ok: true,
    data: { status: "ok", service: "rigbd-api", timestamp: new Date().toISOString() },
  });
};

app.get("/health", health);
app.get("/api/v1/health", health);

registerRoutes(app);

app.use((_req: Request, res: Response) => {
  res.status(404).json({ ok: false, error: { code: "NOT_FOUND", message: "Route not found" } });
});

// Final boundary: 5xx bodies are generic + requestId; details stay in server logs.
app.use(errorHandler);

if (require.main === module) {
  app.listen(env.port, () => {
    console.log(`rigbd-api listening on http://localhost:${env.port}`);
  });
}
