const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function load(name) {
  const exports = {};
  const source = fs.readFileSync(require.resolve(`../lib/${name}.ts`), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  vm.runInNewContext(outputText, { exports, require: () => ({}) });
  return exports;
}

const { parseBirthDate, ageFromBirthDate, todayInTurkey, displayBirthDate } = load('profile');
const { reminderForQueue, parseNotificationHistory } = load('queue-reminders');

test('birth dates handle leap days, optional removal and reject nonexistent/future/implausible dates', () => {
  assert.equal(parseBirthDate('', '2026-12-04'), null);
  assert.equal(parseBirthDate('29.02.2000', '2026-12-04'), '2000-02-29');
  assert.equal(displayBirthDate('2000-02-29'), '29.02.2000');
  for (const value of ['29.02.2001', '31.04.2000', '05.12.2026', '01.01.1800', '01/01/2000']) {
    assert.throws(() => parseBirthDate(value, '2026-12-04'));
  }
});

test('age changes on the birthday and hospital dates use Turkey midnight', () => {
  assert.equal(ageFromBirthDate('2000-12-05', '2026-12-04'), 25);
  assert.equal(ageFromBirthDate('2000-12-04', '2026-12-04'), 26);
  assert.equal(todayInTurkey(new Date('2026-12-03T21:00:00Z')), '2026-12-04');
});

const clock = new Date('2026-12-04T10:00:00Z');
const queue = { id: 'patient-a', date: '2026-12-04', number: 9, status: 'Bekliyor', peopleAhead: 4 };

test('queue warnings cover 4, 3 and skipped thresholds, with one stable identity per queue', () => {
  const four = reminderForQueue(queue, clock);
  assert.match(four.message, /4 kişi/);
  for (const peopleAhead of [3, 2, 1, 0]) {
    assert.equal(reminderForQueue({ ...queue, peopleAhead }, clock).id, four.id);
  }
  assert.notEqual(reminderForQueue({ ...queue, id: 'patient-b' }, clock).id, four.id);
});

test('unknown, stale, completed and out-of-range queues never produce reminders', () => {
  for (const change of [
    { id: undefined }, { date: '2026-12-03' }, { peopleAhead: undefined }, { peopleAhead: -1 },
    { peopleAhead: 5 }, { peopleAhead: 3.5 }, { status: 'Muayenede' }, { status: 'Tamamlandı' },
  ]) assert.equal(reminderForQueue({ ...queue, ...change }, clock), null);
  assert.equal(reminderForQueue(null, clock), null);
});

test('persisted reminder identities survive reload while malformed rows are discarded', () => {
  const notice = reminderForQueue(queue, clock);
  const restored = parseNotificationHistory(JSON.stringify([notice, { id: 'broken' }]));
  assert.equal(restored.reminders.length, 1);
  assert.equal(restored.seenQueueIds[0], notice.id);
  assert.equal(parseNotificationHistory(null).reminders.length, 0);
  assert.throws(() => parseNotificationHistory('{}'));
});
