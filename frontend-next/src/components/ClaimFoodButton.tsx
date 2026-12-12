'use client';

import { useState } from 'react';
import Link from 'next/link';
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

  const canClaimDirectly = user && (user.role === 'ngo' || user.role === 'volunteer') && listing.price <= 0 && listing.remaining > 0;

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
      <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-center space-y-3">
        <div className="text-sm font-bold text-emerald-900">
          ✓ Reservation #{reservedId} Requested!
        </div>
        <p className="text-xs text-emerald-700">
          The donor has been notified. Open the coordination console for live chat and QR pickup pass.
        </p>
        <a
          href={`${spaUrl}/dashboard`}
          className="w-full inline-flex justify-center items-center py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs"
        >
          Open Pickup Dashboard & QR Pass →
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {canClaimDirectly ? (
        <form onSubmit={handleReserve} className="space-y-3 p-4 bg-slate-50 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between gap-3">
            <label className="text-xs font-bold text-slate-700">
              Quantity ({listing.unit})
            </label>
            <input
              type="number"
              min={1}
              max={listing.remaining}
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, Math.min(listing.remaining, Number(e.target.value) || 1)))}
              className="w-24 px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-semibold text-center bg-white"
            />
          </div>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Pickup ETA or vehicle note (optional)"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
          />
          {error && (
            <p className="text-xs text-red-600 font-semibold">{error}</p>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 px-6 rounded-2xl bg-red-500 hover:bg-red-600 text-white font-bold text-sm shadow-md transition-all disabled:opacity-50"
          >
            {submitting ? 'Reserving...' : `Reserve ${quantity} ${listing.unit} Now →`}
          </button>
        </form>
      ) : !user ? (
        <Link
          href={`/login?redirect=/listings/${listing.id}`}
          className="w-full inline-flex justify-center items-center py-3.5 px-6 rounded-2xl bg-red-500 hover:bg-red-600 text-white font-bold text-sm shadow-md transition-all"
        >
          Sign In as NGO / Volunteer to Claim →
        </Link>
      ) : null}

      <a
        href={`${spaUrl}/listings/${listing.id}`}
        className="w-full inline-flex justify-center items-center py-3 px-5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs transition-colors text-center"
      >
        Open in Interactive Map & Chat Console →
      </a>
    </div>
  );
}
