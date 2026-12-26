import { supabase, supabaseUrl, supabaseKey } from '@/lib/supabase';
import type { BuddyPreference, TravelPlan } from '@/lib/adminData';

export type AccountStatus = 'active' | 'inactive' | 'suspended';
export type VerificationStatus = 'pending' | 'verified' | 'rejected';
export type RequestStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'completed';

export interface AppUser {
  uid: string;
  full_name: string;
  email: string | null;
  phone_number: string | null;
  avatar_url: string | null;
  providers: string[];
  account_status: AccountStatus;
  created_at: string;
  last_sign_in_at: string | null;
}

export interface Traveller extends AppUser {
  email_verified: boolean;
  nationality: string | null;
  gender: string | null;
  date_of_birth: string | null;
  supabase_user_id: string | null;
}

export interface LocalBuddy {
  id: string;
  firebase_uid: string | null;
  full_name: string;
  email: string;
  phone_number: string | null;
  avatar_url: string | null;
  city: string | null;
  state: string | null;
  country: string;
  areas_covered: string[];
  languages: string[];
  interests: string[];
  guide_experience: string | null;
  about: string | null;
  verification_status: VerificationStatus;
  verification_note: string | null;
  verified_at: string | null;
  account_status: AccountStatus;
  created_at: string;
  updated_at: string;
}

export interface DestinationImage {
  path: string;
  url: string;
}

