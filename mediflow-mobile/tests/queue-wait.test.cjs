const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(require.resolve('../lib/queue-wait.ts'), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const queueWait = {};
vm.runInNewContext(outputText, { exports: queueWait });
const { estimateQueueWait, updateQueuePace } = queueWait;

test('server estimatedWaitMinutes takes precedence when provided', () => {
  assert.deepEqual(
    { ...estimateQueueWait({ number: 5, status: 'Bekliyor', peopleAhead: 3, estimatedWaitMinutes: 6 }) },
    { short: '6 dk', long: 'Tahmini bekleme: 6 dk' },
  );
  assert.deepEqual(
    { ...estimateQueueWait({ number: 5, status: 'Bekliyor', peopleAhead: 1, estimatedWaitMinutes: 0 }) },
    { short: '< 1 dk', long: 'Tahmini bekleme: 1 dakikadan az' },
  );
});

test('estimates wait time automatically when 3 or fewer people remain ahead', () => {
  assert.equal(estimateQueueWait({ id: 'q1', number: 8, status: 'Bekliyor', peopleAhead: 4 }), null);
  assert.deepEqual(
    { ...estimateQueueWait({ id: 'q1', number: 8, status: 'Bekliyor', peopleAhead: 3 }) },
    { short: '~30 sn', long: 'Tahmini bekleme: ~30 sn' },
  );
  assert.deepEqual(
    { ...estimateQueueWait({ id: 'q1', number: 8, status: 'Bekliyor', peopleAhead: 2 }) },
    { short: '~20 sn', long: 'Tahmini bekleme: ~20 sn' },
  );
  assert.deepEqual(
    { ...estimateQueueWait({ id: 'q1', number: 8, status: 'Bekliyor', peopleAhead: 1 }) },
    { short: '~10 sn', long: 'Tahmini bekleme: ~10 sn' },
  );
  assert.deepEqual(
    { ...estimateQueueWait({ id: 'q1', number: 8, status: 'Bekliyor', peopleAhead: 0 }) },
    { short: '< 1 dk', long: 'Tahmini bekleme: 1 dakikadan az' },
  );
});

test('adapts to observed queue pace as people ahead decrease', () => {
  const base = { id: 'q2', date: '2026-12-17', number: 12, status: 'Bekliyor', peopleAhead: 6 };
  let pace = updateQueuePace(null, base, 10000);
  assert.equal(estimateQueueWait(base, pace), null);

  const next = { ...base, peopleAhead: 5 };
  pace = updateQueuePace(pace, next, 40000);
  assert.deepEqual(
    { ...estimateQueueWait(next, pace) },
    { short: '~3 dk', long: 'Tahmini bekleme: ~3 dk' },
  );
});

test('returns null when queue is not waiting', () => {
  assert.equal(estimateQueueWait({ number: 5, status: 'Muayenede', peopleAhead: 0 }), null);
  assert.equal(estimateQueueWait({ number: 5, status: 'Tamamlandı' }), null);
});
