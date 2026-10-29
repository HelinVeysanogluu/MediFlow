"use client";

import { useEffect, useRef, useState } from "react";
import { simulateDoctorAction } from "@/app/hastalar/actions";
import type { Clinic, Doctor } from "@/lib/hospital-types";

type Props = {
  clinics: Clinic[];
  doctors: Doctor[];
  disabled: boolean;
  onRunningChange: (running: boolean) => void;
  onClinicChange: (clinicId: string) => void;
};

export default function SimulationControls({
  clinics,
  doctors,
  disabled,
  onRunningChange,
  onClinicChange,
}: Props) {
  const [clinicId, setClinicId] = useState(doctors[0]?.clinicId ?? clinics[0]?.id ?? "");
  const [doctorId, setDoctorId] = useState(doctors[0]?.id ?? "");
  const [seconds, setSeconds] = useState(10);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("Simülasyon durduruldu.");
  const inFlight = useRef(false);
  const [isTicking, setIsTicking] = useState(false);
  const clinicDoctors = doctors.filter((doctor) => doctor.clinicId === clinicId);
  const selectedDoctor = clinicDoctors.find((doctor) => doctor.id === doctorId);

  useEffect(() => {
    if (!running) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    function stop(message: string) {
      setRunning(false);
      onRunningChange(false);
      setMessage(message);
    }

    async function tick() {
      if (inFlight.current) return;
      inFlight.current = true;
      setIsTicking(true);
      try {
        const result = await simulateDoctorAction(doctorId, seconds);
        if (cancelled) return;
        if (!result.ok) {
          stop(result.error);
          return;
        }
        if (result.state === "finished") {
          stop("Bugünün sırası tamamlandı. Simülasyon durdu.");
          return;
        }
        if (result.state === "paused") {
          stop("Doktor molada olduğu için simülasyon durdu.");
          return;
        }
        setMessage(result.state === "waiting"
          ? "Mevcut muayenenin simülasyon süresi bekleniyor."
          : "Sıra ilerletildi ve Supabase’e kaydedildi.");
        // Önceki istek tamamlanmadan yeni istek gönderilmez.
        timer = setTimeout(tick, seconds * 1000);
      } catch {
        if (!cancelled) stop("Bağlantı kesildi. Simülasyon durdu; yeniden başlatmadan önce listeyi kontrol et.");
      } finally {
        inFlight.current = false;
        setIsTicking(false);
        if (cancelled) onRunningChange(false);
      }
    }

    timer = setTimeout(tick, seconds * 1000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [running, doctorId, seconds, onRunningChange]);

  return (
    <section
      aria-labelledby="simulation-title"
      className="mb-6 rounded-xl border border-blue-200 bg-blue-50 p-6"
    >
      <h2 id="simulation-title" className="text-xl font-semibold text-slate-900">Hastane simülasyonu</h2>
      <p className="mt-2 text-sm text-slate-600">
        Seçili poliklinikteki doktorun muayenesi tamamlanır, en küçük sıra numaralı bekleyen hasta alınır.
        Bu aralık yalnızca deneme hızıdır.
      </p>
      <div className="mt-4 flex flex-wrap items-end gap-4">
        <div>
          <label htmlFor="simulation-clinic" className="mb-2 block text-sm font-medium text-slate-700">Poliklinik</label>
          <select
            id="simulation-clinic"
            value={clinicId}
            disabled={running || disabled || isTicking}
            onChange={(event) => {
              setClinicId(event.target.value);
              onClinicChange(event.target.value);
              setDoctorId(doctors.find((doctor) => doctor.clinicId === event.target.value)?.id ?? "");
              setMessage("Poliklinik seçildi. Doktoru ve işlem aralığını seçerek başlatabilirsin.");
            }}
            className="rounded-lg border border-slate-300 bg-white p-3 text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            {clinics.map((clinic) => <option key={clinic.id} value={clinic.id}>{clinic.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="simulation-doctor" className="mb-2 block text-sm font-medium text-slate-700">Doktor</label>
          <select
            id="simulation-doctor"
            value={doctorId}
            disabled={running || disabled || isTicking}
            onChange={(event) => setDoctorId(event.target.value)}
            className="rounded-lg border border-slate-300 bg-white p-3 text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            {clinicDoctors.length === 0 ? <option value="">Doktor bulunamadı</option> : null}
            {clinicDoctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name} · {doctor.status}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="simulation-interval" className="mb-2 block text-sm font-medium text-slate-700">İşlem aralığı</label>
          <select
            id="simulation-interval"
            value={seconds}
            disabled={running || disabled || isTicking}
            onChange={(event) => setSeconds(Number(event.target.value))}
            className="rounded-lg border border-slate-300 bg-white p-3 text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            {[5, 10, 30, 60].map((value) => <option key={value} value={value}>{value} saniye</option>)}
          </select>
        </div>
        <button
          type="button"
          disabled={!running && (disabled || isTicking || selectedDoctor?.status !== "Görevde")}
          onClick={() => {
            const nextRunning = !running;
            setRunning(nextRunning);
            onRunningChange(nextRunning || isTicking);
            setMessage(nextRunning ? `Başlatıldı. İlk işlem yaklaşık ${seconds} saniye sonra yapılacak.` : "Durduruldu. Gönderilmiş işlem varsa tamamlanır; yeni işlem gönderilmez.");
          }}
          className="rounded-lg bg-blue-700 px-5 py-3 font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          {running ? "Durdur" : "Başlat"}
        </button>
      </div>
      <p role="status" className="mt-3 text-sm text-slate-700">{message}</p>
      <p className="mt-2 text-xs text-slate-600">
        Yalnızca bu sayfa açıkken çalışır; sekmeyi kapatmak veya sayfayı yenilemek simülasyonu durdurur.
        Çalışırken elle durum değişikliği kapatılır. Moladaki doktor için başlatılamaz.
      </p>
    </section>
  );
}
