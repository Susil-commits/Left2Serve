import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Building2, Clock, FileText, MapPin, ShieldCheck, Tag, Utensils } from 'lucide-react';
import { fetchListingById } from '@/lib/api';
import { ClaimFoodButton } from '@/components/ClaimFoodButton';
import { DonorReviewsCard } from '@/components/DonorReviewsCard';

interface PageProps {
  params: Promise<{
    id: string;
  }>;
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const params = await props.params;
  const listing = await fetchListingById(params.id);

  if (!listing) {
    return {
      title: 'Listing Not Found | Left2Serve',
    };
  }

  const images = listing.image_urls && listing.image_urls.length > 0 ? [listing.image_urls[0]] : [];

  return {
    title: `${listing.title} | Left2Serve`,
    description:
      listing.description ||
      `Available surplus food: ${listing.quantity} ${listing.unit} ready for pickup at ${listing.pickup_address}.`,
    openGraph: {
      title: `${listing.title} — ${listing.remaining} ${listing.unit} Available`,
      description: listing.description || 'Rescue surplus meals on Left2Serve.',
      images,
    },
  };
}

export default async function ListingDetailPage(props: PageProps) {
  const params = await props.params;
  const listing = await fetchListingById(params.id);

  if (!listing) {
    notFound();
  }

  const expiry = new Date(listing.expiry_date);
  const hasImages = listing.image_urls && listing.image_urls.length > 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="mb-6">
        <Link
          href="/listings"
          className="text-xs font-semibold text-slate-500 hover:text-slate-900 inline-flex items-center gap-1.5 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to surplus feed</span>
        </Link>
      </div>

      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs grid grid-cols-1 md:grid-cols-12">
        {/* Media */}
        <div className="md:col-span-6 bg-stone-100 flex items-center justify-center min-h-[340px] p-4 relative">
          {hasImages ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={listing.image_urls[0]}
              alt={listing.title}
              className="w-full h-full max-h-[440px] object-cover rounded-xl"
            />
          ) : (
            <div className="text-center py-20">
              <Utensils className="w-12 h-12 text-stone-300 mx-auto" />
              <p className="mt-3 text-xs text-slate-400 font-medium">No photo attached</p>
            </div>
          )}

          <div className="absolute top-6 left-6">
            <span className="px-3 py-1 rounded-md text-[11px] font-semibold uppercase tracking-wider bg-slate-900/85 text-white backdrop-blur">
              {listing.category}
            </span>
          </div>
        </div>

        {/* Manifest & Action */}
        <div className="md:col-span-6 p-6 md:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="px-3 py-1 rounded-md text-xs font-mono font-bold bg-rose-50 text-rose-700 border border-rose-200 tabular-nums">
                {listing.remaining} {listing.unit} remaining
              </span>
              <span className="text-xs font-mono text-slate-500">
                Posted {new Date(listing.created_at).toLocaleDateString()}
              </span>
            </div>

            <h1 className="mt-4 text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight leading-tight">
              {listing.title}
            </h1>

            <p className="mt-3 text-sm text-slate-600 leading-relaxed">
              {listing.description || 'No additional kitchen description provided.'}
            </p>

            {listing.dietary_preferences && listing.dietary_preferences.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {listing.dietary_preferences.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-stone-100 text-slate-700 rounded-md text-xs font-medium"
                  >
                    <Tag className="w-3 h-3 text-slate-400" />
                    <span>{tag}</span>
                  </span>
                ))}
              </div>
            )}

            <div className="mt-6 pt-6 border-t border-stone-100 space-y-3.5 text-sm">
              <div className="flex items-start gap-3">
                <Building2 className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-slate-900">Donor Organization</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {listing.donor_org || listing.donor_name || 'Verified Community Donor'}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-slate-900">Pickup Address</div>
                  <div className="text-xs text-slate-500 mt-0.5">{listing.pickup_address}</div>
                </div>
              </div>

              {listing.pickup_instructions && (
                <div className="flex items-start gap-3">
                  <FileText className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-slate-900">Dispatch Instructions</div>
                    <div className="text-xs text-slate-500 mt-0.5">{listing.pickup_instructions}</div>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-3">
                <Clock className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-slate-900">Pickup Window</div>
                  <div className="text-xs text-amber-700 font-medium mt-0.5 font-mono">
                    Valid until {expiry.toLocaleDateString()} · {expiry.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              </div>

              {listing.has_safety_checklist && (
                <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Donor attested safe handling, temperature control, and sealed packaging.</span>
                </div>
              )}
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-stone-100">
            <ClaimFoodButton listing={listing} />
            <DonorReviewsCard donorId={listing.user_id} />
          </div>
        </div>
      </div>
    </div>
  );
}
