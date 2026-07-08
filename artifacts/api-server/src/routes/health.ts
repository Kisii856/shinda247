import { Router, type IRouter } from 'express';
import { pool, checkDatabaseHealth } from '@workspace/db';
import { getConnectedCount } from '../lib/wsServer';

const router: IRouter = Router();

router.get('/healthz', async (_req, res) => {
  try {
    const isDbHealthy = await checkDatabaseHealth();
    const poolStats = {
      total: pool.totalCount,
      idle: pool.idleCount,
      waiting: pool.waitingCount,
    };
    const wsClients = getConnectedCount();

    if (!isDbHealthy) {
      return res.status(503).json({
        status: 'unhealthy',
        message: 'Database connection failed',
        poolStats,
        wsClients,
      });
    }

    res.json({
      status: 'healthy',
      poolStats,
      wsClients,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({
      status: 'error',
      message: (err as Error).message,
    });
  }
});

export default router;
