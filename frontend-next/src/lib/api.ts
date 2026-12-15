import { FoodListing, PaginatedListings, ImpactStats } from '@/types';

const rawServerBase =
  process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
const API_BASE = /^https?:\/\//i.test(rawServerBase) ? rawServerBase : 'http://localhost:5000';

export async function fetchListings(params: {
  page?: number;
  limit?: number;
  category?: string;
  search?: string;
  dietary?: string;
  sort?: string;
  cursor?: string;
  lat?: string;
  lng?: string;
  distance?: string;
}): Promise<PaginatedListings> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', params.page.toString());
  if (params.limit) query.set('limit', params.limit.toString());
  if (params.category) query.set('category', params.category);
  if (params.search) query.set('search', params.search);
  if (params.dietary) query.set('dietary', params.dietary);
  if (params.sort) query.set('sort', params.sort);
  if (params.cursor) query.set('cursor', params.cursor);
  if (params.lat) query.set('lat', params.lat);
  if (params.lng) query.set('lng', params.lng);
  if (params.distance) query.set('distance', params.distance);

  try {
    const res = await fetch(`${API_BASE}/api/listings?${query.toString()}`, {
      next: { revalidate: 30 },
      signal: AbortSignal.timeout(3000),
    });

    if (!res.ok) {
      throw new Error(`Failed to fetch listings: ${res.statusText}`);
    }

    return await res.json();
  } catch {
    return {
      listings: [],
      pagination: { page: 1, limit: 12, total: 0, totalPages: 1 },
    };
  }
}

export async function fetchListingById(id: string | number): Promise<FoodListing | null> {
  try {
    const res = await fetch(`${API_BASE}/api/listings/${id}`, {
      next: { revalidate: 15 },
      signal: AbortSignal.timeout(3000),
    });

    if (!res.ok) {
      return null;
    }

    return await res.json();
  } catch {
    return null;
  }
}

export async function fetchImpactStats(): Promise<ImpactStats> {
  try {
    const res = await fetch(`${API_BASE}/api/listings/impact`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(3000),
    });

    if (!res.ok) {
      throw new Error(`Failed to fetch impact stats: ${res.statusText}`);
    }

    return await res.json();
  } catch {
    return {
      mealsSaved: 0,
      co2Kg: 0,
      trees: 0,
      waterLiters: 0,
      totalListings: 0,
      totalDonors: 0,
      totalReceivers: 0,
      offline: true,
    };
  }
}
