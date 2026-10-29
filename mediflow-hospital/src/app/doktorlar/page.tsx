import type { Metadata } from "next";
import Sidebar from "@/components/Sidebar";
import { getHospitalData } from "@/lib/hospital";
import DatabaseNotice from "@/components/DatabaseNotice";
import DoctorStatusSelect from "@/components/DoctorStatusSelect";

export const metadata: Metadata = {
  title: "Doktorlar | MediFlow",
};

export default async function DoctorsPage() {
  const { data, error } = await getHospitalData();
  const clinics = data?.clinics ?? [];
  const doctors = data?.doctors ?? [];
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="min-w-0 flex-1 bg-slate-100 p-8">
        <div className="mx-auto max-w-5xl">
          <header className="mb-8">
            <h1 className="text-3xl font-bold text-blue-700">Doktorlar</h1>
            <p className="mt-2 text-slate-600">Polikliniklerdeki doktorlar, muayene odaları ve görev durumları.</p>
          </header>
          <p className="mb-6 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
            Demo ortamı: Doktorlar, odalar ve görev durumları kurgusal örneklerdir.
            Görev durumunu aşağıdan değiştirebilirsin; değişiklikler kaydedilir.
          </p>
          {data ? <section aria-labelledby="doctor-list-title" className="rounded-xl bg-white shadow-sm">
            <div className="border-b border-slate-200 p-6">
              <h2 id="doctor-list-title" className="text-xl font-semibold text-slate-900">Doktor listesi</h2>
              <p className="mt-1 text-sm text-slate-500">
                {clinics.length} poliklinik · {doctors.length} doktor · {doctors.filter((doctor) => doctor.status === "Görevde").length} görevde
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-700">
                <caption className="sr-only">Sanal hastanenin doktorları, poliklinikleri, oda numaraları ve görev durumları</caption>
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th scope="col" className="px-6 py-4 font-semibold">Doktor adı</th>
                    <th scope="col" className="px-6 py-4 font-semibold">Poliklinik</th>
                    <th scope="col" className="px-6 py-4 font-semibold">Oda no</th>
                    <th scope="col" className="px-6 py-4 font-semibold">Durum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {doctors.map((doctor) => (
                    <tr key={doctor.id} className="hover:bg-slate-50">
                      <th scope="row" className="whitespace-nowrap px-6 py-4 font-medium text-slate-900">{doctor.name}</th>
                      <td className="px-6 py-4">{doctor.clinic}</td>
                      <td className="px-6 py-4">{doctor.room}</td>
                      <td className="px-6 py-4">
                        <DoctorStatusSelect doctor={doctor} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section> : <DatabaseNotice message={error ?? "Doktorlar okunamadı."} />}
        </div>
      </main>
    </div>
  );
}
