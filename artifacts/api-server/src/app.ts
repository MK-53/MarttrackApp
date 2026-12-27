import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import { createHash } from "node:crypto";
import router from "./routes";
import storeRouter from "./routes/store";
import { logger } from "./lib/logger";

const app: Express = express();

// When hosted behind one proxy (Railway/Render/Fly.io), set TRUST_PROXY=1 so req.ip is the real client.
if (process.env["TRUST_PROXY"]) {
  app.set("trust proxy", Number(process.env["TRUST_PROXY"]) || process.env["TRUST_PROXY"]);
}

const byIp = (req: express.Request) => ipKeyGenerator(req.ip ?? "");

// Store traffic (polling and sales): counted per logged-in member token, not per IP.
// A shop with 50 sellers sharing one public IP needs this to avoid 429s.
const storeLimiter = rateLimit({
  windowMs: 60_000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: express.Request) => {
    const auth = req.header("authorization");
    return auth ? "t:" + createHash("sha256").update(auth).digest("hex") : "ip:" + byIp(req);
  },
});

// Everything else (join, create, AI briefing): strict, per IP.
const generalLimiter = rateLimit({
  windowMs: 60_000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: byIp,
  skip: (req: express.Request) =>
    req.originalUrl.startsWith("/store/state") ||
    req.originalUrl.startsWith("/store/actions") ||
    req.originalUrl.startsWith("/healthz"),
});

app.use("/store/state", storeLimiter);
app.use("/store/actions", storeLimiter);
app.use(generalLimiter);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
const allowedOrigins = process.env["ALLOWED_ORIGINS"]?.split(",").map(s => s.trim()).filter(Boolean);
app.use(cors(allowedOrigins?.length ? { origin: allowedOrigins } : undefined));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(storeRouter);
app.use("/api", router);

export default app;
