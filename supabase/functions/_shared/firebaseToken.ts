import { createRemoteJWKSet, type JWTPayload, jwtVerify } from 'npm:jose@5';

const firebaseKeys = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
);

/** The claims of the Firebase ID token the mobile app sent, or null if it is missing or not valid. */
export async function verifyFirebaseToken(req: Request): Promise<(JWTPayload & { sub: string }) | null> {
  const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return null;
  const projectId = JSON.parse(Deno.env.get('FIREBASE_SERVICE_ACCOUNT') ?? '{}').project_id;
  if (!projectId) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set.');
  try {
    const { payload } = await jwtVerify(token, firebaseKeys, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      algorithms: ['RS256'],
    });
    return payload.sub ? { ...payload, sub: payload.sub } : null;
  } catch (error) {
    console.warn('Rejected token', (error as { code?: string }).code);
    return null;
  }
}
