'use client';

import { useState, useEffect } from 'react';
import { Bell, BellOff } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

export function PushOptIn() {
  const { user, token } = useAuth();
  const [status, setStatus] = useState<'idle' | 'subscribed' | 'unsupported' | 'busy'>('idle');

  useEffect(() => {
    let active = true;
    const checkSubscription = async () => {
      if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
        if (active) setStatus('unsupported');
        return;
      }
      if (Notification.permission === 'granted') {
        const reg = await navigator.serviceWorker.getRegistration('/sw.js');
        if (reg) {
          const sub = await reg.pushManager.getSubscription();
          if (sub && active) {
            setStatus('subscribed');
          }
        }
      }
    };
    void checkSubscription();
    return () => {
      active = false;
    };
  }, []);

  if (!user || !token || status === 'unsupported' || (user.role !== 'ngo' && user.role !== 'volunteer')) {
    return null;
  }

  const handleToggle = async () => {
    if (status === 'busy') return;
    setStatus('busy');
    const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';

    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      const existing = await reg.pushManager.getSubscription();

      if (existing && status === 'subscribed') {
        await fetch(`${apiBase}/api/notifications/subscribe?endpoint=${encodeURIComponent(existing.endpoint)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        await existing.unsubscribe();
        setStatus('idle');
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setStatus('idle');
        return;
      }

      const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      let subPayload: Record<string, unknown>;
      if (vapidPublicKey) {
        const padding = '='.repeat((4 - (vapidPublicKey.length % 4)) % 4);
        const base64 = (vapidPublicKey + padding).replace(/-/g, '+').replace(/_/g, '/');
        const rawData = window.atob(base64);
        const outputArray = new Uint8Array(rawData.length);
        for (let i = 0; i < rawData.length; ++i) {
          outputArray[i] = rawData.charCodeAt(i);
        }
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: outputArray,
        });
        subPayload = sub.toJSON() as Record<string, unknown>;
      } else {
        subPayload = {
          endpoint: `browser://local/${user.id}`,
          keys: {},
          mode: 'local-sw',
        };
      }

      await fetch(`${apiBase}/api/notifications/subscribe`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(subPayload),
      });

      setStatus('subscribed');
    } catch {
      setStatus('idle');
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      title={status === 'subscribed' ? 'Push alerts enabled' : 'Enable nearby food drop alerts'}
      className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
        status === 'subscribed'
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
          : 'bg-white text-slate-600 border-stone-200 hover:bg-stone-100'
      }`}
    >
      {status === 'subscribed' ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
      <span>{status === 'subscribed' ? 'Alerts On' : 'Alerts'}</span>
    </button>
  );
}
