'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, Building2, Truck, Utensils } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

const roleOptions = [
  {
    role: 'donor',
    label: 'Food Donor',
    icon: Utensils,
    desc: 'Restaurants, hotels, caterers, event venues',
  },
  {
    role: 'ngo',
    label: 'NGO / Shelter',
    icon: Building2,
    desc: 'Community kitchens and relief centers',
  },
  {
    role: 'volunteer',
    label: 'Volunteer Driver',
    icon: Truck,
    desc: 'Transport surplus batches locally',
  },
] as const;

export default function RegisterPage() {
  const [role, setRole] = useState<'donor' | 'ngo' | 'volunteer'>('donor');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organization, setOrganization] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const router = useRouter();
  const { register } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      setSubmitting(false);
      return;
    }

    const res = await register({
      role,
      name,
      email,
      password,
      organization: organization || undefined,
      phone: phone || undefined,
      address: address || undefined,
    });

    if (!res.success) {
      setError(res.error || 'Failed to register account');
      setSubmitting(false);
      return;
    }

    if (role === 'donor') {
      router.push('/donor/create');
    } else {
      router.push('/listings');
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg bg-white rounded-2xl border border-stone-200 p-8 sm:p-10">
        <div className="mb-8">
          <div className="inline-flex items-center gap-2 mb-4">
            <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-rose-600 to-rose-800 text-white font-bold text-xs flex items-center justify-center">
              L2
            </span>
            <span className="font-bold text-lg text-slate-900 tracking-tight">
              Left<span className="text-rose-600">2</span>Serve
            </span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Create an organization or driver account
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Select your operational role to join the local redistribution network.
          </p>
        </div>

        {error && (
          <div className="mb-5 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
              Operational Role
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {roleOptions.map((opt) => {
                const isSelected = role === opt.role;
                const Icon = opt.icon;
                return (
                  <button
                    type="button"
                    key={opt.role}
                    onClick={() => setRole(opt.role)}
                    className={`p-3.5 rounded-xl border text-left transition-all ${
                      isSelected
                        ? 'border-rose-600 bg-rose-50/60 ring-2 ring-rose-600/15'
                        : 'border-stone-200 hover:border-stone-300 bg-white'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${isSelected ? 'text-rose-600' : 'text-slate-500'}`} />
                    <div className="mt-2 font-bold text-xs text-slate-900">{opt.label}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
              Full Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Priya Sharma"
              className="w-full px-4 py-2.5 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
            />
          </div>

          {(role === 'donor' || role === 'ngo') && (
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Organization / Kitchen Name
              </label>
              <input
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder={role === 'donor' ? 'e.g. Bistro 108' : 'e.g. Hope Shelter Foundation'}
                className="w-full px-4 py-2.5 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.org"
                className="w-full px-4 py-2.5 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Phone Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-4 py-2.5 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
              Password (min. 8 characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a strong password"
              className="w-full px-4 py-2.5 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
              Base Address / City
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="e.g. Koramangala, Bengaluru"
              className="w-full px-4 py-2.5 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-sm transition-colors disabled:opacity-50"
          >
            <span>{submitting ? 'Creating Account...' : 'Complete Registration'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-7 pt-5 border-t border-stone-100 text-center text-xs text-slate-500">
          <span>Already registered? </span>
          <Link href="/login" className="font-semibold text-rose-600 hover:text-rose-700">
            Sign in here
          </Link>
        </div>
      </div>
    </div>
  );
}
