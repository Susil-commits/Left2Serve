import Link from 'next/link';
import { ArrowRight, Building2, Droplets, Leaf, Package, TreePine, Users, Utensils } from 'lucide-react';
import { fetchImpactStats } from '@/lib/api';

export const metadata = {
  title: 'Impact Telemetry | Left2Serve',
  description:
    'Real-time metrics on rescued surplus meals, landfill methane prevented, and freshwater conserved across the Left2Serve network.',
};

export default async function ImpactPage() {
  const stats = await fetchImpactStats();

  const metrics = [
    {
      title: 'Meals Rescued & Served',
      value: stats.mealsSaved.toLocaleString(),
      description: 'Nutritious meals redirected from commercial kitchens to shelters and community kitchens.',
      icon: Utensils,
      accent: 'text-rose-600 bg-rose-50 border-rose-200',
    },
    {
      title: 'CO2 Emissions Prevented',
      value: `${(stats.co2Kg / 1000).toFixed(2)} MT`,
      description: 'Metric tonnes of greenhouse gas equivalents diverted from landfill decomposition.',
      icon: Leaf,
      accent: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
    {
      title: 'Verified Kitchen Donors',
      value: stats.totalDonors.toLocaleString(),
      description: 'Restaurants, hotels, caterers, and venues actively publishing surplus batches.',
      icon: Building2,
      accent: 'text-slate-700 bg-stone-100 border-stone-200',
    },
    {
      title: 'Total Surplus Batches',
      value: stats.totalListings.toLocaleString(),
      description: 'Time-windowed food drops logged and coordinated through the dispatch network.',
      icon: Package,
      accent: 'text-amber-700 bg-amber-50 border-amber-200',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="max-w-3xl mb-12">
        <div className="text-xs font-semibold uppercase tracking-wider text-rose-600">
          Verified Network Telemetry
        </div>
        <h1 className="mt-2 text-4xl sm:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight">
          Measurable reduction in edible food waste.
        </h1>
        <p className="mt-4 text-base sm:text-lg text-slate-600 leading-relaxed">
          Every QR-verified collection updates community nutrition totals and environmental diversion metrics in real time.
        </p>
        {stats.offline && (
          <p className="mt-4 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 inline-block px-3 py-1 rounded-lg">
            Telemetry API is currently unreachable — displaying zeroed baseline.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-14">
        {metrics.map((m) => {
          const Icon = m.icon;
          return (
            <div
              key={m.title}
              className="p-6 rounded-2xl bg-white border border-stone-200 flex flex-col justify-between"
            >
              <div>
                <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${m.accent}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="mt-5 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">
                  {m.value}
                </div>
                <div className="mt-1 font-bold text-sm text-slate-800">{m.title}</div>
              </div>
              <p className="mt-3 text-xs text-slate-500 leading-relaxed">{m.description}</p>
            </div>
          );
        })}
      </div>

      <div className="bg-white rounded-2xl border border-stone-200 p-8 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-4">
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            Why sub-hour logistics matter for prepared meals
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Prepared meals from restaurants, hotels, and catering banquets carry strict 2-to-4 hour food safety holding windows. Traditional manual coordination fails before transport arrives.
          </p>
          <p className="text-sm text-slate-600 leading-relaxed">
            Left2Serve routes proximity watchlist alerts through durable Redis Streams workers and real-time WebSocket channels so verified NGOs and volunteer drivers claim and collect meals while nutrition and safety remain intact.
          </p>

          <div className="pt-2 flex flex-wrap gap-3">
            <Link
              href="/listings"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-sm font-semibold transition-colors"
            >
              <span>Browse Active Drops</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/donor/create"
              className="inline-flex items-center px-5 py-2.5 bg-stone-100 hover:bg-stone-200 text-slate-800 rounded-xl text-sm font-semibold transition-colors"
            >
              Donate Surplus
            </Link>
          </div>
        </div>

        <div className="lg:col-span-5 bg-stone-50 rounded-2xl p-6 border border-stone-200 space-y-3">
          <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wider">
            Environmental Equivalency
          </h3>
          <div className="flex items-center gap-3.5 p-3.5 bg-white rounded-xl border border-stone-200">
            <TreePine className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <div className="text-xs font-bold text-slate-900">Carbon Absorption Equivalent</div>
              <div className="text-xs text-slate-500 tabular-nums">
                {stats.trees.toLocaleString()} mature trees absorbing CO2 for a year
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3.5 p-3.5 bg-white rounded-xl border border-stone-200">
            <Droplets className="w-5 h-5 text-sky-600 shrink-0" />
            <div>
              <div className="text-xs font-bold text-slate-900">Agricultural Water Conserved</div>
              <div className="text-xs text-slate-500 tabular-nums">
                {stats.waterLiters.toLocaleString()} liters of embedded freshwater saved
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3.5 p-3.5 bg-white rounded-xl border border-stone-200">
            <Users className="w-5 h-5 text-slate-700 shrink-0" />
            <div>
              <div className="text-xs font-bold text-slate-900">Active Distribution Network</div>
              <div className="text-xs text-slate-500 tabular-nums">
                {stats.totalReceivers.toLocaleString()} registered NGOs &amp; volunteer drivers
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
