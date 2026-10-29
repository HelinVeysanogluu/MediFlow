import "server-only";
import { connection } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { hospitalDate } from "@/lib/hospital";
import type { Appointment } from "@/lib/hospital-types";

export async function getAppointments(): Promise<{ appointments: Appointment[] | null; error: string | null; }> {
  await connection();
  try {
    const supabase = await getSupabase();
    const { data, error } = await supabase.from("appointments")
      .select("id,patient_name,doctor_id,appointment_date,appointment_time,patient_id,patient:patients(queue_number,status)")
      .gte("appointment_date", hospitalDate())
      .order("appointment_date").order("appointment_time")
      .returns<Appointment[]>();
    if (error) return {
      appointments: null,
      error: ["PGRST200", "PGRST204", "42703"].includes(error.code)
        ? "Randevuların hastane giriş bağlantısı eksik. Veritabanı kurulumunu tamamlayıp sayfayı yenile."
        : "Randevular okunamadı. Bağlantını kontrol edip tekrar dene.",
    };
    return { appointments: data ?? [], error: null };
  } catch {
    return {
      appointments: null,
      error: "Randevu bağlantısı kurulamadı. Bağlantı ayarlarını kontrol edip sayfayı yenile."
    };
  }
}
