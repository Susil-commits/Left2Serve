import Link from 'next/link';

export function Footer() {
  return (
    <footer className="bg-slate-950 text-slate-400 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-4 gap-10">
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-rose-600 to-rose-800 text-white font-bold text-[11px] flex items-center justify-center">
              L2
            </span>
            <span className="font-bold text-lg text-white tracking-tight">
              Left<span className="text-rose-500">2</span>Serve
            </span>
          </div>
          <p className="text-sm leading-relaxed text-slate-400">
            Hyperlocal surplus food logistics connecting kitchens, caterers, and events with verified NGOs and volunteer fleets.
          </p>
        </div>

        <div>
          <h4 className="text-white font-semibold text-xs uppercase tracking-wider mb-4">Discovery</h4>
          <ul className="space-y-2.5 text-sm">
            <li><Link href="/listings" className="hover:text-white transition-colors">Surplus Food Feed</Link></li>
            <li><Link href="/impact" className="hover:text-white transition-colors">Impact Telemetry</Link></li>
            <li><Link href="/listings?category=restaurant" className="hover:text-white transition-colors">Restaurant Surplus</Link></li>
            <li><Link href="/listings?category=event" className="hover:text-white transition-colors">Event &amp; Catering</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="text-white font-semibold text-xs uppercase tracking-wider mb-4">Operations</h4>
          <ul className="space-y-2.5 text-sm">
            <li><Link href="/donor/create" className="hover:text-white transition-colors">Donor Listing Intake</Link></li>
            <li><Link href="/reservations" className="hover:text-white transition-colors">Pickups &amp; QR Passes</Link></li>
            <li><Link href="/browse" className="hover:text-white transition-colors">Spatial Map Radar</Link></li>
            <li><Link href="/forum" className="hover:text-white transition-colors">Community Forum</Link></li>
            <li><Link href="/admin" className="hover:text-white transition-colors">Audit &amp; Administration</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="text-white font-semibold text-xs uppercase tracking-wider mb-4">Infrastructure</h4>
          <p className="text-xs leading-relaxed text-slate-500 mb-3">
            Go API core with row-locked transactions, Redis Streams &amp; Pub/Sub, PostGIS spatial indexes, and Next.js App Router.
          </p>
          <span className="inline-block px-2.5 py-1 text-[11px] rounded-md bg-slate-900 border border-slate-800 text-slate-300 font-mono">
            Go • Next.js 16 • PostGIS
          </span>
        </div>
      </div>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 border-t border-slate-900 text-xs flex flex-col sm:flex-row justify-between items-center gap-2 text-slate-500">
        <span>&copy; {new Date().getFullYear()} Left2Serve Network. All rights reserved.</span>
        <span>Zero preventable food waste in local communities.</span>
      </div>
    </footer>
  );
}
