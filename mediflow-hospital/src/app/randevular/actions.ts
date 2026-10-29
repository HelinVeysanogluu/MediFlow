"use server";

import { revalidatePath } from "next/cache";
import { getSupabase } from "@/lib/supabase";
import type { Appointment } from "@/lib/hospital-types";

export async function addAppointmentAction(patientName: string, doctorId: string, date: string, time: string): Promise<
  { ok: true; appointment: Appointment; } | { ok: false; error: string; }
> {
  if (typeof patientName !== "string" || !patientName.trim() || patientName.trim().length > 80
    || typeof doctorId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(doctorId)) {
    return { ok: false, error: "Hasta adını ve doktor seçimini kontrol et." };
  }
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)
    || typeof time !== "string" || !/^([01]\d|2[0-3]):(00|15|30|45)$/.test(time)) {
    return { ok: false, error: "Geçerli bir tarih ve 15 dakikalık aralıklardan bir saat seç." };
  }
  const parsedDate = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
    return { ok: false, error: "Geçerli bir randevu tarihi seç." };
  }
  // Tarih ve saat Türkiye yerel saati olarak saklanır ve karşılaştırılır.
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value;
  const now = `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
  if (`${date}T${time}` <= now) return { ok: false, error: "Geçmiş tarih veya saate randevu oluşturulamaz." };

  try {
    const supabase = await getSupabase();
    const { data, error } = await supabase.from("appointments").insert({
      patient_name: patientName.trim(), doctor_id: doctorId,
      appointment_date: date, appointment_time: time,
    }).select("id,patient_name,doctor_id,appointment_date,appointment_time,patient_id")
      .single<Omit<Appointment, "patient">>();
    if (error?.code === "23505") return { ok: false, error: "Bu doktorun seçtiğin tarih ve saati dolu. Başka bir saat seç." };
    if (error || !data) return { ok: false, error: "Randevu kaydedilemedi. Supabase kurulumunu ve doktor seçimini kontrol et." };
    revalidatePath("/randevular");
    return { ok: true, appointment: { ...data, patient: null } };
  } catch {
    return {
      ok: false,
      error: "Sunucuya ulaşılamadı. Tekrar eklemeden önce sayfayı yenileyerek kaydı kontrol et."
    };
  }
}

export async function checkInAppointmentAction(appointmentId: string): Promise<
  { ok: true; queueNumber: number; alreadyCheckedIn: boolean; } | { ok: false; error: string; }
> {
  if (typeof appointmentId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(appointmentId)) {
    return { ok: false, error: "Randevu bilgisi geçersiz." };
  }
  try {
    const supabase = await getSupabase();
    const { data, error } = await supabase.rpc("check_in_appointment", { p_appointment_id: appointmentId });
    if (error?.code === "22023") return {
      ok: false,
      error: "Hasta yalnızca randevu gününde sıraya alınabilir. Sayfayı yenileyerek tarihi kontrol et."
    };
    const row = Array.isArray(data) ? data[0] : null;
    if (error || !row || !Number.isInteger(row.queue_number) || row.queue_number < 1
      || typeof row.patient_id !== "string" || typeof row.already_checked_in !== "boolean") {
      return {
        ok: false,
        error: "Hasta sıraya alınamadı. Supabase’de randevu giriş SQL’inin kurulu olduğunu ve bağlantını kontrol et."
      };
    }
    revalidatePath("/randevular");
    revalidatePath("/hastalar");
    revalidatePath("/");
    return { ok: true, queueNumber: row.queue_number, alreadyCheckedIn: row.already_checked_in };
  } catch {
    return {
      ok: false,
      error: "Sunucuya ulaşılamadı. Tekrar denemeden önce sayfayı yenileyerek sıra durumunu kontrol et."
    };
  }
}
