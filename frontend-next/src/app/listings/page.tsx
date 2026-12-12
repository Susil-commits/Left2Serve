import Link from 'next/link';
import { ArrowRight, Building2, Clock, ShieldCheck, Utensils } from 'lucide-react';
import { fetchListings } from '@/lib/api';
import { FoodListing } from '@/types';
import { ListingsFilterBar } from '@/components/ListingsFilterBar';

interface PageProps {
  searchParams: Promise<{
    category?: string;
    search?: string;
    dietary?: string;
    sort?: string;
    page?: string;
    cursor?: string;
    lat?: string;
    lng?: string;
    distance?: string;
  }>;
}

export const metadata = {
  title: 'Surplus Food Feed | Left2Serve',
  description: 'Browse verified surplus food donations from local kitchens, caterers, and events.',
};

function isListingExpiringSoon(expiryDate: string): boolean {
  return new Date(expiryDate).getTime() - Date.now() < 3 * 3600 * 1000;
}

export default async function ListingsPage(props: PageProps) {
  const searchParams = await props.searchParams;
  const parsedPage = parseInt(searchParams.page || '1', 10);
  const page = Number.isNaN(parsedPage) || parsedPage < 1 ? 1 : parsedPage;
  const category = searchParams.category || '';
  const search = searchParams.search || '';
  const dietary = searchParams.dietary || '';
  const sort = searchParams.sort || '';
  const cursor = searchParams.cursor || '';
  const lat = searchParams.lat || '';
  const lng = searchParams.lng || '';
  const distance = searchParams.distance || '';

  const data = await fetchListings({
    page,
    limit: 12,
    category,
    search,
    dietary,
    sort,
    cursor,
    lat,
    lng,
    distance,
  });

  const buildUrl = (overrides: Record<string, string | number | undefined>) => {
    const query = new URLSearchParams();
    const base: Record<string, string | number | undefined> = {
      category,
      search,
      dietary,
      sort,
      lat,
      lng,
      distance,
      ...overrides,
    };
    for (const [key, val] of Object.entries(base)) {
      if (val !== undefined && val !== '') {
        query.set(key, String(val));
      }
    }
    const qs = query.toString();
    return qs ? `/listings?${qs}` : '/listings';
  };

  const categories = [
    { label: 'All Categories', value: '' },
    { label: 'Restaurants', value: 'restaurant' },
    { label: 'Events', value: 'event' },
    { label: 'Hotels', value: 'hotel' },
    { label: 'Caterers', value: 'caterer' },
    { label: 'Households', value: 'household' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="mb-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-rose-600">
              Live Inventory
            </div>
            <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight mt-1">
              Surplus Food Feed
            </h1>
          </div>
          <div className="text-xs font-mono text-slate-500 tabular-nums">
            {data.pagination.total} active batch{data.pagination.total === 1 ? '' : 'es'}
          </div>
        </div>

        <ListingsFilterBar
          initialSearch={search}
          initialCategory={category}
          initialSort={sort}
          initialDietary={dietary}
          hasLocation={Boolean(lat && lng)}
        />

        {/* Category Tabs */}
        <div className="mt-4 flex flex-wrap gap-2 items-center">
          {categories.map((cat) => {
            const isActive = category === cat.value;
            return (
              <Link
                key={cat.value}
                href={buildUrl({ category: cat.value, page: undefined, cursor: undefined })}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors border ${
                  isActive
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-white text-slate-600 border-stone-200 hover:border-stone-300'
                }`}
              >
                {cat.label}
              </Link>
            );
          })}
        </div>
      </div>

      {data.listings.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-2xl border border-stone-200 p-8">
          <Utensils className="w-9 h-9 text-slate-300 mx-auto" />
          <h3 className="mt-4 text-base font-bold text-slate-900">
            No surplus batches match your criteria
          </h3>
          <p className="mt-1.5 text-sm text-slate-500 max-w-md mx-auto">
            Clear your active filters or check back shortly as kitchens publish new batches.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            {(category || search || dietary || lat) && (
              <Link
                href="/listings"
                className="inline-flex items-center px-4 py-2.5 rounded-xl bg-stone-100 text-slate-800 font-semibold text-xs hover:bg-stone-200 transition-colors"
              >
                Reset Filters
              </Link>
            )}
            <Link
              href="/donor/create"
              className="inline-flex items-center px-4 py-2.5 rounded-xl bg-rose-600 text-white font-semibold text-xs hover:bg-rose-700 transition-colors"
            >
              List Surplus Food
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {data.listings.map((item: FoodListing) => {
            const hasImages = item.image_urls && item.image_urls.length > 0;
            const imgUrl = hasImages ? item.image_urls[0] : null;
            const expiry = new Date(item.expiry_date);
            const isExpiringSoon = isListingExpiringSoon(item.expiry_date);

            return (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-stone-200 overflow-hidden hover:border-stone-300 hover:shadow-sm transition-all flex flex-col"
              >
                <div className="h-44 bg-stone-100 relative overflow-hidden flex items-center justify-center">
                  {imgUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={imgUrl}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Utensils className="w-8 h-8 text-stone-300" />
                  )}

                  <div className="absolute top-3 left-3 flex gap-1.5 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider bg-slate-900/85 text-white backdrop-blur">
                      {item.category}
                    </span>
                    {item.has_safety_checklist && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-600 text-white">
                        <ShieldCheck className="w-3 h-3" />
                        <span>Verified</span>
                      </span>
                    )}
                  </div>

                  <div className="absolute bottom-3 right-3 flex gap-1.5">
                    {typeof item.distance_km === 'number' && (
                      <span className="px-2 py-1 rounded-md text-[11px] font-mono font-semibold bg-slate-900/85 text-white tabular-nums">
                        {item.distance_km.toFixed(1)} km
                      </span>
                    )}
                    <span className="px-2.5 py-1 rounded-md text-xs font-mono font-bold bg-white text-slate-900 shadow-xs tabular-nums">
                      {item.remaining} {item.unit}
                    </span>
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-bold text-slate-900 text-base leading-snug line-clamp-1">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                      {item.description || 'Freshly prepared surplus batch ready for pickup.'}
                    </p>

                    <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-600 font-medium">
                      <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{item.donor_org || item.donor_name || 'Verified Donor'}</span>
                    </div>

                    {item.dietary_preferences && item.dietary_preferences.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1">
                        {item.dietary_preferences.slice(0, 3).map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.5 bg-stone-100 text-slate-600 rounded text-[10px] font-medium"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-stone-100 flex items-center justify-between text-xs">
                    <span
                      className={`inline-flex items-center gap-1 font-mono tabular-nums ${
                        isExpiringSoon ? 'text-amber-700 font-semibold' : 'text-slate-500'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>{expiry.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </span>

                    <Link
                      href={`/listings/${item.id}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white font-semibold transition-colors"
                    >
                      <span>View</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {(data.pagination.totalPages > 1 || data.pagination.nextCursor) && (
        <div className="mt-10 flex justify-center items-center gap-2">
          {page > 1 && (
            <Link
              href={buildUrl({ page: page - 1, cursor: undefined })}
              className="px-4 py-2 rounded-lg bg-white border border-stone-200 text-xs font-semibold text-slate-700 hover:bg-stone-50"
            >
              Previous
            </Link>
          )}
          <span className="text-xs font-mono text-slate-500 px-3 tabular-nums">
            Page {data.pagination.page} of {data.pagination.totalPages}
          </span>
          {(page < data.pagination.totalPages || data.pagination.nextCursor) && (
            <Link
              href={buildUrl({
                page: page + 1,
                cursor: data.pagination.nextCursor || undefined,
              })}
              className="px-4 py-2 rounded-lg bg-white border border-stone-200 text-xs font-semibold text-slate-700 hover:bg-stone-50"
            >
              Next
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
