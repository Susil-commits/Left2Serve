'use client';

import { useState, useEffect, useCallback } from 'react';
import { Send } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { connectSocketIO, getClientApiBase, SocketHandle } from '@/lib/socket';

interface ChatMsg {
  id: number;
  reservation_id: number;
  sender_id: number;
  sender_name?: string;
  content: string;
  created_at: string;
}

export function ReservationChatPanel({ reservationId }: { reservationId: number }) {
  const { user, token } = useAuth();
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const apiBase = getClientApiBase();

  const loadMessages = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${apiBase}/api/chat/${reservationId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data: ChatMsg[] = await res.json();
      setMessages(data);
    } catch {
      // Ignore transient poll errors
    }
  }, [apiBase, reservationId, token]);

  useEffect(() => {
    const start = async () => {
      await loadMessages();
    };
    void start();

    let sock: SocketHandle | null = null;
    sock = connectSocketIO(token, {
      onConnect: () => {
        sock?.emit('join_reservation', reservationId);
      },
      onEvent: (eventName, payload) => {
        if (eventName === 'new_message' && payload && typeof payload === 'object') {
          const msg = payload as ChatMsg;
          if (msg.reservation_id === reservationId) {
            setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          }
        }
      },
    });

    const timer = setInterval(() => {
      void loadMessages();
    }, 15000);

    return () => {
      sock?.close();
      clearInterval(timer);
    };
  }, [loadMessages, reservationId, token]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !draft.trim()) return;
    setSending(true);
    setError('');
    try {
      const res = await fetch(`${apiBase}/api/chat/${reservationId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ content: draft.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Message failed to send');
      }
      setDraft('');
      setMessages((prev) => [...prev, data]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to send message');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mt-4 pt-4 border-t border-stone-200 space-y-3">
      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
        Pickup Coordination Chat
      </div>

      {error && (
        <div className="text-[11px] font-semibold text-rose-600">{error}</div>
      )}

      <div className="max-h-52 overflow-y-auto space-y-2 bg-stone-50 rounded-xl border border-stone-200 p-3">
        {messages.length === 0 ? (
          <div className="text-xs text-slate-400 text-center py-4">
            No messages yet. Coordinate arrival time or loading dock instructions here.
          </div>
        ) : (
          messages.map((m) => {
            const isMine = m.sender_id === user?.id;
            return (
              <div
                key={m.id}
                className={`p-2.5 rounded-xl text-xs max-w-[85%] ${
                  isMine
                    ? 'ml-auto bg-slate-900 text-white'
                    : 'bg-white border border-stone-200 text-slate-800'
                }`}
              >
                <div className={`text-[10px] font-semibold mb-0.5 ${isMine ? 'text-slate-300' : 'text-slate-500'}`}>
                  {m.sender_name || (isMine ? 'You' : `User #${m.sender_id}`)}
                </div>
                <p className="leading-relaxed">{m.content}</p>
              </div>
            );
          })
        )}
      </div>

      <form onSubmit={handleSend} className="flex gap-2">
        <input
          type="text"
          maxLength={2000}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message partner about pickup..."
          className="flex-1 px-3 py-2 rounded-xl border border-stone-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Send</span>
        </button>
      </form>
    </div>
  );
}
