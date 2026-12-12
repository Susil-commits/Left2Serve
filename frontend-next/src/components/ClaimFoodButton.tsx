'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, ExternalLink } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { FoodListing } from '@/types';

interface ClaimFoodButtonProps {
  listing: FoodListing;
}

export function ClaimFoodButton({ listing }: ClaimFoodButtonProps) {
  const { user, token } = useAuth();
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [reservedId, setReservedId] = useState<number | null>(null);

  const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
  const spaUrl = process.env.NEXT_PUBLIC_SPA_URL || 'http://localhost:3000';

  const canClaimDirectly =
    user && (user.role === 'ngo' || user.role === 'volunteer') && listing.price <= 0 && listing.remaining > 0;

  const handleReserve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSubmitting(true);
    setError('');

    try {
      const res = await fetch(`${apiBase}/api/reservations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          food_listing_id: listing.id,
          quantity,
          notes: notes || undefined,
          payment_method: 'none',
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not complete reservation');
      }
      setReservedId(data.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Reservation failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (reservedId) {
    return (
      <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-emerald-900">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>Reservation #{reservedId} Requested</span>
        </div>
        <p className="text-xs text-emerald-800 leading-relaxed">
          The donor kitchen has been alerted. Track approval status and generate your QR pickup pass from your Pickups hub.
        </p>
        <Link
          href="/reservations"
          className="w-full inline-flex justify-center items-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-xs"
        >
          <span>Open My Pickups &amp; QR Pass</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {canClaimDirectly ? (
        <form onSubmit={handleReserve} className="space-y-3 p-4 bg-stone-50 rounded-2xl border border-stone-200">
          <div className="flex items-center justify-between gap-3">
            <label className="text-xs font-semibold text-slate-700">
              Quantity ({listing.unit})
            </label>
            <input
              type="number"
              min={1}
              max={listing.remaining}
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, Math.min(listing.remaining, Number(e.target.value) || 1)))}
              className="w-24 px-3 py-1.5 rounded-lg border border-stone-300 text-sm font-mono font-semibold text-center bg-white tabular-nums"
            />
          </div>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Pickup ETA or vehicle note (optional)"
            className="w-full px-3 py-2 rounded-xl border border-stone-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20"
          />
          {error && <p className="text-xs text-rose-600 font-semibold">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-sm shadow-xs transition-colors disabled:opacity-50"
          >
            <span>{submitting ? 'Reserving...' : `Reserve ${quantity} ${listing.unit}`}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      ) : !user ? (
        <Link
          href={`/login?redirect=/listings/${listing.id}`}
          className="w-full inline-flex justify-center items-center gap-2 py-3 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-sm shadow-xs transition-colors"
        >
          <span>Sign In as NGO / Volunteer to Reserve</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      ) : null}

      <a
        href={`${spaUrl}/food/${listing.id}`}
        className="w-full inline-flex justify-center items-center gap-1.5 py-2.5 px-4 rounded-xl bg-stone-100 hover:bg-stone-200 text-slate-700 font-semibold text-xs transition-colors"
      >
        <span>Open Live Chat &amp; Map Console</span>
        <ExternalLink className="w-3.5 h-3.5" />
      </a>
    </div>
  );
}
