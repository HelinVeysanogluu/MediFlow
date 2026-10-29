"use client";

import { useRef, useState } from "react";
import { changeDoctorStatusAction } from "@/app/doktorlar/actions";
import type { Doctor } from "@/lib/hospital-types";

export default function DoctorStatusSelect({ doctor }: { doctor: Doctor; }) {
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");
  const saving = useRef(false);

  async function changeStatus(status: Doctor["status"]) {
    if (saving.current || doctor.status === status) return;
    saving.current = true;
    setIsSaving(true);
    setMessage("Kaydediliyor…");
    try {
      const result = await changeDoctorStatusAction(doctor.id, status);
      setMessage(result.ok ? "Kaydedildi." : result.error);
    } catch {
      setMessage("Sunucuya ulaşılamadı. Sayfayı yenileyerek durumu kontrol et.");
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }

  return (
    <div>
      <select
        aria-label={`${doctor.name} için görev durumu`}
        value={doctor.status}
        disabled={isSaving}
        onChange={(event) => {
          const status = event.target.value;
          if (status === "Görevde" || status === "Molada") void changeStatus(status);
        }}
        className={`rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium disabled:cursor-wait disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-blue-600 ${doctor.status === "Görevde" ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}
      >
        <option value="Görevde">Görevde</option>
        <option value="Molada">Molada</option>
      </select>
      <p role="status" className="mt-1 max-w-64 text-xs text-slate-600">{message}</p>
    </div>
  );
}
