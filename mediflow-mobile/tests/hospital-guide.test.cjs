const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const exportsObject = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve('../lib/hospital-guide.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: exportsObject });
const { fallbackGuide, matchDepartment } = exportsObject;
test('department matching handles Turkish names without confusing specialties', () => {
  for (const name of ['Kardiyoloji Polikliniği', 'KARDİYOLOJİ', 'kardiyoloji']) {
    const rows = matchDepartment(fallbackGuide, name);
    assert.equal(rows.length, 1); assert.equal(rows[0].block_group, 'ABC'); assert.equal(rows[0].floor, 0);
  }
  assert.equal(matchDepartment(fallbackGuide, 'İç Hastalıkları')[0].floor, -1);
  assert.equal(matchDepartment(fallbackGuide, 'Kulak Burun Boğaz')[0].floor, 2);
  assert.equal(matchDepartment(fallbackGuide, 'Çocuk Kardiyoloji').length, 0);
  assert.equal(matchDepartment(fallbackGuide, 'Bilinmeyen bölüm').length, 0);
});
test('shared departments retain both locations and service floors match the supplied guide', () => {
  assert.equal(matchDepartment(fallbackGuide, 'Laboratuvar').length, 2);
  assert.equal(fallbackGuide.filter(row => row.name === 'Servisler' && row.block_group === 'ABC').length, 7);
  assert.equal(fallbackGuide.filter(row => row.name === 'Servisler' && row.block_group === 'DEF').length, 6);
  assert.equal(new Set(fallbackGuide.map(row => row.id)).size, fallbackGuide.length);
});
