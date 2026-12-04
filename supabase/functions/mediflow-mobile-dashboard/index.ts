const firebaseProject = 'mediflow-f0361';
const firebaseApiKey = 'AIzaSyDbLZsMHCqhlTpVs0sPxQ5f_wm2iCgX9Gg';
const hospital = 'Malatya Eğitim ve Araştırma Hastanesi';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'apikey, authorization, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  'Cache-Control': 'private, no-store',
};

function respond(body: unknown, status: number) {
  return Response.json(body, { status, headers });
}

function firebaseClaims(token: string) {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, '=')));
    if (
      claims.aud === firebaseProject &&
      claims.iss === `https://securetoken.google.com/${firebaseProject}` &&
      typeof claims.sub === 'string' && claims.sub.length > 0 && claims.sub.length <= 128 &&
      typeof claims.exp === 'number' && claims.exp > Date.now() / 1000 &&
      typeof claims.auth_time === 'number'
    ) return { uid: claims.sub as string, authTime: claims.auth_time as number };
  } catch {
    return null;
  }
  return null;
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  const resource = new URL(request.url).searchParams.get('resource') ?? 'dashboard';
  if (resource !== 'dashboard' && resource !== 'profile') return respond({ error: 'not_found' }, 404);
  if (resource === 'profile' ? !['GET', 'PUT'].includes(request.method) : !['GET', 'POST'].includes(request.method)) {
    return respond({ error: 'method_not_allowed' }, 405);
  }

  const authorization = request.headers.get('authorization');
  const token = authorization && authorization.length <= 8192
    ? /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/i.exec(authorization)?.[1]
    : undefined;
  const unauthorized = () => respond({ error: 'unauthenticated' }, 401);
  if (!token) return unauthorized();

  const claims = firebaseClaims(token);
  if (!claims) return unauthorized();

  try {
    const firebase = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebaseApiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: token }),
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
    });
    if (!firebase.ok) {
      return firebase.status === 400 || firebase.status === 401 ? unauthorized() : respond({ error: 'unavailable' }, 503);
    }
    const { users } = await firebase.json();
    const account = Array.isArray(users) && users.length === 1 ? users[0] : null;
    if (account?.localId !== claims.uid || account.emailVerified !== true ||
        typeof account.email !== 'string' || !account.email || account.email.length > 254 || account.disabled === true ||
        (account.validSince && claims.authTime < Number(account.validSince))) {
      return unauthorized();
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const key = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default
      || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !key) return respond({ error: 'unavailable' }, 503);
    const claim = resource === 'dashboard' && request.method === 'POST';
    let birthDate: string | null = null;
    if (resource === 'profile' && request.method === 'PUT') {
      try {
        const text = await request.text();
        if (text.length > 1024) return respond({ error: 'invalid_profile' }, 400);
        const body = JSON.parse(text);
        const value = body?.birthDate;
        if (value !== null && (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))) {
          return respond({ error: 'invalid_profile' }, 400);
        }
        if (value !== null) {
          const date = new Date(`${value}T00:00:00Z`);
          if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
            return respond({ error: 'invalid_profile' }, 400);
          }
        }
        birthDate = value;
      } catch {
        return respond({ error: 'invalid_profile' }, 400);
      }
    }
    const rpc = resource === 'profile'
      ? request.method === 'PUT' ? 'mediflow_save_profile' : 'mediflow_read_profile'
      : claim ? 'mediflow_claim_dashboard' : 'mediflow_mobile_dashboard';
    const database = await fetch(`${supabaseUrl}/rest/v1/rpc/${rpc}`, {
      method: 'POST',
      headers: {
        apikey: key,
        ...(key.startsWith('sb_secret_') ? {} : { Authorization: `Bearer ${key}` }),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        p_firebase_uid: claims.uid,
        ...(resource === 'profile'
          ? request.method === 'PUT' ? { p_birth_date: birthDate } : {}
          : { p_hospital: hospital, ...(claim ? { p_verified_email: account.email } : {}) }),
      }),
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
    });
    if (!database.ok) return respond({ error: 'unavailable' }, 503);
    return respond(await database.json(), 200);
  } catch {
    return respond({ error: 'unavailable' }, 503);
  }
});
