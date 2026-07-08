import { createContext, useContext, useEffect, useState, useCallback } from 'react';

interface AuthContextType {
  token: string | null;
  userId: number | null;
  username: string | null;
  balanceCents: number;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (token: string, userId: number, username: string) => void;
  logout: () => void;
  refreshBalance: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [userId, setUserId] = useState<number | null>(null);
  const [username, setUsername] = useState<string | null>(null);
  const [balanceCents, setBalanceCents] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [reconnecting, setReconnecting] = useState(false);

  // Load auth from localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem('auth');
    if (stored) {
      try {
        const { token: t, userId: uid, username: u, balanceCents: b } = JSON.parse(stored);
        setToken(t);
        setUserId(uid);
        setUsername(u);
        setBalanceCents(b);
      } catch (err) {
        console.error('Failed to restore auth from localStorage:', err);
        localStorage.removeItem('auth');
      }
    }
    setIsLoading(false);
  }, []);

  // Persist auth to localStorage
  useEffect(() => {
    if (token && userId && username !== null) {
      localStorage.setItem(
        'auth',
        JSON.stringify({ token, userId, username, balanceCents })
      );
    } else {
      localStorage.removeItem('auth');
    }
  }, [token, userId, username, balanceCents]);

  const login = useCallback((newToken: string, newUserId: number, newUsername: string) => {
    setToken(newToken);
    setUserId(newUserId);
    setUsername(newUsername);
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUserId(null);
    setUsername(null);
    setBalanceCents(0);
    localStorage.removeItem('auth');
  }, []);

  const refreshBalance = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/wallet', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setBalanceCents(data.balanceCents ?? 0);
      }
    } catch (err) {
      console.error('Failed to refresh balance:', err);
    }
  }, [token]);

  // Periodically refresh balance (every 30 seconds)
  useEffect(() => {
    if (!token) return;
    const interval = setInterval(refreshBalance, 30000);
    return () => clearInterval(interval);
  }, [token, refreshBalance]);

  // Show reconnecting indicator when WebSocket disconnects
  const showReconnecting = (show: boolean) => {
    setReconnecting(show);
  };

  return (
    <AuthContext.Provider
      value={{
        token,
        userId,
        username,
        balanceCents,
        isAuthenticated: !!token,
        isLoading,
        login,
        logout,
        refreshBalance,
      }}
    >
      {reconnecting && (
        <div className="fixed top-4 right-4 z-50 bg-warning/10 border border-warning/30 rounded-lg px-4 py-2 flex items-center gap-2">
          <div className="w-2 h-2 bg-warning rounded-full animate-pulse" />
          <span className="text-sm text-warning">Reconnecting...</span>
        </div>
      )}
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
