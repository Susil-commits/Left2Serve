'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  Download,
  FileText,
  KeyRound,
  Package,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

interface AdminStats {
  totalUsers: number;
  totalNgos: number;
  totalDonors: number;
  totalVolunteers: number;
  totalListings: number;
  activeListings: number;
  totalReservations: number;
  pendingReservations: number;
  approvedReservations: number;
  collectedReservations: number;
  mealsSaved: number;
}

interface TrendPoint {
  date: string;
  reservations: number;
  meals: number;
}

interface AdminUserRow {
  id: number;
  name: string;
  email: string;
  role: string;
  organization?: string;
  is_active: boolean;
  created_at: string;
}

interface AdminOrderRow {
  id: number;
  food_title: string;
  quantity: number;
  status: string;
  reserver_name: string;
  reserver_org?: string;
  donor_name: string;
  created_at: string;
}

interface AdminListingRow {
  id: number;
  title: string;
  category: string;
  quantity: number;
  unit: string;
  status: string;
  donor_name?: string;
  created_at: string;
}

interface AuditEntry {
  id: number;
  actor_role?: string;
  action: string;
  target_type?: string;
  target_id?: number;
  detail?: string;
  ip?: string;
  created_at: string;
}

type AdminTab = 'overview' | 'users' | 'orders' | 'listings' | 'audit';

