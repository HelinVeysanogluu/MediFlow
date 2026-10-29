"use client";

import { useRef, useState, type FormEvent } from "react";
import type { HospitalData, PatientStatus } from "@/lib/hospital-types";
import { addPatientAction, changePatientStatusAction } from "@/app/hastalar/actions";
import SimulationControls from "@/components/SimulationControls";

const statuses: PatientStatus[] = ["Bekliyor", "Muayenede", "Tamamlandı"];
const statusStyles: Record<PatientStatus, string> = {
  Bekliyor: "bg-amber-100 text-amber-800",
  Muayenede: "bg-blue-100 text-blue-800",
  Tamamlandı: "bg-green-100 text-green-800",
};

export default function PatientManager({ data }: { data: HospitalData; }) {
  const { patients, doctors } = data;
  const clinics = data.clinics.map((clinic) => clinic.name);
  const firstClinic = doctors[0]?.clinic ?? clinics[0] ?? "";
  const [name, setName] = useState("");
  const [clinic, setClinic] = useState(firstClinic);
  const [selectedClinic, setSelectedClinic] = useState(firstClinic);
  const [doctorId, setDoctorId] = useState(doctors[0]?.id ?? "");
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const saving = useRef(false);
  const filteredPatients = patients.filter((patient) => patient.clinic === selectedClinic);
  const clinicDoctors = doctors.filter((doctor) => doctor.clinic === clinic);

  async function addPatient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();

    if (!trimmedName) {
      setMessage("Lütfen boşluk dışında bir hasta adı yazın.");
      return;
    }

    if (saving.current || isSimulating) return;
    saving.current = true;
    setIsSaving(true);
    setMessage("Kaydediliyor…");
    try {
      const result = await addPatientAction(trimmedName, doctorId);
      if (!result.ok) {
        setMessage(result.error);
        return;
      }
      setName("");
      setSelectedClinic(clinic);
      setMessage(`${trimmedName}, ${clinic} sırasına kaydedildi.`);
    } catch {
      setMessage("Sunucuya ulaşılamadı. Kayıt durumunu sayfayı yenileyerek kontrol et.");
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }

  async function changeStatus(id: string, status: PatientStatus) {
    if (saving.current || isSimulating) return;
    saving.current = true;
    setIsSaving(true);
    setMessage("Durum kaydediliyor…");
    try {
      const result = await changePatientStatusAction(id, status);
      setMessage(result.ok ? "Hasta durumu kaydedildi." : result.error);
    } catch {
      setMessage("Sunucuya ulaşılamadı. Durumu sayfayı yenileyerek kontrol et.");
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }

  return (
    <>
      <section aria-labelledby="add-patient-title" className="mb-6 rounded-xl bg-white p-6 shadow-sm">
        <h2 id="add-patient-title" className="text-xl font-semibold text-slate-900">Hasta ekle</h2>
        <form onSubmit={addPatient} className="mt-4 flex flex-wrap items-end gap-4">
          <div className="min-w-0 flex-1 basis-52">
            <label htmlFor="patient-name" className="mb-2 block text-sm font-medium text-slate-700">
              Sahte hasta adı
            </label>
            <input
              id="patient-name"
              name="patientName"
              value={name}
              disabled={isSaving || isSimulating}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={80}
              placeholder="Örn. Demo Hasta"
              className="w-full rounded-lg border border-slate-300 p-3 text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
            />
          </div>
          <div className="min-w-0 flex-1 basis-44">
            <label htmlFor="patient-clinic" className="mb-2 block text-sm font-medium text-slate-700">
              Poliklinik
            </label>
            <select
              id="patient-clinic"
              name="clinic"
              value={clinic}
              disabled={isSaving || isSimulating}
              onChange={(event) => {
                setClinic(event.target.value);
                setDoctorId(doctors.find((doctor) => doctor.clinic === event.target.value)?.id ?? "");
              }}
              className="w-full rounded-lg border border-slate-300 bg-white p-3 text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              {clinics.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
          <div className="min-w-0 flex-1 basis-44">
            <label htmlFor="patient-doctor" className="mb-2 block text-sm font-medium text-slate-700">Doktor</label>
            <select
              id="patient-doctor"
              value={doctorId}
              required
              disabled={isSaving || isSimulating || clinicDoctors.length === 0}
              onChange={(event) => setDoctorId(event.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white p-3 text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              {clinicDoctors.length === 0 ? <option value="">Bu poliklinikte doktor yok</option> : null}
              {clinicDoctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name} · {doctor.status}</option>)}
            </select>
          </div>
          <button
            type="submit"
            disabled={isSaving || isSimulating || !doctorId}
            className="rounded-lg bg-blue-700 px-5 py-3 font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {isSaving ? "Kaydediliyor…" : "Hasta ekle"}
          </button>
        </form>
        <p role="status" className="mt-3 text-sm text-slate-600">{message}</p>
      </section>

      <SimulationControls
        clinics={data.clinics}
        doctors={doctors}
        disabled={isSaving}
        onRunningChange={setIsSimulating}
        onClinicChange={(clinicId) => {
          const clinicName = data.clinics.find((item) => item.id === clinicId)?.name ?? "";
          setSelectedClinic(clinicName);
          setClinic(clinicName);
          setDoctorId(doctors.find((doctor) => doctor.clinicId === clinicId)?.id ?? "");
        }}
      />

      <section aria-labelledby="patient-list-title" className="rounded-xl bg-white shadow-sm">
        <div className="border-b border-slate-200 p-6">
          <h2 id="patient-list-title" className="text-xl font-semibold text-slate-900">Bugünün hasta listesi</h2>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <label htmlFor="clinic-filter" className="mb-2 block text-sm font-medium text-slate-700">
                Görüntülenecek poliklinik
              </label>
              <select
                id="clinic-filter"
                value={selectedClinic}
                disabled={isSaving || isSimulating}
                onChange={(event) => {
                  setSelectedClinic(event.target.value);
                  setClinic(event.target.value);
                  setDoctorId(doctors.find((doctor) => doctor.clinic === event.target.value)?.id ?? "");
                }}
                className="max-w-full rounded-lg border border-slate-300 bg-white p-3 text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                {clinics.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </div>
            <p role="status" className="text-sm text-slate-600">
              {selectedClinic}: {filteredPatients.length} hasta
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-700">
            <caption className="sr-only">Hastalar, poliklinik sıraları ve değiştirilebilir muayene durumları</caption>
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th scope="col" className="px-6 py-4 font-semibold">Hasta adı</th>
                <th scope="col" className="px-6 py-4 font-semibold">Poliklinik</th>
                <th scope="col" className="px-6 py-4 font-semibold">Doktor</th>
                <th scope="col" className="px-6 py-4 font-semibold">Sıra no</th>
                <th scope="col" className="px-6 py-4 font-semibold">Durum</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPatients.map((patient) => (
                <tr key={patient.id} className="hover:bg-slate-50">
                  <th scope="row" className="whitespace-nowrap px-6 py-4 font-medium text-slate-900">{patient.name}</th>
                  <td className="px-6 py-4">{patient.clinic}</td>
                  <td className="px-6 py-4">{doctors.find((doctor) => doctor.id === patient.doctorId)?.name}</td>
                  <td className="px-6 py-4">{patient.queueNumber}</td>
                  <td className="px-6 py-4">
                    <select
                      aria-label={`${patient.name} için durum`}
                      value={patient.status}
                      disabled={isSaving || isSimulating}
                      onChange={(event) => {
                        const status = statuses.find((item) => item === event.target.value);
                        if (status) void changeStatus(patient.id, status);
                      }}
                      className={`rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-blue-600 ${statusStyles[patient.status]}`}
                    >
                      {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
              {filteredPatients.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-slate-500">
                    Bu poliklinikte henüz hasta yok. Yukarıdaki formdan hasta ekleyebilirsin.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
