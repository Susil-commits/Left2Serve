'use client';

import { useState, useEffect } from 'react';
import { Star } from 'lucide-react';
import { getClientApiBase } from '@/lib/socket';

interface ReviewItem {
  id: number;
  rating: number;
  comment?: string;
  reviewer_name?: string;
  created_at: string;
}

export function DonorReviewsCard({ donorId }: { donorId: number }) {
  const [average, setAverage] = useState(0);
  const [count, setCount] = useState(0);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch(`${getClientApiBase()}/api/reviews/user/${donorId}`);
        if (!res.ok || !active) return;
        const data = await res.json();
        setAverage(Number(data.average || 0));
        setCount(Number(data.count || 0));
        setReviews(Array.isArray(data.reviews) ? data.reviews.slice(0, 3) : []);
      } catch {
        // Ignore transient offline error
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [donorId]);

  if (count === 0) {
    return (
      <div className="mt-4 pt-4 border-t border-stone-100 text-xs text-slate-400">
        New community partner · no pickup ratings recorded yet.
      </div>
    );
  }

  return (
    <div className="mt-4 pt-4 border-t border-stone-100 space-y-2.5">
      <div className="flex items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-mono font-bold">
          <Star className="w-3.5 h-3.5 fill-current text-amber-500" />
          <span>{average.toFixed(1)}</span>
        </span>
        <span className="font-semibold text-slate-700">
          Verified Partner Rating ({count} {count === 1 ? 'review' : 'reviews'})
        </span>
      </div>

      {reviews.map((r) => (
        <div key={r.id} className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 text-xs">
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span className="font-semibold text-slate-700">{r.reviewer_name || 'Verified Receiver'}</span>
            <span className="font-mono text-amber-600 font-bold">{r.rating}/5</span>
          </div>
          {r.comment && <p className="text-slate-600 mt-1">{r.comment}</p>}
        </div>
      ))}
    </div>
  );
}
