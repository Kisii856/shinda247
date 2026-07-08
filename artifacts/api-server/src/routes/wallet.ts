import { Router, type IRouter } from 'express';
import { db, wallets, transactions, creditWallet } from '@workspace/db';
import { eq, and } from 'drizzle-orm';
import { requireAuth, type AuthRequest } from '../middleware/auth';

const router: IRouter = Router();

const DEMO_TOPUP_CENTS = 100_000; // KES 1,000
const DEMO_MAX_USES    = 5;       // 5 free top-ups per user

router.post('/wallet/demo-topup', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.userId!;

  const [wallet] = await db
    .select({ balanceCents: wallets.balanceCents })
    .from(wallets)
    .where(eq(wallets.userId, userId));

  if (!wallet) {
    res.status(404).json({ error: 'Wallet not found' });
    return;
  }

  const demoTxns = await db
    .select({ id: transactions.id })
    .from(transactions)
    .where(and(
      eq(transactions.userId, userId),
      eq(transactions.type, 'bonus')
    ));

  if (demoTxns.length >= DEMO_MAX_USES) {
    res.status(429).json({
      error: `Demo limit reached (${DEMO_MAX_USES} top-ups max). Please deposit via M-Pesa to continue playing.`,
    });
    return;
  }

  const result = await creditWallet(userId, DEMO_TOPUP_CENTS, 'bonus', {
    description: `Demo balance top-up #${demoTxns.length + 1}`,
  });

  if (!result.success) {
    res.status(500).json({ error: result.error ?? 'Top-up failed' });
    return;
  }

  const [updated] = await db
    .select({ balanceCents: wallets.balanceCents })
    .from(wallets)
    .where(eq(wallets.userId, userId));

  res.json({
    success:      true,
    addedCents:   DEMO_TOPUP_CENTS,
    balanceCents: updated?.balanceCents ?? 0,
    usesLeft:     DEMO_MAX_USES - demoTxns.length - 1,
  });
});

export default router;
