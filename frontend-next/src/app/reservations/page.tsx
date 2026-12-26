'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { CheckCircle2, Clock, Copy, Download, MapPin, MessageSquare, Package, Pencil, QrCode, RefreshCw, XCircle } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { ReservationChatPanel } from '@/components/ReservationChatPanel';
import { ReservationReviewBox } from '@/components/ReservationReviewBox';
import { FoodListing, Reservation } from '@/types';

export default function ReservationsPage() {
  const { user, token, loading: authLoading } = useAuth();
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [myListings, setMyListings] = useState<FoodListing[]>([]);
  const [listingOrders, setListingOrders] = useState<Record<number, Reservation[]>>({});
  const [qrTokens, setQrTokens] = useState<Record<number, string>>({});
  const [verifyTokenInput, setVerifyTokenInput] = useState('');
  const [verifyingQR, setVerifyingQR] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState('');
  const [donorStats, setDonorStats] = useState<{
    totalListings: number;
    totalDonated: number;
    monthlyStats: Array<{ month: string; meals_saved: number }>;
  } | null>(null);
  const [openChatId, setOpenChatId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';

  const loadData = useCallback(async () => {
    if (!token || !user) return;

    try {
      if (user.role === 'donor') {
        const [res, analyticsRes] = await Promise.all([
          fetch(`${apiBase}/api/listings/mine`, { headers: { Authorization: `Bearer ${token}` } }),
          fetch(`${apiBase}/api/listings/analytics/me`, { headers: { Authorization: `Bearer ${token}` } }),
        ]);
        if (!res.ok) throw new Error('Failed to load your donor listings');
        const listings: FoodListing[] = await res.json();
        setMyListings(listings);
        if (analyticsRes.ok) {
          const ad = await analyticsRes.json();
          setDonorStats({
            totalListings: Number(ad.totalListings || 0),
            totalDonated: Number(ad.totalDonated || 0),
            monthlyStats: Array.isArray(ad.monthlyStats) ? ad.monthlyStats : [],
          });
        }

        const ordersMap: Record<number, Reservation[]> = {};
        await Promise.all(
          listings.slice(0, 10).map(async (l) => {
            const rRes = await fetch(`${apiBase}/api/reservations/listing/${l.id}`, {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (rRes.ok) {
              ordersMap[l.id] = await rRes.json();
            }
          })
        );
        setListingOrders(ordersMap);
      } else {
        const res = await fetch(`${apiBase}/api/reservations`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Failed to load your pickups');
        const data: Reservation[] = await res.json();
        setReservations(data);
      }
      setError('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load dispatch data');
    } finally {
      setLoading(false);
    }
  }, [apiBase, token, user]);

  useEffect(() => {
    let active = true;
    const sync = async () => {
      if (authLoading) return;
      if (token && user) {
        await loadData();
      } else if (active) {
        setLoading(false);
      }
    };
    void sync();
    return () => {
      active = false;
    };
  }, [authLoading, token, user, loadData]);

  const handleUpdateStatus = async (reservationId: number, status: 'approved' | 'collected' | 'cancelled') => {
    if (!token) return;
    try {
      const res = await fetch(`${apiBase}/api/reservations/${reservationId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Status update failed');
      }
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const handleFetchQR = async (reservationId: number) => {
    if (!token) return;
    try {
      const res = await fetch(`${apiBase}/api/reservations/${reservationId}/qr-token`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.token) {
        throw new Error(d.error || 'Unable to generate QR pass');
      }
      setQrTokens((prev) => ({ ...prev, [reservationId]: d.token }));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'QR error');
    }
  };

  const handleVerifyQRToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !verifyTokenInput.trim()) return;
    setVerifyingQR(true);
    setError('');
    setVerifyNotice('');
    try {
      const res = await fetch(`${apiBase}/api/reservations/verify-qr`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ token: verifyTokenInput.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'QR token verification failed');
      }
      setVerifyTokenInput('');
      setVerifyNotice(`Verified handover for reservation #${data.id} (${data.quantity} units collected).`);
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'QR verification failed');
    } finally {
      setVerifyingQR(false);
    }
  };

  const handleCloseBatch = async (listingId: number) => {
    if (!token) return;
    setError('');
    try {
      const res = await fetch(`${apiBase}/api/listings/${listingId}/close`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || 'Unable to close batch');
      setVerifyNotice(`Listing #${listingId} marked closed/collected.`);
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to close batch');
    }
  };

  const handleCopyToken = async (reservationId: number, tok: string) => {
    try {
      await navigator.clipboard.writeText(tok);
      setCopiedId(reservationId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const statusBadge = (status: string) => {
    const styles: Record<string, string> = {
      pending: 'bg-amber-50 text-amber-800 border-amber-200',
      approved: 'bg-sky-50 text-sky-800 border-sky-200',
      collected: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      cancelled: 'bg-stone-100 text-slate-600 border-stone-200',
    };
    return (
      <span
        className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold uppercase tracking-wide ${
          styles[status] || 'bg-stone-100 text-slate-700 border-stone-200'
        }`}
      >
        {status}
      </span>
    );
  };

  if (authLoading || loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center text-sm text-slate-500">
        Loading dispatch console...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <Package className="w-10 h-10 text-slate-300 mx-auto" />
        <h1 className="mt-4 text-xl font-bold text-slate-900">Sign in to manage pickups</h1>
        <p className="mt-2 text-sm text-slate-500">
          View your active surplus reservations, generate QR handoff passes, or approve donor dispatches.
        </p>
        <Link
          href="/login?redirect=/reservations"
          className="mt-6 inline-flex items-center px-5 py-2.5 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700"
        >
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-rose-600">
            {user.role === 'donor' ? 'Kitchen Operations' : 'Pickup Logistics'}
          </div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight mt-1">
            {user.role === 'donor' ? 'Donor Dispatch & Approvals' : 'My Pickups & QR Passes'}
          </h1>
        </div>
        <Link
          href={user.role === 'donor' ? '/donor/create' : '/listings'}
          className="inline-flex items-center px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
        >
          {user.role === 'donor' ? 'New Surplus Batch' : 'Browse Surplus Feed'}
        </Link>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {user.role === 'donor' ? (
        <div className="space-y-6">
          {donorStats && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div className="bg-white rounded-2xl border border-stone-200 p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Active &amp; Past Batches</div>
                <div className="mt-1 text-2xl font-extrabold font-mono text-slate-900 tabular-nums">{donorStats.totalListings}</div>
              </div>
              <div className="bg-white rounded-2xl border border-stone-200 p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Meals Rescued</div>
                <div className="mt-1 text-2xl font-extrabold font-mono text-emerald-700 tabular-nums">{donorStats.totalDonated}</div>
              </div>
              <div className="hidden sm:block bg-white rounded-2xl border border-stone-200 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Estimated CO2 Diverted</div>
                    <div className="mt-1 text-2xl font-extrabold font-mono text-slate-900 tabular-nums">
                      {Math.round(donorStats.totalDonated * 2.5)} kg
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const rows = [
                        ['month', 'meals_rescued', 'co2_diverted_kg'],
                        ...donorStats.monthlyStats.map((m) => [
                          m.month,
                          String(m.meals_saved),
                          String(Math.round(m.meals_saved * 2.5)),
                        ]),
                        ['TOTAL', String(donorStats.totalDonated), String(Math.round(donorStats.totalDonated * 2.5))],
                      ];
                      const csv = rows.map((r) => r.join(',')).join('\n');
                      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'left2serve_donor_esg_impact.csv';
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-200 hover:bg-stone-50 text-[11px] font-semibold text-slate-700"
                    title="Export ESG Impact CSV"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>ESG CSV</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          <form onSubmit={handleVerifyQRToken} className="bg-white rounded-2xl border border-stone-200 p-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800 shrink-0">
              <QrCode className="w-4 h-4 text-rose-600" />
              <span>Verify Pickup Pass:</span>
            </div>
            <input
              type="text"
              value={verifyTokenInput}
              onChange={(e) => setVerifyTokenInput(e.target.value)}
              placeholder="Paste receiver QR pass token..."
              className="flex-1 px-3.5 py-2 rounded-xl border border-stone-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-rose-500/20"
            />
            <button
              type="submit"
              disabled={verifyingQR}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0 disabled:opacity-50"
            >
              {verifyingQR ? 'Verifying...' : 'Confirm Handover'}
            </button>
          </form>

          {verifyNotice && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
              {verifyNotice}
            </div>
          )}

          {myListings.length === 0 ? (
          <div className="bg-white rounded-2xl border border-stone-200 p-12 text-center">
            <Package className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="mt-3 text-sm font-semibold text-slate-800">No donor batches posted yet</p>
            <Link href="/donor/create" className="mt-4 inline-block text-xs font-semibold text-rose-600 hover:underline">
              Create your first surplus listing
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {myListings.map((listing) => {
              const orders = listingOrders[listing.id] || [];
              return (
                <div key={listing.id} className="bg-white rounded-2xl border border-stone-200 p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-stone-100">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-bold text-slate-900">{listing.title}</h2>
                        <span className="px-2 py-0.5 rounded bg-stone-100 text-slate-600 text-[11px] font-mono">
                          {listing.remaining}/{listing.quantity} {listing.unit}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{listing.pickup_address}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {listing.status}
                      </span>
                      {(listing.status === 'available' || listing.status === 'reserved') && (
                        <>
                          <Link
                            href={`/donor/create?edit=${listing.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-200 hover:bg-stone-100 text-[11px] font-semibold text-slate-700"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleCloseBatch(listing.id)}
                            className="px-2.5 py-1 rounded-lg border border-stone-200 hover:bg-stone-100 text-[11px] font-semibold text-slate-700"
                          >
                            Close Batch
                          </button>
                        </>
                      )}
                      <Link
                        href={`/donor/create?clone=${listing.id}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-200 hover:bg-stone-100 text-[11px] font-semibold text-slate-700"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Re-Post</span>
                      </Link>
                    </div>
                  </div>

                  {orders.length === 0 ? (
                    <p className="pt-4 text-xs text-slate-400">No claims on this batch yet.</p>
                  ) : (
                    <div className="pt-4 space-y-3">
                      {orders.map((ord) => (
                        <div
                          key={ord.id}
                          className="p-3.5 rounded-xl bg-stone-50 border border-stone-200"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold text-slate-900">
                                  {ord.reserver_org || ord.reserver_name || `Receiver #${ord.user_id}`}
                                </span>
                                {statusBadge(ord.status)}
                                <span className="text-xs font-mono text-slate-600 tabular-nums">
                                  {ord.quantity} {listing.unit}
                                </span>
                              </div>
                              {ord.notes && <p className="text-xs text-slate-500 mt-1">{ord.notes}</p>}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setOpenChatId(openChatId === ord.id ? null : ord.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 text-slate-700 text-xs font-semibold"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                                <span>{openChatId === ord.id ? 'Hide Chat' : 'Chat'}</span>
                              </button>
                              {ord.status === 'pending' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateStatus(ord.id, 'approved')}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Approve</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateStatus(ord.id, 'cancelled')}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 text-xs font-semibold"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    <span>Decline</span>
                                  </button>
                                </>
                              )}
                              {ord.status === 'approved' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateStatus(ord.id, 'collected')}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Mark Collected</span>
                                </button>
                              )}
                            </div>
                          </div>

                          {openChatId === ord.id && <ReservationChatPanel reservationId={ord.id} />}
                          {ord.status === 'collected' && <ReservationReviewBox reservationId={ord.id} />}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        </div>
      ) : reservations.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-12 text-center">
          <Package className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="mt-3 text-sm font-semibold text-slate-800">No pickups reserved yet</p>
          <Link href="/listings" className="mt-4 inline-block text-xs font-semibold text-rose-600 hover:underline">
            Explore available surplus meals
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {reservations.map((r) => (
            <div key={r.id} className="bg-white rounded-2xl border border-stone-200 p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <Link href={`/listings/${r.food_listing_id}`} className="text-base font-bold text-slate-900 hover:text-rose-600">
                      {r.food_title || `Listing #${r.food_listing_id}`}
                    </Link>
                    {statusBadge(r.status)}
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-slate-700 tabular-nums">
                      Qty: {r.quantity}
                    </span>
                    {r.pickup_address && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />
                        <span>{r.pickup_address}</span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{new Date(r.created_at).toLocaleDateString()}</span>
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setOpenChatId(openChatId === r.id ? null : r.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 hover:bg-stone-100 text-slate-700 text-xs font-semibold"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{openChatId === r.id ? 'Hide Chat' : 'Chat'}</span>
                  </button>
                  {r.status === 'approved' && (
                    <button
                      type="button"
                      onClick={() => handleFetchQR(r.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>{qrTokens[r.id] ? 'Refresh QR' : 'Show QR Pass'}</span>
                    </button>
                  )}
                  {(r.status === 'pending' || r.status === 'approved') && (
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(r.id, 'cancelled')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 hover:bg-stone-100 text-slate-700 text-xs font-semibold"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Cancel</span>
                    </button>
                  )}
                </div>
              </div>

              {qrTokens[r.id] && r.status === 'approved' && (
                <div className="mt-5 pt-5 border-t border-stone-100 flex flex-col sm:flex-row items-center gap-6">
                  <div className="p-3 bg-white rounded-xl border border-stone-200 shadow-xs">
                    <QRCodeSVG value={qrTokens[r.id]} size={136} />
                  </div>
                  <div className="text-xs text-slate-600 space-y-2">
                    <div className="font-bold text-slate-900">Pickup Verification Pass</div>
                    <p className="leading-relaxed max-w-md">
                      Present this QR code to the donor kitchen staff upon arrival. Scanning verifies your handover and updates your organization&apos;s rescued meal total.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleCopyToken(r.id, qrTokens[r.id])}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 hover:bg-stone-50 text-slate-700 font-mono text-[11px] font-semibold"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copiedId === r.id ? 'Pass Token Copied' : 'Copy Pass Token'}</span>
                    </button>
                  </div>
                </div>
              )}

              {openChatId === r.id && <ReservationChatPanel reservationId={r.id} />}
              {r.status === 'collected' && <ReservationReviewBox reservationId={r.id} />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
