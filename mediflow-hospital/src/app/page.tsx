import Sidebar from "@/components/Sidebar";

export default function Home() {
  return (
    <div className="flex min-h-screen">
      <Sidebar />

      <main className="min-w-0 flex-1 bg-slate-100 p-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8">
          <h1 className="text-3xl font-bold text-blue-700">MediFlow Hospital</h1>
          <p className="mt-2 text-slate-600">Sanal Hastane Yönetim Sistemi</p>
        </header>

        <section className="grid gap-4 md:grid-cols-3">
          <div className="rounded-xl bg-white p-6 shadow-sm">
            <p className="text-slate-500">Toplam Hasta</p>
            <h2 className="mt-2 text-3xl font-bold text-slate-900">120</h2>
          </div>

          <div className="rounded-xl bg-white p-6 shadow-sm">
            <p className="text-slate-500">Bekleyen Hasta</p>
            <h2 className="mt-2 text-3xl font-bold text-orange-600">28</h2>
          </div>

          <div className="rounded-xl bg-white p-6 shadow-sm">
            <p className="text-slate-500">Aktif Doktor</p>
            <h2 className="mt-2 text-3xl font-bold text-green-600">8</h2>
          </div>
        </section>

        <section className="mt-8 rounded-xl bg-white p-6 shadow-sm">
          <h2 className="text-xl font-semibold text-slate-900">
            Hastane Kontrol Paneli
          </h2>
          <p className="mt-3 text-slate-600">
            Hasta, doktor, randevu ve sıra yönetimi
            yakında burada olacak.
          </p>
        </section>
      </div>
      </main>
    </div>
  );
}
