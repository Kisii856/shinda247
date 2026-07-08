import express, { type Express, type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import pinoHttp from 'pino-http';
import path from 'path';
import { fileURLToPath } from 'url';
import router from './routes';
import { logger } from './lib/logger';
import { globalLimiter } from './middleware/rate-limit';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app: Express = express();

// Replit (and most PaaS hosts) sit behind a reverse proxy — trust one hop
// so express-rate-limit can read the real client IP from X-Forwarded-For.
app.set('trust proxy', 1);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) { return { id: req.id, method: req.method, url: req.url?.split('?')[0] }; },
      res(res)  { return { statusCode: res.statusCode }; },
    },
  }),
);

// ── CORS: dev = open, prod = restrict to ALLOWED_ORIGIN env var ───────────────
const allowedOrigin = process.env.ALLOWED_ORIGIN;
app.use(
  cors({
    origin:
      process.env.NODE_ENV === 'production' && allowedOrigin
        ? allowedOrigin.split(',').map(s => s.trim())
        : true,
    credentials: true,
  }),
);

app.use(express.json({ limit: '16kb' }));
app.use(express.urlencoded({ extended: true, limit: '16kb' }));
app.use(globalLimiter);

app.use('/api', router);

if (process.env.NODE_ENV === 'production') {
  const frontendPath = path.resolve(__dirname, 'public');
  app.use(express.static(frontendPath));
  app.get('*', (_req, res) => res.sendFile(path.join(frontendPath, 'index.html')));
}

// ── Global error handler — never leak internals in production ─────────────────
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  logger.error({ err }, 'Unhandled route error');
  const message = process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message;
  res.status(500).json({ error: message });
});

export default app;
