const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error('Usage: node update-staff-forms.cjs input.json output.json');
const workflows = JSON.parse(fs.readFileSync(input, 'utf8').replace(/^\uFEFF/, ''));
const w = workflows[0];
const node = name => { const n = w.nodes.find(n => n.name === name); if (!n) throw new Error(name); return n; };
const form = node('Randevu Seç');
form.parameters.jsonOutput = form.parameters.jsonOutput.replace("fieldType: 'radio'", "fieldType: 'checkbox'").replace("fieldLabel: 'Randevu'", "fieldLabel: 'Sıraya alınacak randevular'").replace('values: $json.body.map', "values: [{ option: 'Tümünü seç' }, ...$json.body.map").replace('      }))', '      }))]');
form.parameters.options.buttonLabel = 'Seçilen hastaları sıraya al';
form.parameters.options.customCss = form.parameters.options.customCss.replaceAll('.multiselect[data-radio-select]', '.multiselect');
const code = `const rows = $('Giriş Bekleyen Randevuları Getir').first().json.body;
const raw = $input.first().json.randevu;
const selected = new Set(Array.isArray(raw) ? raw : raw ? [raw] : []);
const label = (row, index) => \`\${index + 1}. \${row.appointment_time.slice(0, 5)} — \${row.patient_name} — \${row.doctor?.name ?? 'Doktor bilgisi yok'}\`;
const valid = new Set(rows.map(label));
if (!selected.size || [...selected].some(value => value !== 'Tümünü seç' && !valid.has(value))) {
  throw new Error('Geçerli bir randevu seçin; gerekirse formu yeniden açın.');
}
const all = selected.has('Tümünü seç');
return rows.filter((row, index) => all || selected.has(label(row, index)))
  .map(row => ({ json: { appointment_id: row.id }, pairedItem: { item: 0 } }));`;
const prepare = 'Seçilen Randevuları Hazırla';
const loop = 'Randevuları Tek Tek İşle';
const done = 'Randevu Girişleri Tamamlandı';
if (w.nodes.some(n => n.name === prepare)) throw new Error('Already patched; export the original or inspect the current workflow.');
const [x,y] = form.position;
w.nodes.push(
  { id: randomUUID(), name: prepare, type: 'n8n-nodes-base.code', typeVersion: 2, position: [x+220,y], parameters: {jsCode: code} },
  { id: randomUUID(), name: loop, type: 'n8n-nodes-base.splitInBatches', typeVersion: 3, position: [x+440,y], parameters: {batchSize: 1, options: {}} },
  { id: randomUUID(), name: done, type: 'n8n-nodes-base.form', typeVersion: 2.5, position: [x+660,y-180], parameters: {operation: 'completion', completionTitle: 'Seçilen hastalar sıraya alındı', completionMessage: 'Sıra durumunu Günlük Sıra Formu veya mobil uygulamadan takip edebilirsiniz.', options: {customCss: form.parameters.options.customCss}} }
);
const edge = name => ({node: name, type: 'main', index: 0});
w.connections[form.name] = {main: [[edge(prepare)]]};
w.connections[prepare] = {main: [[edge(loop)]]};
w.connections[loop] = {main: [[edge(done)], [edge('Randevulu Hastayı Sıraya Al')]]};
w.connections['Randevulu Hastayı Sıraya Al'] = {main: [[edge(loop)]]};
const checkin = node('Randevulu Hastayı Sıraya Al');
checkin.position = [x+660,y+80];
checkin.parameters.bodyParameters.parameters.find(p => p.name === 'p_appointment_id').value = '={{ $json.appointment_id }}';
node('Durum İçin Doktor Listesi').parameters.queryParameters.parameters.find(p => p.name === 'select').value = 'id,name,clinic_id,status,clinic:clinics(name)';
for (const name of ['Durumu Değişecek Doktoru Seç', 'Doktor Durumunu Güncelle']) {
  const n = node(name);
  n.parameters = JSON.parse(JSON.stringify(n.parameters).replaceAll('Oda ${doctor.room}', "${doctor.clinic?.name ?? 'Poliklinik belirtilmemiş'}"));
}
delete w.activeVersion;
delete w.activeVersionId;
w.versionId = randomUUID();
fs.writeFileSync(output, JSON.stringify(workflows, null, 2));
console.log('Prepared existing MediFlow workflow: bulk check-in and clinic labels.');
