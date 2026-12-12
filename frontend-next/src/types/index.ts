export interface FoodListing {
  id: number;
  user_id: number;
  title: string;
  description?: string;
  category: 'event' | 'restaurant' | 'hotel' | 'caterer' | 'household';
  quantity: number;
  remaining: number;
  unit: string;
  price: number;
  expiry_date: string;
  pickup_address: string;
  pickup_instructions?: string;
  image_urls: string[];
  dietary_preferences: string[];
  status: 'available' | 'reserved' | 'collected' | 'expired' | 'cancelled';
  created_at: string;
  latitude?: number;
  longitude?: number;
  has_safety_checklist: boolean;
  donor_name?: string;
  donor_org?: string;
  donor_phone?: string;
  distance_km?: number;
}

export interface PaginatedListings {
  listings: FoodListing[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    nextCursor?: string;
  };
}

export interface Reservation {
  id: number;
  food_listing_id: number;
  user_id: number;
  quantity: number;
  status: 'pending' | 'approved' | 'collected' | 'cancelled';
  payment_method: string;
  payment_status: string;
  amount: number;
  pickup_time?: string;
  notes?: string;
  created_at: string;
  food_title?: string;
  pickup_address?: string;
  donor_name?: string;
  donor_org?: string;
  donor_phone?: string;
  reserver_name?: string;
  reserver_org?: string;
  reserver_phone?: string;
}

export interface ImpactStats {
  mealsSaved: number;
  co2Kg: number;
  trees: number;
  waterLiters: number;
  totalListings: number;
  totalDonors: number;
  totalReceivers: number;
  offline?: boolean;
}
