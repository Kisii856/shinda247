import { useEffect, useRef, useCallback, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { GameState } from '@/hooks/use-game-socket';

const K = 35_000;
const exp = (ms: number) => Math.exp(ms / K);

interface WinFlash {
  payoutCents: number;
  multiplier: number;
}

interface GameCanvasProps {
  gameState: GameState;
  countdown?: number | null;
  winFlash?: WinFlash | null;
}

export function GameCanvas({ gameState, countdown, winFlash }: GameCanvasProps) {
  const canvasRef    = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const pointsRef    = useRef<Array<{ t: number; m: number }>>([]);
  const flyStartRef  = useRef<number | null>(null);
  const rafRef       = useRef<number | null>(null);

  const [rocketPos, setRocketPos]       = useState({ x: -100, y: -100, angle: -45 });
  const [flashVisible, setFlashVisible] = useState(false);
  const [crashShake, setCrashShake]     = useState(false);

  const { phase, multiplier, crashedAt } = gameState;
  const displayMultiplier = phase === 'crashed' && crashedAt != null ? crashedAt : multiplier;
  const isCrashed = phase === 'crashed';
  const isFlying  = phase === 'flying';
  const isBetting = phase === 'betting';
  const isWaiting = phase === 'waiting';

  // Win flash
  useEffect(() => {
    if (!winFlash) return;
    setFlashVisible(true);
    const t = setTimeout(() => setFlashVisible(false), 1400);
    return () => clearTimeout(t);
  }, [winFlash]);

  // Crash shake
  useEffect(() => {
    if (!isCrashed) return;
    setCrashShake(true);
    const t = setTimeout(() => setCrashShake(false), 600);
    return () => clearTimeout(t);
  }, [isCrashed]);

  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W   = canvas.width;
    const H   = canvas.height;
    const pts = pointsRef.current;

    ctx.clearRect(0, 0, W, H);
    if (pts.length < 2) return;

    const lastPt = pts[pts.length - 1];
    const maxT   = Math.max(lastPt.t * 1.15, 6000);
    const maxM   = Math.max(lastPt.m * 1.35, 2.0);

    const pad = { l: 10, r: 20, t: 50, b: 30 };
    const plotW = W - pad.l - pad.r;
    const plotH = H - pad.t - pad.b;

    const toX = (t: number) => pad.l + (t / maxT) * plotW;
    const toY = (m: number) => H - pad.b - ((m - 1) / (maxM - 1)) * plotH;

    // Filled area under curve
    ctx.beginPath();
    ctx.moveTo(toX(pts[0].t), toY(pts[0].m));
    for (const pt of pts) ctx.lineTo(toX(pt.t), toY(pt.m));
    ctx.lineTo(toX(lastPt.t), H - pad.b);
    ctx.lineTo(toX(pts[0].t), H - pad.b);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, H - pad.b, 0, pad.t);
    if (isCrashed) {
      grad.addColorStop(0, 'rgba(239,68,68,0.0)');
      grad.addColorStop(1, 'rgba(239,68,68,0.18)');
    } else {
      grad.addColorStop(0, 'rgba(255,107,0,0.0)');
      grad.addColorStop(1, 'rgba(255,107,0,0.18)');
    }
    ctx.fillStyle = grad;
    ctx.fill();

    // Glow layers
    const lineColor = isCrashed ? '#ef4444' : '#ff6b00';
    const glowColor = isCrashed ? 'rgba(239,68,68,' : 'rgba(255,107,0,';
    [[10, `${glowColor}0.08)`], [5, `${glowColor}0.25)`], [2.5, lineColor]].forEach(([lw, color]) => {
      ctx.beginPath();
      ctx.moveTo(toX(pts[0].t), toY(pts[0].m));
      for (const pt of pts) ctx.lineTo(toX(pt.t), toY(pt.m));
      ctx.strokeStyle = color as string;
      ctx.lineWidth   = lw as number;
      ctx.lineJoin    = 'round';
      ctx.lineCap     = 'round';
      ctx.stroke();
    });

    // Rocket position
    const rx = toX(lastPt.t);
    const ry = toY(lastPt.m);
    let angle = -45;
    if (pts.length >= 5) {
      const prev = pts[pts.length - 5];
      const dx = toX(lastPt.t) - toX(prev.t);
      const dy = toY(lastPt.m) - toY(prev.m);
      angle = Math.atan2(dy, dx) * (180 / Math.PI);
    }
    setRocketPos({ x: rx, y: ry, angle });
  }, [isCrashed]);

  // Flying phase — RAF loop
  useEffect(() => {
    if (phase !== 'flying') {
      if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
      if (phase === 'waiting' || phase === 'betting') {
        pointsRef.current = [];
        flyStartRef.current = null;
        const canvas = canvasRef.current;
        if (canvas) canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
        setRocketPos({ x: -100, y: -100, angle: -45 });
      }
      if (phase === 'crashed') drawFrame();
      return;
    }

    pointsRef.current = [];
    flyStartRef.current = Date.now();

    const tick = () => {
      const elapsed = Date.now() - (flyStartRef.current ?? Date.now());
      const m = exp(elapsed);
      pointsRef.current.push({ t: elapsed, m });
      if (pointsRef.current.length > 3000) pointsRef.current.shift();
      drawFrame();
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
    };
  }, [phase, drawFrame]);

  // Resize canvas
  useEffect(() => {
    const container = containerRef.current;
    const canvas    = canvasRef.current;
    if (!container || !canvas) return;
    const resize = () => {
      const r = container.getBoundingClientRect();
      canvas.width  = r.width;
      canvas.height = r.height;
      drawFrame();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    return () => ro.disconnect();
  }, [drawFrame]);

  const countdownColor =
    countdown != null && countdown <= 1 ? 'text-destructive' :
    countdown != null && countdown <= 3 ? 'text-yellow-400' :
    'text-white';

  // Deterministic stars
  const stars = useMemo(() =>
    Array.from({ length: 55 }).map((_, i) => ({
      left:     `${(i * 17.31 + 3) % 100}%`,
      top:      `${(i * 23.71 + 7) % 100}%`,
      size:     (i % 3) + 1,
      opacity:  0.3 + (i % 5) * 0.1,
      delay:    `${(i * 0.37) % 3}s`,
      duration: `${2 + (i * 0.23) % 3}s`,
    })), []
  );

  // Phase-based overlay color
  const bgOverlay =
    isCrashed  ? 'rgba(239,68,68,0.06)' :
    isFlying   ? 'rgba(34,197,94,0.03)' :
    isBetting  ? 'rgba(59,130,246,0.05)' :
                 'transparent';

  return (
    <motion.div
      ref={containerRef}
      animate={crashShake ? { x: [0, -8, 8, -6, 6, -3, 3, 0] } : { x: 0 }}
      transition={{ duration: 0.5 }}
      className="relative w-full min-h-[340px] md:min-h-[440px] bg-[#060612] rounded-2xl border border-border/50 shadow-2xl overflow-hidden"
    >
      {/* Stars */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {stars.map((s, i) => (
          <div
            key={i}
            className="absolute rounded-full bg-white star"
            style={{
              left: s.left, top: s.top,
              width: `${s.size}px`, height: `${s.size}px`,
              opacity: s.opacity,
              '--delay': s.delay, '--duration': s.duration,
            } as React.CSSProperties}
          />
        ))}
      </div>

      {/* Phase-based tint overlay */}
      <motion.div
        className="absolute inset-0 pointer-events-none"
        animate={{ backgroundColor: bgOverlay }}
        transition={{ duration: 0.6 }}
      />

      {/* Exponential curve */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />

      {/* Rocket emoji at curve tip */}
      {(isFlying || isCrashed) && rocketPos.x > 0 && (
        <div
          className="absolute pointer-events-none select-none"
          style={{
            left:       rocketPos.x - 18,
            top:        rocketPos.y - 18,
            fontSize:   '32px',
            lineHeight: 1,
            transform:  `rotate(${rocketPos.angle + 90}deg)`,
            filter:     isCrashed
              ? 'grayscale(1) opacity(0.4)'
              : 'drop-shadow(0 0 10px rgba(255,107,0,0.9))',
            transition: 'filter 0.3s',
          }}
        >
          🚀
          {isFlying && (
            <div
              className="absolute top-full left-1/2 w-4 h-6 rounded-full animate-pulse"
              style={{
                background: 'linear-gradient(to bottom, #ff6b00, #ffcc00, transparent)',
                filter: 'blur(3px)',
                transform: 'translateX(-50%) rotate(180deg)',
              }}
            />
          )}
        </div>
      )}

      {/* Betting phase overlay — "Accepting Bets" */}
      {(isBetting || isWaiting) && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 pointer-events-none">
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            className={cn(
              'flex items-center gap-2 px-4 py-1.5 rounded-full border text-xs font-bold uppercase tracking-widest',
              isBetting
                ? 'bg-blue-500/10 border-blue-500/30 text-blue-400'
                : 'bg-secondary/50 border-border/40 text-muted-foreground'
            )}
          >
            <div className={cn(
              'w-1.5 h-1.5 rounded-full',
              isBetting ? 'bg-blue-400 animate-pulse' : 'bg-muted-foreground/50'
            )} />
            {isBetting ? 'Accepting Bets' : 'Preparing Next Round'}
          </motion.div>
        </div>
      )}

      {/* Central display */}
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <motion.span
          key={phase}
          className={cn(
            'font-mono font-black tracking-tighter select-none drop-shadow-2xl',
            isCrashed ? 'text-destructive text-7xl md:text-9xl' :
            isFlying  ? 'text-white text-6xl md:text-8xl' :
                        'text-white/25 text-5xl md:text-6xl'
          )}
          animate={isFlying ? { textShadow: [
            '0 0 20px rgba(255,255,255,0.3)',
            '0 0 45px rgba(255,255,255,0.7)',
            '0 0 20px rgba(255,255,255,0.3)',
          ] } : isCrashed ? { textShadow: [
            '0 0 30px rgba(239,68,68,0.8)',
            '0 0 10px rgba(239,68,68,0.3)',
          ] } : {}}
          transition={{ repeat: Infinity, duration: isFlying ? 1.5 : 0.4 }}
        >
          {displayMultiplier.toFixed(2)}x
        </motion.span>

        {isCrashed && (
          <motion.div
            initial={{ opacity: 0, scale: 0.7, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 20 }}
            className="mt-3 bg-destructive/20 text-destructive border border-destructive/40 px-6 py-2 rounded-full font-display font-black text-lg uppercase tracking-widest shadow-[0_0_40px_rgba(239,68,68,0.4)]"
          >
            CRASHED!
          </motion.div>
        )}

        {(isWaiting || isBetting) && (
          <div className="mt-4 flex flex-col items-center gap-2">
            {countdown != null && countdown > 0 ? (
              <>
                <motion.span
                  key={countdown}
                  initial={{ scale: 1.5, opacity: 0.4 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className={cn('font-mono font-black text-6xl drop-shadow-xl', countdownColor, countdown <= 1 && 'animate-pulse')}
                >
                  {countdown}s
                </motion.span>
                <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                  {isBetting ? 'Betting closes in' : 'Next round in'}
                </span>
              </>
            ) : (
              <div className="text-primary font-display font-bold text-base uppercase tracking-widest flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                {isBetting ? 'Place Your Bets!' : 'Next Round Soon'}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Win flash */}
      {flashVisible && winFlash && (
        <motion.div
          className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl pointer-events-none z-20"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 1, 0] }}
          transition={{ duration: 1.4, times: [0, 0.08, 0.65, 1] }}
          style={{ background: 'radial-gradient(ellipse at center, rgba(34,197,94,0.5) 0%, rgba(34,197,94,0.03) 70%)' }}
        >
          <motion.div
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.04, type: 'spring', stiffness: 350, damping: 20 }}
            className="flex flex-col items-center gap-2 bg-black/30 backdrop-blur-sm px-8 py-5 rounded-2xl border border-success/40"
          >
            <span className="text-success font-black text-2xl uppercase tracking-widest">WIN! ✅</span>
            <span className="font-mono font-black text-5xl text-success drop-shadow-lg leading-tight">
              +KES {(winFlash.payoutCents / 100).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span className="text-success/80 font-bold text-xl">at {winFlash.multiplier.toFixed(2)}x</span>
          </motion.div>
        </motion.div>
      )}

      {/* Ground line */}
      <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-border/40 to-transparent pointer-events-none" />
    </motion.div>
  );
}
