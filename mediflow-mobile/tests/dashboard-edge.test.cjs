const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const filename = path.join(__dirname, '../../supabase/functions/mediflow-mobile-dashboard/index.ts');
const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
});

function loadHandler(fetch) {
  let handler;
  const env = { SUPABASE_URL: 'https://database.example', SUPABASE_SECRET_KEYS: '{"default":"sb_secret_test"}' };
  vm.runInNewContext(outputText, {
    Deno: { serve: (callback) => { handler = callback; }, env: { get: (key) => env[key] } },
    AbortSignal, Response, URL, atob, fetch,
  });
  return handler;
}

function request(uid = 'patient-one', project = 'mediflow-f0361') {
  const claims = Buffer.from(JSON.stringify({
    sub: uid, aud: project, iss: `https://securetoken.google.com/${project}`,
    exp: Date.now() / 1000 + 600, auth_time: 1000,
  })).toString('base64url');
  return new Request('https://dashboard.example/?firebase_uid=another-patient', {
    method: 'POST',
    headers: { Authorization: `Bearer sample.${claims}.signature` },
  });
}

test('missing and unrelated-project credentials are denied before any provider call', async () => {
  const handler = loadHandler(async () => { assert.fail('Unexpected network request'); });
  assert.equal((await handler(new Request('https://dashboard.example'))).status, 401);
  assert.equal((await handler(request('patient-one', 'foreign-project'))).status, 401);
});

test('invalid or revoked Firebase credentials never reach the database', async () => {
  const replies = [
    Response.json({ error: 'INVALID_ID_TOKEN' }, { status: 400 }),
    Response.json({ users: [{ localId: 'somebody-else', emailVerified: true }] }),
    Response.json({ users: [{ localId: 'patient-one', email: 'patient@example.test', emailVerified: false }] }),
    Response.json({ users: [{ localId: 'patient-one', email: 'patient@example.test', emailVerified: true, validSince: '1500' }] }),
  ];
  for (const reply of replies) {
    let calls = 0;
    const handler = loadHandler(async () => { calls += 1; return reply; });
    assert.equal((await handler(request())).status, 401);
    assert.equal(calls, 1);
  }
});

test('the RPC receives the Firebase-verified UID and email and the response is private', async () => {
  const calls = [];
  const handler = loadHandler(async (url, init) => {
    calls.push({ url, init });
    return calls.length === 1
      ? Response.json({ users: [{ localId: 'patient-one', email: 'patient@example.test', emailVerified: true }] })
      : Response.json({ appointments: [], queue: { number: 4, status: 'Bekliyor', peopleAhead: 2 } });
  });
  const response = await handler(request());
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.match(calls[0].url, /identitytoolkit\.googleapis\.com/);
  assert.equal(calls[1].url, 'https://database.example/rest/v1/rpc/mediflow_claim_dashboard');
  assert.equal(JSON.parse(calls[1].init.body).p_firebase_uid, 'patient-one');
  assert.equal(JSON.parse(calls[1].init.body).p_verified_email, 'patient@example.test');
  assert.equal((await response.json()).queue.peopleAhead, 2);
});

test('profile writes ignore supplied account IDs and use the Firebase-verified UID only', async () => {
  const calls = [];
  const handler = loadHandler(async (url, init) => {
    calls.push({ url, init });
    return calls.length === 1
      ? Response.json({ users: [{ localId: 'patient-one', email: 'patient@example.test', emailVerified: true }] })
      : Response.json({ birthDate: '2000-02-29' });
  });
  const req = new Request('https://dashboard.example/?resource=profile', {
    method: 'PUT', headers: request().headers,
    body: JSON.stringify({ firebase_uid: 'another-patient', birthDate: '2000-02-29' }),
  });
  const response = await handler(req);
  assert.equal(response.status, 200);
  assert.match(calls[1].url, /mediflow_save_profile$/);
  assert.deepEqual(JSON.parse(calls[1].init.body), { p_firebase_uid: 'patient-one', p_birth_date: '2000-02-29' });
});

test('invalid profile dates never reach the database, and an optional date can be cleared', async () => {
  for (const birthDate of ['2001-02-29', '2020-99-01', 'not-a-date', 123, null]) {
    let calls = 0;
    const handler = loadHandler(async () => {
      calls++;
      return calls === 1
        ? Response.json({ users: [{ localId: 'patient-one', email: 'patient@example.test', emailVerified: true }] })
        : Response.json({ birthDate: null });
    });
    const response = await handler(new Request('https://dashboard.example/?resource=profile', {
      method: 'PUT', headers: request().headers, body: JSON.stringify({ birthDate }),
    }));
    assert.equal(response.status, birthDate === null ? 200 : 400);
    assert.equal(calls, birthDate === null ? 2 : 1);
  }
});

test('unverified accounts cannot read or update profiles', async () => {
  const handler = loadHandler(async () => Response.json({ users: [{
    localId: 'patient-one', email: 'patient@example.test', emailVerified: false,
  }] }));
  const response = await handler(new Request('https://dashboard.example/?resource=profile', {
    method: 'GET', headers: request().headers,
  }));
  assert.equal(response.status, 401);
});
