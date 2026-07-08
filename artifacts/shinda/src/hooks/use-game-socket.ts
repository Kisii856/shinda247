import { useState, useEffect, useCallback, useRef } from 'react';

interface GameState {
  id: number;
  hash: string;
  state: 'waiting' | 'betting' | 'flying' | 'crashed';
  crashPoint: number | null;
  elapsedMs: number;
  playerCount: number;
  totalBetsCents: number;
  roundId?: number;
}

interface ActiveBet {
  userId: number;
  username: string;
  amountCents: number;
  cashedOutAt: number | null;
  autoCashoutAt: number | null;
}

interface ChatMessage {
  userId: number;
  username: string;
  text: string;
  ts: number;
}

interface UseGameSocketReturn {
  gameState: GameState;
  activeBets: ActiveBet[];
  connected: boolean;
  send: (type: string, data: unknown) => void;
  countdown: number;
  chatMessages: ChatMessage[];
}

const DEFAULT_GAME_STATE: GameState = {
  id: 0,
  hash: '',
  state: 'waiting',
  crashPoint: null,
  elapsedMs: 0,
  playerCount: 0,
  totalBetsCents: 0,
  roundId: 0,
};

const RECONNECT_INTERVALS = [1000, 2000, 4000, 8000, 16000, 30000]; // exponential backoff, max 30s

export function useGameSocket(token: string | null): UseGameSocketReturn {
  const [gameState, setGameState] = useState<GameState>(DEFAULT_GAME_STATE);
  const [activeBets, setActiveBets] = useState<ActiveBet[]>([]);
  const [connected, setConnected] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const heartbeatTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const tickIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const countdownIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const connect = useCallback(() => {
    if (!token) return;

    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(url);

      ws.onopen = () => {
        console.log('[WS] Connected');
        reconnectAttemptsRef.current = 0;
        setConnected(true);

        // Send auth message
        ws.send(JSON.stringify({ type: 'auth', data: { token } }));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            type: string;
            data?: unknown;
          };

          handleMessage(msg);
        } catch (err) {
          console.error('[WS] Failed to parse message:', err);
        }
      };

      ws.onerror = (event) => {
        console.error('[WS] WebSocket error:', event);
      };

      ws.onclose = () => {
        console.log('[WS] Disconnected');
        setConnected(false);
        wsRef.current = null;
        clearTimeout(heartbeatTimeoutRef.current ?? undefined);
        clearInterval(tickIntervalRef.current ?? undefined);
        clearInterval(countdownIntervalRef.current ?? undefined);

        // Attempt reconnection with exponential backoff
        if (token) {
          const delay = RECONNECT_INTERVALS[reconnectAttemptsRef.current] ?? RECONNECT_INTERVALS[RECONNECT_INTERVALS.length - 1];
          reconnectAttemptsRef.current++;
          console.log(`[WS] Reconnecting in ${delay}ms (attempt ${reconnectAttemptsRef.current})`);
          reconnectTimeoutRef.current = setTimeout(() => connect(), delay);
        }
      };

      wsRef.current = ws;
    } catch (err) {
      console.error('[WS] Connection error:', err);
      setConnected(false);
    }
  }, [token]);

  const handleMessage = (msg: { type: string; data?: unknown }) => {
    const data = msg.data as Record<string, unknown> | undefined;

    switch (msg.type) {
      case 'auth_ok':
        console.log('[WS] Authenticated');
        break;

      case 'auth_error':
        console.error('[WS] Auth failed:', data?.message);
        wsRef.current?.close();
        break;

      case 'game_state':
        setGameState((prev) => ({
          ...prev,
          ...data,
        }));
        break;

      case '1501': // New round waiting
        {
          const waitMs = (data?.wait_ms as number) ?? 2000;
          setCountdown(Math.ceil(waitMs / 1000));
          countdownIntervalRef.current = setInterval(() => {
            setCountdown((c) => Math.max(0, c - 1));
          }, 1000);
          setGameState((prev) => ({
            ...prev,
            state: 'waiting',
            elapsedMs: 0,
          }));
        }
        break;

      case 'betting_open':
        setCountdown(0);
        clearInterval(countdownIntervalRef.current ?? undefined);
        setGameState((prev) => ({
          ...prev,
          state: 'betting',
        }));
        break;

      case '1502': // Flying
        setGameState((prev) => ({
          ...prev,
          state: 'flying',
          elapsedMs: 0,
        }));
        break;

      case '1503': // Tick
        {
          const elapsed = (data ?? 0) as number;
          setGameState((prev) => ({
            ...prev,
            elapsedMs: elapsed,
          }));
        }
        break;

      case '1504': // Crashed
        {
          const crashData = data as {
            gameCrash?: number;
            gameHash?: string;
            elapsed?: number;
          } | undefined;
          setGameState((prev) => ({
            ...prev,
            state: 'crashed',
            crashPoint: (crashData?.gameCrash ?? 0) * 100,
            hash: crashData?.gameHash ?? prev.hash,
            elapsedMs: crashData?.elapsed ?? prev.elapsedMs,
          }));
          setActiveBets([]);
        }
        break;

      case '1505': // Cashout
        // Update active bets with cashout info
        setActiveBets((prev) => {
          const updated = [...prev];
          // Parse cashout data if needed
          return updated;
        });
        break;

      case '1507': // Bet placed
        {
          const betsData = data as { plays?: Array<{ user_id: number; username: string; bet: number }> } | undefined;
          if (betsData?.plays) {
            setActiveBets((prev) => [
              ...prev,
              ...betsData.plays.map((p) => ({
                userId: p.user_id,
                username: p.username,
                amountCents: Math.round(p.bet * 100),
                cashedOutAt: null,
                autoCashoutAt: null,
              })),
            ]);
          }
        }
        break;

      case 'chat':
        {
          const chatData = data as {
            userId?: number;
            username?: string;
            text?: string;
            ts?: number;
          } | undefined;
          if (chatData?.username && chatData?.text) {
            setChatMessages((prev) => [
              ...prev.slice(-99), // Keep last 100 messages
              {
                userId: chatData.userId ?? 0,
                username: chatData.username,
                text: chatData.text,
                ts: chatData.ts ?? Date.now(),
              },
            ]);
          }
        }
        break;

      case 'error':
        console.error('[WS] Server error:', data?.message);
        break;

      default:
        console.log('[WS] Unknown message type:', msg.type, data);
    }
  };

  const send = useCallback(
    (type: string, data: unknown) => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type, data }));
      } else {
        console.warn(`[WS] Cannot send message (${type}): WebSocket not connected`);
      }
    },
    []
  );

  // Connect on mount
  useEffect(() => {
    connect();

    return () => {
      clearTimeout(reconnectTimeoutRef.current ?? undefined);
      clearTimeout(heartbeatTimeoutRef.current ?? undefined);
      clearInterval(tickIntervalRef.current ?? undefined);
      clearInterval(countdownIntervalRef.current ?? undefined);
      wsRef.current?.close();
    };
  }, [token, connect]);

  return {
    gameState,
    activeBets,
    connected,
    send,
    countdown,
    chatMessages,
  };
}
