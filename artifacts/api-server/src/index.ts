import http from 'http';
import { createHash } from 'crypto';
import { eq, desc } from 'drizzle-orm';
import app from './app';
import { logger } from './lib/logger';
import { createWsServer, broadcast } from './lib/wsServer';
import { initBots, startBotRound } from './lib/bots';
import { pool } from '@workspace/db';
import {
  db,
  initGameEngine,
  setBroadcast,
  setOnChainAdvance,
  setAlertFn,
  generateHashChain,
  generateHashChainFromSeed,
  serverSeeds,
  cleanupExpiredSessions,
  cleanupExpiredOtps,
  checkDatabaseHealth,
} from '@workspace/db';

const rawPort = process.env['PORT'];
if (!rawPort) throw new Error('PORT environment variable is required but was not provided.');
const port = Number(rawPort);
if (Number.isNaN(port) || port <= 0) throw new Error(`Invalid PORT value: "${rawPort}"`);

const server = http.createServer(app);
createWsServer(server);

// ── Wire game engine → WebSocket broadcasts ───────────────────────────────────
setBroadcast((event, data) => {
  broadcast(event, data);
  if (event === 'betting_open') startBotRound();
});

// ── Wire suspicious activity alerts to pino logger ────────────────────────────
setAlertFn((level, data, msg) => {
  logger[level](data, msg);
});

// ── Load or create a persistent hash chain from DB ───────────────────────────
async function loadOrCreateChain(): Promise<{
  chain: string[];
  startIndex: number;
  seedId: number;
}> {
  const [activeSeed] = await db
    .select()
    .from(serverSeeds)
    .where(eq(serverSeeds.isActive, true))
    .orderBy(desc(serverSeeds.id))
    .limit(1);

  if (activeSeed && activeSeed.chainIndex < activeSeed.chainLength) {
    const chain = generateHashChainFromSeed(activeSeed.seed, activeSeed.chainLength);
    logger.info(
      { seedId: activeSeed.id, chainIndex: activeSeed.chainIndex, committedHash: activeSeed.committedHash },
      'Resumed existing hash chain from DB — provably fair chain intact'
    );
    return { chain, startIndex: activeSeed.chainIndex, seedId: activeSeed.id };
  }

  // Mark old chain as exhausted
  if (activeSeed) {
    await db.update(serverSeeds)
      .set({ isActive: false, exhaustedAt: new Date() })
      .where(eq(serverSeeds.id, activeSeed.id));
  }

  // Generate new chain and persist seed
  const { chain, seed } = generateHashChain(1000);
  const committedHash = createHash('sha256').update(seed, 'utf8').digest('hex');

  const [newSeed] = await db
    .insert(serverSeeds)
    .values({ seed, committedHash, chainIndex: 0, chainLength: 1000, isActive: true })
    .returning({ id: serverSeeds.id });

  logger.info(
    { seedId: newSeed.id, committedHash },
    'New provably fair hash chain generated and committed to DB'
  );
  return { chain, startIndex: 0, seedId: newSeed.id };
}

// ── Session / OTP cleanup ─────────────────────────────────────────────────────
const runCleanup = async () => {
  try {
    const sessionCount = await cleanupExpiredSessions();
    const otpCount = await cleanupExpiredOtps();
    if (sessionCount > 0 || otpCount > 0) {
      logger.info({ sessionCount, otpCount }, 'Cleanup: expired sessions/OTPs deleted');
    }
  } catch (err) {
    logger.error({ err }, 'Session cleanup failed');
  }
};

// ── Graceful shutdown handler ─────────────────────────────────────────────────
const gracefulShutdown = async (signal: string) => {
  logger.info({ signal }, 'Graceful shutdown initiated');
  
  server.close(async () => {
    logger.info('HTTP server closed');
    
    try {
      await pool.end();
      logger.info('Database pool closed');
      process.exit(0);
    } catch (err) {
      logger.error({ err }, 'Error closing database pool');
      process.exit(1);
    }
  });
  
  // Force shutdown after 30 seconds
  setTimeout(() => {
    logger.error('Forced shutdown after 30 seconds');
    process.exit(1);
  }, 30000);
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

server.listen(port, async () => {
  logger.info({ port }, 'Server listening');

  try {
    // Check database health before starting
    const isHealthy = await checkDatabaseHealth();
    if (!isHealthy) {
      logger.error('Database health check failed on startup');
      process.exit(1);
    }

    const { chain, startIndex, seedId } = await loadOrCreateChain();

    // Persist chain position on every new round so restarts resume correctly
    setOnChainAdvance(async (index) => {
      try {
        const exhausted = index >= chain.length;
        await db.update(serverSeeds)
          .set({
            chainIndex: index,
            ...(exhausted ? { isActive: false, exhaustedAt: new Date() } : {}),
          })
          .where(eq(serverSeeds.id, seedId));
      } catch (err) {
        logger.error({ err }, 'Failed to persist chain index');
      }
    });

    await initBots();
    await initGameEngine(chain, startIndex);

    logger.info('Game engine initialized');

    runCleanup();
    setInterval(runCleanup, 6 * 60 * 60 * 1000);
  } catch (err) {
    logger.error({ err }, 'Failed to initialize game engine');
    process.exit(1);
  }
});

server.on('error', (err) => {
  logger.error({ err }, 'Server error');
  process.exit(1);
});
