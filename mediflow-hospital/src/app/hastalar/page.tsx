import type { Metadata } from "next";
import Sidebar from "@/components/Sidebar";
import PatientManager from "@/components/PatientManager";
import DatabaseNotice from "@/components/DatabaseNotice";
import { getHospitalData } from "@/lib/hospital";

export const metadata: Metadata = {
  title: "Hastalar | MediFlow",
};

export default async function PatientsPage() {
  const { data, error } = await getHospitalData();
  return (
    <div className="flex min-h-screen">
      <Sidebar />

      <main className="min-w-0 flex-1 bg-slate-100 p-8">
        <div className="mx-auto max-w-5xl">
          <header className="mb-8">
            <h1 className="text-3xl font-bold text-blue-700">Hastalar</h1>
            <p className="mt-2 text-slate-600">
              Sanal hastanedeki hastalar ve poliklinik sıra durumları.
            </p>
          </header>

          <p className="mb-6 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
            Demo ortamı: Bu sayfadaki tüm hasta kayıtları kurgusaldır.
            Kayıtlar Supabase’de saklanır. Sıra numaraları her doktor ve gün için ayrı ilerler.
          </p>

          {data ? <PatientManager data={data} /> : <DatabaseNotice message={error ?? "Veriler okunamadı."} />}
        </div>
      </main>
    </div>
  );
}
