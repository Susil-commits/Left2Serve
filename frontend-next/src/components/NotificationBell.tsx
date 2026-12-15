'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { connectSocketIO, getClientApiBase } from '@/lib/socket';

interface NotificationItem {
  id: number;
  type: string;
  title: string;
  message: string;
  data?: {
    listingId?: number;
    reservationId?: number;
  };
  is_read: boolean;
  created_at: string;
}

export function NotificationBell() {
  const { user, token } = useAuth();
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const apiBase = getClientApiBase();

  const fetchUnreadCount = useCallback(async () => {
    if (!token || !user || user.role === 'admin') return;
    try {
      const res = await fetch(`${apiBase}/api/notifications/unread-count`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setUnreadCount(Number(data.count || 0));
      }
    } catch {
      // Ignore network hiccup on background badge poll
    }
  }, [apiBase, token, user]);

  const fetchNotifications = useCallback(async () => {
    if (!token || !user || user.role === 'admin') return;
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/notifications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data: NotificationItem[] = await res.json();
        setItems(data);
        setUnreadCount(data.filter((n) => !n.is_read).length);
      }
    } catch {
      // Ignore transient error
    } finally {
      setLoading(false);
    }
  }, [apiBase, token, user]);

  useEffect(() => {
    if (!token || !user || user.role === 'admin') return;
    const initial = async () => {
      await fetchUnreadCount();
    };
    void initial();

    const sock = connectSocketIO(token, {
      onEvent: (eventName, payload) => {
        if (eventName === 'new_notification' && payload && typeof payload === 'object') {
          const item = payload as NotificationItem;
          setUnreadCount((c) => c + 1);
          setItems((prev) => (prev.some((n) => n.id === item.id) ? prev : [item, ...prev.slice(0, 29)]));
        }
      },
    });

    const timer = setInterval(() => {
      void fetchUnreadCount();
    }, 60000);

    return () => {
      sock?.close();
      clearInterval(timer);
    };
  }, [token, user, fetchUnreadCount]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener('mousedown', onDocClick);
    }
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  if (!user || user.role === 'admin') {
    return null;
  }

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      void fetchNotifications();
    }
  };

  const markAsRead = async (id: number) => {
    if (!token) return;
    try {
      const res = await fetch(`${apiBase}/api/notifications/${id}/read`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
        setUnreadCount((c) => Math.max(0, c - 1));
      }
    } catch {
      // Ignore error
    }
  };

  const markAllRead = async () => {
    if (!token) return;
    try {
      const res = await fetch(`${apiBase}/api/notifications/read-all`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
        setUnreadCount(0);
      }
    } catch {
      // Ignore error
    }
  };

  const deleteNotification = async (id: number) => {
    if (!token) return;
    try {
      const target = items.find((n) => n.id === id);
      const res = await fetch(`${apiBase}/api/notifications/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setItems((prev) => prev.filter((n) => n.id !== id));
        if (target && !target.is_read) {
          setUnreadCount((c) => Math.max(0, c - 1));
        }
      }
    } catch {
      // Ignore error
    }
  };

  const resolveLink = (item: NotificationItem) => {
    if (item.data?.reservationId) return '/reservations';
    if (item.data?.listingId) return `/listings/${item.data.listingId}`;
    return '/reservations';
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Notifications"
        className="relative p-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-slate-600 transition-colors"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold font-mono flex items-center justify-center tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl border border-stone-200 shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-stone-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-900">Alerts &amp; Updates</span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-mono font-bold">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-rose-600"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-stone-100">
            {loading ? (
              <div className="p-6 text-center text-xs text-slate-400">Loading alerts...</div>
            ) : items.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">You&apos;re all caught up.</div>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  className={`p-3.5 transition-colors ${item.is_read ? 'bg-white' : 'bg-rose-50/40'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={resolveLink(item)}
                      onClick={() => {
                        if (!item.is_read) void markAsRead(item.id);
                        setOpen(false);
                      }}
                      className="flex-1 min-w-0"
                    >
                      <div className="flex items-center gap-1.5">
                        {!item.is_read && <span className="w-1.5 h-1.5 rounded-full bg-rose-600 shrink-0" />}
                        <span className="text-xs font-bold text-slate-900 truncate">{item.title}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2 leading-relaxed">
                        {item.message}
                      </p>
                      <div className="text-[10px] font-mono text-slate-400 mt-1">
                        {new Date(item.created_at).toLocaleString()}
                      </div>
                    </Link>
                    <button
                      type="button"
                      onClick={() => deleteNotification(item.id)}
                      aria-label="Delete notification"
                      className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
