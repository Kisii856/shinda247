import { useState, useEffect, useRef } from 'react';
import { Topbar }            from '@/components/layout/topbar';
import { BottomNav }         from '@/components/layout/bottom-nav';
import { GameCanvas }        from '@/components/game/game-canvas';
import { GameControls }      from '@/components/game/game-controls';
import { HistoryPanel }      from '@/components/game/history-panel';
import { RoundHistoryStrip } from '@/components/game/round-history-strip';
import { RightSidebar }      from '@/components/layout/right-sidebar';
import { ChatDrawer }        from '@/components/game/chat-drawer';
import { useAuth }           from '@/contexts/AuthContext';
import { useGameSocket }     from '@/hooks/use-game-socket';

interface WinFlash {
  payoutCents: number;
  multiplier: number;
}

export default function Home() {
  const { token } = useAuth();
  const { gameState, activeBets, connected, send, countdown, chatMessages } = useGameSocket(token);
  const [winFlash, setWinFlash]     = useState<WinFlash | null>(null);
  const [chatOpen, setChatOpen]     = useState(false);
  const [chatUnread, setChatUnread] = useState(0);
  const prevMsgCount = useRef(0);

  useEffect(() => {
    if (chatOpen) {
      setChatUnread(0);
      prevMsgCount.current = chatMessages.length;
    } else {
      const newCount = chatMessages.length - prevMsgCount.current;
      if (newCount > 0) setChatUnread(n => n + newCount);
      prevMsgCount.current = chatMessages.length;
    }
  }, [chatMessages.length, chatOpen]);

  const handleWin = (flash: WinFlash) => {
    setWinFlash(flash);
    setTimeout(() => setWinFlash(null), 1500);
  };

  const openChat = () => {
    setChatOpen(true);
    setChatUnread(0);
    prevMsgCount.current = chatMessages.length;
  };

  return (
    <div className="flex flex-col h-screen w-full overflow-hidden bg-background text-foreground">
      <Topbar onChatOpen={openChat} chatUnread={chatUnread} />

      {/* Main content — no left sidebar */}
      <div className="flex-1 flex min-h-0 overflow-hidden">

        {/* Left/center scrollable area */}
        <div className="flex-1 overflow-y-auto min-w-0">
          <div className="flex flex-col lg:flex-row h-full min-h-0">

            {/* Primary column: canvas + strip + panel */}
            <div className="flex-1 flex flex-col gap-3 p-3 md:p-4 min-w-0 pb-24 md:pb-6 lg:pb-4">
              <GameCanvas gameState={gameState} countdown={countdown} winFlash={winFlash} />
              <RoundHistoryStrip currentHash={gameState.hash} currentRoundId={gameState.roundId} />

              {/* Bet controls — mobile/tablet only (desktop is in right column) */}
              <div className="lg:hidden">
                <GameControls
                  gameState={gameState}
                  activeBets={activeBets}
                  connected={connected}
                  send={send}
                  onWin={handleWin}
                />
              </div>

              <HistoryPanel activeBets={activeBets} />
            </div>

            {/* Right column — desktop only: bet panel + active bets sidebar */}
            <div className="hidden lg:flex flex-col w-80 xl:w-96 shrink-0 border-l border-border/50 h-full overflow-hidden">
              {/* Bet panel (top portion of right column) */}
              <div className="shrink-0 p-4 border-b border-border/50 bg-card/40">
                <GameControls
                  gameState={gameState}
                  activeBets={activeBets}
                  connected={connected}
                  send={send}
                  onWin={handleWin}
                  compact
                />
              </div>
              {/* Active bets / leaderboard (bottom fills remaining right column) */}
              <RightSidebar activeBets={activeBets} />
            </div>

          </div>
        </div>
      </div>

      <BottomNav onChatOpen={openChat} chatUnread={chatUnread} />

      <ChatDrawer
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        messages={chatMessages}
        send={send}
        connected={connected}
      />
    </div>
  );
}
