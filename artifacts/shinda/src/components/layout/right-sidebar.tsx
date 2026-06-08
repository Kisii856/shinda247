import { useState, useEffect } from 'react';
import { Trophy, Users, TrendingUp } from 'lucide-react';
import { formatCurrency, cn } from '@/lib/utils';
import type { ActiveBet } from '@/hooks/use-game-socket';

interface LeaderEntry {
  id:       number;
  username: string;
  profit:   number;
}

interface RightSidebarProps {
  activeBets?: ActiveBet[];
}

function SkeletonRow() {
  return (
    <div className="flex items-center px-2.5 py-2.5 rounded-xl bg-secondary/20 border border-border/20 gap-2 animate-pulse">
      <div className="w-5 h-5 rounded-full bg-secondary/60 shrink-0" />
      <div className="flex-1 h-3 rounded bg-secondary/60" />
      <div className="w-10 h-3 rounded bg-secondary/60" />
      <div className="w-14 h-3 rounded bg-secondary/60" />
    </div>
  );
}

export function RightSidebar({ activeBets = [] }: RightSidebarProps) {
  const [tab, setTab]               = useState<'bets' | 'leaders'>('bets');
  const [leaderboard, setLeaderboard] = useState<LeaderEntry[]>([]);
  const [betsReady, setBetsReady]   = useState(false);

  // Show skeleton for a moment while round loads
  useEffect(() => {
    setBetsReady(false);
    const t = setTimeout(() => setBetsReady(true), 1200);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (activeBets.length > 0) setBetsReady(true);
  }, [activeBets.length]);

  useEffect(() => {
    if (tab !== 'leaders') return;
    const fetch_ = async () => {
      try {
        const res = await fetch('/api/players/leaderboard');
        if (res.ok) setLeaderboard(await res.json());
      } catch {}
    };
    fetch_();
    const iv = setInterval(fetch_, 5000);
    return () => clearInterval(iv);
  }, [tab]);

  const sortedBets = [...activeBets].sort((a, b) => {
    const aP = a.cashedOutAt != null ? a.amountCents * a.cashedOutAt / 100 : 0;
    const bP = b.cashedOutAt != null ? b.amountCents * b.cashedOutAt / 100 : 0;
    return bP - aP;
  });

  const cashedOutCount = activeBets.filter(b => b.cashedOutAt !== null).length;

  return (
    <aside className="flex-1 flex flex-col bg-card border-l border-border/50 z-20 overflow-hidden min-h-0">
      {/* Tab header */}
      <div className="flex items-center px-3 py-3 border-b border-border/50 gap-2 shrink-0">
        <button
          onClick={() => setTab('bets')}
          className={cn(
            'flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wide transition-colors',
            tab === 'bets'
              ? 'bg-primary/10 text-primary border border-primary/20'
              : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
          )}
        >
          <Users className="w-3.5 h-3.5" />
          Bets
          {activeBets.length > 0 && (
            <span className={cn(
              'min-w-[18px] h-[18px] rounded-full text-[10px] flex items-center justify-center font-black px-1',
              tab === 'bets' ? 'bg-primary/20 text-primary' : 'bg-secondary text-muted-foreground'
            )}>
              {activeBets.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setTab('leaders')}
          className={cn(
            'flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wide transition-colors',
            tab === 'leaders'
              ? 'bg-warning/10 text-warning border border-warning/20'
              : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
          )}
        >
          <Trophy className="w-3.5 h-3.5" />
          Leaders
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5 min-h-0">
        {tab === 'bets' && (
          <>
            {/* Column headers */}
            <div className="flex text-[10px] font-bold text-muted-foreground uppercase tracking-wider px-2 pb-1">
              <div className="flex-1">Player</div>
              <div className="w-14 text-right">At</div>
              <div className="w-20 text-right">Bet</div>
            </div>

            {/* Cashed-out summary badge */}
            {cashedOutCount > 0 && (
              <div className="flex items-center justify-between px-2 py-1 mb-1 bg-success/5 border border-success/15 rounded-lg">
                <span className="text-[11px] text-success font-bold">{cashedOutCount} cashed out</span>
                <span className="text-[11px] text-muted-foreground">{activeBets.length} total</span>
              </div>
            )}

            {/* Skeleton or empty state */}
            {!betsReady && activeBets.length === 0 && (
              <div className="space-y-1.5">
                {[...Array(5)].map((_, i) => <SkeletonRow key={i} />)}
              </div>
            )}

            {betsReady && activeBets.length === 0 && (
              <div className="py-10 text-center text-muted-foreground text-sm">
                <div className="text-2xl mb-2">🎰</div>
                No bets yet this round
              </div>
            )}

            {sortedBets.map(player => {
              const isCashedOut = player.cashedOutAt !== null;
              const mult        = isCashedOut ? (player.cashedOutAt! / 100) : null;
              return (
                <div
                  key={player.userId}
                  className={cn(
                    'flex items-center px-2.5 py-2 rounded-xl border transition-all',
                    isCashedOut
                      ? 'bg-success/5 border-success/20'
                      : 'bg-secondary/20 border-border/20 hover:bg-secondary/40'
                  )}
                >
                  <div className="flex-1 min-w-0 flex items-center gap-1.5">
                    <div className={cn(
                      'w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold shrink-0',
                      isCashedOut ? 'bg-success/20 text-success' : 'bg-primary/20 text-primary'
                    )}>
                      {player.username.charAt(0).toUpperCase()}
                    </div>
                    <span className="font-medium text-xs truncate">{player.username}</span>
                  </div>
                  <div className={cn('w-14 text-right font-mono text-xs font-bold', isCashedOut ? 'text-success' : 'text-muted-foreground/40')}>
                    {mult != null ? `${mult.toFixed(2)}x` : '—'}
                  </div>
                  <div className="w-20 text-right font-mono text-[11px] text-muted-foreground">
                    {formatCurrency(player.amountCents / 100)}
                  </div>
                </div>
              );
            })}
          </>
        )}

        {tab === 'leaders' && (
          <>
            <div className="flex text-[10px] font-bold text-muted-foreground uppercase tracking-wider px-2 pb-1">
              <div className="w-6">#</div>
              <div className="flex-1">Player</div>
              <div className="w-24 text-right">Best Win</div>
            </div>

            {leaderboard.length === 0 && (
              <div className="py-10 text-center text-muted-foreground text-sm">
                <div className="text-2xl mb-2">🏆</div>
                No wins yet
              </div>
            )}

            {leaderboard.slice(0, 20).map((entry, i) => (
              <div
                key={entry.id}
                className="flex items-center px-2.5 py-2 rounded-xl bg-secondary/20 border border-border/20 hover:bg-secondary/40 transition-colors"
              >
                <div className={cn(
                  'w-6 text-[11px] font-black mr-1',
                  i === 0 ? 'text-yellow-400' : i === 1 ? 'text-slate-300' : i === 2 ? 'text-amber-600' : 'text-muted-foreground'
                )}>
                  {i + 1}
                </div>
                <div className="flex-1 min-w-0 flex items-center gap-1.5">
                  <div className="w-5 h-5 rounded-full bg-warning/20 flex items-center justify-center text-[9px] font-bold text-warning shrink-0">
                    {entry.username.charAt(0).toUpperCase()}
                  </div>
                  <span className="font-medium text-xs truncate">{entry.username}</span>
                </div>
                <div className="w-24 text-right font-mono text-xs font-bold text-success flex items-center justify-end gap-1">
                  <TrendingUp className="w-3 h-3" />
                  +{formatCurrency(entry.profit)}
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </aside>
  );
}
