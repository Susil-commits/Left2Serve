'use client';

import { useState, useEffect, useCallback } from 'react';
import { Star } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

interface ReviewInfo {
  canReview: boolean;
  myReview?: {
    rating: number;
    comment?: string;
  } | null;
  reviewee?: {
    name: string;
  } | null;
}

export function ReservationReviewBox({ reservationId }: { reservationId: number }) {
  const { token } = useAuth();
  const [info, setInfo] = useState<ReviewInfo | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';

  const loadInfo = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${apiBase}/api/reviews/reservation/${reservationId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setInfo(await res.json());
      }
    } catch {
      // Ignore transient error
    }
  }, [apiBase, reservationId, token]);

  useEffect(() => {
    const start = async () => {
      await loadInfo();
    };
    void start();
  }, [loadInfo]);

  if (!info) return null;

  if (info.myReview) {
    return (
      <div className="mt-3 pt-3 border-t border-stone-100 flex items-center gap-2 text-xs text-slate-600">
        <div className="inline-flex items-center gap-0.5 text-amber-500 font-bold">
          <Star className="w-3.5 h-3.5 fill-current" />
          <span className="font-mono">{info.myReview.rating}/5</span>
        </div>
        <span>Your feedback{info.reviewee ? ` for ${info.reviewee.name}` : ''}:</span>
        {info.myReview.comment && <span className="italic text-slate-500">&ldquo;{info.myReview.comment}&rdquo;</span>}
      </div>
    );
  }

  if (!info.canReview) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch(`${apiBase}/api/reviews`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          reservationId,
          rating,
          comment: comment.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not submit rating');
      await loadInfo();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Review failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mt-3 pt-3 border-t border-stone-100 flex flex-col sm:flex-row sm:items-center gap-2.5">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 shrink-0">
        <span>Rate {info.reviewee?.name || 'partner'}:</span>
        <div className="flex items-center gap-0.5">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => setRating(star)}
              className={`p-0.5 ${star <= rating ? 'text-amber-500' : 'text-stone-300'}`}
              aria-label={`Rate ${star} stars`}
            >
              <Star className="w-4 h-4 fill-current" />
            </button>
          ))}
        </div>
      </div>
      <input
        type="text"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Optional feedback on food quality or punctuality..."
        className="flex-1 px-3 py-1.5 rounded-lg border border-stone-200 text-xs bg-white focus:outline-none"
      />
      <button
        type="submit"
        disabled={submitting}
        className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold shrink-0 disabled:opacity-50"
      >
        {submitting ? 'Saving...' : 'Submit Rating'}
      </button>
      {error && <span className="text-[11px] font-semibold text-rose-600">{error}</span>}
    </form>
  );
}
