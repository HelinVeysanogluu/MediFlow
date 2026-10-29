/* eslint-disable @typescript-eslint/no-require-imports -- Node test dosyası CommonJS kullanır. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const patientId = "00000000-0000-4000-8000-000000000001";

function loadActions(client, relativePath = "../src/app/hastalar/actions.ts") {
  const refreshed = [];
  const filename = path.join(__dirname, relativePath);
  const code = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const testModule = { exports: {} };
  vm.runInNewContext(code, {
    module: testModule, exports: testModule.exports,
    require(name) {
      if (name === "next/cache") return { revalidatePath: (value) => refreshed.push(value) };
      if (name === "@/lib/supabase") return {
        getSupabase: async () => {
          if (client instanceof Error) throw client;
          return client;
        }
      };
      if (name === "@/lib/hospital") return { hospitalDate: () => "2026-10-28" };
      throw new Error(`Unexpected module: ${name}`);
    },
  }, { filename });
  return { actions: testModule.exports, refreshed };
}

test("boş ad ve geçersiz doktor veritabanına gönderilmez", async () => {
  const { actions } = loadActions(new Error("should not access"));
  assert.equal((await actions.addPatientAction("   ", patientId)).ok, false);
  assert.equal((await actions.addPatientAction("Hasta", "invalid")).ok, false);
  assert.equal((await actions.addPatientAction("a".repeat(81), patientId)).ok, false);
});

test("hasta adı temizlenir, sıra numarası RPC'ye bırakılır ve sayfalar yenilenir", async () => {
  let request;
  const { actions, refreshed } = loadActions({
    rpc: async (name, args) => {
      request = { name, args };
      return { error: null };
    }
  });
  assert.equal((await actions.addPatientAction("  Hasta 11  ", patientId)).ok, true);
  assert.equal(request.name, "add_patient");
  assert.equal(request.args.p_name, "Hasta 11");
  assert.equal(request.args.p_doctor_id, patientId);
  assert.equal("queue_number" in request.args, false);
  assert.deepEqual(refreshed, ["/randevular", "/hastalar", "/"]);
});

test("veritabanı reddederse başarı bildirilmez ve sayfalar yenilenmez", async () => {
  const { actions, refreshed } = loadActions({ rpc: async () => ({ error: { message: "private database details" } }) });
  const result = await actions.addPatientAction("Hasta", patientId);
  assert.equal(result.ok, false);
  assert.equal(result.error.includes("private database details"), false);
  assert.equal(refreshed.length, 0);
});

test("yerel erişim veya bağlantı hatası kullanıcıya gizli ayrıntı taşımaz", async () => {
  const { actions } = loadActions(new Error("secret connection details"));
  const result = await actions.addPatientAction("Hasta", patientId);
  assert.equal(result.ok, false);
  assert.equal(result.error.includes("secret"), false);
});

test("geçersiz hasta durumu reddedilir", async () => {
  const { actions } = loadActions(new Error("should not access"));
  assert.equal((await actions.changePatientStatusAction(patientId, "invalid")).ok, false);
});

test("tamamlanan muayene başlangıcı korunur, bitiş kaydedilir, yalnızca bugünün kaydı değişir", async () => {
  const filters = [];
  let changes;
  let updating = false;
  const query = {
    select() { return this; },
    eq(key, value) {
      filters.push([key, value]);
      return this;
    },
    async single() {
      return {
        error: null,
        data: updating ? { id: patientId } : { examination_started_at: "2026-10-28T07:00:00Z" }
      };
    },
    update(value) {
      updating = true;
      changes = value;
      return this;
    },
  };
  const { actions, refreshed } = loadActions({ from: () => query });
  assert.equal((await actions.changePatientStatusAction(patientId, "Tamamlandı")).ok, true);
  assert.equal(changes.status, "Tamamlandı");
  assert.equal(changes.examination_started_at, "2026-10-28T07:00:00Z");
  assert.ok(Number.isFinite(Date.parse(changes.examination_finished_at)));
  assert.equal(filters.filter(([key, value]) => key === "queue_date" && value === "2026-10-28").length, 2);
  assert.deepEqual(refreshed, ["/randevular", "/hastalar", "/"]);
});

test("sunucu bağlantısı üretim modunu ve yerel olmayan hostu reddeder", async () => {
  const filename = path.join(__dirname, "../src/lib/supabase.ts");
  const code = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  for (const [mode, host] of [["production", "localhost:3000"], ["development", "example.com"]]) {
    const testModule = { exports: {} };
    let clientCreated = false;
    vm.runInNewContext(code, {
      module: testModule, exports: testModule.exports, process: { env: { NODE_ENV: mode } },
      require(name) {
        if (name === "server-only") return {};
        if (name === "next/headers") return { headers: async () => ({ get: () => host }) };
        if (name === "@supabase/supabase-js") return { createClient: () => { clientCreated = true; } };
        throw new Error(`Unexpected module: ${name}`);
      },
    }, { filename });
    await assert.rejects(() => testModule.exports.getSupabase(), /yalnızca yerel/);
    assert.equal(clientCreated, false);
  }
});

test("simülasyon geçersiz doktoru ve hızları reddeder", async () => {
  const { actions } = loadActions(new Error("should not access"));
  assert.equal((await actions.simulateDoctorAction("invalid", 10)).ok, false);
  for (const interval of [0, -1, 1, 11, "10", null]) {
    assert.equal((await actions.simulateDoctorAction(patientId, interval)).ok, false);
  }
});

test("simülasyon adımı doktoru ve hızı RPC'ye gönderir ve sayfaları yeniler", async () => {
  let request;
  const { actions, refreshed } = loadActions({
    rpc: async (name, args) => {
      request = { name, args };
      return { error: null, data: "advanced" };
    }
  });
  const result = await actions.simulateDoctorAction(patientId, 10);
  assert.equal(result.ok, true);
  assert.equal(result.state, "advanced");
  assert.equal(request.name, "simulate_doctor_step");
  assert.equal(request.args.p_doctor_id, patientId);
  assert.equal(request.args.p_interval_seconds, 10);
  assert.deepEqual(refreshed, ["/randevular", "/hastalar", "/"]);
});

test("simülasyon sıra bitti, mola ve süre bekleme sonuçlarını korur", async () => {
  for (const state of ["finished", "paused", "waiting"]) {
    const { actions } = loadActions({ rpc: async () => ({ error: null, data: state }) });
    const result = await actions.simulateDoctorAction(patientId, 5);
    assert.equal(result.ok, true);
    assert.equal(result.state, state);
  }
});

test("simülasyon SQL veya bağlantı hatasında başarılı görünmez", async () => {
  for (const client of [
    { rpc: async () => ({ error: { message: "private details" }, data: null }) },
    { rpc: async () => ({ error: null, data: "unexpected" }) },
    new Error("private connection details"),
  ]) {
    const { actions, refreshed } = loadActions(client);
    const result = await actions.simulateDoctorAction(patientId, 30);
    assert.equal(result.ok, false);
    assert.equal(result.error.includes("private"), false);
    assert.equal(refreshed.length, 0);
  }
});

test("doktor durumu geçersiz kimlik ve durumları reddeder", async () => {
  const { actions } = loadActions(new Error("should not access"), "../src/app/doktorlar/actions.ts");
  assert.equal((await actions.changeDoctorStatusAction("invalid", "Molada")).ok, false);
  assert.equal((await actions.changeDoctorStatusAction(patientId, "invalid")).ok, false);
});

test("doktorun sadece görev durumu kaydedilir ve ilgili üç sayfa yenilenir", async () => {
  for (const status of ["Görevde", "Molada"]) {
    let table, changes, filter;
    const query = {
      update(value) {
        changes = value;
        return this;
      },
      eq(key, value) {
        filter = [key, value];
        return this;
      },
      select() { return this; },
      async single() { return { data: { id: patientId }, error: null }; },
    };
    const { actions, refreshed } = loadActions({
      from: (value) => {
        table = value;
        return query;
      }
    }, "../src/app/doktorlar/actions.ts");
    assert.equal((await actions.changeDoctorStatusAction(patientId, status)).ok, true);
    assert.equal(table, "doctors");
    assert.equal(changes.status, status);
    assert.equal(Object.keys(changes).length, 1);
    assert.deepEqual(filter, ["id", patientId]);
    assert.deepEqual(refreshed, ["/doktorlar", "/hastalar", "/"]);
  }
});

test("doktor bulunamazsa veya bağlantı başarısızsa başarı bildirilmez", async () => {
  const query = {
    update() { return this; }, eq() { return this; }, select() { return this; },
    async single() { return { data: null, error: { message: "private details" } }; },
  };
  for (const client of [{ from: () => query }, new Error("private details")]) {
    const { actions, refreshed } = loadActions(client, "../src/app/doktorlar/actions.ts");
    const result = await actions.changeDoctorStatusAction(patientId, "Molada");
    assert.equal(result.ok, false);
    assert.equal(result.error.includes("private details"), false);
    assert.equal(refreshed.length, 0);
  }
});

const futureAppointmentDate = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
const appointmentActionsPath = "../src/app/randevular/actions.ts";

function loadTsx(relativePath, mocks, globals = {}) {
  const filename = path.join(__dirname, relativePath);
  const code = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const testModule = { exports: {} };
  vm.runInNewContext(code, {
    module: testModule, exports: testModule.exports, ...globals,
    require(name) {
      if (name === "react/jsx-runtime") {
        const jsx = (type, props) => ({ type, props });
        return { jsx, jsxs: jsx, Fragment: "fragment" };
      }
      if (name in mocks) return mocks[name];
      throw new Error(`Unexpected module: ${name}`);
    },
  }, { filename });
  return testModule.exports.default;
}

function findElement(node, predicate) {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, predicate);
      if (found) return found;
    }
    return null;
  }
  if (predicate(node)) return node;
  return findElement(node.props?.children, predicate);
}

function hookHarness() {
  const hooks = [];
  let cursor = 0;
  return {
    reset() { cursor = 0; },
    react: {
      useState(initial) {
        const index = cursor++;
        if (!(index in hooks)) hooks[index] = initial;
        return [hooks[index], (next) => { hooks[index] = next; }];
      },
      useRef(initial) {
        const index = cursor++;
        if (!(index in hooks)) hooks[index] = { current: initial };
        return hooks[index];
      },
      useEffect() { },
    },
  };
}

const filterClinics = [{ id: "clinic-1", name: "Kardiyoloji" }, { id: "clinic-2", name: "Dahiliye" }];
const filterDoctors = filterClinics.map((clinic, index) => ({
  id: `doctor-${index + 1}`, clinicId: clinic.id, clinic: clinic.name, name: `Doktor ${index + 1}`, status: "Görevde", room: `${101 + index}`,
}));

test("randevu sayfası yenilemede URL'deki günü ve polikliniği geri yükler", async () => {
  const Page = loadTsx("../src/app/randevular/page.tsx", {
    "@/components/Sidebar": { default: "sidebar" },
    "@/components/DatabaseNotice": { default: "database-notice" },
    "@/components/AppointmentManager": { default: "appointment-manager" },
    "@/lib/hospital": {
      getHospitalData: async () => ({ data: { clinics: filterClinics, doctors: filterDoctors }, error: null }),
      hospitalDate: () => "2026-10-29",
    },
    "@/lib/appointments": { getAppointments: async () => ({ appointments: [], error: null }) },
  });
  const tree = await Page({ searchParams: Promise.resolve({ date: "2026-10-30", clinic: "clinic-2" }) });
  const props = findElement(tree, (item) => item.type === "appointment-manager").props;
  assert.equal(props.initialDate, "2026-10-30");
  assert.equal(props.initialClinicId, "clinic-2");
  const invalidTree = await Page({ searchParams: Promise.resolve({ date: "2026-02-30", clinic: "invalid" }) });
  const fallback = findElement(invalidTree, (item) => item.type === "appointment-manager").props;
  assert.equal(fallback.initialDate, "2026-10-29");
  assert.equal(fallback.initialClinicId, "clinic-1");
});

test("randevu kaydı başarılı olunca gün ve poliklinik yenileme için URL'ye yazılır", async () => {
  const harness = hookHarness();
  const browser = {
    location: { href: "http://localhost:3000/randevular" }, history: {
      replaceState(_state, _title, url) { browser.location.href = String(url); },
    }
  };
  const Manager = loadTsx("../src/components/AppointmentManager.tsx", {
    react: harness.react,
    "@/app/randevular/actions": {
      addAppointmentAction: async (name, doctorId, date, time) => ({
        ok: true,
        appointment: {
          id: patientId,
          patient_name: name,
          doctor_id: doctorId,
          appointment_date: date,
          appointment_time: time,
          patient_id: null,
          patient: null
        },
      })
    },
  }, { window: browser, URL });
  const props = {
    clinics: filterClinics,
    doctors: filterDoctors,
    appointments: [],
    today: "2026-10-29",
    initialDate: "2026-10-30",
    initialClinicId: "clinic-2"
  };
  const render = () => {
    harness.reset();
    return Manager(props);
  };
  let tree = render();
  findElement(tree, (item) => item.props?.id === "appointment-name").props.onChange({ target: { value: "Hasta 11" } });
  assert.equal(findElement(tree, (item) => item.props?.id === "appointment-date").props.value, "2026-10-29");
  findElement(tree, (item) => item.props?.id === "appointment-date").props.onChange({ target: { value: "2026-10-30" } });
  findElement(tree, (item) => item.props?.id === "appointment-time").props.onChange({ target: { value: "10:15" } });
  tree = render();
  await findElement(tree, (item) => item.type === "form").props.onSubmit({ preventDefault() { } });
  const url = new URL(browser.location.href);
  assert.equal(url.searchParams.get("date"), "2026-10-30");
  assert.equal(url.searchParams.get("clinic"), "clinic-2");
});

test("simülasyonda poliklinik değişince yalnızca o bölümün doktorları görünür", () => {
  const harness = hookHarness();
  let selectedClinic;
  const Controls = loadTsx("../src/components/SimulationControls.tsx", {
    react: harness.react,
    "@/app/hastalar/actions": { simulateDoctorAction: async () => ({ ok: true, state: "advanced" }) },
  });
  const props = {
    clinics: filterClinics,
    doctors: filterDoctors,
    disabled: false,
    onRunningChange() { },
    onClinicChange(value) { selectedClinic = value; }
  };
  const render = () => {
    harness.reset();
    return Controls(props);
  };
  let tree = render();
  findElement(tree, (item) => item.props?.id === "simulation-clinic").props.onChange({ target: { value: "clinic-2" } });
  tree = render();
  const doctorSelect = findElement(tree, (item) => item.props?.id === "simulation-doctor");
  assert.equal(doctorSelect.props.value, "doctor-2");
  const options = doctorSelect.props.children.flat().filter(Boolean);
  assert.equal(options.length, 1);
  assert.equal(options[0].props.value, "doctor-2");
  assert.equal(selectedClinic, "clinic-2");
});

test("randevu boş ad, geçersiz doktor, geçmiş ve geçersiz tarih/saatleri reddeder", async () => {
  const { actions } = loadActions(new Error("should not access"), appointmentActionsPath);
  for (const [name, id, date, time] of [
    ["   ", patientId, futureAppointmentDate, "10:00"],
    ["a".repeat(81), patientId, futureAppointmentDate, "10:00"],
    ["Hasta", "invalid", futureAppointmentDate, "10:00"],
    ["Hasta", patientId, "2000-01-01", "10:00"],
    ["Hasta", patientId, "2099-02-30", "10:00"],
    ["Hasta", patientId, futureAppointmentDate, "10:07"],
    ["Hasta", patientId, futureAppointmentDate, "24:00"],
  ]) {
    const result = await actions.addAppointmentAction(name, id, date, time);
    assert.equal(result.ok, false);
    assert.equal(result.error.includes("Sunucuya"), false);
  }
});

test("randevu doğru doktora ve yerel tarih/saate kaydedilir, muayene sırasına yazılmaz", async () => {
  let table, payload;
  const query = {
    insert(value) {
      payload = value;
      return this;
    }, select() { return this; },
    async single() { return { data: { id: patientId, ...payload, patient_id: null }, error: null }; },
  };
  const { actions, refreshed } = loadActions({
    from: (value) => {
      table = value;
      return query;
    }
  }, appointmentActionsPath);
  const result = await actions.addAppointmentAction("  Hasta 11  ", patientId, futureAppointmentDate, "10:15");
  assert.equal(result.ok, true);
  assert.equal(result.appointment.appointment_date, futureAppointmentDate);
  assert.equal(result.appointment.appointment_time, "10:15");
  assert.equal(table, "appointments");
  assert.equal(payload.patient_name, "Hasta 11");
  assert.equal(payload.doctor_id, patientId);
  assert.equal(payload.appointment_date, futureAppointmentDate);
  assert.equal(payload.appointment_time, "10:15");
  assert.equal(Object.keys(payload).length, 4);
  assert.deepEqual(refreshed, ["/randevular"]);
});

test("bugünün randevusu yarın filtresi açıkken de bugüne kaydedilir ve hata mesajı belirgin görünür", async () => {
  const harness = hookHarness();
  const browser = {
    location: { href: "http://localhost:3000/randevular?date=2026-10-30&clinic=clinic-2" }, history: {
      replaceState(_state, _title, url) { browser.location.href = String(url); },
    }
  };
  let fail = false;
  let submittedDate;
  const Manager = loadTsx("../src/components/AppointmentManager.tsx", {
    react: harness.react,
    "@/app/randevular/actions": {
      addAppointmentAction: async (name, doctorId, date, time) => {
        submittedDate = date;
        return fail ? { ok: false, error: "Geçmiş tarih veya saate randevu oluşturulamaz." } : {
          ok: true, appointment: {
            id: patientId,
            patient_name: name,
            doctor_id: doctorId,
            appointment_date: date,
            appointment_time: time,
            patient_id: null,
            patient: null
          },
        };
      }
    },
  }, { window: browser, URL });
  const props = {
    clinics: filterClinics,
    doctors: filterDoctors,
    appointments: [],
    today: "2026-10-29",
    initialDate: "2026-10-30",
    initialClinicId: "clinic-2"
  };
  const render = () => {
    harness.reset();
    return Manager(props);
  };
  let tree = render();
  assert.equal(findElement(tree, (item) => item.props?.id === "appointment-date").props.value, "2026-10-29");
  assert.equal(findElement(tree, (item) => item.props?.id === "appointments-filter-date").props.value, "2026-10-30");
  findElement(tree, (item) => item.props?.id === "appointment-name").props.onChange({ target: { value: "Hasta 12" } });
  findElement(tree, (item) => item.props?.id === "appointment-time").props.onChange({ target: { value: "19:15" } });
  tree = render();
  await findElement(tree, (item) => item.type === "form").props.onSubmit({ preventDefault() { } });
  assert.equal(submittedDate, "2026-10-29");
  assert.equal(new URL(browser.location.href).searchParams.get("date"), "2026-10-29");
  tree = render();
  assert.ok(findElement(tree, (item) => item.type === "p" && String(item.props.children).includes("29.10.2026 tarihinde saat 19:15, Doktor 2")));
  fail = true;
  await findElement(tree, (item) => item.type === "form").props.onSubmit({ preventDefault() { } });
  tree = render();
  const alert = findElement(tree, (item) => item.props?.role === "alert");
  assert.ok(alert.props.className.includes("text-red-800"));
  assert.ok(alert.props.children.includes("Geçmiş tarih"));
});

test("dolu randevu saati kullanıcıya açıklanır, başarılı sayılmaz", async () => {
  const query = {
    insert() { return this; }, select() { return this; },
    async single() { return { data: null, error: { code: "23505", message: "private details" } }; },
  };
  const { actions, refreshed } = loadActions({ from: () => query }, appointmentActionsPath);
  const result = await actions.addAppointmentAction("Hasta", patientId, futureAppointmentDate, "11:30");
  assert.equal(result.ok, false);
  assert.ok(result.error.includes("dolu"));
  assert.equal(result.error.includes("private details"), false);
  assert.equal(refreshed.length, 0);
});

test("randevu kayıt ve bağlantı hatalarında başarı bildirilmez", async () => {
  const query = {
    insert() { return this; }, select() { return this; },
    async single() { return { data: null, error: { code: "23503", message: "private details" } }; },
  };
  for (const client of [{ from: () => query }, new Error("private details")]) {
    const { actions, refreshed } = loadActions(client, appointmentActionsPath);
    const result = await actions.addAppointmentAction("Hasta", patientId, futureAppointmentDate, "12:45");
    assert.equal(result.ok, false);
    assert.equal(result.error.includes("private details"), false);
    assert.equal(refreshed.length, 0);
  }
});

test("randevu girişi geçersiz kimliği veritabanına göndermeden reddeder", async () => {
  const { actions } = loadActions(new Error("should not access"), appointmentActionsPath);
  assert.equal((await actions.checkInAppointmentAction("invalid")).ok, false);
});

test("randevu girişi ve tekrar gönderimi mevcut sıra numarasını gösterir", async () => {
  for (const alreadyCheckedIn of [false, true]) {
    let request;
    const { actions, refreshed } = loadActions({
      rpc: async (name, args) => {
        request = { name, args };
        return {
          error: null,
          data: [{ patient_id: patientId, queue_number: 4, already_checked_in: alreadyCheckedIn }]
        };
      }
    }, appointmentActionsPath);
    const result = await actions.checkInAppointmentAction(patientId);
    assert.equal(result.ok, true);
    assert.equal(result.queueNumber, 4);
    assert.equal(result.alreadyCheckedIn, alreadyCheckedIn);
    assert.equal(request.name, "check_in_appointment");
    assert.equal(request.args.p_appointment_id, patientId);
    assert.deepEqual(refreshed, ["/randevular", "/hastalar", "/"]);
  }
});

test("randevu günü dışındaki giriş reddi kullanıcıya açıklanır", async () => {
  const { actions, refreshed } = loadActions({ rpc: async () => ({ data: null, error: { code: "22023", message: "private details" } }) }, appointmentActionsPath);
  const result = await actions.checkInAppointmentAction(patientId);
  assert.equal(result.ok, false);
  assert.ok(result.error.includes("randevu gününde"));
  assert.equal(result.error.includes("private details"), false);
  assert.equal(refreshed.length, 0);
});

test("randevu girişi hata veya bozuk yanıtta başarı bildirmez", async () => {
  for (const client of [
    { rpc: async () => ({ data: [], error: null }) },
    { rpc: async () => ({ data: [{ patient_id: patientId, queue_number: 0, already_checked_in: false }], error: null }) },
    { rpc: async () => ({ data: null, error: { message: "private details" } }) },
    new Error("private details"),
  ]) {
    const { actions, refreshed } = loadActions(client, appointmentActionsPath);
    const result = await actions.checkInAppointmentAction(patientId);
    assert.equal(result.ok, false);
    assert.equal(result.error.includes("private details"), false);
    assert.equal(refreshed.length, 0);
  }
});

test("bugünün randevusunda giriş düğmesi vardır, ileri tarihte kapalıdır, alınmış hastada sıra görünür", async () => {
  const harness = hookHarness();
  const calls = [];
  const Manager = loadTsx("../src/components/AppointmentManager.tsx", {
    react: harness.react,
    "@/app/randevular/actions": {
      addAppointmentAction: async () => ({ ok: true }),
      checkInAppointmentAction: async (id) => {
        calls.push(id);
        return { ok: true, queueNumber: 4, alreadyCheckedIn: false };
      },
    },
  });
  const appointment = {
    id: patientId,
    patient_name: "Hasta 11",
    doctor_id: "doctor-1",
    appointment_date: "2026-10-29",
    appointment_time: "10:00:00",
    patient_id: null,
    patient: null
  };
  const props = {
    clinics: filterClinics,
    doctors: filterDoctors,
    appointments: [appointment],
    today: "2026-10-29",
    initialDate: "2026-10-29",
    initialClinicId: "clinic-1"
  };
  const render = () => {
    harness.reset();
    return Manager(props);
  };
  let tree = render();
  let button = findElement(tree, (item) => item.props?.["aria-label"] === "Hasta 11: Hasta geldi, sıraya al");
  assert.equal(button.props.disabled, false);
  await button.props.onClick();
  assert.deepEqual(calls, [patientId]);
  props.today = "2026-10-28";
  tree = render();
  button = findElement(tree, (item) => item.props?.["aria-label"] === "Hasta 11: Hasta geldi, sıraya al");
  assert.equal(button.props.disabled, true);
  props.appointments = [{ ...appointment, patient_id: patientId, patient: { queue_number: 4, status: "Bekliyor" } }];
  tree = render();
  assert.equal(findElement(tree, (item) => item.props?.["aria-label"] === "Hasta 11: Hasta geldi, sıraya al"), null);
  assert.ok(findElement(tree, (item) => item.type === "p" && item.props.children === "Sıra 4 · Bekliyor"));
});
