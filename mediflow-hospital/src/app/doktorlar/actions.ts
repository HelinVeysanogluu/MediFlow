"use server";

import { revalidatePath } from "next/cache";
import { getSupabase } from "@/lib/supabase";
import type { Doctor } from "@/lib/hospital-types";

export async function changeDoctorStatusAction(id: string, status: Doctor["status"]): Promise<
  { ok: true; } | { ok: false; error: string; }
> {
  if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    || !["Görevde", "Molada"].includes(status)) {
    return { ok: false, error: "Doktor veya durum geçersiz." };
  }
  try {
    const supabase = await getSupabase();
    const { data, error } = await supabase.from("doctors").update({ status }).eq("id", id).select("id").single();
    if (error || !data) return { ok: false, error: "Doktor durumu kaydedilemedi. Sayfayı yenileyip tekrar dene." };
    revalidatePath("/doktorlar");
    revalidatePath("/hastalar");
    revalidatePath("/");
    return { ok: true };
  } catch {
    return { ok: false, error: "Sunucuya ulaşılamadı. Durumu sayfayı yenileyerek kontrol et." };
  }
}
