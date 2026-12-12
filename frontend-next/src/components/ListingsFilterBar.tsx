'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { MapPin, Search } from 'lucide-react';

interface FilterBarProps {
  initialSearch: string;
  initialCategory: string;
  initialSort: string;
  initialDietary: string;
  hasLocation: boolean;
}

const dietaryTags = ['Vegetarian', 'Vegan', 'Halal', 'Gluten-Free', 'Nut-Free'];

export function ListingsFilterBar({
  initialSearch,
  initialCategory,
  initialSort,
  initialDietary,
  hasLocation,
}: FilterBarProps) {
  const router = useRouter();
  const [search, setSearch] = useState(initialSearch);
  const [locating, setLocating] = useState(false);

  const navigateWith = (overrides: Record<string, string | null>) => {
    const params = new URLSearchParams();
    const state: Record<string, string> = {
      search,
      category: initialCategory,
      sort: initialSort,
      dietary: initialDietary,
    };

    for (const [k, v] of Object.entries(overrides)) {
      if (v === null || v === '') {
        delete state[k];
      } else {
        state[k] = v;
      }
    }

    for (const [k, v] of Object.entries(state)) {
      if (v) params.set(k, v);
    }
    router.push(`/listings?${params.toString()}`);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigateWith({ search });
  };

  const handleNearMe = () => {
    if (hasLocation) {
      navigateWith({ lat: null, lng: null, distance: null });
      return;
    }
    if (!navigator.geolocation) {
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const params = new URLSearchParams();
        if (search) params.set('search', search);
        if (initialCategory) params.set('category', initialCategory);
        if (initialSort) params.set('sort', initialSort);
        if (initialDietary) params.set('dietary', initialDietary);
        params.set('lat', pos.coords.latitude.toFixed(5));
        params.set('lng', pos.coords.longitude.toFixed(5));
        params.set('distance', '15');
        setLocating(false);
        router.push(`/listings?${params.toString()}`);
      },
      () => {
        setLocating(false);
      },
      { timeout: 6000 }
    );
  };

  return (
    <div className="mt-6 space-y-3 bg-white p-4 rounded-2xl border border-stone-200">
      <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search meals, bakeries, caterers, cuisines..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-stone-50 border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 focus:bg-white transition-colors"
          />
        </div>

        <select
          value={initialSort}
          onChange={(e) => navigateWith({ sort: e.target.value })}
          aria-label="Sort listings"
          className="px-3.5 py-2.5 rounded-xl bg-stone-50 border border-stone-200 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
        >
          <option value="">Sort: Latest Drops</option>
          <option value="expiring">Sort: Expiring Soon</option>
          <option value="quantity">Sort: Largest Quantity</option>
        </select>

        <button
          type="button"
          onClick={handleNearMe}
          disabled={locating}
          className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold border transition-colors ${
            hasLocation
              ? 'bg-emerald-600 text-white border-emerald-600'
              : 'bg-white text-slate-700 border-stone-200 hover:bg-stone-50'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>{locating ? 'Locating...' : hasLocation ? 'Within 15 km' : 'Near Me'}</span>
        </button>

        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
        >
          Apply
        </button>
      </form>

      <div className="flex flex-wrap gap-1.5 items-center pt-1">
        <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mr-1">
          Dietary:
        </span>
        {dietaryTags.map((tag) => {
          const active = initialDietary === tag;
          return (
            <button
              key={tag}
              type="button"
              onClick={() => navigateWith({ dietary: active ? null : tag })}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors border ${
                active
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-stone-50 text-slate-600 border-stone-200 hover:bg-stone-100'
              }`}
            >
              {tag}
            </button>
          );
        })}
      </div>
    </div>
  );
}
