import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { Eye, EyeOff, LogIn, Plus } from 'lucide-react';

type AuthMode = 'login' | 'register';

export function AuthModal() {
  const { login } = useAuth();
  const { toast } = useToast();

  const [mode, setMode] = useState<AuthMode>('login');
  const [phone, setPhone] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
  }, [mode]);

  const normalizePhone = (raw: string): string => {
    const digits = raw.replace(/\D/g, '');
    if (digits.startsWith('0') && digits.length === 10) return '254' + digits.slice(1);
    if (digits.startsWith('254') && digits.length === 12) return digits;
    if (digits.startsWith('7') && digits.length === 9) return '254' + digits;
    return digits;
  };

  const validateForm = (): boolean => {
    if (!phone.trim()) {
      setError('Phone number is required');
      return false;
    }
    if (!password.trim()) {
      setError('Password is required');
      return false;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return false;
    }
    if (mode === 'register' && !username.trim()) {
      setError('Username is required');
      return false;
    }
    const normalized = normalizePhone(phone);
    if (normalized.length !== 12) {
      setError('Invalid phone number. Use format: 254XXXXXXXXX');
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!validateForm()) return;

    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body = {
        phone: normalizePhone(phone),
        password,
        ...(mode === 'register' && { username }),
      };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? `${mode} failed`);
        return;
      }

      if (data.token && data.userId && data.username) {
        login(data.token, data.userId, data.username);
        toast({
          title: mode === 'login' ? 'Login successful' : 'Registration successful',
          description: `Welcome, ${data.username}!`,
        });
      } else {
        setError('Invalid response from server');
      }
    } catch (err) {
      setError((err as Error).message || 'Network error. Please try again.');
      console.error(`${mode} error:`, err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-screen w-full items-center justify-center bg-gradient-to-br from-background to-background/80 p-4">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-border/50 bg-card/95 backdrop-blur p-6 md:p-8">
        {/* Header */}
        <div className="space-y-2 text-center">
          <div className="inline-block rounded-full bg-primary/10 p-3 mb-3">
            <LogIn className="w-6 h-6 text-primary" />
          </div>
          <h1 className="text-2xl font-display font-bold">Shinda 24/7</h1>
          <p className="text-sm text-muted-foreground">
            {mode === 'login' ? 'Sign in to your account' : 'Create a new account'}
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Phone */}
          <div>
            <label className="text-sm font-medium text-foreground">Phone Number</label>
            <input
              type="tel"
              placeholder="254XXXXXXXXX or 07XXXXXXXX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              disabled={loading}
              className="w-full mt-1.5 px-3 py-2.5 rounded-lg border border-border/50 bg-background/50 focus:bg-background focus:border-primary/50 focus:outline-none transition-colors placeholder:text-muted-foreground/50 disabled:opacity-50"
            />
          </div>

          {/* Username (Register only) */}
          {mode === 'register' && (
            <div>
              <label className="text-sm font-medium text-foreground">Username</label>
              <input
                type="text"
                placeholder="alphanumeric, 3-32 chars"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={loading}
                maxLength={32}
                className="w-full mt-1.5 px-3 py-2.5 rounded-lg border border-border/50 bg-background/50 focus:bg-background focus:border-primary/50 focus:outline-none transition-colors placeholder:text-muted-foreground/50 disabled:opacity-50"
              />
            </div>
          )}

          {/* Password */}
          <div>
            <label className="text-sm font-medium text-foreground">Password</label>
            <div className="relative mt-1.5">
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="Min 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                className="w-full px-3 py-2.5 rounded-lg border border-border/50 bg-background/50 focus:bg-background focus:border-primary/50 focus:outline-none transition-colors placeholder:text-muted-foreground/50 disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                disabled={loading}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Error message */}
          {error && (
            <div className="rounded-lg bg-destructive/10 border border-destructive/30 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}

          {/* Submit button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full px-4 py-2.5 rounded-lg bg-primary text-primary-foreground font-medium hover:bg-primary/90 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                {mode === 'login' ? 'Signing in...' : 'Creating account...'}
              </>
            ) : (
              <>
                {mode === 'login' ? <LogIn className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                {mode === 'login' ? 'Sign In' : 'Create Account'}
              </>
            )}
          </button>
        </form>

        {/* Mode toggle */}
        <div className="text-center text-sm">
          <span className="text-muted-foreground">
            {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
          </span>
          <button
            onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
            disabled={loading}
            className="text-primary hover:text-primary/80 font-medium transition-colors disabled:opacity-50"
          >
            {mode === 'login' ? 'Sign up' : 'Sign in'}
          </button>
        </div>
      </div>
    </div>
  );
}
