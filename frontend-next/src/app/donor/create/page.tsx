'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  BookmarkPlus,
  Building2,
  CalendarHeart,
  Camera,
  CheckCircle2,
  ChefHat,
  Home as HomeIcon,
  Navigation,
  ShieldCheck,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { FoodListing } from '@/types';

const categories = [
  { value: 'restaurant', label: 'Restaurant', icon: Utensils, desc: 'Surplus meal preps or daily buffet items' },
  { value: 'event', label: 'Event / Banquet', icon: CalendarHeart, desc: 'Unserved trays from weddings or conferences' },
  { value: 'hotel', label: 'Hotel Kitchen', icon: Building2, desc: 'High-volume breakfast or dinner recovery' },
  { value: 'caterer', label: 'Caterer', icon: ChefHat, desc: 'Pre-packaged box meals or catering trays' },
  { value: 'household', label: 'Household', icon: HomeIcon, desc: 'Sealed groceries or home-cooked surplus' },
] as const;

const dietaryOptions = [
  'Vegetarian',
  'Vegan',
  'Halal',
  'Gluten-Free',
  'Nut-Free',
  'Dairy-Free',
  'Kosher',
];

function computeExpiryInputValue(hoursAhead: number): string {
  const d = new Date(Date.now() + hoursAhead * 3600 * 1000);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export default function CreateListingPage() {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<'restaurant' | 'event' | 'hotel' | 'caterer' | 'household'>('restaurant');
  const [quantity, setQuantity] = useState('10');
  const [unit, setUnit] = useState('servings');
  const [price, setPrice] = useState('0');
  const [expiryDate, setExpiryDate] = useState(() => computeExpiryInputValue(4));
  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupInstructions, setPickupInstructions] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [isTemplate, setIsTemplate] = useState(false);
  const [templates, setTemplates] = useState<FoodListing[]>([]);
  const [editListingId, setEditListingId] = useState<number | null>(null);
  const [dietary, setDietary] = useState<string[]>([]);
  const [hasSafetyChecklist, setHasSafetyChecklist] = useState(false);
  const [imageUrl, setImageUrl] = useState('');

  const { user, token } = useAuth();
  const router = useRouter();
  const [aiGenerating, setAiGenerating] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [analyzingImage, setAnalyzingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';

  const applyListingToForm = (l: FoodListing, isEdit: boolean) => {
    setTitle(l.title || '');
    setDescription(l.description || '');
    if (['restaurant', 'event', 'hotel', 'caterer', 'household'].includes(l.category)) {
      setCategory(l.category as 'restaurant' | 'event' | 'hotel' | 'caterer' | 'household');
    }
    setQuantity(String(l.quantity || 10));
    setUnit(l.unit || 'servings');
    setPrice(String(l.price || 0));
    setPickupAddress(l.pickup_address || '');
    setPickupInstructions(l.pickup_instructions || '');
    if (typeof l.latitude === 'number') setLatitude(String(l.latitude));
    if (typeof l.longitude === 'number') setLongitude(String(l.longitude));
    setDietary(Array.isArray(l.dietary_preferences) ? l.dietary_preferences : []);
    setImageUrl(Array.isArray(l.image_urls) && l.image_urls.length > 0 ? l.image_urls[0] : '');
    if (isEdit && l.expiry_date) {
      const d = new Date(l.expiry_date);
      setExpiryDate(new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16));
      setHasSafetyChecklist(Boolean(l.has_safety_checklist));
    }
  };

  useEffect(() => {
    let active = true;
    const hydrate = async () => {
      const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('token') : null);
      if (authToken) {
        try {
          const tRes = await fetch(`${apiBase}/api/listings/templates`, {
            headers: { Authorization: `Bearer ${authToken}` },
          });
          if (tRes.ok && active) {
            const list: FoodListing[] = await tRes.json();
            setTemplates(Array.isArray(list) ? list : []);
          }
        } catch {
          // Ignore template load failure
        }
      }

      if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      const editId = params.get('edit');
      const cloneId = params.get('clone');
      const targetId = editId || cloneId;
      if (!targetId) return;

      try {
        const res = await fetch(`${apiBase}/api/listings/${targetId}`, {
          headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
        });
        if (!res.ok || !active) return;
        const data: FoodListing = await res.json();
        applyListingToForm(data, Boolean(editId));
        if (editId) {
          setEditListingId(Number(editId));
        }
      } catch {
        // Ignore
      }
    };
    void hydrate();
    return () => {
      active = false;
    };
  }, [apiBase, token]);

  const handleUseGPS = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setErrorMsg('Browser geolocation is unavailable.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setErrorMsg('');
      },
      () => {
        setErrorMsg('Location permission denied. Enter latitude/longitude manually to enable proximity alerts.');
      },
      { enableHighAccuracy: false, timeout: 6000 }
    );
  };

  const toggleDietary = (item: string) => {
    setDietary((prev) =>
      prev.includes(item) ? prev.filter((d) => d !== item) : [...prev, item]
    );
  };

  const setQuickExpiry = (hours: number) => {
    setExpiryDate(computeExpiryInputValue(hours));
  };

  const handleGenerateDescription = async () => {
    if (!title) {
      setErrorMsg('Enter a meal title before generating an AI description.');
      return;
    }
    setErrorMsg('');
    setAiGenerating(true);

    const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('token') : null);

    try {
      const res = await fetch(`${apiBase}/api/ai/describe`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ title, category }),
      });

      if (!res.ok) {
        setDescription(
          `Freshly prepared ${title.toLowerCase()} from our ${category} kitchen. Packaged under food safety guidelines and ready for immediate pickup.`
        );
      } else {
        const data = await res.json();
        setDescription(data.description || data.text || '');
      }
    } catch {
      setDescription(
        `Freshly prepared ${title.toLowerCase()} from our ${category} kitchen. Packaged under food safety guidelines and ready for immediate pickup.`
      );
    } finally {
      setAiGenerating(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('token') : null);
    if (!authToken) {
      setErrorMsg('Please sign in first to upload meal images.');
      return;
    }

    setUploadingImage(true);
    setErrorMsg('');
    try {
      const formData = new FormData();
      formData.append('images', file);
      const res = await fetch(`${apiBase}/api/listings/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !Array.isArray(data.urls) || data.urls.length === 0) {
        throw new Error(data.error || 'Failed to upload image');
      }
      setImageUrl(data.urls[0]);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleAnalyzeImage = async () => {
    if (!imageUrl) {
      setErrorMsg('Upload or paste an image URL first to run AI vision analysis.');
      return;
    }
    const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('token') : null);
    if (!authToken) {
      setErrorMsg('Please sign in as a donor to use AI image analysis.');
      return;
    }
    setAnalyzingImage(true);
    setErrorMsg('');
    try {
      const res = await fetch(`${apiBase}/api/listings/analyze-image`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ imageUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'AI image analysis failed');
      }
      if (data.title) setTitle(data.title);
      if (data.description) setDescription(data.description);
      if (data.category && ['restaurant', 'event', 'hotel', 'caterer', 'household'].includes(data.category)) {
        setCategory(data.category);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'AI image analysis failed');
    } finally {
      setAnalyzingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !quantity || !pickupAddress || !hasSafetyChecklist) {
      setErrorMsg('Complete all required fields and confirm the food safety checklist.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('token') : null);

    const parsedLat = latitude.trim() !== '' ? parseFloat(latitude) : undefined;
    const parsedLng = longitude.trim() !== '' ? parseFloat(longitude) : undefined;

    const payload = {
      title,
      description,
      category,
      quantity: parseInt(quantity, 10),
      unit,
      price: parseFloat(price) || 0,
      expiry_date: new Date(expiryDate).toISOString(),
      pickup_address: pickupAddress,
      pickup_instructions: pickupInstructions,
      image_urls: imageUrl ? [imageUrl] : [],
      dietary_preferences: dietary,
      has_safety_checklist: hasSafetyChecklist,
      is_template: isTemplate,
      ...(parsedLat !== undefined && !Number.isNaN(parsedLat) ? { latitude: parsedLat } : {}),
      ...(parsedLng !== undefined && !Number.isNaN(parsedLng) ? { longitude: parsedLng } : {}),
    };

    try {
      const targetUrl = editListingId ? `${apiBase}/api/listings/${editListingId}` : `${apiBase}/api/listings`;
      const res = await fetch(targetUrl, {
        method: editListingId ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify(payload),
      });

      if (res.status === 401 || res.status === 403) {
        router.push('/login?redirect=/donor/create');
        return;
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to publish listing');
      }

      const created = await res.json();
      setSubmitted(created.id || 1);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <div className="w-14 h-14 bg-emerald-50 border border-emerald-200 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto mb-6">
          <CheckCircle2 className="w-7 h-7" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
          Surplus batch published
        </h1>
        <p className="mt-3 text-slate-600 text-sm max-w-md mx-auto leading-relaxed">
          Your batch has been queued for proximity matching. Nearby NGOs and volunteer drivers within range are being alerted.
        </p>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            href={`/listings/${submitted}`}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-semibold text-sm transition-colors"
          >
            <span>View Batch Page</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/reservations"
            className="px-5 py-2.5 bg-white border border-stone-200 hover:bg-stone-50 text-slate-800 rounded-xl font-semibold text-sm transition-colors"
          >
            Open Donor Dispatch
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
      <div className="mb-8">
        <div className="text-xs font-semibold uppercase tracking-wider text-rose-600">
          Donor Intake
        </div>
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight mt-1">
          {editListingId ? 'Edit Surplus Batch' : 'Publish Surplus Food Batch'}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Standardized batch intake with GPS proximity matching, saved kitchen templates, and AI formatting.
        </p>
      </div>

      {templates.length > 0 && !editListingId && (
        <div className="mb-6 p-4 bg-white border border-stone-200 rounded-2xl space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Load Saved Kitchen Template
          </div>
          <div className="flex flex-wrap gap-2">
            {templates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => applyListingToForm(tpl, false)}
                className="px-3 py-1.5 rounded-lg bg-stone-100 hover:bg-rose-50 hover:text-rose-700 text-slate-700 text-xs font-semibold transition-colors"
              >
                {tpl.title}
              </button>
            ))}
          </div>
        </div>
      )}

      {!user && (
        <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center justify-between gap-4">
          <span>Drafting as guest. Sign in with a Donor account to publish live batches.</span>
          <Link href="/login?redirect=/donor/create" className="font-bold underline shrink-0">
            Sign In
          </Link>
        </div>
      )}

      {errorMsg && (
        <div className="mb-6 p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-8 bg-white p-6 sm:p-8 rounded-2xl border border-stone-200">
        {/* Category Picker */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-3">
            1. Source Category
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {categories.map((cat) => {
              const isSelected = category === cat.value;
              const Icon = cat.icon;
              return (
                <button
                  type="button"
                  key={cat.value}
                  onClick={() => setCategory(cat.value)}
                  className={`p-3.5 rounded-xl border text-left transition-all ${
                    isSelected
                      ? 'border-rose-600 bg-rose-50/60 ring-2 ring-rose-600/15'
                      : 'border-stone-200 hover:border-stone-300 bg-white'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isSelected ? 'text-rose-600' : 'text-slate-500'}`} />
                  <div className="mt-2 font-bold text-xs text-slate-900">{cat.label}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">{cat.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Meal Photo & Vision */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
            2. Photo &amp; AI Vision Scan (Optional)
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-stone-300 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-slate-700 cursor-pointer">
              <Camera className="w-4 h-4 text-slate-500" />
              <span>{uploadingImage ? 'Uploading...' : 'Upload Photo'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileUpload}
                disabled={uploadingImage}
                className="hidden"
              />
            </label>
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="Or paste hosted photo URL..."
              className="flex-1 px-4 py-2.5 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
            />
            {imageUrl && (
              <button
                type="button"
                onClick={handleAnalyzeImage}
                disabled={analyzingImage}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{analyzingImage ? 'Analyzing...' : 'Auto-Fill from Photo'}</span>
              </button>
            )}
          </div>
          {imageUrl && (
            <div className="mt-3 w-32 h-24 rounded-xl overflow-hidden border border-stone-200 bg-stone-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageUrl} alt="Meal preview" className="w-full h-full object-cover" />
            </div>
          )}
        </div>

        {/* Title & Description */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
            3. Batch Details
          </label>
          <div className="space-y-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Vegetable Biryani Trays, Fresh Bakery Loaves"
              className="w-full px-4 py-2.5 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
            />

            <div className="relative">
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Packaging format, temperature state, allergen notes..."
                className="w-full px-4 py-3 pb-12 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 text-slate-800"
              />
              <button
                type="button"
                onClick={handleGenerateDescription}
                disabled={aiGenerating}
                className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{aiGenerating ? 'Generating...' : 'AI Enhance'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Quantity, Unit & Price */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
              Quantity
            </label>
            <input
              type="number"
              min="1"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-stone-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
              Unit
            </label>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 bg-white"
            >
              <option value="servings">Servings</option>
              <option value="boxes">Food Boxes</option>
              <option value="trays">Trays</option>
              <option value="kg">Kilograms (kg)</option>
              <option value="items">Individual Items</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
              Cost (INR)
            </label>
            <input
              type="number"
              min="0"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="0 (Free)"
              className="w-full px-4 py-2.5 rounded-xl border border-stone-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
            />
          </div>
        </div>

        {/* Expiry Window */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
              Pickup Cutoff Window
            </label>
            <div className="flex gap-1.5">
              {[
                { label: '+2h', hours: 2 },
                { label: '+4h', hours: 4 },
                { label: '+8h', hours: 8 },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setQuickExpiry(opt.hours)}
                  className="px-2.5 py-1 rounded-md bg-stone-100 hover:bg-stone-200 text-slate-700 text-[11px] font-mono font-semibold"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <input
            type="datetime-local"
            required
            value={expiryDate}
            onChange={(e) => setExpiryDate(e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl border border-stone-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
          />
        </div>

        {/* Dietary Tags */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
            Dietary Classification
          </label>
          <div className="flex flex-wrap gap-2">
            {dietaryOptions.map((item) => {
              const isSelected = dietary.includes(item);
              return (
                <button
                  type="button"
                  key={item}
                  onClick={() => toggleDietary(item)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-stone-50 text-slate-600 border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>

        {/* Location */}
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
              Pickup Address
            </label>
            <input
              type="text"
              required
              value={pickupAddress}
              onChange={(e) => setPickupAddress(e.target.value)}
              placeholder="e.g. 142 Indiranagar 100ft Road, Bengaluru"
              className="w-full px-4 py-2.5 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
              Handover Instructions (Optional)
            </label>
            <input
              type="text"
              value={pickupInstructions}
              onChange={(e) => setPickupInstructions(e.target.value)}
              placeholder="e.g. Ask for shift lead at service entrance"
              className="w-full px-4 py-2.5 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
            />
          </div>

          <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Spatial Coordinates (Watchlist &amp; Map Matching)
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Required to notify nearby NGOs/volunteers and pin this batch on the Spatial Map Radar.
                </p>
              </div>
              <button
                type="button"
                onClick={handleUseGPS}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Use My GPS</span>
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="number"
                step="any"
                min="-90"
                max="90"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                placeholder="Latitude (e.g. 12.9716)"
                className="w-full px-3.5 py-2 rounded-xl border border-stone-200 bg-white text-xs font-mono focus:outline-none"
              />
              <input
                type="number"
                step="any"
                min="-180"
                max="180"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                placeholder="Longitude (e.g. 77.5946)"
                className="w-full px-3.5 py-2 rounded-xl border border-stone-200 bg-white text-xs font-mono focus:outline-none"
              />
            </div>
          </div>
        </div>

        {!editListingId && (
          <label className="flex items-center gap-2.5 text-xs text-slate-700 font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={isTemplate}
              onChange={(e) => setIsTemplate(e.target.checked)}
              className="h-4 w-4 rounded border-stone-300 text-slate-900"
            />
            <BookmarkPlus className="w-4 h-4 text-slate-500" />
            <span>Save as reusable daily kitchen template</span>
          </label>
        )}

        {/* Safety Attestation */}
        <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              required
              checked={hasSafetyChecklist}
              onChange={(e) => setHasSafetyChecklist(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded text-emerald-600 focus:ring-emerald-500 border-emerald-300"
            />
            <div className="text-xs text-emerald-950 leading-relaxed">
              <span className="font-bold inline-flex items-center gap-1 mr-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                Food Safety Attestation:
              </span>
              I confirm this batch was prepared hygienically, held at safe temperatures, and sealed in food-grade containers.
            </div>
          </label>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-sm shadow-xs transition-colors disabled:opacity-50"
        >
          <span>{submitting ? 'Saving...' : editListingId ? 'Save Batch Changes' : isTemplate ? 'Save Template' : 'Publish Surplus Batch'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
