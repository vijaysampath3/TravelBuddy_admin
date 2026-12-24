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
  category: string;
  best_season: string | null;
  estimated_budget: number | null;
  is_featured: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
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
  uploadDestinationImage: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return send<DestinationImage>('POST', '/destinations/images', form);
  },
};

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Try again.';
