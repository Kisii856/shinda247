import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { ShieldCheck } from 'lucide-react';
import { VerifyModal } from './verify-modal';

interface HistoryItem {
  id: number;
  crashPoint: number | null;
  hash: string;
  prevHash?: string | null;
}

interface RoundHistoryStripProps {
  currentHash?: string;
  currentRoundId?: number;
}

export function RoundHistoryStrip({ currentHash, currentRoundId }: RoundHistoryStripProps) {
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [verifyItem, setVerifyItem] = useState<HistoryItem | null>(null);
  const prevFirstId = useRef<number | null>(null);

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const res = await fetch('/api/game/history?limit=15');
        if (res.ok) {
          const data: HistoryItem[] = await res.json();
          setHistory(data);
        }
      } catch {}
    };
    fetchHistory();
    const iv = setInterval(fetchHistory, 4000);
    return () => clearInterval(iv);
  }, []);

  // Track new entry for animation
  useEffect(() => {
    if (history.length > 0) {
      prevFirstId.current = history[0].id;
    }
  }, [history]);

  return (
    <div className="flex items-center gap-2 py-0.5">
      <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest shrink-0">Recent</span>

      <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none flex-1">
        <AnimatePresence mode="popLayout" initial={false}>
          {history.slice(0, 14).map(round => {
            const m = (round.crashPoint ?? 100) / 100;
            const colorClass =
              m < 1.5
                ? 'text-destructive bg-destructive/10 border-destructive/25 hover:bg-destructive/20'
                : m < 2.0
                ? 'text-yellow-400 bg-yellow-400/10 border-yellow-400/25 hover:bg-yellow-400/20'
                : m < 5.0
                ? 'text-warning bg-warning/10 border-warning/25 hover:bg-warning/20'
                : 'text-success bg-success/10 border-success/25 hover:bg-success/20';
            return (
              <motion.button
                key={round.id}
                layout
                initial={{ opacity: 0, scale: 0.6, x: -16 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                onClick={() => setVerifyItem(round)}
                title={`Round #${round.id} — click to verify`}
                className={cn(
                  'px-2.5 py-0.5 rounded-full font-mono text-xs font-bold border shrink-0 cursor-pointer transition-colors',
                  colorClass
                )}
              >
                {m.toFixed(2)}x
              </motion.button>
            );
          })}
        </AnimatePresence>
      </div>

      {/* Provably Fair badge */}
      <button
        onClick={() =>
          currentHash
            ? setVerifyItem({ id: currentRoundId ?? 0, crashPoint: null, hash: currentHash })
            : undefined
        }
        className="shrink-0 flex items-center gap-1 text-[10px] font-bold text-success/70 hover:text-success bg-success/5 hover:bg-success/10 border border-success/20 px-2 py-1 rounded-lg transition-colors whitespace-nowrap"
        title="Verify this round is provably fair"
      >
        <ShieldCheck className="w-3 h-3" />
        <span>Provably Fair</span>
      </button>

      {verifyItem && (
        <VerifyModal round={verifyItem} onClose={() => setVerifyItem(null)} />
      )}
    </div>
  );
}
