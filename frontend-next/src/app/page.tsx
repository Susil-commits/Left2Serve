import Link from 'next/link';
import { ArrowRight, CheckCircle2, Clock, MapPin, QrCode, Radio, ShieldCheck, Utensils } from 'lucide-react';
import { fetchListings, fetchImpactStats } from '@/lib/api';

export default async function Home() {
  const [listingsData, stats] = await Promise.all([
    fetchListings({ limit: 4 }),
    fetchImpactStats(),
  ]);

  return (
    <div>
      {/* Editorial Hero */}
      <section className="bg-white border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse" />
              <span className="tabular-nums">
                {stats.offline
                  ? 'Hyperlocal Food Rescue Network'
                  : `${stats.mealsSaved.toLocaleString()} meals rescued · ${stats.totalDonors.toLocaleString()} verified kitchens`}
              </span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-slate-900 tracking-tight leading-[1.08]">
              Surplus food routed from kitchens to communities in minutes.
            </h1>

            <p className="text-base sm:text-lg text-slate-600 max-w-2xl leading-relaxed">
              Left2Serve coordinates restaurants, hotels, and event caterers with nearby shelters, NGOs, and volunteer drivers through real-time matching and QR-verified handoffs.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/listings"
                className="inline-flex items-center gap-2 px-6 py-3.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-semibold text-sm shadow-xs transition-colors"
              >
                <span>Browse Available Surplus</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/donor/create"
                className="inline-flex items-center gap-2 px-6 py-3.5 bg-white hover:bg-stone-50 text-slate-800 border border-stone-300 rounded-xl font-semibold text-sm transition-colors"
              >
                <span>List Surplus as Donor</span>
              </Link>
            </div>

            <div className="pt-4 flex flex-wrap gap-6 text-xs font-medium text-slate-600 border-t border-stone-100">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Mandatory Safety Checklist</span>
              </div>
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-rose-600" />
                <span>Proximity Watchlist Alerts</span>
              </div>
              <div className="flex items-center gap-2">
                <QrCode className="w-4 h-4 text-slate-700" />
                <span>QR Handover Audit</span>
              </div>
            </div>
          </div>

          {/* Live Telemetry Panel */}
          <div className="lg:col-span-5">
            <div className="bg-stone-50 rounded-2xl border border-stone-200 p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-stone-200 pb-4">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Network Telemetry
                  </div>
                  <div className="text-lg font-bold text-slate-900 mt-0.5">Live Redistribution</div>
                </div>
                <Link
                  href="/impact"
                  className="text-xs font-semibold text-rose-600 hover:text-rose-700 inline-flex items-center gap-1"
                >
                  <span>Full metrics</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-white p-4 rounded-xl border border-stone-200">
                  <div className="text-xs font-medium text-slate-500">Meals Rescued</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                    {stats.mealsSaved.toLocaleString()}
                  </div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-stone-200">
                  <div className="text-xs font-medium text-slate-500">CO2 Diverted</div>
                  <div className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">
                    {(stats.co2Kg / 1000).toFixed(1)} MT
                  </div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-stone-200">
                  <div className="text-xs font-medium text-slate-500">Verified Donors</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                    {stats.totalDonors.toLocaleString()}
                  </div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-stone-200">
                  <div className="text-xs font-medium text-slate-500">NGOs &amp; Drivers</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                    {stats.totalReceivers.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-stone-200 p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
                    <Utensils className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-900">Active Surplus Batches</div>
                    <div className="text-[11px] text-slate-500">Ready for immediate pickup</div>
                  </div>
                </div>
                <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                  {listingsData.pagination.total}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Active Batches Preview */}
      <section className="py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-rose-600">
              Live Dispatch Feed
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-1">
              Available Surplus Drops
            </h2>
          </div>
          <Link
            href="/listings"
            className="text-sm font-semibold text-slate-700 hover:text-rose-600 inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Explore all {listingsData.pagination.total} listings</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {listingsData.listings.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center">
            <Utensils className="w-8 h-8 text-slate-300 mx-auto" />
            <h3 className="mt-3 text-sm font-semibold text-slate-800">
              No active surplus batches right now
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Kitchens post surplus throughout lunch and dinner service hours.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {listingsData.listings.map((item) => (
              <Link
                key={item.id}
                href={`/listings/${item.id}`}
                className="group bg-white rounded-xl border border-stone-200 p-5 hover:border-slate-300 hover:shadow-sm transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
                    <span className="text-slate-500">{item.category}</span>
                    <span className="text-rose-600 font-mono tabular-nums">
                      {item.remaining} {item.unit}
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-base font-bold text-slate-900 group-hover:text-rose-600 transition-colors line-clamp-1">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs text-slate-500 line-clamp-2 leading-relaxed">
                    {item.description || 'Prepared surplus food verified for local community pickup.'}
                  </p>
                </div>

                <div className="mt-5 pt-3.5 border-t border-stone-100 flex items-center justify-between text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1 truncate max-w-[140px]">
                    <MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">{item.pickup_address.split(',')[0]}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-700 group-hover:text-rose-600">
                    <span>Details</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Operational Workflow */}
      <section className="bg-white py-16 border-t border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Operational Protocol
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-1">
              Designed for high-volume food safety and rapid dispatch
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-stone-50 border border-stone-200">
              <div className="w-9 h-9 rounded-lg bg-white border border-stone-200 text-slate-700 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
              <h3 className="mt-4 font-bold text-base text-slate-900">1. Structured Kitchen Intake</h3>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                Donors log surplus batches in under 30 seconds with mandatory hygiene attestation, photo vision pre-fill, and strict pickup expiry windows.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-stone-50 border border-stone-200">
              <div className="w-9 h-9 rounded-lg bg-white border border-stone-200 text-slate-700 flex items-center justify-center">
                <Radio className="w-4 h-4" />
              </div>
              <h3 className="mt-4 font-bold text-base text-slate-900">2. Spatial Radius Dispatch</h3>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                PostGIS-indexed watchlists match nearby shelters and volunteer drivers in milliseconds, delivering real-time Socket and Web Push alerts.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-stone-50 border border-stone-200">
              <div className="w-9 h-9 rounded-lg bg-white border border-stone-200 text-slate-700 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <h3 className="mt-4 font-bold text-base text-slate-900">3. QR-Verified Handover</h3>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                Drivers present a signed short-lived QR pass at pickup. Scanning atomically settles inventory, updates impact metrics, and logs audit history.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