export default function AdminPage() {
  const { user, token, loading: authLoading, setSession } = useAuth();
  const [adminCode, setAdminCode] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [trends, setTrends] = useState<TrendPoint[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [listings, setListings] = useState<AdminListingRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [listingSearch, setListingSearch] = useState('');
  const [sysHealth, setSysHealth] = useState<{
    postgres: string;
    redis: string;
    queueState: string;
    durableStreams: boolean;
    queueDepth: number;
    totalProcessed: number;
    totalFailed: number;
    auditDropped: number;
    pushConfigured: boolean;
  } | null>(null);

  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';
  const isAdmin = user?.role === 'admin';

  const loadAdminData = useCallback(async () => {
    if (!token || !isAdmin) return;
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const uQs = new URLSearchParams({ limit: '50' });
      if (userSearch.trim()) uQs.set('search', userSearch.trim());
      const lQs = new URLSearchParams({ limit: '50' });
      if (listingSearch.trim()) lQs.set('search', listingSearch.trim());

      const [statsRes, trendsRes, usersRes, ordersRes, listingsRes, auditRes, readyRes, notifRes] = await Promise.all([
        fetch(`${apiBase}/api/admin/stats`, { headers }),
        fetch(`${apiBase}/api/admin/trends?days=14`, { headers }),
        fetch(`${apiBase}/api/admin/users?${uQs.toString()}`, { headers }),
        fetch(`${apiBase}/api/admin/orders`, { headers }),
        fetch(`${apiBase}/api/admin/listings?${lQs.toString()}`, { headers }),
        fetch(`${apiBase}/api/admin/audit-log?limit=60`, { headers }),
        fetch(`${apiBase}/api/health/ready`),
        fetch(`${apiBase}/api/health/notifications`),
      ]);

      setError('');
      if (statsRes.ok) setStats(await statsRes.json());
      if (trendsRes.ok) {
        const td = await trendsRes.json();
        setTrends(td.series || []);
      }
      if (usersRes.ok) {
        const ud = await usersRes.json();
        setUsers(ud.users || []);
      }
      if (ordersRes.ok) setOrders(await ordersRes.json());
      if (listingsRes.ok) {
        const ld = await listingsRes.json();
        setListings(ld.listings || []);
      }
      if (auditRes.ok) setAuditLogs(await auditRes.json());

      const readyJson = await readyRes.json().catch(() => ({}));
      const notifJson = await notifRes.json().catch(() => ({}));
      setSysHealth({
        postgres: String(readyJson.postgres || 'unknown'),
        redis: String(readyJson.redis || 'unknown'),
        queueState: String(notifJson.state || 'unknown'),
        durableStreams: Boolean(notifJson.durableStreams),
        queueDepth: Number(notifJson.queueDepth || 0),
        totalProcessed: Number(notifJson.totalProcessed || 0),
        totalFailed: Number(notifJson.totalFailed || 0),
        auditDropped: Number(notifJson.auditDropped || 0),
        pushConfigured: Boolean(notifJson.pushConfigured),
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load admin telemetry');
    } finally {
      setLoading(false);
    }
  }, [apiBase, token, isAdmin, userSearch, listingSearch]);

  useEffect(() => {
    const sync = async () => {
      if (!authLoading && isAdmin && token) {
        await loadAdminData();
      }
    };
    void sync();
  }, [authLoading, isAdmin, token, loadAdminData]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminCode.trim()) return;
    setLoggingIn(true);
    setError('');
    try {
      const res = await fetch(`${apiBase}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminCode: adminCode.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token || !data.user) {
        throw new Error(data.error || 'Invalid admin code');
      }
      setSession(data.token, {
        ...data.user,
        is_active: true,
        meals_saved: 0,
        created_at: new Date().toISOString(),
      });
      setAdminCode('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Admin authentication failed');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleToggleUserActive = async (target: AdminUserRow) => {
    if (!token) return;
    try {
      const res = await fetch(`${apiBase}/api/admin/users/${target.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isActive: !target.is_active }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || 'User update failed');
      setNotice(`Updated user ${target.email} active state.`);
      await loadAdminData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const handleResetPassword = async (target: AdminUserRow) => {
    if (!token) return;
    try {
      const res = await fetch(`${apiBase}/api/admin/users/${target.id}/password`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || 'Password reset failed');
      setNotice(`Reset password for ${target.email}. Temporary password: ${d.password || 'generated'}`);
      await loadAdminData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Password reset failed');
    }
  };

  const handleOrderStatus = async (orderId: number, status: 'approved' | 'collected' | 'cancelled') => {
    if (!token) return;
    try {
      const res = await fetch(`${apiBase}/api/admin/orders/${orderId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || 'Order update failed');
      setNotice(`Order #${orderId} updated to ${status}.`);
      await loadAdminData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Order update failed');
    }
  };

  const handleDeleteListing = async (listingId: number) => {
    if (!token) return;
    try {
      const res = await fetch(`${apiBase}/api/admin/listings/${listingId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Listing delete failed');
      setNotice(`Listing #${listingId} removed.`);
      await loadAdminData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Listing removal failed');
    }
  };

  const handleExportCSV = async (type: 'users' | 'listings' | 'reservations') => {
    if (!token) return;
    try {
      const res = await fetch(`${apiBase}/api/admin/export?type=${type}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `left2serve_${type}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'CSV export failed');
    }
  };

  if (authLoading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16 text-center text-sm text-slate-500">
        Verifying admin session...
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto px-4 py-20">
        <div className="bg-white rounded-2xl border border-stone-200 p-8 shadow-xs">
          <div className="w-11 h-11 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center mb-4">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">Admin Operations Console</h1>
          <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
            Enter the server-configured administrative access code to manage accounts, moderation, audit logs, and CSV exports.
          </p>

          {error && (
            <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Admin Access Code</label>
              <input
                type="password"
                required
                value={adminCode}
                onChange={(e) => setAdminCode(e.target.value)}
                placeholder="Enter ADMIN_CODE..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-purple-500/20"
              />
            </div>
            <button
              type="submit"
              disabled={loggingIn}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold disabled:opacity-50"
            >
              {loggingIn ? 'Authenticating...' : 'Unlock Operations Console'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const maxTrendMeals = Math.max(1, ...trends.map((t) => t.meals || 0));

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-purple-700">Platform Governance</div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight mt-1">Admin Operations Console</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {(['users', 'listings', 'reservations'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => handleExportCSV(t)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-semibold text-slate-700"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="capitalize">Export {t}</span>
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
          {notice}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-stone-200 pb-3">
        {(
          [
            { id: 'overview', label: 'Overview', icon: Activity },
            { id: 'users', label: `Users (${users.length})`, icon: Users },
            { id: 'orders', label: `Orders (${orders.length})`, icon: FileText },
            { id: 'listings', label: `Listings (${listings.length})`, icon: Package },
            { id: 'audit', label: `Audit Log (${auditLogs.length})`, icon: ShieldAlert },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
              tab === id
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-stone-200 text-slate-700 hover:bg-stone-50'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {loading && !stats ? (
        <div className="p-12 text-center text-sm text-slate-400">Loading platform metrics...</div>
      ) : (
        <>
          {tab === 'overview' && stats && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total Accounts', value: stats.totalUsers, sub: `${stats.totalDonors} donors · ${stats.totalNgos} NGOs` },
                  { label: 'Surplus Batches', value: stats.totalListings, sub: `${stats.activeListings} live active` },
                  { label: 'Claims Processed', value: stats.totalReservations, sub: `${stats.pendingReservations} pending · ${stats.approvedReservations} approved` },
                  { label: 'Meals Rescued', value: Math.round(stats.mealsSaved), sub: `${stats.collectedReservations} completed handovers` },
                ].map((kpi) => (
                  <div key={kpi.label} className="bg-white rounded-2xl border border-stone-200 p-5">
                    <div className="text-xs font-semibold text-slate-500">{kpi.label}</div>
                    <div className="mt-2 text-2xl font-extrabold font-mono text-slate-900 tabular-nums">
                      {kpi.value.toLocaleString()}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-400">{kpi.sub}</div>
                  </div>
                ))}
              </div>

              <div className="bg-white rounded-2xl border border-stone-200 p-6">
                <h2 className="text-sm font-bold text-slate-900 mb-4">14-Day Rescue Volume (Meals Collected)</h2>
                <div className="grid grid-cols-7 sm:grid-cols-14 gap-2 items-end h-40">
                  {trends.map((pt) => {
                    const pct = Math.max(6, Math.round((pt.meals / maxTrendMeals) * 100));
                    return (
                      <div key={pt.date} className="flex flex-col items-center justify-end h-full gap-1.5 group">
                        <div className="text-[10px] font-mono text-slate-400 opacity-0 group-hover:opacity-100">
                          {pt.meals}
                        </div>
                        <div
                          style={{ height: `${pct}%` }}
                          className="w-full rounded-t-md bg-rose-600/85 hover:bg-rose-600 transition-colors"
                          title={`${pt.date}: ${pt.meals} meals, ${pt.reservations} claims`}
                        />
                        <div className="text-[9px] font-mono text-slate-400 truncate max-w-full">
                          {pt.date.slice(5)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {sysHealth && (
                <div className="bg-white rounded-2xl border border-stone-200 p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-slate-900">Infrastructure &amp; Circuit Breaker Health</h2>
                    <span
                      className={`px-2.5 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase ${
                        sysHealth.queueState === 'CLOSED'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      Queue: {sysHealth.queueState}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
                    <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                      <div className="text-[10px] text-slate-400 uppercase">PostgreSQL</div>
                      <div className="mt-1 font-bold text-slate-900 uppercase">{sysHealth.postgres}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                      <div className="text-[10px] text-slate-400 uppercase">Redis</div>
                      <div className="mt-1 font-bold text-slate-900 uppercase">{sysHealth.redis}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                      <div className="text-[10px] text-slate-400 uppercase">Streams / Depth</div>
                      <div className="mt-1 font-bold text-slate-900">
                        {sysHealth.durableStreams ? 'ON' : 'MEM'} · {sysHealth.queueDepth}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                      <div className="text-[10px] text-slate-400 uppercase">Processed / Failed</div>
                      <div className="mt-1 font-bold text-slate-900">
                        {sysHealth.totalProcessed} / {sysHealth.totalFailed}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-4 text-[11px] font-mono text-slate-500">
                    <span>Web Push: {sysHealth.pushConfigured ? 'configured' : 'disabled'}</span>
                    <span>Audit Queue Drops: {sysHealth.auditDropped}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'users' && (
            <div className="space-y-3">
              <div className="relative max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search name, email, or organization..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>
            <div className="bg-white rounded-2xl border border-stone-200 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 border-b border-stone-200 text-slate-500 uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Account</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{u.name}</div>
                        <div className="text-slate-500 font-mono">{u.email}</div>
                      </td>
                      <td className="px-4 py-3 uppercase font-semibold text-slate-700">{u.role}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            u.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {u.is_active ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        {u.role !== 'admin' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleUserActive(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-200 hover:bg-stone-50 font-semibold text-slate-700"
                            >
                              {u.is_active ? <UserX className="w-3.5 h-3.5 text-rose-600" /> : <UserCheck className="w-3.5 h-3.5 text-emerald-600" />}
                              <span>{u.is_active ? 'Suspend' : 'Activate'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleResetPassword(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-200 hover:bg-stone-50 font-semibold text-slate-700"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              <span>Reset Password</span>
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </div>
          )}

          {tab === 'orders' && (
            <div className="bg-white rounded-2xl border border-stone-200 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 border-b border-stone-200 text-slate-500 uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Receiver</th>
                    <th className="px-4 py-3">Qty</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Override</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {orders.slice(0, 60).map((ord) => (
                    <tr key={ord.id}>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">#{ord.id} · {ord.food_title}</div>
                        <div className="text-slate-500">Donor: {ord.donor_name}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{ord.reserver_org || ord.reserver_name}</td>
                      <td className="px-4 py-3 font-mono">{ord.quantity}</td>
                      <td className="px-4 py-3 uppercase font-semibold">{ord.status}</td>
                      <td className="px-4 py-3 text-right space-x-1.5">
                        {ord.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => handleOrderStatus(ord.id, 'approved')}
                            className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-semibold"
                          >
                            Approve
                          </button>
                        )}
                        {ord.status === 'approved' && (
                          <button
                            type="button"
                            onClick={() => handleOrderStatus(ord.id, 'collected')}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold"
                          >
                            Collect
                          </button>
                        )}
                        {(ord.status === 'pending' || ord.status === 'approved') && (
                          <button
                            type="button"
                            onClick={() => handleOrderStatus(ord.id, 'cancelled')}
                            className="px-2.5 py-1 rounded-lg border border-stone-200 text-rose-600 font-semibold"
                          >
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'listings' && (
            <div className="space-y-3">
              <div className="relative max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={listingSearch}
                  onChange={(e) => setListingSearch(e.target.value)}
                  placeholder="Search batch title, category, or donor..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>
            <div className="bg-white rounded-2xl border border-stone-200 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 border-b border-stone-200 text-slate-500 uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Listing</th>
                    <th className="px-4 py-3">Donor</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Moderation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {listings.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{l.title}</div>
                        <div className="text-slate-500 font-mono">
                          {l.quantity} {l.unit} · {l.category}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{l.donor_name || 'Donor'}</td>
                      <td className="px-4 py-3 uppercase font-semibold">{l.status}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteListing(l.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 font-semibold"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </div>
          )}

          {tab === 'audit' && (
            <div className="bg-white rounded-2xl border border-stone-200 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 border-b border-stone-200 text-slate-500 uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Detail</th>
                    <th className="px-4 py-3">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 font-mono text-[11px]">
                  {auditLogs.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                        {new Date(a.created_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{a.actor_role || 'system'}</td>
                      <td className="px-4 py-3 font-bold text-slate-900">{a.action}</td>
                      <td className="px-4 py-3 text-slate-600">{a.detail || '-'}</td>
                      <td className="px-4 py-3 text-slate-400">{a.ip || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
