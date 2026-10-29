"use client";

import { useRef, useState, type FormEvent } from "react";
import { addAppointmentAction, checkInAppointmentAction } from "@/app/randevular/actions";
import type { Appointment, Clinic, Doctor } from "@/lib/hospital-types";

type Props = {
  clinics: Clinic[];
  doctors: Doctor[];
  appointments: Appointment[];
  today: string;
  initialDate: string;
  initialClinicId: string;
};
const inputStyle = "w-full rounded-lg border border-slate-300 bg-white p-3 text-slate-900 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-blue-600";

export default function AppointmentManager({
  clinics,
  doctors,
  appointments,
  today,
  initialDate,
  initialClinicId,
}: Props) {
  const [name, setName] = useState("");
  const [clinicId, setClinicId] = useState(initialClinicId);
  const [doctorId, setDoctorId] = useState(doctors.find((doctor) => doctor.clinicId === initialClinicId)?.id ?? "");
  const [date, setDate] = useState(today);
  const [time, setTime] = useState("");
  const [filterDate, setFilterDate] = useState(initialDate);
  const [filterClinicId, setFilterClinicId] = useState(initialClinicId);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [hasError, setHasError] = useState(false);
  const saving = useRef(false);
  const clinicDoctors = doctors.filter((doctor) => doctor.clinicId === clinicId);
  const filtered = appointments.filter((appointment) => appointment.appointment_date === filterDate
    && doctors.some((doctor) => doctor.id === appointment.doctor_id && doctor.clinicId === filterClinicId));

  function changeFilters(nextDate: string, nextClinicId: string) {
    setFilterDate(nextDate);
    setFilterClinicId(nextClinicId);
    const url = new URL(window.location.href);
    url.searchParams.set("date", nextDate);
    url.searchParams.set("clinic", nextClinicId);
    window.history.replaceState(null, "", url);
  }

  async function addAppointment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    saving.current = true;
    setIsSaving(true);
    setHasError(false);
    setMessage("Kaydediliyor…");
    try {
      const result = await addAppointmentAction(name, doctorId, date, time);
      if (!result.ok) {
        setHasError(true);
        setMessage(result.error);
        return;
      }
      setName("");
      setTime("");
      const saved = result.appointment;
      const savedDoctor = doctors.find((doctor) => doctor.id === saved.doctor_id);
      changeFilters(saved.appointment_date, savedDoctor?.clinicId ?? clinicId);
      setMessage(`${saved.patient_name}: ${saved.appointment_date.split("-").reverse().join(".")} tarihinde saat ${saved.appointment_time.slice(0, 5)}, ${savedDoctor?.name ?? "seçilen doktor"} için randevu kaydedildi.`);
    } catch {
      setHasError(true);
      setMessage("Sunucuya ulaşılamadı. Yeniden eklemeden önce sayfayı yenileyerek kaydı kontrol et.");
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }

  async function checkIn(appointment: Appointment) {
    if (saving.current || appointment.patient_id || appointment.appointment_date !== today) return;
    saving.current = true;
    setIsSaving(true);
    setHasError(false);
    setMessage(`${appointment.patient_name} sıraya alınıyor…`);
    try {
      const result = await checkInAppointmentAction(appointment.id);
      if (!result.ok) {
        setHasError(true);
        setMessage(result.error);
        return;
      }
      setMessage(result.alreadyCheckedIn
        ? `${appointment.patient_name} zaten sıraya alınmış. Sıra numarası: ${result.queueNumber}.`
        : `${appointment.patient_name} sıraya alındı. Sıra numarası: ${result.queueNumber}.`);
    } catch {
      setHasError(true);
      setMessage("Sunucuya ulaşılamadı. Tekrar denemeden önce sayfayı yenileyerek sıra durumunu kontrol et.");
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }

  return (
    <>
      <section
        aria-labelledby="appointment-form-title"
        className="mb-6 rounded-xl bg-white p-6 shadow-sm"
      >
        <h2 id="appointment-form-title" className="text-xl font-semibold text-slate-900">Randevu oluştur</h2>
        <form onSubmit={addAppointment} className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="appointment-name" className="mb-2 block text-sm font-medium text-slate-700">Sahte hasta adı</label>
            <input
              id="appointment-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={80}
              disabled={isSaving}
              placeholder="Örn. Hasta 11"
              className={inputStyle}
            />
          </div>
          <div>
            <label htmlFor="appointment-clinic" className="mb-2 block text-sm font-medium text-slate-700">Poliklinik</label>
            <select
              id="appointment-clinic"
              value={clinicId}
              disabled={isSaving}
              className={inputStyle}
              onChange={(event) => {
                setClinicId(event.target.value);
                setDoctorId(doctors.find((doctor) => doctor.clinicId === event.target.value)?.id ?? "");
              }}
            >
              {clinics.map((clinic) => <option key={clinic.id} value={clinic.id}>{clinic.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="appointment-doctor" className="mb-2 block text-sm font-medium text-slate-700">Doktor</label>
            <select
              id="appointment-doctor"
              value={doctorId}
              onChange={(event) => setDoctorId(event.target.value)}
              required
              disabled={isSaving || !clinicDoctors.length}
              className={inputStyle}
            >
              {!clinicDoctors.length ? <option value="">Doktor bulunamadı</option> : null}
              {clinicDoctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="appointment-date" className="mb-2 block text-sm font-medium text-slate-700">Tarih</label>
              <input
                id="appointment-date"
                type="date"
                min={today}
                required
                value={date}
                onChange={(event) => setDate(event.target.value)}
                disabled={isSaving}
                className={inputStyle}
              />
            </div>
            <div>
              <label htmlFor="appointment-time" className="mb-2 block text-sm font-medium text-slate-700">Saat</label>
              <input
                id="appointment-time"
                type="time"
                step={900}
                required
                value={time}
                onChange={(event) => setTime(event.target.value)}
                disabled={isSaving}
                className={inputStyle}
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={isSaving || !doctorId}
            className="justify-self-start rounded-lg bg-blue-700 px-5 py-3 font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {isSaving ? "Kaydediliyor…" : "Randevu oluştur"}
          </button>
        </form>
        <p className="mt-3 text-xs text-slate-600">Bugün için randevu oluştururken henüz geçmemiş bir saat seç. Saatler Türkiye saatidir.</p>
        <p
          role={hasError ? "alert" : "status"}
          className={`mt-3 rounded-lg text-sm ${message ? "border p-3" : ""} ${hasError ? "border-red-200 bg-red-50 font-medium text-red-800" : "border-green-200 bg-green-50 text-green-800"}`}
        >
          {message}
        </p>
      </section>

      <section aria-labelledby="appointments-title" className="rounded-xl bg-white shadow-sm">
        <div className="border-b border-slate-200 p-6">
          <h2 id="appointments-title" className="text-xl font-semibold text-slate-900">Randevu listesi</h2>
          <p className="mt-2 text-sm text-slate-600">
            Hasta hastaneye geldiğinde “Hasta geldi → Sıraya al” düğmesini kullan.
            Bu işlem yalnızca randevu gününde kullanılabilir.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="appointments-filter-date" className="mb-2 block text-sm font-medium text-slate-700">Görüntülenecek gün</label>
              <input
                id="appointments-filter-date"
                type="date"
                value={filterDate}
                min={today}
                disabled={isSaving}
                onChange={(event) => changeFilters(event.target.value, filterClinicId)}
                className={inputStyle}
              />
            </div>
            <div>
              <label
                htmlFor="appointments-filter-clinic"
                className="mb-2 block text-sm font-medium text-slate-700"
              >Görüntülenecek poliklinik</label>
              <select
                id="appointments-filter-clinic"
                value={filterClinicId}
                disabled={isSaving}
                onChange={(event) => changeFilters(filterDate, event.target.value)}
                className={inputStyle}
              >
                {clinics.map((clinic) => <option key={clinic.id} value={clinic.id}>{clinic.name}</option>)}
              </select>
            </div>
          </div>
          <p role="status" className="mt-3 text-sm text-slate-500">{filtered.length} randevu</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-700">
            <caption className="sr-only">Seçilen günün ve polikliniğin randevuları, saat sırasıyla</caption>
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th scope="col" className="px-6 py-4 font-semibold">Hasta adı</th>
                <th scope="col" className="px-6 py-4 font-semibold">Doktor</th>
                <th scope="col" className="px-6 py-4 font-semibold">Poliklinik</th>
                <th scope="col" className="px-6 py-4 font-semibold">Tarih</th>
                <th scope="col" className="px-6 py-4 font-semibold">Saat</th>
                <th scope="col" className="px-6 py-4 font-semibold">Hastane girişi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((appointment) => {
                const doctor = doctors.find((item) => item.id === appointment.doctor_id);
                return (
                  <tr key={appointment.id} className="hover:bg-slate-50">
                    <th scope="row" className="whitespace-nowrap px-6 py-4 font-medium text-slate-900">{appointment.patient_name}</th>
                    <td className="px-6 py-4">{doctor?.name}</td>
                    <td className="px-6 py-4">{doctor?.clinic}</td>
                    <td className="whitespace-nowrap px-6 py-4">{appointment.appointment_date.split("-").reverse().join(".")}</td>
                    <td className="px-6 py-4">{appointment.appointment_time.slice(0, 5)}</td>
                    <td className="px-6 py-4">
                      {appointment.patient_id ? (
                        <div>
                          <span className="inline-flex whitespace-nowrap rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-800">Sıraya alındı</span>
                          <p className="mt-1 whitespace-nowrap text-xs text-slate-600">
                            {appointment.patient ? `Sıra ${appointment.patient.queue_number} · ${appointment.patient.status}` : "Giriş kaydı mevcut"}
                          </p>
                        </div>
                      ) : (
                        <div>
                          <button
                            type="button"
                            aria-label={`${appointment.patient_name}: Hasta geldi, sıraya al`}
                            disabled={isSaving || appointment.appointment_date !== today}
                            onClick={() => void checkIn(appointment)}
                            className="whitespace-nowrap rounded-lg bg-blue-700 px-3 py-2 font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                          >
                            Hasta geldi → Sıraya al
                          </button>
                          {appointment.appointment_date !== today ? <p className="mt-1 text-xs text-slate-500">Randevu günü aktif olur.</p> : null}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {!filtered.length ? <tr><td colSpan={6} className="px-6 py-10 text-center text-slate-500">Seçilen gün ve poliklinik için randevu yok.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
