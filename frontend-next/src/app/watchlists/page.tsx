'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { AlertCircle, MapPin, Plus, Radio, Trash2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

interface Watchlist {
  id: number;
  keyword?: string;
  latitude: number;
  longitude: number;
  radius_km: number;
  created_at: string;
}

export default function WatchlistsPage() {
  const { user, token, loading: authLoading } = useAuth();
  const [watchlists, setWatchlists] = useState<Watchlist[]>([]);
  const [keyword, setKeyword] = useState('');
  const [latitude, setLatitude] = useState('12.9716');
  const [longitude, setLongitude] = useState('77.5946');
  const [radiusKm, setRadiusKm] = useState('10');
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');

  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';

  const loadWatchlists = useCallback(async () => {
    if (!token || !user || (user.role !== 'ngo' && user.role !== 'volunteer')) return;
    try {
      const res = await fetch(`${apiBase}/api/watchlists`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to load watchlists');
      setWatchlists(await res.json());
      setError('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to fetch watchlists');
    }
  }, [apiBase, token, user]);

  useEffect(() => {
    let active = true;
    const sync = async () => {
      if (authLoading || !active) return;
      await loadWatchlists();
    };
    void sync();
    return () => {
      active = false;
    };
  }, [authLoading, loadWatchlists]);

  const handleUseLocation = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(5));
        setLongitude(pos.coords.longitude.toFixed(5));
        setLocating(false);
      },
      () => setLocating(false),
      { timeout: 6000 }
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    setError('');
    try {
      const res = await fetch(`${apiBase}/api/watchlists`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          keyword: keyword.trim() || undefined,
          latitude: parseFloat(latitude),
          longitude: parseFloat(longitude),
          radius_km: parseFloat(radiusKm) || 10,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to create watchlist');
      setKeyword('');
      await loadWatchlists();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Create failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!token) return;
    try {
      const res = await fetch(`${apiBase}/api/watchlists/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        await loadWatchlists();
      }
    } catch {
      // ignore
    }
  };

  if (authLoading) {
    return <div className="max-w-4xl mx-auto px-4 py-16 text-center text-sm text-slate-500">Loading watchlists...</div>;
  }

  if (!user || (user.role !== 'ngo' && user.role !== 'volunteer')) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <Radio className="w-10 h-10 text-slate-300 mx-auto" />
        <h1 className="mt-4 text-xl font-bold text-slate-900">Proximity Watchlists</h1>
        <p className="mt-2 text-sm text-slate-500">
          Sign in with an NGO or Volunteer account to configure automated spatial alerts for nearby food drops.
        </p>
        <Link href="/login?redirect=/watchlists" className="mt-6 inline-flex px-5 py-2.5 rounded-xl bg-rose-600 text-white text-sm font-semibold">
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div>
        <div className="text-xs font-semibold uppercase tracking-wider text-rose-600">Spatial Alerting</div>
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight mt-1">Proximity Watchlists</h1>
        <p className="mt-1 text-sm text-slate-500">
          Receive instant Socket and Web Push alerts whenever matching surplus batches appear within your radius.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleCreate} className="bg-white rounded-2xl border border-stone-200 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">New Watchlist Rule</h2>
          <button
            type="button"
            onClick={handleUseLocation}
            disabled={locating}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-xs font-semibold text-slate-700"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>{locating ? 'Locating...' : 'Use Current GPS'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Keyword (optional, e.g. rice)"
            className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
          />
          <input
            type="number"
            step="any"
            required
            value={latitude}
            onChange={(e) => setLatitude(e.target.value)}
            placeholder="Latitude"
            className="px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm font-mono"
          />
          <input
            type="number"
            step="any"
            required
            value={longitude}
            onChange={(e) => setLongitude(e.target.value)}
            placeholder="Longitude"
            className="px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm font-mono"
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-700">Radius (km):</label>
            <input
              type="number"
              min="1"
              max="100"
              value={radiusKm}
              onChange={(e) => setRadiusKm(e.target.value)}
              className="w-20 px-3 py-1.5 rounded-lg border border-stone-200 text-sm font-mono text-center"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Create Watchlist'}</span>
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {watchlists.length === 0 ? (
          <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-xs text-slate-500">
            No proximity watchlists configured yet.
          </div>
        ) : (
          watchlists.map((w) => (
            <div key={w.id} className="bg-white rounded-xl border border-stone-200 p-4 flex items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-sm font-bold text-slate-900">
                  {w.keyword ? `Keyword: "${w.keyword}"` : 'All Surplus Categories'}
                </div>
                <div className="text-xs font-mono text-slate-500 tabular-nums">
                  Center: {Number(w.latitude).toFixed(4)}, {Number(w.longitude).toFixed(4)} · Radius: {w.radius_km} km
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(w.id)}
                className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                aria-label="Delete watchlist"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
