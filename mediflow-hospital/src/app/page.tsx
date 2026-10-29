import Sidebar from "@/components/Sidebar";
import DatabaseNotice from "@/components/DatabaseNotice";
import { getHospitalData } from "@/lib/hospital";

export default async function Home() {
  const { data, error } = await getHospitalData();
  const counters = data ? [
    { label: "Bugünkü Toplam Hasta", value: data.patients.length, color: "text-slate-900" },
    {
      label: "Bekleyen Hasta",
      value: data.patients.filter((patient) => patient.status === "Bekliyor").length,
      color: "text-orange-600"
    },
    {
      label: "Tamamlanan Muayene",
      value: data.patients.filter((patient) => patient.status === "Tamamlandı").length,
      color: "text-blue-700"
    },
    {
      label: "Görevdeki Doktor",
      value: data.doctors.filter((doctor) => doctor.status === "Görevde").length,
      color: "text-green-600"
    },
  ] : [];
  return (
    <div className="flex min-h-screen">
      <Sidebar />

      <main className="min-w-0 flex-1 bg-slate-100 p-8">
        <div className="mx-auto max-w-5xl">
          <header className="mb-8">
            <h1 className="text-3xl font-bold text-blue-700">MediFlow Hastane</h1>
            <p className="mt-2 text-slate-600">Sanal Hastane Yönetim Sistemi</p>
          </header>

          {data ? <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {counters.map((counter) => (
              <div key={counter.label} className="rounded-xl bg-white p-6 shadow-sm">
                <p className="text-slate-500">{counter.label}</p>
                <h2 className={`mt-2 text-3xl font-bold ${counter.color}`}>{counter.value}</h2>
              </div>
            ))}
          </section> : <DatabaseNotice message={error ?? "Veriler okunamadı."} />}

          <section className="mt-8 rounded-xl bg-white p-6 shadow-sm">
            <h2 className="text-xl font-semibold text-slate-900">
              Hastane Kontrol Paneli
            </h2>
            <p className="mt-3 text-slate-600">
              Hasta ve doktor kayıtları Supabase’den okunur. Sayaçlar bugünün hasta kayıtlarından hesaplanır.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
