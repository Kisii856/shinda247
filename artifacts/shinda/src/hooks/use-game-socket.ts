import { useState, useEffect, useCallback, useRef } from 'react';

export type GamePhase = 'waiting' | 'betting' | 'flying' | 'crashed';

export interface GameState {
  id: number;
  phase: GamePhase;
  multiplier: number;
  crashedAt: number | null;
  roundId: number;
  elapsedMs: number;
  playerCount: number;
  totalBetsCents: number;
  hash: string;
}

export interface ActiveBet {
  userId: number;
  username: string;
  amountCents: number;
  cashedOutAt: number | null;
  autoCashoutAt: number | null;
}

export interface ChatMessage {
  userId: number;
  username: string;
  text: string;
  ts: number;
}

const K = 35_000;
export const elapsedToMultiplier = (ms: number) =>
  Math.round(Math.exp(ms / K) * 100) / 100;

const DEFAULT_STATE: GameState = {
  id: 0, phase: 'waiting', multiplier: 1.0, crashedAt: null,
  roundId: 0, elapsedMs: 0, playerCount: 0, totalBetsCents: 0, hash: '',
};

const RECONNECT_DELAYS = [1_000, 2_000, 4_000, 8_000, 16_000, 30_000];

export function useGameSocket(token: string | null) {
  const [gameState, setGameState] = useState<GameState>(DEFAULT_STATE);
  const [activeBets, setActiveBets] = useState<ActiveBet[]>([]);
  const [connected, setConnected] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectAttempt = useRef(0);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const tickTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const flyStartRef = useRef<number | null>(null);

  const connect = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState < WebSocket.CLOSING) return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      reconnectAttempt.current = 0;
      setConnected(true);
      if (token) {
        ws.send(JSON.stringify({ type: 'auth', data: { token } }));
      }
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as { type: string; data?: unknown };
        handleServerMsg(msg);
      } catch (err) {
        console.error('[WS] parse error:', err);
      }
    };

    ws.onerror = () => {};

    ws.onclose = () => {
      setConnected(false);
      wsRef.current = null;
      clearInterval(countdownTimer.current ?? undefined);
      clearInterval(tickTimer.current ?? undefined);

      const delay = RECONNECT_DELAYS[reconnectAttempt.current] ?? RECONNECT_DELAYS[RECONNECT_DELAYS.length - 1];
      reconnectAttempt.current++;
      reconnectTimer.current = setTimeout(() => connect(), delay);
    };
  }, [token]);

  const handleServerMsg = useCallback((msg: { type: string; data?: unknown }) => {
    const data = msg.data as Record<string, unknown> | undefined;

    switch (msg.type) {
      case 'game_state': {
        const d = data as { id?: number; state?: string; elapsedMs?: number; playerCount?: number; totalBetsCents?: number } | undefined;
        const phase = (d?.state ?? 'waiting') as GamePhase;
        const elapsed = d?.elapsedMs ?? 0;
        setGameState({
          id: d?.id ?? 0,
          phase,
          multiplier: phase === 'flying' ? elapsedToMultiplier(elapsed) : 1.0,
          crashedAt: phase === 'crashed' ? (data as Record<string, number>)?.gameCrash ?? null : null,
          roundId: d?.id ?? 0,
          elapsedMs: elapsed,
          playerCount: d?.playerCount ?? 0,
          totalBetsCents: d?.totalBetsCents ?? 0,
          hash: '',
        });
        if (phase === 'flying') {
          flyStartRef.current = Date.now() - elapsed;
          startLocalTicker();
        }
        break;
      }

      case '1501': {
        const waitMs = (data?.wait_ms as number) ?? 2000;
        clearInterval(countdownTimer.current ?? undefined);
        clearInterval(tickTimer.current ?? undefined);
        setActiveBets([]);
        setCountdown(Math.ceil(waitMs / 1000));
        countdownTimer.current = setInterval(() => {
          setCountdown((c) => Math.max(0, c - 1));
        }, 1000);
        setGameState((prev) => ({
          ...prev,
          id: (data?.id as number) ?? prev.id,
          phase: 'waiting',
          multiplier: 1.0,
          crashedAt: null,
          elapsedMs: 0,
          roundId: (data?.id as number) ?? prev.id,
        }));
        break;
      }

      case 'betting_open': {
        clearInterval(countdownTimer.current ?? undefined);
        const dur = (data?.bettingDurationMs as number) ?? 5000;
        setCountdown(Math.ceil(dur / 1000));
        countdownTimer.current = setInterval(() => {
          setCountdown((c) => Math.max(0, c - 1));
        }, 1000);
        setGameState((prev) => ({ ...prev, phase: 'betting' }));
        break;
      }

      case '1502': {
        clearInterval(countdownTimer.current ?? undefined);
        setGameState((prev) => ({
          ...prev,
          phase: 'flying',
          multiplier: 1.0,
          elapsedMs: 0,
        }));
        flyStartRef.current = Date.now();
        startLocalTicker();
        break;
      }

      case '1503': {
        const elapsed = (data ?? 0) as number;
        if (flyStartRef.current) flyStartRef.current = Date.now() - elapsed;
        setGameState((prev) => ({
          ...prev,
          elapsedMs: elapsed,
          multiplier: elapsedToMultiplier(elapsed),
        }));
        break;
      }

      case '1504': {
        const d = data as { gameCrash?: number; gameHash?: string; elapsed?: number } | undefined;
        clearInterval(tickTimer.current ?? undefined);
        setGameState((prev) => ({
          ...prev,
          phase: 'crashed',
          crashedAt: d?.gameCrash ?? null,
          multiplier: d?.gameCrash ?? prev.multiplier,
          hash: d?.gameHash ?? prev.hash,
          elapsedMs: d?.elapsed ?? prev.elapsedMs,
        }));
        setActiveBets([]);
        break;
      }

      case '1505': {
        const cashouts = data as Record<string, Record<string, number>> | undefined;
        if (!cashouts) break;
        setActiveBets((prev) =>
          prev.map((b) => {
            const userCashout = cashouts[String(b.userId)];
            if (!userCashout) return b;
            const mult = Object.values(userCashout)[0] ?? 0;
            return { ...b, cashedOutAt: Math.round(mult * 100) };
          })
        );
        break;
      }

      case '1507': {
        const d = data as { plays?: Array<{ user_id: number; username: string; bet: number }> } | undefined;
        if (!d?.plays) break;
        setActiveBets((prev) => {
          const next = [...prev];
          for (const p of d.plays!) {
            const idx = next.findIndex((b) => b.userId === p.user_id);
            const bet: ActiveBet = {
              userId: p.user_id,
              username: p.username,
              amountCents: Math.round(p.bet * 100),
              cashedOutAt: null,
              autoCashoutAt: null,
            };
            if (idx >= 0) next[idx] = bet;
            else next.push(bet);
          }
          return next;
        });
        setGameState((prev) => ({
          ...prev,
          playerCount: prev.playerCount + d.plays!.length,
        }));
        break;
      }

      case 'chat': {
        const c = data as ChatMessage | undefined;
        if (c?.username && c?.text) {
          setChatMessages((prev) => [...prev.slice(-99), c]);
        }
        break;
      }

      case 'auth_ok':
        break;

      case 'auth_error':
        wsRef.current?.close();
        break;

      case 'error':
        console.error('[WS] server error:', data?.message);
        break;
    }
  }, []);

  function startLocalTicker() {
    clearInterval(tickTimer.current ?? undefined);
    flyStartRef.current = Date.now();
    tickTimer.current = setInterval(() => {
      const elapsed = Date.now() - (flyStartRef.current ?? Date.now());
      setGameState((prev) => ({
        ...prev,
        elapsedMs: elapsed,
        multiplier: elapsedToMultiplier(elapsed),
      }));
    }, 50);
  }

  const send = useCallback((type: string, data?: unknown) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type, data }));
    }
  }, []);

  useEffect(() => {
    connect();
    return () => {
      clearTimeout(reconnectTimer.current ?? undefined);
      clearInterval(countdownTimer.current ?? undefined);
      clearInterval(tickTimer.current ?? undefined);
      wsRef.current?.close();
    };
  }, [connect]);

  return { gameState, activeBets, connected, send, countdown, chatMessages };
}
