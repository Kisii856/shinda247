import { useState } from 'react';
import { X, Smartphone, CheckCircle, Loader2, Gift, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/lib/utils';

interface DepositModalProps {
  onClose: () => void;
}

const QUICK_AMOUNTS = [100, 200, 500, 1000, 2000, 5000];

type Step = 'form' | 'pending' | 'success';
type Tab  = 'demo' | 'mpesa';

export function DepositModal({ onClose }: DepositModalProps) {
  const { token, refreshBalance } = useAuth();
  const { toast } = useToast();

  const [tab, setTab]         = useState<Tab>('demo');
  const [amount, setAmount]   = useState('500');
  const [phone, setPhone]     = useState('');
  const [step, setStep]       = useState<Step>('form');
  const [loading, setLoading] = useState(false);
  const [demoResult, setDemoResult] = useState<{ addedCents: number; balanceCents: number; usesLeft: number } | null>(null);

  const handleDemoTopup = async () => {
    setLoading(true);
    try {
      const res  = await fetch('/api/wallet/demo-topup', {
        method:  'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();

      if (!res.ok) {
        toast({ title: data.error ?? 'Top-up failed', variant: 'destructive' });
        return;
      }

      setDemoResult(data);
      await refreshBalance();
      setStep('success');
    } catch {
      toast({ title: 'Network error', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const handleDeposit = async () => {
    const amountKes = parseFloat(amount);
    if (!amountKes || amountKes < 10) {
      toast({ title: 'Minimum deposit is KES 10', variant: 'destructive' }); return;
    }
    if (!phone.trim()) {
      toast({ title: 'Enter your M-Pesa phone number', variant: 'destructive' }); return;
    }

    setLoading(true);
    try {
      const res  = await fetch('/api/mpesa/stk-push', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body:    JSON.stringify({ amountKes, phone }),
      });
      const data = await res.json();

      if (!res.ok) {
        if (res.status === 503) {
          toast({
            title:       'M-Pesa not configured',
            description: 'Use the Demo Balance tab to get free coins for now.',
            variant:     'destructive',
          });
        } else {
          toast({ title: data.error ?? 'Payment failed', variant: 'destructive' });
        }
        return;
      }

      setStep('pending');
      let attempts = 0;
      const poll = setInterval(async () => {
        attempts++;
        await refreshBalance();
        if (attempts >= 30) { clearInterval(poll); setStep('success'); }
      }, 3000);
    } catch {
      toast({ title: 'Network error', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div
        className="relative w-full max-w-md bg-card border border-border/60 rounded-2xl shadow-2xl p-6"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display font-bold text-lg">Add Balance</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        {step === 'form' && (
          <>
            <div className="flex gap-2 mb-5 p-1 bg-secondary/30 rounded-xl">
              <button
                onClick={() => setTab('demo')}
                className={cn(
                  'flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-bold transition-colors',
                  tab === 'demo'
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Gift className="w-4 h-4 text-warning" />
                Demo Balance
              </button>
              <button
                onClick={() => setTab('mpesa')}
                className={cn(
                  'flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-bold transition-colors',
                  tab === 'mpesa'
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Smartphone className="w-4 h-4 text-success" />
                M-Pesa
              </button>
            </div>

            {/* Demo tab */}
            {tab === 'demo' && (
              <div className="space-y-5">
                <div className="bg-warning/5 border border-warning/20 rounded-xl p-4 text-center space-y-2">
                  <div className="text-3xl">🎮</div>
                  <h3 className="font-bold text-foreground">Get KES 1,000 Free Coins</h3>
                  <p className="text-sm text-muted-foreground">
                    Try the game risk-free with demo balance. Up to 5 top-ups available per account.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-3 text-center text-xs text-muted-foreground">
                  <div className="bg-secondary/30 rounded-lg p-3">
                    <div className="text-lg font-black text-foreground">KES 1,000</div>
                    <div>per top-up</div>
                  </div>
                  <div className="bg-secondary/30 rounded-lg p-3">
                    <div className="text-lg font-black text-foreground">5×</div>
                    <div>max top-ups</div>
                  </div>
                  <div className="bg-secondary/30 rounded-lg p-3">
                    <div className="text-lg font-black text-foreground">Instant</div>
                    <div>no wait</div>
                  </div>
                </div>

                <Button
                  className="w-full h-14 text-lg font-black bg-warning hover:bg-warning/90 text-white gap-2"
                  onClick={handleDemoTopup}
                  disabled={loading}
                >
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Zap className="w-5 h-5" />}
                  {loading ? 'Adding coins...' : 'Get KES 1,000 Demo Balance'}
                </Button>

                <p className="text-center text-xs text-muted-foreground">
                  Demo coins are for testing only and cannot be withdrawn.
                </p>
              </div>
            )}

            {/* M-Pesa tab */}
            {tab === 'mpesa' && (
              <div className="space-y-5">
                <div className="flex items-center gap-3 mb-1">
                  <div className="w-9 h-9 rounded-full bg-success/20 flex items-center justify-center shrink-0">
                    <Smartphone className="w-5 h-5 text-success" />
                  </div>
                  <div>
                    <p className="text-sm font-bold">Instant M-Pesa STK Push</p>
                    <p className="text-xs text-muted-foreground">Enter amount and your M-Pesa number</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Amount (KES)</label>
                  <Input
                    type="number"
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                    className="h-14 text-2xl font-mono text-center"
                    placeholder="500"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    {QUICK_AMOUNTS.map(v => (
                      <button
                        key={v}
                        onClick={() => setAmount(String(v))}
                        className={cn(
                          'py-2 rounded-lg text-sm font-bold border transition-colors',
                          amount === String(v)
                            ? 'bg-primary/20 border-primary/50 text-primary'
                            : 'bg-secondary/30 border-border/30 text-muted-foreground hover:bg-secondary hover:text-foreground'
                        )}
                      >
                        {v.toLocaleString()}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">M-Pesa Phone</label>
                  <Input
                    type="tel"
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    className="h-12 text-base"
                    placeholder="254712345678"
                  />
                </div>

                <Button
                  className="w-full h-14 text-lg bg-success hover:bg-success/90 text-white font-bold"
                  onClick={handleDeposit}
                  disabled={loading}
                >
                  {loading ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : null}
                  {loading ? 'Sending STK Push...' : `Pay KES ${parseFloat(amount || '0').toLocaleString()} via M-Pesa`}
                </Button>
              </div>
            )}
          </>
        )}

        {/* Pending state */}
        {step === 'pending' && (
          <div className="text-center py-8 space-y-4">
            <div className="w-16 h-16 rounded-full bg-success/20 border-2 border-success/30 flex items-center justify-center mx-auto">
              <Smartphone className="w-8 h-8 text-success animate-pulse" />
            </div>
            <h3 className="font-bold text-lg">Check Your Phone!</h3>
            <p className="text-muted-foreground text-sm">
              An M-Pesa STK push has been sent.<br />Enter your PIN to complete the deposit.
            </p>
            <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" />
              Waiting for confirmation...
            </div>
            <button onClick={() => setStep('success')} className="text-xs text-muted-foreground/60 hover:text-muted-foreground transition-colors mt-4 block mx-auto">
              Already paid? Click here
            </button>
          </div>
        )}

        {/* Success state */}
        {step === 'success' && (
          <div className="text-center py-8 space-y-4">
            <div className="w-16 h-16 rounded-full bg-success/20 border-2 border-success/50 flex items-center justify-center mx-auto">
              <CheckCircle className="w-8 h-8 text-success" />
            </div>
            {demoResult ? (
              <>
                <h3 className="font-bold text-xl text-success">🎉 Coins Added!</h3>
                <p className="text-muted-foreground text-sm">
                  <span className="font-bold text-foreground">KES {formatCurrency(demoResult.addedCents / 100)}</span> added to your balance.
                  {demoResult.usesLeft > 0
                    ? ` You have ${demoResult.usesLeft} demo top-up${demoResult.usesLeft > 1 ? 's' : ''} remaining.`
                    : ' This was your last demo top-up.'}
                </p>
                <div className="text-2xl font-black text-foreground">
                  KES {formatCurrency(demoResult.balanceCents / 100)}
                </div>
                <p className="text-xs text-muted-foreground">New balance</p>
              </>
            ) : (
              <>
                <h3 className="font-bold text-lg text-success">Payment Sent!</h3>
                <p className="text-muted-foreground text-sm">
                  Your deposit will reflect once M-Pesa confirms.
                </p>
              </>
            )}
            <Button className="w-full" onClick={onClose}>Start Playing</Button>
          </div>
        )}
      </div>
    </div>
  );
}
