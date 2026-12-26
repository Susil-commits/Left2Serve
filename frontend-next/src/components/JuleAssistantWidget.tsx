'use client';

import { useState } from 'react';
import { Bot, Send, X } from 'lucide-react';
import { getClientApiBase } from '@/lib/socket';

interface Msg {
  role: 'user' | 'model';
  text: string;
}

export function JuleAssistantWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: 'model',
      text: 'Hello, I am Jule. Ask me about surplus listing guidelines, food safety windows, QR handovers, or proximity watchlists.',
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = input.trim();
    if (!prompt || sending) return;

    const history = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, { role: 'user', text: prompt }]);
    setInput('');
    setSending(true);

    try {
      const res = await fetch(`${getClientApiBase()}/api/ai/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: prompt, history }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          { role: 'model', text: data.error || 'Assistant is temporarily unavailable. Please try again shortly.' },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          { role: 'model', text: data.text || 'I could not generate a response for that query.' },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'model', text: 'Unable to reach the Left2Serve assistant right now.' },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50">
      {open ? (
        <div className="w-[330px] sm:w-[370px] h-[440px] bg-white rounded-2xl border border-stone-200 shadow-2xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-rose-600 flex items-center justify-center">
                <Bot className="w-4 h-4 text-white" />
              </span>
              <div>
                <div className="text-xs font-bold leading-none">Jule Operations Guide</div>
                <div className="text-[10px] text-slate-300 mt-0.5">Guarded Left2Serve AI Assistant</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close assistant"
              className="p-1 rounded-lg hover:bg-slate-800 text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-stone-50">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`p-2.5 rounded-xl text-xs leading-relaxed max-w-[88%] whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'ml-auto bg-slate-900 text-white'
                    : 'bg-white border border-stone-200 text-slate-800'
                }`}
              >
                {m.text}
              </div>
            ))}
            {sending && (
              <div className="text-[11px] font-mono text-slate-400 px-1">Thinking...</div>
            )}
          </div>

          <form onSubmit={handleSend} className="p-3 bg-white border-t border-stone-200 flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about food safety, pickups..."
              className="flex-1 px-3 py-2 rounded-xl border border-stone-200 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500/20"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open Jule AI Assistant"
          className="inline-flex items-center gap-2 px-4 py-3 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-lg transition-transform hover:scale-105"
        >
          <Bot className="w-4 h-4 text-rose-400" />
          <span>Ask Jule</span>
        </button>
      )}
    </div>
  );
}
