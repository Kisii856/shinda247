import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Send, MessageSquare, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ChatMessage } from '@/hooks/use-game-socket';
import { useAuth } from '@/contexts/AuthContext';

interface ChatDrawerProps {
  open:     boolean;
  onClose:  () => void;
  messages: ChatMessage[];
  send:     (type: string, data?: unknown) => void;
  connected: boolean;
}

export function ChatDrawer({ open, onClose, messages, send, connected }: ChatDrawerProps) {
  const { username } = useAuth();
  const [text, setText]     = useState('');
  const bottomRef           = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  const handleSend = () => {
    const trimmed = text.trim();
    if (!trimmed || !connected) return;
    send('chat', { text: trimmed });
    setText('');
  };

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-40 bg-black/40 md:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />

          <motion.aside
            className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-sm bg-card border-l border-border/50 flex flex-col shadow-2xl"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 35 }}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-border/50 bg-secondary/20 shrink-0">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-primary" />
                <span className="font-display font-bold text-sm uppercase tracking-wider">Live Chat</span>
                <div className={cn('w-2 h-2 rounded-full', connected ? 'bg-success animate-pulse' : 'bg-destructive')} />
              </div>
              <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2 min-h-0">
              {messages.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full gap-3 text-muted-foreground">
                  <MessageSquare className="w-10 h-10 opacity-30" />
                  <p className="text-sm">No messages yet. Say hello!</p>
                </div>
              )}
              {messages.map((msg, i) => {
                const isMe = msg.username === username;
                const time = new Date(msg.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                return (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={cn('flex gap-2', isMe && 'flex-row-reverse')}
                  >
                    <div className={cn(
                      'w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5',
                      isMe ? 'bg-primary/20 text-primary' : 'bg-secondary text-foreground'
                    )}>
                      {msg.username.slice(0, 2).toUpperCase()}
                    </div>
                    <div className={cn('flex flex-col gap-0.5 max-w-[75%]', isMe && 'items-end')}>
                      <div className={cn('flex items-center gap-1.5 text-[10px] text-muted-foreground', isMe && 'flex-row-reverse')}>
                        <span className="font-bold">{isMe ? 'You' : msg.username}</span>
                        <span>{time}</span>
                      </div>
                      <div className={cn(
                        'px-3 py-2 rounded-2xl text-sm leading-snug break-words',
                        isMe
                          ? 'bg-primary/20 text-foreground rounded-tr-sm'
                          : 'bg-secondary/60 text-foreground rounded-tl-sm'
                      )}>
                        {msg.text}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
              <div ref={bottomRef} />
            </div>

            <div className="px-3 py-3 border-t border-border/50 shrink-0">
              {!username ? (
                <div className="flex items-center justify-center gap-2 py-2 text-sm text-muted-foreground bg-secondary/30 rounded-xl">
                  <Lock className="w-4 h-4" />
                  Log in to chat
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    value={text}
                    onChange={e => setText(e.target.value)}
                    onKeyDown={handleKey}
                    maxLength={200}
                    placeholder="Type a message..."
                    className="flex-1 bg-background border border-border/50 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-primary/50 placeholder:text-muted-foreground/50"
                  />
                  <button
                    onClick={handleSend}
                    disabled={!text.trim() || !connected}
                    className="w-9 h-9 rounded-xl bg-primary/20 hover:bg-primary/30 border border-primary/30 flex items-center justify-center text-primary transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
