import cors from "cors";
import dotenv from "dotenv";
import express, { type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";

dotenv.config();

export const app = express();

app.use(helmet());
app.use(
  cors({
    origin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
    credentials: true,
  }),
);
app.use(express.json());

const health = (_req: Request, res: Response) => {
  res.json({
    ok: true,
    data: { status: "ok", service: "rigbd-api", timestamp: new Date().toISOString() },
  });
};

app.get("/health", health);
app.get("/api/v1/health", health);

app.use((_req: Request, res: Response) => {
  res.status(404).json({ ok: false, error: { code: "NOT_FOUND", message: "Route not found" } });
});

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  res.status(500).json({ ok: false, error: { code: "INTERNAL_ERROR", message: err.message } });
});

const port = Number(process.env.PORT ?? 4000);
if (require.main === module) {
  app.listen(port, () => {
    console.log(`rigbd-api listening on http://localhost:${port}`);
  });
}
