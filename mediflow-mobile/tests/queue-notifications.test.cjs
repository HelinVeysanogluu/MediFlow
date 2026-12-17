const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function compile(filename) {
  return ts.transpileModule(fs.readFileSync(require.resolve(filename), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
}

const helpers = {};
vm.runInNewContext(compile('../lib/queue-reminders.ts'), { exports: helpers });

function mount(uid, storage, initialQueue, initialDashboardNotices = []) {
  const hooks = [];
  let cursor = 0;
  let effects = [];
  let queue = initialQueue;
  let dashboardNotices = initialDashboardNotices;
  let notificationPress;
  let opens = 0;
  const delivered = [];
  const open = () => { opens++; };
  const react = {
    useState(initial) {
      const index = cursor++;
      if (!(index in hooks)) hooks[index] = initial;
      return [hooks[index], value => { hooks[index] = typeof value === 'function' ? value(hooks[index]) : value; }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in hooks)) hooks[index] = { current: initial };
      return hooks[index];
    },
    useCallback(callback, deps) {
      const index = cursor++;
      const previous = hooks[index];
      if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i]))) hooks[index] = { deps, callback };
      return hooks[index].callback;
    },
    useEffect(effect, deps) {
      const index = cursor++;
      const previous = hooks[index];
      if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i]))) {
        effects.push(() => { previous?.cleanup?.(); hooks[index] = { deps, cleanup: effect() }; });
      }
    },
  };
  const modules = {
    react,
    '@react-native-async-storage/async-storage': { __esModule: true, default: {
      getItem: async key => storage.get(key) ?? null,
      setItem: async (key, value) => { storage.set(key, value); },
    } },
    '../lib/queue-reminders': helpers,
    '../lib/device-notifications': {
      hasPhonePermission: async () => true,
      enablePhoneNotifications: async () => true,
      listenForNotificationPress: listener => { notificationPress = listener; return () => { notificationPress = undefined; }; },
      showQueueNotification: async (notice, active) => { if (active()) delivered.push(notice); },
    },
  };
  const exports = {};
  vm.runInNewContext(compile('../hooks/useQueueNotifications.ts'), {
    exports, require: name => { assert.ok(name in modules, name); return modules[name]; },
  });
  return {
    delivered,
    render() { cursor = 0; return exports.default(uid, queue, dashboardNotices, open); },
    flush() { const pending = effects; effects = []; pending.forEach(effect => effect()); },
    queue(value) { queue = value; },
    dashboard(value) { dashboardNotices = value; },
    openFromPhone() { notificationPress(); return opens; },
    cleanup() { hooks.forEach(hook => hook?.cleanup?.()); },
  };
}

async function settle(screen) {
  screen.render(); screen.flush();
  await new Promise(resolve => setImmediate(resolve));
  screen.render(); screen.flush();
  await new Promise(resolve => setImmediate(resolve));
  return screen.render();
}

const today = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());
const queue = { id: 'visit-one', date: today, number: 8, status: 'Bekliyor', peopleAhead: 4 };

test('repeated refreshes and decreasing counts deliver only once, even after restart', async () => {
  const storage = new Map();
  const first = mount('account-one', storage, queue);
  assert.equal((await settle(first)).notices.length, 1);
  assert.equal(first.delivered.length, 1);
  first.queue({ ...queue, peopleAhead: 3 });
  assert.equal((await settle(first)).notices.length, 1);
  assert.equal(first.delivered.length, 1);
  first.cleanup();
  const restarted = mount('account-one', storage, { ...queue, peopleAhead: 1 });
  assert.equal((await settle(restarted)).notices.length, 1);
  assert.equal(restarted.delivered.length, 0);
  restarted.cleanup();
});

test('opening notifications keeps unread status until explicitly changed and persists per account', async () => {
  const storage = new Map();
  const first = mount('account-one', storage, queue);
  assert.equal((await settle(first)).unread, 1);
  assert.equal(first.openFromPhone(), 1);
  const inbox = await settle(first);
  assert.equal(inbox.unread, 1);
  inbox.markNoticeRead(inbox.notices[0]);
  assert.equal((await settle(first)).unread, 0);
  first.cleanup();
  const second = mount('account-two', storage, null);
  assert.equal((await settle(second)).notices.length, 0);
  second.cleanup();
  const restored = mount('account-one', storage, queue);
  const restoredInbox = await settle(restored);
  assert.equal(restoredInbox.unread, 0);
  restoredInbox.markNoticeRead(restoredInbox.notices[0]);
  assert.equal((await settle(restored)).unread, 0);
  restored.cleanup();
});

test('deleting a saved reminder never recreates it after an update or restart', async () => {
  const storage = new Map();
  const old = { ...helpers.reminderForQueue(queue), read: true };
  storage.set('mediflow:notifications:account-one', JSON.stringify([old]));
  const screen = mount('account-one', storage, queue);
  const inbox = await settle(screen);
  assert.equal(inbox.notices.length, 1);
  assert.equal(inbox.unread, 0);
  inbox.removeNotice(inbox.notices[0]);
  screen.queue({ ...queue, peopleAhead: 2 });
  assert.equal((await settle(screen)).notices.length, 0);
  screen.cleanup();
  const restarted = mount('account-one', storage, queue);
  assert.equal((await settle(restarted)).notices.length, 0);
  assert.equal(restarted.delivered.length, 0);
  restarted.cleanup();
});

test('marking and hiding a dashboard notice survive refresh and restart independently of queue reminders', async () => {
  const storage = new Map();
  const dashboardNotice = { id: `queue-${queue.id}`, title: 'Duyuru', message: 'Bilgilendirme' };
  const screen = mount('account-one', storage, queue, [dashboardNotice]);
  const inbox = await settle(screen);
  assert.equal(inbox.unread, 2);
  for (const notice of inbox.notices) inbox.markNoticeRead(notice);
  const readInbox = await settle(screen);
  assert.equal(readInbox.unread, 0);
  readInbox.removeNotice(readInbox.notices.find(notice => notice.source === 'dashboard'));
  screen.dashboard([{ ...dashboardNotice, message: 'Güncel bilgilendirme' }]);
  const afterRefresh = await settle(screen);
  assert.equal(afterRefresh.notices.length, 1);
  assert.equal(afterRefresh.notices[0].source, 'queue');
  screen.cleanup();
  const restarted = mount('account-one', storage, queue, [dashboardNotice]);
  const afterRestart = await settle(restarted);
  assert.equal(afterRestart.notices.length, 1);
  assert.equal(afterRestart.unread, 0);
  restarted.cleanup();
});
