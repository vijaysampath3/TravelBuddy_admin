import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const supabaseUrl = ((import.meta.env.VITE_SUPABASE_URL || import.meta.env.SUPABASE_URL) as string | undefined)
  ?.trim().replace(/\/$/, '');
export const supabaseKey = ((import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.SUPABASE_ANON_KEY) as string | undefined)
  ?.trim();

/** Used for sign-in only. All data goes through the admin API (src/lib/adminApi.ts). */
export const supabase: SupabaseClient | null = supabaseUrl && supabaseKey
  ? createClient(supabaseUrl, supabaseKey)
  : null;
