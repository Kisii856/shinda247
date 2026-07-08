import { db } from '../client';
import { games, bets } from '../schema';
import { eq, and, desc } from 'drizzle-orm';
import { computeCrashPoint, deriveNextHash, crashPointToElapsed } from './rng.service';
import { creditWallet, debitWallet } from './wallet.service';

export type GamePhase = 'waiting' | 'betting' | 'flying' | 'crashed';

export interface GameState {
  id: number;
  hash: string;
  state: GamePhase;
  crashPoint: number | null;
  elapsedMs: number;
  playerCount: number;
  totalBetsCents: number;
}

export interface ActiveBet {
  userId: number;
  username: string;
  amountCents: number;
  autoCashoutAt: number | null;
  cashedOutAt: number | null;
}

let currentGame: GameState | null        = null;
let activeBets: Map<number, ActiveBet>   = new Map();
let flyingStartTime: number | null       = null;
let tickInterval: ReturnType<typeof setInterval> | null = null;
let crashTimeout: ReturnType<typeof setTimeout> | null  = null;
let hashChain: string[] = [];
let chainIndex = 0;

// ── Cashout mutex: set to true synchronously the moment crashGame begins ──────
let isCrashing = false;

// ── Callbacks ─────────────────────────────────────────────────────────────────
type EventHandler     = (event: string, data: unknown) => void;
type ChainAdvanceFn   = (index: number) => void;
type AlertFn          = (level: 'warn' | 'error', data: object, msg: string) => void;

let broadcast: EventHandler   = () => {};
let onChainAdvance: ChainAdvanceFn = () => {};
let alert: AlertFn            = (level, data, msg) => console[level](msg, data);

export function setBroadcast(fn: EventHandler)       { broadcast     = fn; }
export function setOnChainAdvance(fn: ChainAdvanceFn){ onChainAdvance = fn; }
export function setAlertFn(fn: AlertFn)              { alert         = fn; }

export function getCurrentGame(): GameState | null { return currentGame; }
export function getActiveBets(): ActiveBet[]       { return Array.from(activeBets.values()); }

export async function getRecentGames(limit = 20) {
  return db
    .select()
    .from(games)
    .where(eq(games.state, 'crashed'))
    .orderBy(desc(games.id))
    .limit(limit);
}

export async function initGameEngine(chain: string[], startIndex: number = 0): Promise<void> {
  hashChain   = chain;
  chainIndex  = startIndex;
  isCrashing  = false;

  const [lastGame] = await db
    .select()
    .from(games)
    .orderBy(desc(games.id))
    .limit(1);

  if (lastGame && (lastGame.state === 'flying' || lastGame.state === 'betting')) {
    await recoverInterruptedGame(lastGame.id);
  }

  startNewRound();
}

async function startNewRound(): Promise<void> {
  activeBets.clear();
  flyingStartTime = null;
  isCrashing      = false;

  const prevHash = chainIndex > 0 ? hashChain[(chainIndex - 1) % hashChain.length] : undefined;
  const hash     = hashChain[chainIndex % hashChain.length];
  chainIndex++;

  // Persist chain position so server restarts resume correctly
  onChainAdvance(chainIndex);

  const [game] = await db
    .insert(games)
    .values({ hash, prevHash, state: 'waiting', bettingOpenAt: new Date(Date.now() + 2000) })
    .returning();

  currentGame = {
    id: game.id, hash: game.hash, state: 'waiting',
    crashPoint: null, elapsedMs: 0, playerCount: 0, totalBetsCents: 0,
  };

  broadcast('1501', { id: game.id, wait_ms: 2000 });
  setTimeout(() => openBetting(game.id, hash), 2000);
}

async function openBetting(gameId: number, hash: string): Promise<void> {
  if (!currentGame || currentGame.id !== gameId) return;

  currentGame.state = 'betting';
  await db.update(games)
    .set({ state: 'betting', bettingOpenAt: new Date() })
    .where(eq(games.id, gameId));

  broadcast('betting_open', { gameId, bettingDurationMs: 5000 });
  setTimeout(() => closeBetting(gameId, hash), 5000);
}

async function closeBetting(gameId: number, hash: string): Promise<void> {
  if (!currentGame || currentGame.id !== gameId) return;

  currentGame.state   = 'flying';
  const crashX100     = computeCrashPoint(hash);
  const flightMs      = crashPointToElapsed(crashX100);
  flyingStartTime     = Date.now();

  await db.update(games).set({
    state: 'flying', bettingCloseAt: new Date(), flyingStartAt: new Date(),
  }).where(eq(games.id, gameId));

  broadcast('1502', {});

  let elapsed = 0;
  tickInterval = setInterval(() => {
    elapsed += 150;
    currentGame!.elapsedMs = elapsed;

    for (const [userId, bet] of activeBets.entries()) {
      if (bet.cashedOutAt === null && bet.autoCashoutAt !== null) {
        const multX100 = Math.round(Math.exp(elapsed / 35000) * 100);
        if (multX100 >= bet.autoCashoutAt) {
          processCashout(userId, gameId, bet.autoCashoutAt);
        }
      }
    }

    broadcast('1503', elapsed);
  }, 150);

  crashTimeout = setTimeout(() => crashGame(gameId, crashX100, flightMs), flightMs);
}

