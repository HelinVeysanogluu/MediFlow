import Link from "next/link";

export default function Sidebar() {
  return (
    <aside className="sticky top-0 h-dvh w-64 shrink-0 self-start overflow-y-auto bg-slate-900 p-6 text-white">
      <h1 className="mb-2 text-2xl font-bold text-blue-400">
        MediFlow
      </h1>

      <p className="mb-10 text-sm text-slate-400">
        Hastane Yönetim Sistemi
      </p>

      <nav className="flex flex-col gap-3">
        <Link
          href="/"
          className="rounded-lg p-3 hover:bg-slate-800"
        >
          Ana Sayfa
        </Link>

        <Link
          href="/hastalar"
          className="rounded-lg p-3 hover:bg-slate-800"
        >
          Hastalar
        </Link>

        <Link
          href="/doktorlar"
          className="rounded-lg p-3 hover:bg-slate-800"
        >
          Doktorlar
        </Link>

        <Link
          href="/randevular"
          className="rounded-lg p-3 hover:bg-slate-800"
        >
          Randevular
        </Link>
      </nav>
    </aside>
  );
}
