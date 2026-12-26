import { z } from 'npm:zod@3';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new HttpError(404, 'not_found', `${what} was not found.`);

const DUPLICATES: Record<string, { field: string; message: string }> = {
  local_buddies_email_key: { field: 'email', message: 'A buddy with this email already exists.' },
  local_buddies_phone_key: { field: 'phone_number', message: 'A buddy with this phone number already exists.' },
  place_tags_name_key: { field: 'name', message: 'This category already exists.' },
  destinations_place_key: { field: 'name', message: 'This destination already exists in that city.' },
  buddy_requests_open_key: {
    field: 'start_date',
    message: 'This traveller already has an open request for the same buddy, destination and start date.',
  },
};

interface DbError {
  code?: string;
  message: string;
}

/** Turns a database error into a response that is safe to show an admin. */
export function dbError(error: DbError): HttpError {
  switch (error.code) {
    case 'P0001': // raised on purpose by our own SQL functions
      return new HttpError(409, 'conflict', error.message);
    case 'P0002':
      return new HttpError(404, 'not_found', error.message);
    case '23505': {
      const match = Object.entries(DUPLICATES).find(([name]) => error.message.includes(name))?.[1];
      return match
        ? new HttpError(409, 'duplicate', match.message, { [match.field]: match.message })
        : new HttpError(409, 'duplicate', 'A record with these details already exists.');
    }
    case '23503':
      if (error.message.includes('destinations_category_fkey')) {
        return error.message.startsWith('update or delete')
          ? new HttpError(409, 'in_use', 'Destinations still use this category. Give them another category first, or hide this one.')
          : new HttpError(422, 'invalid', 'Choose a category from the list.', { category: 'Choose a category from the list.' });
      }
      return new HttpError(409, 'in_use', 'This record is linked to buddy requests, so it cannot be deleted. Deactivate it instead.');
    case '23514':
    case '22P02':
      return new HttpError(422, 'invalid', 'The database rejected one of these values. Check the form and try again.');
    case '42P01':
    case '42703':
    case '42883':
    case 'PGRST202':
    case 'PGRST205':
      console.error(error);
      return new HttpError(500, 'not_migrated', 'The admin database migration has not been applied yet.');
    default:
      console.error(error);
      return new HttpError(500, 'database_error', 'The database could not complete this request.');
  }
}

export function parse<S extends z.ZodTypeAny>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    fields[issue.path.join('.') || 'form'] ??= issue.message;
  }
  throw new HttpError(422, 'invalid', Object.values(fields)[0], fields);
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, 'bad_json', 'The request body must be valid JSON.');
  }
}

const DEFAULT_ORIGINS = 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173';

export function corsHeaders(req: Request): Record<string, string> {
  const allowed = (Deno.env.get('ADMIN_ALLOWED_ORIGINS') || DEFAULT_ORIGINS)
    .split(',').map((origin) => origin.trim().replace(/\/$/, ''));
  const origin = req.headers.get('origin') ?? '';
  return {
    Vary: 'Origin',
    ...(allowed.includes(origin) ? { 'Access-Control-Allow-Origin': origin } : {}),
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  };
}
