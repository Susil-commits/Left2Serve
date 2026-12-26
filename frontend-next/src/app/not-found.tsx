import Link from 'next/link';
import { Compass, Utensils } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-[65vh] flex items-center justify-center px-4 py-16">
      <div className="max-w-md w-full bg-white rounded-2xl border border-stone-200 p-8 text-center space-y-4">
        <div className="text-xs font-mono font-bold uppercase tracking-widest text-rose-600">404</div>
        <h1 className="text-2xl font-extrabold text-slate-900">Page or batch not found</h1>
        <p className="text-xs text-slate-500 leading-relaxed">
          This surplus drop may have been claimed, expired, or moved to a new address.
        </p>
        <div className="flex items-center justify-center gap-2.5 pt-2">
          <Link
            href="/listings"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
          >
            <Utensils className="w-3.5 h-3.5" />
            <span>Browse Live Surplus</span>
          </Link>
          <Link
            href="/browse"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-stone-200 hover:bg-stone-50 text-xs font-semibold text-slate-700"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Map Radar</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
