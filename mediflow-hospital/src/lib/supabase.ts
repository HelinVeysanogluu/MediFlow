import "server-only";
import { createClient } from "@supabase/supabase-js";
import { headers } from "next/headers";

// Giriş sistemi kurulana kadar yönetici bağlantısı yalnızca yerel geliştirmede kullanılabilir.
export async function getSupabase() {
  const host = (await headers()).get("host") ?? "";
  if (process.env.NODE_ENV !== "development" || !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) {
    throw new Error("Bu panel şu aşamada yalnızca yerel geliştirme sunucusunda kullanılabilir.");
  }

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("Bağlantı için .env.local dosyasındaki SUPABASE_URL ve SUPABASE_SECRET_KEY alanlarını doldurup sunucuyu yeniden başlat.");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
}
