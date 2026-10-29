import type { Metadata } from "next";
import Sidebar from "@/components/Sidebar";
import DatabaseNotice from "@/components/DatabaseNotice";
import AppointmentManager from "@/components/AppointmentManager";
import { getHospitalData, hospitalDate } from "@/lib/hospital";
import { getAppointments } from "@/lib/appointments";

export const metadata: Metadata = { title: "Randevular | MediFlow" };

export default async function AppointmentsPage({ searchParams }: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined; }>;
}) {
  const [hospital, result, query] = await Promise.all([getHospitalData(), getAppointments(), searchParams]);
  const today = hospitalDate();
  const queryDate = typeof query.date === "string" ? query.date : "";
  const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(queryDate) ? new Date(`${queryDate}T00:00:00Z`) : null;
  const initialDate = parsedDate && Number.isFinite(parsedDate.getTime())
    && parsedDate.toISOString().slice(0, 10) === queryDate && queryDate >= today ? queryDate : today;
  const initialClinicId = hospital.data?.clinics.find((clinic) => clinic.id === query.clinic)?.id
    ?? hospital.data?.doctors[0]?.clinicId ?? hospital.data?.clinics[0]?.id ?? "";
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="min-w-0 flex-1 bg-slate-100 p-8">
        <div className="mx-auto max-w-5xl">
          <header className="mb-8">
            <h1 className="text-3xl font-bold text-blue-700">Randevular</h1>
            <p className="mt-2 text-slate-600">Hasta, doktor, tarih ve saat bilgileriyle randevu oluştur.</p>
          </header>
          <p className="mb-6 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
            Hastaneye gelen hastaları, bugünün randevu listesinden sıraya alabilirsin.
          </p>
          {hospital.data && result.appointments ? (
            <AppointmentManager
              clinics={hospital.data.clinics}
              doctors={hospital.data.doctors}
              appointments={result.appointments}
              today={today}
              initialDate={initialDate}
              initialClinicId={initialClinicId}
            />
          ) : <DatabaseNotice message={hospital.error ?? result.error ?? "Randevular okunamadı."} />}
        </div>
      </main>
    </div>
  );
}
