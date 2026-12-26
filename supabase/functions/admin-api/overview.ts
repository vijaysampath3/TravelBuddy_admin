import { z } from 'npm:zod@3';
import { type Context, listRows } from './context.ts';
import { placeImageUrl } from './images.ts';
import { dbError, parse } from './http.ts';

export async function getStats(ctx: Context) {
  const { data, error } = await ctx.db.rpc('admin_stats');
  if (error) throw dbError(error);
  return data;
}

export async function getDashboard(ctx: Context) {
  const days = parse(z.enum(['30', '90']).default('30'), ctx.url.searchParams.get('days') ?? undefined);
  const { data, error } = await ctx.db.rpc('admin_dashboard', { p_days: Number(days) });
  if (error) throw dbError(error);
  return {
    ...data,
    topDestinations: data.topDestinations.map((row: { image_path: string | null }) => ({
      ...row,
      image_url: row.image_path ? placeImageUrl(ctx, row.image_path) : null,
    })),
  };
}

export const listTravelPlans = (ctx: Context) =>
  listRows(ctx, { table: 'admin_travel_plans', searchColumns: ['traveller_name', 'traveller_email', 'duration'] });

export const listBookings = (ctx: Context) =>
  listRows(ctx, {
    table: 'admin_trip_bookings',
    searchColumns: ['booking_code', 'title', 'contact_name', 'contact_email', 'contact_phone'],
    filters: { timing: { column: 'timing', values: ['upcoming', 'past', 'undated'] } },
  });

/** Accepted requests whose travel dates include today. */
export async function listLiveTrips(ctx: Context) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const { data, error } = await ctx.db.from('admin_buddy_requests').select('*')
    .eq('status', 'accepted').lte('start_date', today).gte('end_date', today).order('end_date').limit(200);
  if (error) throw dbError(error);
  return { rows: data };
}
