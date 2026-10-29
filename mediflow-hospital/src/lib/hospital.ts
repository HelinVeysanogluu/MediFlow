import "server-only";
import { connection } from "next/server";
import { getSupabase } from "@/lib/supabase";
import type { HospitalData, PatientStatus } from "@/lib/hospital-types";

export function hospitalDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
}

export async function getHospitalData(): Promise<{ data: HospitalData | null; error: string | null; }> {
  await connection();
  let supabase;
  try {
    supabase = await getSupabase();
  } catch (error) {
    // Yapılandırma hataları dışında anahtar/bağlantı ayrıntılarını tarayıcıya taşımayız.
    const message = error instanceof Error && (error.message.startsWith("Bağlantı için") || error.message.startsWith("Bu panel"))
      ? error.message : "Supabase bağlantı ayarlarını kontrol et.";
    return { data: null, error: message };
  }

  try {
    const [clinicsResult, doctorsResult, patientsResult] = await Promise.all([
      supabase.from("clinics").select("id,name").order("name")
        .returns<{ id: string; name: string; }[]>(),
      supabase.from("doctors").select("id,name,clinic_id,room,status").order("room")
        .returns<{ id: string; name: string; clinic_id: string; room: string; status: "Görevde" | "Molada"; }[]>(),
      supabase.from("patients").select("id,name,doctor_id,queue_number,status")
        .eq("queue_date", hospitalDate()).order("queue_number")
        .returns<{ id: string; name: string; doctor_id: string; queue_number: number; status: PatientStatus; }[]>(),
    ]);
    if (clinicsResult.error || doctorsResult.error || patientsResult.error) throw new Error("query");
    const clinics = clinicsResult.data ?? [];
    const doctors = (doctorsResult.data ?? []).map((doctor) => ({
      id: doctor.id, name: doctor.name, clinicId: doctor.clinic_id,
      clinic: clinics.find((clinic) => clinic.id === doctor.clinic_id)?.name ?? "Bilinmeyen poliklinik",
      room: doctor.room, status: doctor.status,
    }));
    const patients = (patientsResult.data ?? []).map((patient) => ({
      id: patient.id, name: patient.name, doctorId: patient.doctor_id,
      clinic: doctors.find((doctor) => doctor.id === patient.doctor_id)?.clinic ?? "Bilinmeyen poliklinik",
      queueNumber: patient.queue_number, status: patient.status,
    }));
    return { data: { clinics, doctors, patients }, error: null };
  } catch {
    return {
      data: null,
      error: "Supabase kayıtları okunamadı. Proje adresini, anahtarı ve ilk SQL kurulumunu kontrol edip sayfayı yenile."
    };
  }
}
