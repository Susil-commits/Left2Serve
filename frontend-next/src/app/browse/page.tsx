'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { Compass, ExternalLink, MapPin, Navigation, Route, Search, Utensils } from 'lucide-react';
import { getClientApiBase } from '@/lib/socket';
import { FoodListing } from '@/types';

const CATEGORIES = ['all', 'restaurant', 'hotel', 'caterer', 'event', 'household'];

export default function BrowseMapPage() {
  const [listings, setListings] = useState<FoodListing[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [radiusKm, setRadiusKm] = useState(15);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [geoMessage, setGeoMessage] = useState('');
  const [routeIds, setRouteIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);

  const apiBase = getClientApiBase();

  const loadListings = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ limit: '48' });
      if (category !== 'all') qs.set('category', category);
      if (search.trim()) qs.set('search', search.trim());
      if (coords) {
        qs.set('lat', coords.lat.toFixed(6));
        qs.set('lng', coords.lng.toFixed(6));
        qs.set('distance', String(radiusKm));
      }

      const res = await fetch(`${apiBase}/api/listings?${qs.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      const rows: FoodListing[] = data.listings || [];
      setListings(rows);
      if (rows.length > 0 && !rows.some((r) => r.id === selectedId)) {
        setSelectedId(rows[0].id);
      }
    } catch {
      // Offline / transient network error
    } finally {
      setLoading(false);
    }
  }, [apiBase, category, search, coords, radiusKm, selectedId]);

  useEffect(() => {
    const start = async () => {
      await loadListings();
    };
    void start();
  }, [loadListings]);

  const detectLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoMessage('Browser geolocation unavailable.');
      return;
    }
    setGeoMessage('Acquiring GPS lock...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGeoMessage(`Anchored near ${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)}`);
      },
      () => {
        setGeoMessage('Location permission denied — showing all geo-tagged batches.');
      },
      { enableHighAccuracy: false, timeout: 6000 }
    );
  };

  const geoListings = useMemo(
    () => listings.filter((l) => typeof l.latitude === 'number' && typeof l.longitude === 'number'),
    [listings]
  );

  const mapCenter = useMemo(() => {
    if (coords) return coords;
    if (geoListings.length > 0) {
      const sumLat = geoListings.reduce((acc, l) => acc + (l.latitude || 0), 0);
      const sumLng = geoListings.reduce((acc, l) => acc + (l.longitude || 0), 0);
      return { lat: sumLat / geoListings.length, lng: sumLng / geoListings.length };
    }
    return { lat: 12.9716, lng: 77.5946 };
  }, [coords, geoListings]);

  const plottedPins = useMemo(() => {
    const maxSpan = Math.max(
      0.03,
      ...geoListings.map((l) =>
        Math.max(Math.abs((l.latitude || mapCenter.lat) - mapCenter.lat), Math.abs((l.longitude || mapCenter.lng) - mapCenter.lng))
      )
    );

    return geoListings.map((l) => {
      const dx = ((l.longitude || mapCenter.lng) - mapCenter.lng) / maxSpan;
      const dy = ((l.latitude || mapCenter.lat) - mapCenter.lat) / maxSpan;
      const x = Math.min(92, Math.max(8, 50 + dx * 40));
      const y = Math.min(92, Math.max(8, 50 - dy * 40));
      return { listing: l, x, y };
    });
  }, [geoListings, mapCenter]);

  const selected = useMemo(
    () => listings.find((l) => l.id === selectedId) || listings[0] || null,
    [listings, selectedId]
  );

  const toggleRouteStop = (id: number) => {
    setRouteIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const routeStops = useMemo(
    () =>
      routeIds
        .map((id) => geoListings.find((l) => l.id === id))
        .filter((x): x is FoodListing => Boolean(x)),
    [routeIds, geoListings]
  );

  const multiStopUrl = useMemo(() => {
    if (routeStops.length < 2) return '';
    const last = routeStops[routeStops.length - 1];
    const waypoints = routeStops
      .slice(0, -1)
      .map((s) => `${s.latitude},${s.longitude}`)
      .join('|');
    const origin = coords ? `&origin=${coords.lat},${coords.lng}` : '';
    return `https://www.google.com/maps/dir/?api=1${origin}&destination=${last.latitude},${last.longitude}&waypoints=${encodeURIComponent(waypoints)}`;
  }, [routeStops, coords]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-rose-600">Spatial Dispatch</div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight mt-1">Surplus Map &amp; Proximity Radar</h1>
          <p className="text-sm text-slate-500 mt-1">
            Inspect active donor kitchens relative to your pickup route using PostGIS spatial indexing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={detectLocation}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>{coords ? 'Refresh GPS' : 'Use My Location'}</span>
          </button>
          {coords && (
            <button
              type="button"
              onClick={() => {
                setCoords(null);
                setGeoMessage('');
              }}
              className="px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-slate-600 hover:bg-stone-50"
            >
              Reset Filter
            </button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col lg:flex-row lg:items-center gap-4">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter meals, kitchen names, or neighborhoods..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-stone-200 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                category === c ? 'bg-rose-600 text-white' : 'bg-stone-100 text-slate-600 hover:bg-stone-200'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {coords && (
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-semibold text-slate-600">Radius:</span>
            <select
              value={radiusKm}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
              className="px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs font-mono bg-white"
            >
              {[5, 10, 15, 25, 50].map((km) => (
                <option key={km} value={km}>
                  {km} km
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {geoMessage && <div className="text-xs font-mono text-slate-500 px-1">{geoMessage}</div>}

      {routeStops.length > 0 && (
        <div className="bg-slate-900 text-white rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <Route className="w-4 h-4 text-rose-400 shrink-0" />
            <span>
              <strong className="font-mono">{routeStops.length}</strong> stop{routeStops.length === 1 ? '' : 's'} queued for volunteer pickup route
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRouteIds([])}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
            >
              Clear
            </button>
            {multiStopUrl ? (
              <a
                href={multiStopUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-semibold text-white"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Multi-Stop Route</span>
              </a>
            ) : (
              <span className="text-[11px] text-slate-400">Select 1 more stop for directions</span>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-stone-200 p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-slate-800">
              <Compass className="w-4 h-4 text-rose-600" />
              <span>Active Coordinate Grid ({plottedPins.length} mapped)</span>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              Center: {mapCenter.lat.toFixed(3)}, {mapCenter.lng.toFixed(3)}
            </span>
          </div>

          <div className="relative w-full h-80 sm:h-96 rounded-xl bg-stone-50 border border-stone-200 overflow-hidden">
            <svg viewBox="0 0 100 100" className="w-full h-full" preserveAspectRatio="none">
              <defs>
                <pattern id="grid" width="10" height="10" patternUnits="userSpaceOnUse">
                  <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#e7e5e4" strokeWidth="0.4" />
                </pattern>
              </defs>
              <rect width="100" height="100" fill="url(#grid)" />
              <circle cx="50" cy="50" r="18" fill="none" stroke="#fda4af" strokeWidth="0.4" strokeDasharray="1.5 1.5" />
              <circle cx="50" cy="50" r="36" fill="none" stroke="#fecdd3" strokeWidth="0.4" strokeDasharray="1.5 1.5" />
              {coords && <circle cx="50" cy="50" r="2.2" fill="#0f172a" />}
            </svg>

            {plottedPins.map(({ listing, x, y }) => {
              const active = selected?.id === listing.id;
              return (
                <button
                  key={listing.id}
                  type="button"
                  onClick={() => setSelectedId(listing.id)}
                  style={{ left: `${x}%`, top: `${y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 transition-transform ${
                    active ? 'z-20 scale-110' : 'z-10 hover:scale-105'
                  }`}
                  title={`${listing.title} (${listing.remaining} ${listing.unit})`}
                >
                  <span
                    className={`px-2 py-1 rounded-full text-[10px] font-mono font-bold shadow-sm border flex items-center gap-1 whitespace-nowrap ${
                      active
                        ? 'bg-rose-600 text-white border-rose-700'
                        : 'bg-white text-slate-800 border-stone-300'
                    }`}
                  >
                    <MapPin className="w-3 h-3" />
                    <span>{listing.remaining}</span>
                  </span>
                </button>
              );
            })}

            {!loading && plottedPins.length === 0 && (
              <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-400">
                No coordinate-tagged batches match your current filters.
              </div>
            )}
          </div>

          {selected && (
            <div className="mt-4 pt-4 border-t border-stone-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">{selected.title}</span>
                  <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 text-[11px] font-mono font-semibold">
                    {selected.remaining} {selected.unit}
                  </span>
                  {typeof selected.distance_km === 'number' && (
                    <span className="text-[11px] font-mono text-slate-500">{selected.distance_km.toFixed(1)} km</span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">{selected.pickup_address}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {typeof selected.latitude === 'number' && typeof selected.longitude === 'number' && (
                  <>
                    <button
                      type="button"
                      onClick={() => toggleRouteStop(selected.id)}
                      className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl border text-xs font-semibold ${
                        routeIds.includes(selected.id)
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-stone-200 hover:bg-stone-50'
                      }`}
                    >
                      <Route className="w-3.5 h-3.5" />
                      <span>{routeIds.includes(selected.id) ? 'In Route' : 'Add Stop'}</span>
                    </button>
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${selected.latitude}&mlon=${selected.longitude}#map=16/${selected.latitude}/${selected.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-stone-200 hover:bg-stone-50 text-xs font-semibold text-slate-700"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>OpenStreetMap</span>
                    </a>
                  </>
                )}
                <Link
                  href={`/listings/${selected.id}`}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                >
                  Inspect &amp; Claim
                </Link>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-3 max-h-[540px] overflow-y-auto pr-1">
          {loading ? (
            <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center text-xs text-slate-400">
              Scanning live surplus locations...
            </div>
          ) : listings.length === 0 ? (
            <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center">
              <Utensils className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="mt-2 text-xs font-semibold text-slate-700">No batches found nearby</p>
            </div>
          ) : (
            listings.map((item) => {
              const active = selected?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left p-4 rounded-2xl border transition-all ${
                    active
                      ? 'bg-white border-rose-300 ring-1 ring-rose-500/20 shadow-xs'
                      : 'bg-white border-stone-200 hover:bg-stone-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-sm text-slate-900">{item.title}</div>
                    <span className="px-2 py-0.5 rounded bg-stone-100 text-slate-700 text-[11px] font-mono font-semibold shrink-0">
                      {item.remaining} {item.unit}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1 line-clamp-1">{item.pickup_address}</div>
                  <div className="flex items-center justify-between mt-2 text-[11px] text-slate-400 font-mono">
                    <span className="uppercase">{item.category}</span>
                    {typeof item.distance_km === 'number' && <span>{item.distance_km.toFixed(1)} km away</span>}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