async function crashGame(gameId: number, crashX100: number, elapsedMs: number): Promise<void> {
  if (!currentGame || currentGame.id !== gameId) return;

  // ── Cashout mutex: set synchronously before any async work ────────────────
  isCrashing = true;

  if (tickInterval) { clearInterval(tickInterval); tickInterval = null; }

  currentGame.state      = 'crashed';
  currentGame.crashPoint = crashX100;

  await db.update(games).set({
    state: 'crashed', crashPoint: crashX100, crashedAt: new Date(), elapsedMs,
  }).where(eq(games.id, gameId));

  for (const [userId, bet] of activeBets.entries()) {
    if (bet.cashedOutAt === null) {
      await db.update(bets)
        .set({ state: 'lost' })
        .where(and(eq(bets.gameId, gameId), eq(bets.userId, userId)));
    }
  }

  broadcast('1504', {
    forced: false, elapsed: elapsedMs, gameId,
    gameCrash: crashX100 / 100, gameHash: currentGame.hash,
  });

  setTimeout(() => startNewRound(), 3000);
}

export async function placeBet(
  userId: number,
  username: string,
  amountCents: number,
  autoCashoutAt: number | null
): Promise<{ success: boolean; error?: string; betId?: number }> {
  if (!currentGame || (currentGame.state !== 'betting' && currentGame.state !== 'waiting')) {
    return { success: false, error: 'Betting is not open' };
  }
  if (activeBets.has(userId)) {
    return { success: false, error: 'You already have an active bet' };
  }
  if (amountCents < 100) {
    return { success: false, error: 'Minimum bet is KES 1' };
  }
  if (amountCents > 300_000) {
    return { success: false, error: 'Maximum bet is KES 3,000' };
  }
  if (autoCashoutAt !== null && (autoCashoutAt < 100 || autoCashoutAt > 100_000)) {
    return { success: false, error: 'Auto-cashout must be between 1.00x and 1000x' };
  }

  const debit = await debitWallet(userId, amountCents, 'bet', {
    gameId: currentGame.id,
    description: `Bet on game #${currentGame.id}`,
  });

  if (!debit.success) return { success: false, error: debit.error };

  const [bet] = await db
    .insert(bets)
    .values({ gameId: currentGame.id, userId, amountCents, state: 'active', autoCashoutAt, xid: activeBets.size })
    .returning({ id: bets.id });

  activeBets.set(userId, { userId, username, amountCents, autoCashoutAt, cashedOutAt: null });

  currentGame.playerCount++;
  currentGame.totalBetsCents += amountCents;

  broadcast('1507', {
    plays: [{
      user_id: userId, username, bet: amountCents / 100,
      game_id: currentGame.id, currency: 'KES',
      idx: activeBets.size - 1, created_at: new Date().toISOString(),
    }]
  });

  return { success: true, betId: bet.id };
}

export async function processCashout(
  userId: number,
  gameId: number,
  _requestedMultX100?: number
): Promise<{ success: boolean; payoutCents?: number; error?: string }> {
  // ── Cashout mutex check ────────────────────────────────────────────────────
  if (isCrashing) {
    return { success: false, error: 'Game has already crashed' };
  }

  if (!currentGame || currentGame.id !== gameId) {
    return { success: false, error: 'Game not found' };
  }
  if (currentGame.state === 'crashed') {
    return { success: false, error: 'Game has already crashed' };
  }
  if (currentGame.state !== 'flying') {
    return { success: false, error: 'Game is not in flight' };
  }

  const bet = activeBets.get(userId);
  if (!bet) return { success: false, error: 'No active bet found' };
  if (bet.cashedOutAt !== null) return { success: false, error: 'Already cashed out' };

  const elapsed         = Date.now() - (flyingStartTime ?? 0);
  const currentMultX100 = Math.round(Math.exp(elapsed / 35000) * 100);

  bet.cashedOutAt = currentMultX100;

  const payoutCents = Math.floor(bet.amountCents * currentMultX100 / 100);

  await db.update(bets).set({
    state: 'cashed_out', cashedOutAt: currentMultX100,
    cashedOutTime: new Date(), payoutCents,
  }).where(and(eq(bets.gameId, gameId), eq(bets.userId, userId)));

  await creditWallet(userId, payoutCents, 'win', {
    gameId,
    description: `Cashout at ${(currentMultX100 / 100).toFixed(2)}x on game #${gameId}`,
  });

  broadcast('1505', {
    '0': { count: 1, amount: { KES: payoutCents / 100 } },
    [userId]: { '0': currentMultX100 / 100 },
  });

  // ── Suspicious activity alerts ─────────────────────────────────────────────
  if (payoutCents > 1_000_000) {
    alert('warn', { userId, gameId, payoutCents, multiplierX100: currentMultX100, betCents: bet.amountCents },
      'ALERT: Large payout detected');
  }

  // Flag suspiciously precise cashout timing (within 300ms of crash)
  const crashX100 = computeCrashPoint(currentGame.hash);
  const crashMs   = crashPointToElapsed(crashX100);
  const timeToGo  = crashMs - elapsed;
  if (timeToGo >= 0 && timeToGo < 300) {
    alert('warn', { userId, gameId, elapsedMs: elapsed, crashMs, timeToGo, multiplierX100: currentMultX100 },
      'ALERT: Suspiciously precise cashout timing');
  }

  return { success: true, payoutCents };
}

async function recoverInterruptedGame(gameId: number): Promise<void> {
  const gameBets = await db.select().from(bets).where(eq(bets.gameId, gameId));
  for (const bet of gameBets) {
    if (bet.state === 'active') {
      await creditWallet(bet.userId, Number(bet.amountCents), 'refund', {
        gameId,
        description: `Refund for interrupted game #${gameId}`,
      });
      await db.update(bets).set({ state: 'refunded' }).where(eq(bets.id, bet.id));
    }
  }
  await db.update(games).set({ state: 'crashed', forced: true }).where(eq(games.id, gameId));
}
