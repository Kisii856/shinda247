import { createHash, randomBytes } from 'crypto';

const HOUSE_EDGE = 0.01; // 1% house edge

export function generateGenesisSeed(): string {
  return randomBytes(32).toString('hex');
}

export function deriveNextHash(currentHash: string): string {
  return createHash('sha256').update(currentHash, 'utf8').digest('hex');
}

/**
 * Compute the crash point from a game hash.
 * Uses 2^52 (13 hex chars) for uniform distribution.
 * Returns crash point as integer * 100 (e.g. 1.60x → 160)
 */
export function computeCrashPoint(hash: string): number {
  const E = 2 ** 52;
  const h = parseInt(hash.substring(0, 13), 16);
  if (h % 33 === 0) return 100; // ~3.03% instant bust
  const crashFloat = Math.floor((100 * E - h) / (E - h)) / 100;
  return Math.floor(Math.max(1.00, crashFloat) * 100);
}

export function verifyGame(hash: string, reportedCrashX100: number): boolean {
  return computeCrashPoint(hash) === reportedCrashX100;
}

export function verifyChainLink(currentHash: string, prevHash: string): boolean {
  return deriveNextHash(currentHash) === prevHash;
}

/**
 * Generate a hash chain from a given seed (deterministic).
 * Same seed always produces the same chain — used for provably fair replay.
 */
export function generateHashChainFromSeed(seed: string, count: number = 1000): string[] {
  const chain: string[] = [];
  let current = seed;
  for (let i = 0; i < count; i++) {
    current = deriveNextHash(current);
    chain.push(current);
  }
  return chain.reverse();
}

/**
 * Generate a new random hash chain. Returns both the chain and the seed
 * so the seed can be persisted for future verification.
 */
export function generateHashChain(count: number = 1000): { chain: string[]; seed: string } {
  const seed = generateGenesisSeed();
  return { chain: generateHashChainFromSeed(seed, count), seed };
}

export function crashPointToElapsed(crashX100: number): number {
  const crash = crashX100 / 100;
  const K = 35000;
  return Math.round(Math.log(crash) * K);
}

export function elapsedToMultiplier(elapsedMs: number): number {
  const K = 35000;
  return Math.round(Math.exp(elapsedMs / K) * 100) / 100;
}
