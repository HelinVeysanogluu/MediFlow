"use server";

import { revalidatePath } from "next/cache";
import { getSupabase } from "@/lib/supabase";
import { hospitalDate } from "@/lib/hospital";
import type { PatientStatus } from "@/lib/hospital-types";

type Result = { ok: true; } | { ok: false; error: string; };
const statuses: PatientStatus[] = ["Bekliyor", "Muayenede", "Tamamlandı"];
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function refreshPages() {
  revalidatePath("/randevular");
  revalidatePath("/hastalar");
  revalidatePath("/");
}

export async function addPatientAction(name: string, doctorId: string): Promise<Result> {
  if (typeof name !== "string" || !name.trim() || name.trim().length > 80 || typeof doctorId !== "string" || !uuidPattern.test(doctorId)) {
    return { ok: false, error: "Hasta adını ve doktor seçimini kontrol et." };
  }
  try {
    const supabase = await getSupabase();
    const { error } = await supabase.rpc("add_patient", { p_name: name.trim(), p_doctor_id: doctorId });
    if (error) return { ok: false, error: "Hasta kaydedilemedi. Supabase kurulumunu ve bağlantını kontrol et." };
    refreshPages();
    return { ok: true };
  } catch {
    return { ok: false, error: "Bağlantı kurulamadı. Ayarları kontrol edip yeniden dene." };
  }
}

export async function changePatientStatusAction(id: string, status: PatientStatus): Promise<Result> {
  if (typeof id !== "string" || !uuidPattern.test(id) || !statuses.includes(status)) {
    return { ok: false, error: "Hasta veya durum geçersiz." };
  }
  try {
    const supabase = await getSupabase();
    const today = hospitalDate();
    const now = new Date().toISOString();
    const { data: existing, error: readError } = await supabase.from("patients")
      .select("examination_started_at").eq("id", id).eq("queue_date", today).single();
    if (readError || !existing) return { ok: false, error: "Bugünün hasta kaydı bulunamadı. Sayfayı yenile." };
    const { data, error } = await supabase.from("patients").update({
      status,
      examination_started_at: status === "Bekliyor" ? null : existing.examination_started_at ?? now,
      examination_finished_at: status === "Tamamlandı" ? now : null,
    }).eq("id", id).eq("queue_date", today).select("id").single();
    if (error || !data) return { ok: false, error: "Durum kaydedilemedi. Yeniden dene." };
    refreshPages();
    return { ok: true };
  } catch {
    return { ok: false, error: "Bağlantı kurulamadı. Yeniden dene." };
  }
}

export async function simulateDoctorAction(doctorId: string, intervalSeconds: number): Promise<
  { ok: true; state: "advanced" | "finished" | "paused" | "waiting"; } | { ok: false; error: string; }
> {
  if (typeof doctorId !== "string" || !uuidPattern.test(doctorId) || ![5, 10, 30, 60].includes(intervalSeconds)) {
    return { ok: false, error: "Doktor veya simülasyon aralığı geçersiz." };
  }
  try {
    const supabase = await getSupabase();
    const { data, error } = await supabase.rpc("simulate_doctor_step", {
      p_doctor_id: doctorId, p_interval_seconds: intervalSeconds,
    });
    if (error || !["advanced", "finished", "paused", "waiting"].includes(data)) {
      return {
        ok: false,
        error: "Simülasyon adımı çalışmadı. Supabase’de simülasyon SQL’inin kurulu olduğunu ve bağlantını kontrol et."
      };
    }
    refreshPages();
    return { ok: true, state: data as "advanced" | "finished" | "paused" | "waiting" };
  } catch {
    return { ok: false, error: "Simülasyon sunucuya ulaşamadığı için durduruldu." };
  }
}
