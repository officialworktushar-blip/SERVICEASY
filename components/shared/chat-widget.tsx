'use client';

import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type ChatMessage = { role: 'user' | 'assistant'; content: string };

const SUGGESTIONS = [
  'How much does an ICU ambulance cost?',
  'Which ambulance should I book?',
  'How does live tracking work?'
];

const WELCOME: ChatMessage = {
  role: 'assistant',
  content:
    'Hi! I am the SERVICEASY assistant. Ask me about ambulance types, pricing, booking or live tracking.'
};

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [input, setInput] = useState('');
  const [pending, setPending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, open]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || pending) return;

    const nextMessages = [...messages, { role: 'user' as const, content: message }];
    setMessages(nextMessages);
    setInput('');
    setPending(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          history: nextMessages.slice(0, -1).slice(-10)
        })
      });
      const payload = (await response.json().catch(() => ({}))) as { reply?: string; error?: string };
      setMessages((current) => [
        ...current,
        {
          role: 'assistant',
          content: response.ok && payload.reply ? payload.reply : payload.error || 'Something went wrong. Please try again.'
        }
      ]);
    } catch {
      setMessages((current) => [
        ...current,
        { role: 'assistant', content: 'Assistant is unavailable right now. Please call our support line.' }
      ]);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      {open && (
        <div className="fixed bottom-[10.5rem] right-4 z-50 flex h-[26rem] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-2xl sm:right-6">
          <div className="flex items-center justify-between bg-navy px-4 py-3 text-white">
            <div>
              <p className="text-sm font-bold">SERVICEASY Assistant</p>
              <p className="text-xs text-navy-200">Ambulance info & booking help</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close chat"
              className="rounded-full p-1.5 text-white/80 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-surface/60 p-4">
            {messages.map((item, index) => (
              <div
                key={index}
                className={cn(
                  'max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed',
                  item.role === 'user'
                    ? 'ml-auto bg-emergency text-white'
                    : 'bg-white text-navy shadow-sm ring-1 ring-navy-100'
                )}
              >
                {item.content}
              </div>
            ))}
            {pending && (
              <div className="w-fit rounded-2xl bg-white px-3.5 py-2.5 text-sm text-navy-400 shadow-sm ring-1 ring-navy-100">
                Typing…
              </div>
            )}
          </div>

          {messages.length <= 1 && (
            <div className="flex flex-wrap gap-2 border-t border-navy-100 bg-white px-4 py-2">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => send(suggestion)}
                  className="rounded-full border border-navy-100 px-3 py-1 text-xs font-medium text-navy-600 transition hover:border-emergency hover:text-emergency"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}

          <form
            className="flex items-center gap-2 border-t border-navy-100 bg-white p-3"
            onSubmit={(event) => {
              event.preventDefault();
              send(input);
            }}
          >
            <Input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask about ambulances…"
              maxLength={1000}
              className="h-10 flex-1"
              aria-label="Chat message"
            />
            <Button type="submit" size="icon" variant="emergency" className="h-10 w-10 shrink-0" disabled={pending || !input.trim()}>
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={open ? 'Close chat assistant' : 'Open chat assistant'}
        className="fixed bottom-24 right-4 z-50 grid h-14 w-14 place-items-center rounded-full bg-emergency text-white shadow-xl transition hover:bg-emergency/90 sm:right-6"
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </button>
    </>
  );
}