export interface Destination {
  id: string;
  name: string;
  description: string;
  state: string;
  city: string;
  country: string;
  latitude: number;
  longitude: number;
  images: DestinationImage[];
  /** The name of one of the map tags. */
  category: string;
  subtitle: string | null;
  rating_label: string | null;
  duration_label: string | null;
  distance_label: string | null;
  adult_price: number | null;
  child_price: number | null;
  best_season: string | null;
  estimated_budget: number | null;
  is_featured: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PlaceTag {
  id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  places: number;
}

export interface Hotel {
  id: string;
  name: string;
  address: string | null;
  city: string;
  latitude: number;
  longitude: number;
  description: string | null;
  phone: string | null;
  website: string | null;
  price_per_night: number | null;
  rating_label: string | null;
  amenities: string[];
  images: DestinationImage[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ReelFact {
  /** A name from lib/factIcons.ts. */
  icon: string;
  label: string;
  value: string;
}

export interface Reel {
  id: string;
  title: string;
  location: string;
  description: string;
  image_path: string;
  image_url: string;
  video_path: string | null;
  video_url: string | null;
  tags: string[];
  facts: ReelFact[];
  highlights: string[];
  tips: string[];
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
}

export interface ContentSection {
  key: string;
  screen: string;
  title: string;
  is_visible: boolean;
  sort_order: number;
}

export interface ContentItem {
  id: string;
  placement: string;
  title: string;
  subtitle: string | null;
  badge_text: string | null;
  caption: string | null;
  slogan: string | null;
  distance_label: string | null;
  rating_label: string | null;
  duration_label: string | null;
  adult_price: number | null;
  child_price: number | null;
  tags: string[];
  /** Empty for a category without a picture. */
  image_url: string;
  storage_path: string | null;
  icon: string | null;
  color: string | null;
  link: string | null;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
}

export interface AppContent {
  sections: ContentSection[];
  items: ContentItem[];
}

export interface BuddyRequest {
  id: string;
  request_code: string;
  traveller_id: string;
  traveller_name: string;
  traveller_email: string | null;
  traveller_phone: string | null;
  buddy_id: string;
  buddy_name: string;
  buddy_email: string;
  buddy_phone: string | null;
  destination_id: string;
  destination_name: string;
  destination_city: string;
  destination_state: string;
  latitude: number;
  longitude: number;
  start_date: string;
  end_date: string;
  group_size: number;
  message: string | null;
  status: RequestStatus;
  responded_at: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface RequestHistoryEntry {
  id: number;
  from_status: RequestStatus | null;
  to_status: RequestStatus;
  note: string | null;
  created_at: string;
}

export interface TravelPlanRow extends TravelPlan {
  traveller_name: string | null;
  traveller_email: string | null;
}

export interface TravellerDetails {
  profile: Traveller;
  preference: BuddyPreference | null;
  travelPlans: TravelPlan[];
  requests: BuddyRequest[];
}

export interface BuddyDetails {
  profile: LocalBuddy;
  requests: BuddyRequest[];
}

export interface RequestDetails {
  request: BuddyRequest;
  history: RequestHistoryEntry[];
}

export interface TripBooking {
  id: string;
  booking_code: string;
  user_uid: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  title: string;
  subtitle: string | null;
  image: string | null;
  date_label: string;
  start_date: string | null;
  end_date: string | null;
  timeslot: string | null;
  adults: number;
  children: number;
  infants: number;
  travellers: { type: string; name: string }[];
  addons: string[];
  amount: number;
  discount: number;
  total: number;
  promo_code: string | null;
  payment_method: string;
  payment_status: 'not_collected' | 'paid';
  timing: 'upcoming' | 'past' | 'undated';
  created_at: string;
}

export type SosStatus = 'active' | 'acknowledged' | 'resolved' | 'cancelled';

export interface SosAlert {
  id: string;
  alert_code: string;
  user_uid: string;
  person_name: string;
  person_email: string | null;
  person_phone: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  latitude: number | null;
  longitude: number | null;
  accuracy_m: number | null;
  located_at: string | null;
  status: SosStatus;
  note: string | null;
  acknowledged_at: string | null;
  closed_at: string | null;
  last_seen_at: string;
  created_at: string;
}

export interface AdminStats {
  travellers: number;
  activeTravellers: number;
  newTravellers: number;
  buddies: number;
  verifiedBuddies: number;
  pendingBuddies: number;
  requests: number;
  pendingRequests: number;
  acceptedRequests: number;
  completedRequests: number;
  destinations: number;
  activeDestinations: number;
  featuredDestinations: number;
  plans: number;
  planTravellers: number;
  flexiblePlans: number;
  activeUsers: number;
  unassignedUsers: number;
  sosAlerts: number;
  activeSos: number;
  acknowledgedSos: number;
  bookings: number;
  upcomingBookings: number;
  bookingTravellers: number;
}

export interface SeriesPoint {
  from: string;
  to: string;
  requests: number;
  travellers: number;
  buddies: number;
}

export interface DashboardData {
  stats: AdminStats;
  series: SeriesPoint[];
  preferences: { dimension: 'gender' | 'interests' | 'languages'; label: string; count: number }[];
  activity: { kind: 'traveller' | 'buddy' | 'request'; title: string; status: string; at: string }[];
  topDestinations: { id: string; name: string; image_url: string | null; requests: number }[];
}

export interface Page<T> {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly fields: Record<string, string> = {}) {
    super(message);
  }
}

async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  if (!supabase) throw new ApiError('Supabase is not configured.', 0);
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new ApiError('Your session has expired. Sign in again.', 401);

  const isForm = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`${supabaseUrl}/functions/v1/admin-api${path}`, {
      method,
      headers: {
        apikey: supabaseKey ?? '',
        Authorization: `Bearer ${data.session.access_token}`,
        ...(body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(
      'Could not reach the admin API. Check your connection, that the admin-api function is deployed, and that this address is in ADMIN_ALLOWED_ORIGINS.',
      0,
    );
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error = payload?.error;
    throw new ApiError(
      error?.message ?? payload?.message ?? `The admin API returned an error (${response.status}).`,
      response.status,
      error?.fields,
    );
  }
  return payload as T;
}

function uploadImage(path: string, file: File) {
  const form = new FormData();
  form.append('file', file);
  return send<DestinationImage>('POST', path, form);
}

/** Sends a video straight to storage, using a one-time link from the admin API. Returns its path. */
async function uploadReelVideo(file: File): Promise<string> {
  const { path, token } = await send<{ path: string; token: string }>('POST', '/reels/videos', {});
  if (!supabase) throw new ApiError('Supabase is not configured.', 0);
  const { error } = await supabase.storage.from('reel-media')
    .uploadToSignedUrl(path, token, file, { contentType: 'video/mp4', cacheControl: '31536000' });
  if (error) throw new ApiError(`The video could not be uploaded: ${error.message}`, 0);
  return path;
}

export const api = {
  get: <T>(path: string, params: Record<string, string | number> = {}) => {
    const query = new URLSearchParams(
      Object.entries(params).filter(([, value]) => value !== '').map(([key, value]) => [key, String(value)]),
    ).toString();
    return send<T>('GET', query ? `${path}?${query}` : path);
  },
  post: <T>(path: string, body: unknown) => send<T>('POST', path, body),
  patch: <T>(path: string, body: unknown) => send<T>('PATCH', path, body),
  remove: (path: string) => send<{ deleted: true }>('DELETE', path),
  uploadDestinationImage: (file: File) => uploadImage('/destinations/images', file),
  uploadHotelImage: (file: File) => uploadImage('/hotels/images', file),
  uploadReelImage: (file: File) => uploadImage('/reels/images', file),
  uploadReelVideo,
  uploadContentImage: (file: File) => uploadImage('/content/images', file),
};

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Try again.';
