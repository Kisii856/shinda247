import { useState, useEffect } from 'react';
import { Link, useLocation } from 'wouter';
import { Wallet, Plus, MessageSquare, HelpCircle, Home, History, Users, UserCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatCurrency, cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { DepositModal } from '@/components/game/deposit-modal';

const NAV_TABS = [
  { href: '/',        label: 'Home',    icon: Home },
  { href: '/history', label: 'History', icon: History },
  { href: '/players', label: 'Players', icon: Users },
  { href: '/profile', label: 'Profile', icon: UserCircle },
];

interface TopbarProps {
  onChatOpen?: () => void;
  chatUnread?: number;
}

export function Topbar({ onChatOpen, chatUnread = 0 }: TopbarProps) {
  const [location] = useLocation();
  const { username, balanceCents, token, refreshBalance } = useAuth();
  const [showDeposit, setShowDeposit] = useState(false);

  useEffect(() => {
    if (token) refreshBalance();
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  const isZeroBalance = balanceCents === 0;

  return (
    <>
      <header className="h-14 w-full bg-card border-b border-border/50 flex items-center px-3 md:px-5 z-20 shrink-0 gap-2 md:gap-4">

        {/* Logo */}
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xl leading-none select-none">🚀</span>
          <span className="font-display font-black text-base text-foreground hidden sm:block tracking-tight">
            SHINDA <span className="text-primary">24/7</span>
          </span>
        </div>

        {/* Nav tabs — desktop center */}
        <nav className="hidden md:flex items-center gap-0.5 flex-1 justify-center">
          {NAV_TABS.map(tab => {
            const isActive = location === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={cn(
                  'flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-bold transition-colors whitespace-nowrap',
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                )}
              >
                <tab.icon className="w-4 h-4" />
                {tab.label}
              </Link>
            );
          })}
        </nav>

        {/* Right section */}
        <div className="flex items-center gap-1.5 md:gap-2 shrink-0 ml-auto">

          {/* Balance pill */}
          <div className={cn(
            'flex items-center bg-background rounded-xl p-1 pr-2.5 border gap-1.5 shrink-0',
            isZeroBalance ? 'border-primary/40' : 'border-border/50'
          )}>
            <div className="bg-secondary p-1.5 rounded-lg">
              <Wallet className="w-3 h-3 text-primary" />
            </div>
            <div className="flex flex-col leading-none">
              <span className="text-[8px] uppercase text-muted-foreground font-bold tracking-wider">Balance</span>
              <span className="font-mono font-bold text-xs text-foreground">
                KES {formatCurrency(balanceCents / 100)}
              </span>
            </div>
          </div>

          {/* Deposit — pulses when zero */}
          <Button
            size="sm"
            className={cn(
              'flex gap-1.5 shrink-0 h-8 px-2.5 text-xs text-white font-bold',
              'bg-success hover:bg-success/90',
              isZeroBalance && 'animate-pulse shadow-[0_0_12px_rgba(34,197,94,0.5)]'
            )}
            onClick={() => setShowDeposit(true)}
          >
            <Plus className="w-3 h-3" />
            <span>{isZeroBalance ? 'Add Funds →' : 'Deposit'}</span>
          </Button>

          {/* Chat icon */}
          <button
            onClick={onChatOpen}
            className="relative p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
            title="Live Chat"
          >
            <MessageSquare className="w-4 h-4 md:w-5 md:h-5" />
            {chatUnread > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] rounded-full bg-primary text-white text-[9px] font-black flex items-center justify-center px-0.5">
                {chatUnread > 9 ? '9+' : chatUnread}
              </span>
            )}
          </button>

          {/* Help */}
          <button
            className="hidden sm:flex p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
            title="Help & Support"
          >
            <HelpCircle className="w-4 h-4 md:w-5 md:h-5" />
          </button>

          {/* Avatar + name */}
          <div className="hidden lg:flex items-center gap-2 pl-2 border-l border-border/50 ml-1">
            <div className="w-7 h-7 rounded-full overflow-hidden border-2 border-primary/50 p-0.5 bg-background shrink-0">
              <img
                src={`${import.meta.env.BASE_URL}images/avatar.png`}
                alt="avatar"
                className="w-full h-full object-cover rounded-full"
                onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
              />
            </div>
            <span className="text-sm font-bold text-foreground font-display truncate max-w-[90px]">
              {username ?? 'Player'}
            </span>
          </div>
        </div>
      </header>

      {showDeposit && <DepositModal onClose={() => setShowDeposit(false)} />}
    </>
  );
}
