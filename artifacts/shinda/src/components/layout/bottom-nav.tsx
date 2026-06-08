import { Link, useLocation } from 'wouter';
import { Home, History, Users, UserCircle, MessageSquare } from 'lucide-react';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { href: '/',        label: 'Home',    icon: Home },
  { href: '/history', label: 'History', icon: History },
  { href: '/players', label: 'Players', icon: Users },
  { href: '/profile', label: 'Profile', icon: UserCircle },
];

interface BottomNavProps {
  onChatOpen?: () => void;
  chatUnread?: number;
}

export function BottomNav({ onChatOpen, chatUnread = 0 }: BottomNavProps) {
  const [location] = useLocation();

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-card border-t border-border/50 backdrop-blur-sm">
      <div className="flex items-center justify-around px-2 py-1 safe-area-inset-bottom">
        {NAV_ITEMS.map(item => {
          const isActive = location === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex flex-col items-center gap-0.5 px-3 py-2 rounded-xl transition-colors min-w-0',
                isActive ? 'text-primary' : 'text-muted-foreground'
              )}
            >
              <item.icon className={cn('w-5 h-5', isActive && 'fill-primary/20')} />
              <span className="text-[10px] font-bold">{item.label}</span>
            </Link>
          );
        })}

        <button
          onClick={onChatOpen}
          className="flex flex-col items-center gap-0.5 px-3 py-2 rounded-xl transition-colors min-w-0 text-muted-foreground hover:text-foreground relative"
        >
          <div className="relative">
            <MessageSquare className="w-5 h-5" />
            {chatUnread > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[14px] h-[14px] rounded-full bg-primary text-white text-[9px] font-black flex items-center justify-center px-0.5">
                {chatUnread > 9 ? '9+' : chatUnread}
              </span>
            )}
          </div>
          <span className="text-[10px] font-bold">Chat</span>
        </button>
      </div>
    </nav>
  );
}
