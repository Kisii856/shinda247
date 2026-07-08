import rateLimit from 'express-rate-limit';
import RedisStore from 'rate-limit-redis';
import { createClient, type RedisClientType } from 'redis';

// Initialize Redis client for distributed rate limiting
// Falls back to in-memory storage if Redis is unavailable
let redisClient: RedisClientType | null = null;
let redisConnected = false;

const REDIS_URL = process.env.REDIS_URL;

if (REDIS_URL) {
  redisClient = createClient({ url: REDIS_URL });
  
  redisClient.on('error', (err) => {
    console.warn('Redis rate limit store error:', err.message);
    console.warn('Falling back to in-memory rate limiting');
    redisConnected = false;
  });
  
  redisClient.on('connect', () => {
    console.log('Connected to Redis for distributed rate limiting');
    redisConnected = true;
  });
  
  redisClient.connect().catch((err) => {
    console.warn('Failed to connect to Redis:', err.message);
    console.warn('Rate limiting will use in-memory storage (single server only)');
  });
}

// Helper to create rate limiter with optional Redis backing
function createLimiter(options: Parameters<typeof rateLimit>[0]) {
  if (redisConnected && redisClient) {
    return rateLimit({
      ...options,
      store: new RedisStore({
        client: redisClient,
        prefix: `rate-limit:${options.windowMs}:${options.max}:`,
      }),
    });
  }
  
  // Fallback to in-memory storage
  return rateLimit(options);
}

// Global rate limiter: 120 requests per minute per IP
export const globalLimiter = createLimiter({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down.' },
  skip: (req) => {
    // Skip rate limiting for health check endpoint
    return req.path === '/api/healthz';
  },
});

// Auth rate limiter: 10 failed attempts per 15 minutes per IP
export const authLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many auth attempts. Try again in 15 minutes.' },
  skipSuccessfulRequests: true,
});

// Registration rate limiter: 5 accounts per day per IP
export const registrationLimiter = createLimiter({
  windowMs: 24 * 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many accounts created from this IP. Try again tomorrow.' },
});

// Game action rate limiter: 30 actions per minute per IP
export const gameActionLimiter = createLimiter({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Slow down.' },
});

// Demo topup rate limiter: 6 topups per hour per IP
export const demoTopupLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: 6,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demo topup rate limit exceeded. Try again later.' },
});

// Cleanup on process exit
process.on('SIGTERM', async () => {
  if (redisClient && redisConnected) {
    try {
      await redisClient.quit();
      console.log('Redis rate limit client closed');
    } catch (err) {
      console.error('Error closing Redis client:', err);
    }
  }
});
