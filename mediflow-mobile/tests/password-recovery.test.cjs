const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');
const { FirebaseError } = require('firebase/app');

const cases = [
  ['Firebase accepts the reset request', null, 'sent'],
  ['an unknown email gets the same response', 'auth/user-not-found', 'sent'],
  ['rate limiting is reported to the screen', 'auth/too-many-requests', 'rate-limited'],
  ['network failures are reported to the screen', 'auth/network-request-failed', 'failed'],
];

const filename = path.join(__dirname, '../lib/password-recovery.ts');
const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 };
const recoveryCode = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions }).outputText;
const errorsCode = ts.transpileModule(
  fs.readFileSync(path.join(__dirname, '../lib/auth-errors.ts'), 'utf8'), { compilerOptions },
).outputText;
const localRequire = createRequire(filename);
const errors = { exports: {} };
vm.runInNewContext(errorsCode, { exports: errors.exports, require: localRequire });

for (const [name, errorCode, expected] of cases) {
  test(name, async () => {
    const auth = {};
    const email = 'test@example.com';
    const recovery = { exports: {} };
    const calls = [];
    vm.runInNewContext(recoveryCode, {
      exports: recovery.exports,
      require(specifier) {
        if (specifier === './auth-errors') return errors.exports;
        assert.equal(specifier, 'firebase/auth');
        return {
          async sendPasswordResetEmail(...args) {
            calls.push(args);
            if (errorCode) throw new FirebaseError(errorCode, 'Test error');
          },
        };
      },
    });

    assert.equal(await recovery.exports.requestPasswordReset(auth, email), expected);
    assert.deepEqual(calls, [[auth, email]]);
  });
}
