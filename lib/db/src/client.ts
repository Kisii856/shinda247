import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  throw new Error('DATABASE_URL environment variable is required');
}

// Create connection pool with optimized settings for high concurrency
const pool = new Pool({
  connectionString: DATABASE_URL,
  // Pool size tuning for 800 concurrent users
  max: parseInt(process.env.DB_POOL_MAX ?? '25', 10),
  min: parseInt(process.env.DB_POOL_MIN ?? '5', 10),
  // Connection timeout: 5 seconds to acquire from pool
  connectionTimeoutMillis: parseInt(process.env.DB_CONNECTION_TIMEOUT ?? '5000', 10),
  // Idle timeout: 30 seconds before closing idle connections
  idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT ?? '30000', 10),
  // Query timeout: 30 seconds
  statement_timeout: parseInt(process.env.DB_STATEMENT_TIMEOUT ?? '30000', 10),
});

// Log pool events for monitoring
pool.on('connect', () => {
  // Connection acquired
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle client', err);
});

pool.on('remove', () => {
  // Connection removed from pool
});

export const db = drizzle(pool);

// Export pool for graceful shutdown
export { pool };

// Health check function
export async function checkDatabaseHealth(): Promise<boolean> {
  try {
    const result = await pool.query('SELECT NOW()');
    return !!result.rows[0];
  } catch (err) {
    console.error('Database health check failed:', err);
    return false;
  }
}
