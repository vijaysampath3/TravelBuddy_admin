import { importPKCS8, SignJWT } from 'npm:jose@5';
import { HttpError } from './http.ts';

interface ServiceAccount {
  type: string;
  project_id: string;
  client_email: string;
  private_key: string;
}

export interface FirebaseUser {
  uid: string;
  email: string | null;
  email_verified: boolean;
  display_name: string | null;
  phone: string | null;
  photo_url: string | null;
  providers: string[];
  disabled: boolean;
  created_at: string;
  last_sign_in_at: string | null;
}

const failed = (message: string) => new HttpError(502, 'firebase_error', message);

function serviceAccount(): ServiceAccount {
  try {
    const account = JSON.parse(Deno.env.get('FIREBASE_SERVICE_ACCOUNT') ?? '') as ServiceAccount;
    if (account.type === 'service_account' && account.private_key) return account;
  } catch {
    // Reported below without the parse error, which could quote the key.
  }
  throw failed('The FIREBASE_SERVICE_ACCOUNT secret is missing or is not a service account key.');
}

let cached: { token: string; expiresAt: number } | null = null;

async function accessToken(account: ServiceAccount): Promise<string> {
  if (cached && cached.expiresAt > Date.now()) return cached.token;
  const assertion = await new SignJWT({ scope: 'https://www.googleapis.com/auth/identitytoolkit' })
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuer(account.client_email)
    .setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(await importPKCS8(account.private_key, 'RS256'));
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  if (!response.ok) {
    console.error('Google token request failed', response.status);
    throw failed('Google rejected the Firebase service account key.');
  }
  const body = await response.json();
  cached = { token: body.access_token, expiresAt: Date.now() + (body.expires_in - 300) * 1000 };
  return body.access_token;
}

async function call(method: string, path: string, body?: unknown) {
  const account = serviceAccount();
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${account.project_id}/${path}`, {
    method,
    headers: { Authorization: `Bearer ${await accessToken(account)}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const reason = payload?.error?.message ?? '';
    console.error('Firebase request failed', path.split('?')[0], response.status, reason);
    if (reason.startsWith('USER_NOT_FOUND')) throw new HttpError(404, 'not_found', 'This account no longer exists in Firebase.');
    throw failed('Firebase could not complete this request.');
  }
  return payload;
}

const time = (millis?: string) => (millis ? new Date(Number(millis)).toISOString() : null);

export async function listFirebaseUsers(): Promise<FirebaseUser[]> {
  const users: FirebaseUser[] = [];
  let page = '';
  do {
    const result = await call('GET', `accounts:batchGet?maxResults=1000${page && `&nextPageToken=${encodeURIComponent(page)}`}`);
    // Copies named fields only: the response can also contain password hashes.
    for (const user of result.users ?? []) {
      users.push({
        uid: user.localId,
        email: user.email ?? null,
        email_verified: user.emailVerified ?? false,
        display_name: user.displayName?.trim() || null,
        phone: user.phoneNumber ?? null,
        photo_url: user.photoUrl?.startsWith('https://') ? user.photoUrl : null,
        providers: (user.providerUserInfo ?? []).map((info: { providerId: string }) => info.providerId),
        disabled: user.disabled ?? false,
        created_at: time(user.createdAt) ?? new Date(0).toISOString(),
        last_sign_in_at: time(user.lastLoginAt),
      });
    }
    page = result.nextPageToken ?? '';
  } while (page);
  return users;
}

export async function setFirebaseDisabled(uid: string, disabled: boolean): Promise<void> {
  await call('POST', 'accounts:update', {
    localId: uid,
    disableUser: disabled,
    // Also ends sessions that are already open, once their current token expires.
    ...(disabled ? { validSince: String(Math.floor(Date.now() / 1000)) } : {}),
  });
}

export async function deleteFirebaseUser(uid: string): Promise<void> {
  await call('POST', 'accounts:delete', { localId: uid });
}
