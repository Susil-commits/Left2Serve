'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowRight, Banknote, CheckCircle2, Compass, CreditCard } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { FoodListing } from '@/types';

interface ClaimFoodButtonProps {
  listing: FoodListing;
}

interface RazorpayResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayWindow extends Window {
  Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve(false);
    if ((window as RazorpayWindow).Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function ClaimFoodButton({ listing }: ClaimFoodButtonProps) {
  const { user, token } = useAuth();
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'razorpay'>('cod');
  const [razorpayConfigured, setRazorpayConfigured] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [reservedId, setReservedId] = useState<number | null>(null);

  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';
  const isPaid = listing.price > 0;
  const totalAmount = Math.round(listing.price * quantity * 100) / 100;

  useEffect(() => {
    if (!isPaid) return;
    let active = true;
    const checkConfig = async () => {
      try {
        const res = await fetch(`${apiBase}/api/payments/config`);
        if (!res.ok || !active) return;
        const data = await res.json();
        setRazorpayConfigured(Boolean(data.configured));
      } catch {
        // Ignore offline error
      }
    };
    void checkConfig();
    return () => {
      active = false;
    };
  }, [apiBase, isPaid]);

  const canClaim =
    user && (user.role === 'ngo' || user.role === 'volunteer') && listing.remaining > 0;

  const handleReserve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSubmitting(true);
    setError('');

    try {
      if (isPaid && paymentMethod === 'razorpay') {
        const loaded = await loadRazorpayScript();
        if (!loaded || !(window as RazorpayWindow).Razorpay) {
          throw new Error('Could not load Razorpay Checkout. Try Cash on Pickup instead.');
        }

        const orderRes = await fetch(`${apiBase}/api/payments/create-order`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            food_listing_id: listing.id,
            quantity,
            notes: notes || undefined,
          }),
        });
        const order = await orderRes.json().catch(() => ({}));
        if (!orderRes.ok) {
          throw new Error(order.error || 'Could not initiate payment order');
        }

        const RazorpayCtor = (window as RazorpayWindow).Razorpay!;
        await new Promise<void>((resolve, reject) => {
          const rzp = new RazorpayCtor({
            key: order.key_id,
            amount: order.amount,
            currency: order.currency || 'INR',
            name: order.name || 'Left2Serve',
            description: order.description || listing.title,
            order_id: order.razorpay_order_id,
            prefill: order.prefill,
            handler: async (resp: RazorpayResponse) => {
              try {
                const vRes = await fetch(`${apiBase}/api/payments/verify`, {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                  },
                  body: JSON.stringify({
                    reservation_id: order.reservation_id,
                    razorpay_order_id: resp.razorpay_order_id,
                    razorpay_payment_id: resp.razorpay_payment_id,
                    razorpay_signature: resp.razorpay_signature,
                  }),
                });
                const vData = await vRes.json().catch(() => ({}));
                if (!vRes.ok) {
                  reject(new Error(vData.error || 'Payment verification failed'));
                  return;
                }
                setReservedId(order.reservation_id);
                resolve();
              } catch (err) {
                reject(err);
              }
            },
            modal: {
              ondismiss: () => resolve(),
            },
          });
          rzp.open();
        });
        return;
      }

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
          payment_method: isPaid ? 'cod' : 'none',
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
          The donor kitchen has been alerted. Coordinate pickup in chat and generate your QR handover pass from My Pickups.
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
      {canClaim ? (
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

          {isPaid && (
            <div className="space-y-2 pt-2 border-t border-stone-200">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">Total Cost</span>
                <span className="font-mono font-bold text-slate-900">INR {totalAmount.toFixed(2)}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cod')}
                  className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                    paymentMethod === 'cod'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  <Banknote className="w-3.5 h-3.5" />
                  <span>Pay at Pickup</span>
                </button>
                <button
                  type="button"
                  disabled={!razorpayConfigured}
                  onClick={() => setPaymentMethod('razorpay')}
                  className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border text-xs font-semibold transition-colors disabled:opacity-40 ${
                    paymentMethod === 'razorpay'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>{razorpayConfigured ? 'Razorpay Online' : 'Online Unavailable'}</span>
                </button>
              </div>
            </div>
          )}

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
            <span>
              {submitting
                ? 'Processing...'
                : isPaid
                ? `${paymentMethod === 'razorpay' ? 'Pay INR ' + totalAmount.toFixed(2) : 'Reserve (Pay at Pickup)'}`
                : `Reserve ${quantity} ${listing.unit}`}
            </span>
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

      <Link
        href="/browse"
        className="w-full inline-flex justify-center items-center gap-1.5 py-2.5 px-4 rounded-xl bg-stone-100 hover:bg-stone-200 text-slate-700 font-semibold text-xs transition-colors"
      >
        <Compass className="w-3.5 h-3.5" />
        <span>View on Spatial Map Radar</span>
      </Link>
    </div>
  );
}
