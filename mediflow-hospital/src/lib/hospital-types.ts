export type PatientStatus = "Bekliyor" | "Muayenede" | "Tamamlandı";
export type Clinic = { id: string; name: string; };
export type Doctor = {
  id: string;
  name: string;
  clinicId: string;
  clinic: string;
  room: string;
  status: "Görevde" | "Molada";
};
export type Patient = {
  id: string;
  name: string;
  doctorId: string;
  clinic: string;
  queueNumber: number;
  status: PatientStatus;
};
export type HospitalData = {
  clinics: Clinic[];
  doctors: Doctor[];
  patients: Patient[];
};

export type Appointment = {
  id: string;
  patient_name: string;
  doctor_id: string;
  appointment_date: string;
  appointment_time: string;
  patient_id: string | null;
  patient: { queue_number: number; status: PatientStatus; } | null;
};
