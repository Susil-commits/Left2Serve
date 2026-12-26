'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { AlertCircle, Award, CheckCircle2, Download, KeyRound, ShieldCheck, Trash2, UserCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

const BADGE_LABELS: Record<string, string> = {
  bronze: 'Bronze Partner (10+ meals)',
  silver: 'Silver Partner (50+ meals)',
  gold: 'Gold Partner (100+ meals)',
  platinum: 'Platinum Partner (500+ meals)',
  eco_hero: 'Eco Hero (1,000+ meals)',
};

export default function SettingsPage() {
  const { user, token, loading: authLoading, refreshUser, logout } = useAuth();

  // Profile fields
  const [name, setName] = useState('');
  const [organization, setOrganization] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);

  // Password fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);

  // 2FA fields
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [totpSecret, setTotpSecret] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [disableOtp, setDisableOtp] = useState('');
  const [tfaLoading, setTfaLoading] = useState(false);
  const [badges, setBadges] = useState<string[]>([]);
  const [mealsSaved, setMealsSaved] = useState(0);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [privacyLoading, setPrivacyLoading] = useState(false);

  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';

  useEffect(() => {
    let active = true;
    const hydrate = async () => {
      if (!token) return;
      try {
        const res = await fetch(`${apiBase}/api/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok || !active) return;
        const me = await res.json();
        setName(me.name || '');
        setOrganization(me.organization || '');
        setPhone(me.phone || '');
        setAddress(me.address || '');
        setTwoFactorEnabled(Boolean(me.two_factor_enabled));
        setBadges(Array.isArray(me.badges) ? me.badges : []);
        setMealsSaved(Number(me.meals_saved || 0));
      } catch {
        // Ignore offline
      }
    };
    void hydrate();
    return () => {
      active = false;
    };
  }, [apiBase, token]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setProfileSaving(true);
    setNotice(null);

    try {
      const res = await fetch(`${apiBase}/api/auth/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name, organization, phone, address }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to update profile');
      await refreshUser();
      setNotice({ type: 'ok', text: 'Organization profile updated.' });
    } catch (err: unknown) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Profile update failed' });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setPasswordSaving(true);
    setNotice(null);

    try {
      const res = await fetch(`${apiBase}/api/auth/password`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ current: currentPassword, newPass: newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to change password');

      if (data.token && typeof window !== 'undefined') {
        localStorage.setItem('token', data.token);
        document.cookie = `left2serve_token=${data.token}; path=/; max-age=${7 * 86400}; SameSite=Lax`;
      }
      setCurrentPassword('');
      setNewPassword('');
      setNotice({ type: 'ok', text: 'Password updated and previous sessions revoked.' });
    } catch (err: unknown) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Password change failed' });
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleSetup2FA = async () => {
    if (!token) return;
    setTfaLoading(true);
    setNotice(null);
    try {
      const res = await fetch(`${apiBase}/api/auth/2fa/setup`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to initialize 2FA');
      setQrCodeUrl(data.qrCodeUrl || '');
      setTotpSecret(data.secret || '');
    } catch (err: unknown) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : '2FA setup failed' });
    } finally {
      setTfaLoading(false);
    }
  };

  const handleVerify2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setTfaLoading(true);
    setNotice(null);
    try {
      const res = await fetch(`${apiBase}/api/auth/2fa/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ token: otpCode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Invalid verification code');
      setTwoFactorEnabled(true);
      setQrCodeUrl('');
      setTotpSecret('');
      setOtpCode('');
      setNotice({ type: 'ok', text: 'Two-factor authentication is now enabled.' });
    } catch (err: unknown) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : '2FA verification failed' });
    } finally {
      setTfaLoading(false);
    }
  };

  const handleDisable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setTfaLoading(true);
    setNotice(null);
    try {
      const res = await fetch(`${apiBase}/api/auth/2fa/disable`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ token: disableOtp }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to disable 2FA');
      setTwoFactorEnabled(false);
      setDisableOtp('');
      setNotice({ type: 'ok', text: 'Two-factor authentication disabled.' });
    } catch (err: unknown) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Could not disable 2FA' });
    } finally {
      setTfaLoading(false);
    }
  };

  if (authLoading) {
    return <div className="max-w-3xl mx-auto px-4 py-16 text-center text-sm text-slate-500">Loading security settings...</div>;
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <ShieldCheck className="w-10 h-10 text-slate-300 mx-auto" />
        <h1 className="mt-4 text-xl font-bold text-slate-900">Sign in to manage account security</h1>
        <Link href="/login?redirect=/settings" className="mt-6 inline-flex px-5 py-2.5 rounded-xl bg-rose-600 text-white text-sm font-semibold">
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div>
        <div className="text-xs font-semibold uppercase tracking-wider text-rose-600">Account &amp; Security</div>
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight mt-1">Profile &amp; 2FA Settings</h1>
      </div>

      {notice && (
        <div
          className={`p-4 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Profile Form */}
      <form onSubmit={handleSaveProfile} className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-2 border-b border-stone-100 pb-3">
          <UserCheck className="w-4 h-4 text-slate-500" />
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">Organization &amp; Contact</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Organization</label>
            <input
              type="text"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Phone</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Base Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={profileSaving}
          className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50"
        >
          {profileSaving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>

      {/* Password Form */}
      <form onSubmit={handleChangePassword} className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-2 border-b border-stone-100 pb-3">
          <KeyRound className="w-4 h-4 text-slate-500" />
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">Change Password</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">New Password (min. 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={passwordSaving}
          className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50"
        >
          {passwordSaving ? 'Updating...' : 'Update Password'}
        </button>
      </form>

      {/* 2FA Section */}
      <div className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-8 space-y-4">
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">Two-Factor Authentication (TOTP)</h2>
          </div>
          <span
            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase ${
              twoFactorEnabled ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-stone-100 text-slate-600'
            }`}
          >
            {twoFactorEnabled ? 'Enabled' : 'Disabled'}
          </span>
        </div>

        {twoFactorEnabled ? (
          <form onSubmit={handleDisable2FA} className="space-y-3">
            <p className="text-xs text-slate-600">Enter a valid 6-digit code from your authenticator app to disable 2FA.</p>
            <div className="flex gap-2 max-w-xs">
              <input
                type="text"
                required
                maxLength={6}
                value={disableOtp}
                onChange={(e) => setDisableOtp(e.target.value)}
                placeholder="123456"
                className="flex-1 px-3.5 py-2 rounded-xl border border-stone-200 text-sm font-mono text-center"
              />
              <button
                type="submit"
                disabled={tfaLoading}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
              >
                Disable
              </button>
            </div>
          </form>
        ) : qrCodeUrl ? (
          <form onSubmit={handleVerify2FA} className="space-y-4">
            <p className="text-xs text-slate-600">Scan this QR code with Google Authenticator, Authy, or 1Password, then enter the 6-digit code below.</p>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrCodeUrl} alt="2FA QR Code" className="w-36 h-36 rounded-xl border border-stone-200 p-2 bg-white" />
              <div className="space-y-2 text-xs">
                <div className="font-semibold text-slate-700">Manual Setup Key</div>
                <code className="block px-3 py-1.5 rounded-lg bg-stone-100 font-mono text-slate-900 select-all">{totpSecret}</code>
                <div className="flex gap-2 pt-2">
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="123456"
                    className="w-32 px-3 py-2 rounded-xl border border-stone-200 text-sm font-mono text-center"
                  />
                  <button
                    type="submit"
                    disabled={tfaLoading}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                  >
                    Verify &amp; Enable
                  </button>
                </div>
              </div>
            </div>
          </form>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-slate-600">
              Protect your organization account against stolen credentials by requiring a time-based one-time password at login.
            </p>
            <button
              type="button"
              onClick={handleSetup2FA}
              disabled={tfaLoading}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
            >
              {tfaLoading ? 'Generating Secret...' : 'Configure 2FA Authenticator'}
            </button>
          </div>
        )}
      </div>

      {/* Earned Badges & Impact */}
      <div className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-8 space-y-4">
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-600" />
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">Verified Partner Impact &amp; Badges</h2>
          </div>
          <span className="text-xs font-mono font-bold text-slate-700 tabular-nums">
            {mealsSaved.toLocaleString()} meals saved
          </span>
        </div>
        {badges.length === 0 ? (
          <p className="text-xs text-slate-500">
            Complete QR-verified handovers to unlock Bronze (10+), Silver (50+), Gold (100+), Platinum (500+), and Eco Hero (1,000+) badges.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {badges.map((b) => (
              <span
                key={b}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold"
              >
                <Award className="w-3.5 h-3.5 text-amber-600" />
                <span>{BADGE_LABELS[b] || b}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Privacy & GDPR Data Controls */}
      <div className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">Data Export &amp; Account Lifecycle</h2>
          <button
            type="button"
            disabled={privacyLoading}
            onClick={async () => {
              if (!token) return;
              setPrivacyLoading(true);
              setNotice(null);
              try {
                const res = await fetch(`${apiBase}/api/auth/export`, {
                  headers: { Authorization: `Bearer ${token}` },
                });
                if (!res.ok) throw new Error('Unable to export account data');
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'left2serve_my_data.json';
                a.click();
                URL.revokeObjectURL(url);
                setNotice({ type: 'ok', text: 'Downloaded your personal data archive (JSON).' });
              } catch (err: unknown) {
                setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Export failed' });
              } finally {
                setPrivacyLoading(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-200 hover:bg-stone-50 text-xs font-semibold text-slate-700"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export My Data</span>
          </button>
        </div>

        <div className="p-4 rounded-xl bg-rose-50/70 border border-rose-200 space-y-3">
          <div className="text-xs font-bold text-rose-900">Deactivate &amp; Anonymize Account</div>
          <p className="text-xs text-rose-800 leading-relaxed">
            This immediately revokes all active tokens, removes personal contact information (name, email, phone, address, 2FA, push subscriptions), and preserves anonymized aggregate meal telemetry. Type <code>DELETE</code> to confirm.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 max-w-md">
            <input
              type="text"
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              placeholder="Type DELETE"
              className="flex-1 px-3 py-2 rounded-xl border border-rose-200 bg-white text-xs font-mono"
            />
            <button
              type="button"
              disabled={privacyLoading || deleteConfirm !== 'DELETE'}
              onClick={async () => {
                if (!token) return;
                setPrivacyLoading(true);
                setNotice(null);
                try {
                  const res = await fetch(`${apiBase}/api/auth/me`, {
                    method: 'DELETE',
                    headers: { Authorization: `Bearer ${token}` },
                  });
                  const data = await res.json().catch(() => ({}));
                  if (!res.ok) throw new Error(data.error || 'Account deletion failed');
                  logout();
                } catch (err: unknown) {
                  setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Account deletion failed' });
                } finally {
                  setPrivacyLoading(false);
                }
              }}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Account</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
