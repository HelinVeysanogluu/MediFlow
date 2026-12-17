const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function compile(filename, jsx) {
  return ts.transpileModule(fs.readFileSync(require.resolve(filename), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx, target: ts.ScriptTarget.ES2022 },
  }).outputText;
}

const theme = {};
vm.runInNewContext(compile('../lib/theme.ts'), { exports: theme });

function editor({ online, firebaseFails = false, savedDate = null }) {
  const fields = [];
  let cursor = 0;
  let effects = [];
  const calls = [];
  const changes = [];
  const user = { uid: 'own-account', displayName: 'Eski İsim', email: 'owner@example.test', emailVerified: true };
  const react = {
    useState(initial) {
      const i = cursor++;
      if (!(i in fields)) fields[i] = initial;
      return [fields[i], value => { fields[i] = typeof value === 'function' ? value(fields[i]) : value; }];
    },
    useRef(initial) { const i = cursor++; return fields[i] ?? (fields[i] = { current: initial }); },
    useEffect(effect, deps) {
      const i = cursor++;
      if (!fields[i] || deps.some((value, index) => !Object.is(value, fields[i].deps[index]))) {
        effects.push(() => { fields[i]?.cleanup?.(); fields[i] = { deps, cleanup: effect() }; });
      }
    },
  };
  const profile = {};
  vm.runInNewContext(compile('../lib/profile.ts'), { exports: profile, require: () => ({}), Error });
  profile.requestProfile = async (_user, method, _signal, birthDate) => {
    calls.push({ kind: method, birthDate });
    if (!online) throw new Error('Profile server unavailable');
    return method === 'PUT' ? birthDate : savedDate;
  };
  const modules = {
    react,
    'react/jsx-runtime': { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
    'react-native': { View: 'View', Text: 'Text', TextInput: 'TextInput', ActivityIndicator: 'Spinner', StyleSheet: { create: value => value },
      Pressable: 'Pressable', Modal: 'Modal', ScrollView: 'ScrollView', KeyboardAvoidingView: 'KeyboardAvoidingView',
      Platform: { OS: 'android' }, Keyboard: { dismiss() {} } },
    'firebase/auth': { updateProfile: async (_user, value) => { calls.push({ kind: 'firebase', value }); if (firebaseFails) throw new Error('offline'); } },
    '../lib/profile': profile,
    '../lib/theme': theme,
    './AuthButton': { __esModule: true, default: 'AuthButton' },
    './BrandGradient': { __esModule: true, default: 'BrandGradient' },
    './DashboardIcon': { __esModule: true, default: 'DashboardIcon' },
  };
  const exports = {};
  vm.runInNewContext(compile('../components/ProfileEditor.tsx', ts.JsxEmit.ReactJSX), {
    exports, require: name => { assert.ok(name in modules, name); return modules[name]; },
    AbortController, Error, setTimeout, clearTimeout,
  });
  function walk(node) {
    if (!node || typeof node !== 'object') return [];
    const children = Array.isArray(node.props?.children) ? node.props.children : [node.props?.children];
    return [node, ...children.flatMap(walk)];
  }
  const onNameChange = name => changes.push(name);
  return {
    calls, changes,
    render() { cursor = 0; return walk(exports.default({ user, onNameChange })); },
    flush() { const pending = effects; effects = []; pending.forEach(effect => effect()); },
    cleanup() { fields.forEach(field => field?.cleanup?.()); },
  };
}

test('profile reads retry a rejected session with a fresh Firebase token', async () => {
  const profile = {};
  const requests = [];
  const refreshes = [];
  vm.runInNewContext(compile('../lib/profile.ts'), {
    exports: profile, require: () => ({}), URL, Error,
    process: { env: { EXPO_PUBLIC_SUPABASE_URL: 'https://example.test', EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-key' } },
    fetch: async (url, options) => {
      requests.push({ url, ...options });
      return requests.length === 1 ? Response.json({}, { status: 401 }) : Response.json({ birthDate: '2000-02-29' });
    },
  });
  const user = { getIdToken: async refresh => { refreshes.push(refresh); return refresh ? 'new' : 'cached'; } };
  assert.equal(await profile.requestProfile(user, 'GET', new AbortController().signal), '2000-02-29');
  assert.deepEqual(refreshes, [false, true]);
  assert.equal(requests[1].headers.Authorization, 'Bearer new');
  assert.equal(new URL(requests[1].url).searchParams.get('resource'), 'profile');
  assert.equal(requests[1].body, undefined);
});

function button(screen, title) {
  return screen.render().find(node => node.type === 'AuthButton' && node.props.title === title).props;
}

function edit(screen) {
  screen.render().find(node => node.type === 'Pressable' && node.props.accessibilityLabel === 'Kişisel bilgileri düzenle').props.onPress();
}

function input(screen, label) {
  return screen.render().find(node => node.type === 'TextInput' && node.props.accessibilityLabel === label).props;
}

function dateButton(screen) {
  return screen.render().find(node => node.type === 'Pressable' && node.props.accessibilityLabel.startsWith('Doğum tarihi')).props;
}

function hasMessage(screen, value) {
  return screen.render().some(node => node.type === 'Text' && node.props.children === value);
}

function chooseDate(screen, day, month, year) {
  dateButton(screen).onPress();
  input(screen, 'Gün').onChangeText(day);
  input(screen, 'Ay').onChangeText(month);
  input(screen, 'Yıl').onChangeText(year);
  button(screen, 'Tarihi Seç').onPress();
}

async function ready(screen) {
  screen.render(); screen.flush();
  await new Promise(resolve => setImmediate(resolve));
}

test('name editing remains usable when the optional profile backend is unavailable', async () => {
  const screen = editor({ online: false });
  await ready(screen);
  edit(screen);
  input(screen, 'Ad Soyad').onChangeText('  Yeni İsim  ');
  assert.equal(button(screen, 'Değişiklikleri Kaydet').disabled, false);
  await button(screen, 'Değişiklikleri Kaydet').onPress();
  assert.deepEqual(screen.changes, ['Yeni İsim']);
  assert.equal(screen.calls.filter(call => call.kind === 'PUT').length, 0);
  screen.cleanup();
});

test('the date row can be tapped during load and keeps the chosen date after a failed save', async () => {
  const screen = editor({ online: false });
  screen.render();
  screen.flush();
  edit(screen);
  assert.equal(dateButton(screen).disabled, false);
  chooseDate(screen, '2', '3', '2000');
  assert.equal(button(screen, 'Değişiklikleri Kaydet').disabled, true);
  await new Promise(resolve => setImmediate(resolve));
  input(screen, 'Ad Soyad').onChangeText('Yeni İsim');
  await button(screen, 'Değişiklikleri Kaydet').onPress();
  assert.deepEqual(screen.changes, ['Yeni İsim']);
  assert.equal(screen.calls.find(call => call.kind === 'PUT').birthDate, '2000-03-02');
  assert.match(dateButton(screen).accessibilityLabel, /02\.03\.2000/);
  assert.ok(hasMessage(screen, 'Doğum tarihi kaydedilemedi. Tekrar deneyebilirsin.'));
  assert.ok(hasMessage(screen, 'Ad soyadın güncellendi.'));
  screen.cleanup();
});

test('a saved date is retained when the Firebase name write fails', async () => {
  const screen = editor({ online: true, firebaseFails: true });
  await ready(screen);
  edit(screen);
  input(screen, 'Ad Soyad').onChangeText('Yeni İsim');
  chooseDate(screen, '29', '02', '2000');
  await button(screen, 'Değişiklikleri Kaydet').onPress();
  assert.equal(screen.calls.find(call => call.kind === 'PUT').birthDate, '2000-02-29');
  assert.equal(screen.changes.length, 0);
  assert.ok(hasMessage(screen, 'Ad soyad kaydedilemedi. Tekrar deneyebilirsin.'));
  assert.ok(hasMessage(screen, 'Doğum tarihi güncellendi.'));
  await button(screen, 'Değişiklikleri Kaydet').onPress();
  assert.equal(screen.calls.filter(call => call.kind === 'PUT').length, 1);
  screen.cleanup();
});

test('invalid dates stay in the picker and a saved date can be cleared without writing the unchanged name', async () => {
  const screen = editor({ online: true, savedDate: '2000-02-29' });
  await ready(screen);
  assert.ok(hasMessage(screen, 'E-posta doğrulandı'));
  edit(screen);
  chooseDate(screen, '29', '02', '2001');
  assert.ok(hasMessage(screen, 'Geçerli bir doğum tarihi gir.'));
  button(screen, 'Tarihi Kaldır').onPress();
  await button(screen, 'Değişiklikleri Kaydet').onPress();
  assert.equal(screen.calls.find(call => call.kind === 'PUT').birthDate, null);
  assert.equal(screen.calls.filter(call => call.kind === 'firebase').length, 0);
  screen.cleanup();
});

test('profile opens in summary mode, discards cancelled edits, and returns to the summary after saving', async () => {
  const screen = editor({ online: true, savedDate: '2000-02-29' });
  await ready(screen);
  assert.ok(hasMessage(screen, 'Eski İsim'));
  assert.ok(hasMessage(screen, '29.02.2000'));
  assert.ok(!screen.render().some(node => node.type === 'TextInput'));
  edit(screen);
  input(screen, 'Ad Soyad').onChangeText('Taslak İsim');
  chooseDate(screen, '14', '01', '1999');
  button(screen, 'Düzenlemeden Vazgeç').onPress();
  assert.ok(hasMessage(screen, '29.02.2000'));
  edit(screen);
  assert.equal(input(screen, 'Ad Soyad').value, 'Eski İsim');
  chooseDate(screen, '14', '01', '1999');
  await button(screen, 'Değişiklikleri Kaydet').onPress();
  assert.ok(hasMessage(screen, '14.01.1999'));
  assert.ok(!screen.render().some(node => node.type === 'TextInput'));
  screen.cleanup();
});
