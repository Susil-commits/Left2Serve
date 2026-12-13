'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown, LayoutDashboard, LogOut, Menu, Plus, Settings, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { PushOptIn } from '@/components/PushOptIn';
import { NotificationBell } from '@/components/NotificationBell';

export function Navbar() {
  const { user, logout, loading } = useAuth();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const spaUrl = process.env.NEXT_PUBLIC_SPA_URL || 'http://localhost:3000';

  const roleColors: Record<string, string> = {
    donor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    ngo: 'bg-sky-50 text-sky-700 border-sky-200',
    volunteer: 'bg-amber-50 text-amber-700 border-amber-200',
    admin: 'bg-purple-50 text-purple-700 border-purple-200',
  };

  const navLinkClass = (href: string) =>
    `px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
      pathname === href || (href !== '/' && pathname.startsWith(href))
        ? 'text-rose-600 bg-rose-50'
        : 'text-slate-600 hover:text-slate-900 hover:bg-stone-100'
    }`;

  return (
    <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-stone-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-8">
          <Link href="/" className="flex items-center gap-2.5 group">
            <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-rose-600 to-rose-800 text-white font-bold text-xs tracking-tight flex items-center justify-center shadow-xs">
              L2
            </span>
            <span className="font-bold text-lg tracking-tight text-slate-900">
              Left<span className="text-rose-600">2</span>Serve
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            <Link href="/listings" className={navLinkClass('/listings')}>
              Surplus Feed
            </Link>
            <Link href="/impact" className={navLinkClass('/impact')}>
              Impact
            </Link>
            {user && (
              <Link href="/reservations" className={navLinkClass('/reservations')}>
                {user.role === 'donor' ? 'Donor Dispatch' : 'My Pickups'}
              </Link>
            )}
            {(user?.role === 'ngo' || user?.role === 'volunteer') && (
              <Link href="/watchlists" className={navLinkClass('/watchlists')}>
                Watchlists
              </Link>
            )}
            <a
              href={`${spaUrl}/browse`}
              className="px-3 py-1.5 rounded-lg text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-stone-100 transition-colors"
            >
              Map View
            </a>
            <Link href="/forum" className={navLinkClass('/forum')}>
              Forum
            </Link>
            {user?.role === 'admin' && (
              <Link href="/admin" className={navLinkClass('/admin')}>
                Admin
              </Link>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <NotificationBell />
          <PushOptIn />

          {loading ? (
            <div className="w-8 h-8 rounded-full bg-stone-200 animate-pulse" />
          ) : user ? (
            <div className="relative">
              <button
                onClick={() => setDropdownOpen(!dropdownOpen)}
                className="flex items-center gap-2.5 px-2 py-1 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 transition-colors focus:outline-none"
              >
                <div className="w-7 h-7 rounded-lg bg-rose-50 text-rose-700 font-semibold flex items-center justify-center text-xs border border-rose-100">
                  {user.name.charAt(0).toUpperCase()}
                </div>
                <div className="hidden sm:flex items-center gap-2 text-left">
                  <span className="text-xs font-semibold text-slate-800 max-w-[110px] truncate">
                    {user.name}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold uppercase tracking-wide ${
                      roleColors[user.role] || 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {user.role}
                  </span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {dropdownOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl border border-stone-200 shadow-lg py-1.5 z-50 text-xs">
                  <div className="px-3.5 py-2 border-b border-stone-100">
                    <div className="font-semibold text-slate-900 truncate">{user.email}</div>
                    {user.organization && (
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">{user.organization}</div>
                    )}
                  </div>

                  <Link
                    href="/reservations"
                    className="flex items-center gap-2 px-3.5 py-2 text-slate-700 hover:bg-stone-50 font-medium"
                    onClick={() => setDropdownOpen(false)}
                  >
                    <LayoutDashboard className="w-3.5 h-3.5 text-slate-400" />
                    <span>{user.role === 'donor' ? 'Donor Dispatch' : 'Pickups & QR Passes'}</span>
                  </Link>

                  {user.role === 'admin' ? (
                    <Link
                      href="/admin"
                      className="flex items-center gap-2 px-3.5 py-2 text-purple-700 hover:bg-purple-50 font-semibold"
                      onClick={() => setDropdownOpen(false)}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Admin Operations Console</span>
                    </Link>
                  ) : (
                    <Link
                      href="/settings"
                      className="flex items-center gap-2 px-3.5 py-2 text-slate-700 hover:bg-stone-50 font-medium"
                      onClick={() => setDropdownOpen(false)}
                    >
                      <Settings className="w-3.5 h-3.5 text-slate-400" />
                      <span>Account &amp; 2FA Settings</span>
                    </Link>
                  )}

                  <a
                    href={`${spaUrl}/dashboard`}
                    className="flex items-center gap-2 px-3.5 py-2 text-slate-700 hover:bg-stone-50 font-medium"
                    onClick={() => setDropdownOpen(false)}
                  >
                    <LayoutDashboard className="w-3.5 h-3.5 text-slate-400" />
                    <span>Full Console (SPA)</span>
                  </a>

                  <div className="border-t border-stone-100 my-1" />

                  <button
                    onClick={() => {
                      logout();
                      setDropdownOpen(false);
                    }}
                    className="w-full flex items-center gap-2 text-left px-3.5 py-2 text-rose-600 hover:bg-rose-50 font-semibold"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-1.5">
              <Link
                href="/login"
                className="text-sm font-medium text-slate-700 hover:text-slate-900 px-3 py-1.5 rounded-lg hover:bg-stone-100 transition-colors"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="text-sm font-medium text-slate-700 hover:text-slate-900 px-3 py-1.5 rounded-lg hover:bg-stone-100 transition-colors"
              >
                Register
              </Link>
            </div>
          )}

          <Link
            href="/donor/create"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 rounded-lg shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Donate Food</span>
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle menu"
            className="md:hidden p-2 rounded-lg text-slate-600 hover:bg-stone-100"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-stone-200 bg-white px-4 py-3 space-y-1">
          <Link href="/listings" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-stone-100">
            Surplus Feed
          </Link>
          <Link href="/impact" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-stone-100">
            Impact Telemetry
          </Link>
          {user && (
            <>
              <Link href="/reservations" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-stone-100">
                {user.role === 'donor' ? 'Donor Dispatch' : 'My Pickups'}
              </Link>
              {(user.role === 'ngo' || user.role === 'volunteer') && (
                <Link href="/watchlists" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-stone-100">
                  Watchlists
                </Link>
              )}
              <Link href="/settings" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-stone-100">
                Account & 2FA Settings
              </Link>
            </>
          )}
          <a href={`${spaUrl}/browse`} className="block px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-stone-100">
            Map View
          </a>
          <Link href="/forum" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-stone-100">
            Community Forum
          </Link>
          {user?.role === 'admin' && (
            <Link href="/admin" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm font-medium text-purple-700 hover:bg-purple-50">
              Admin Console
            </Link>
          )}
          {!user && (
            <div className="pt-2 border-t border-stone-100 flex gap-2">
              <Link href="/login" onClick={() => setMobileOpen(false)} className="flex-1 text-center py-2 rounded-lg border border-stone-200 text-sm font-medium text-slate-700">
                Sign In
              </Link>
              <Link href="/register" onClick={() => setMobileOpen(false)} className="flex-1 text-center py-2 rounded-lg bg-slate-900 text-sm font-medium text-white">
                Register
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
