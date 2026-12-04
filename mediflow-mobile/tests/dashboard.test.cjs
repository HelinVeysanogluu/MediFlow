const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const workflow = require('../n8n/mobile-dashboard.json');

function runNode(name, json, refs = {}) {
  const code = workflow.nodes.find((node) => node.name === name).parameters.jsCode;
  return vm.runInNewContext(`(() => { ${code} })()`, {
    Buffer,
    $input: { first: () => ({ json }) },
    $: (nodeName) => ({ first: () => ({ json: refs[nodeName] }) }),
  })[0].json;
}

function authHeader(project) {
  const payload = Buffer.from(JSON.stringify({
    aud: project,
    iss: `https://securetoken.google.com/${project}`,
    sub: 'test-account',
    exp: Math.floor(Date.now() / 1000) + 3600,
  })).toString('base64url');
  return `Bearer header.${payload}.signature`;
}

test('the webhook rejects missing, malformed and foreign project tokens', () => {
  for (const authorization of [undefined, 'Bearer invalid', authHeader('other-project')]) {
    const output = runNode('Oturum Belirtecini Al', { headers: { authorization } });
    assert.equal(output.allowed, false);
    assert.equal(output.statusCode, 401);
  }
});

test('only a verified Firebase lookup for the same subject returns a database UID', () => {
  const parsed = runNode('Oturum Belirtecini Al', { headers: { authorization: authHeader('mediflow-f0361') } });
  assert.equal(parsed.allowed, true);
  const refs = { 'Oturum Belirtecini Al': parsed };

  for (const invalid of [
    { statusCode: 400, body: {} },
    { statusCode: 200, body: { users: [{ localId: 'different-account', emailVerified: true }] } },
    { statusCode: 200, body: { users: [{ localId: 'test-account', emailVerified: false }] } },
    { statusCode: 200, body: { users: [{ localId: 'test-account', emailVerified: true, disabled: true }] } },
  ]) {
    const output = runNode('Hesap Yetkisini Kontrol Et', invalid, refs);
    assert.equal(output.statusCode, 401);
    assert.equal(output.uid, undefined);
  }

  const output = runNode('Hesap Yetkisini Kontrol Et', {
    statusCode: 200, body: { users: [{ localId: 'test-account', emailVerified: true }] },
  }, refs);
  assert.equal(output.allowed, true);
  assert.equal(output.uid, 'test-account');
});

test('database failures return a generic error without internal details', () => {
  const rejected = runNode('Mobil Yanıtı Hazırla', { statusCode: 403, body: { details: 'database error' } });
  assert.equal(rejected.statusCode, 503);
  assert.equal(rejected.body.error, 'unavailable');
  assert.equal(rejected.body.details, undefined);

  const payload = { appointments: [], queue: null };
  const valid = runNode('Mobil Yanıtı Hazırla', { statusCode: 200, body: payload });
  assert.equal(valid.statusCode, 200);
  assert.equal(valid.body, payload);
});
