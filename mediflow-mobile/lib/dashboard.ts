import 'react-native-url-polyfill/auto';

export type Appointment = {
  id: string;
  clinic: string;
  hospital: string;
  startsAt: string;
  room?: string;
};

export type Queue = {
  id?: string;
  date?: string;
  number: number;
  status: 'Bekliyor' | 'Muayenede' | 'Tamamlandı';
  clinic?: string;
  peopleAhead?: number;
  estimatedWaitMinutes?: number;
};

export type Notice = { id: string; title: string; message: string };

export type Dashboard = {
  appointments: Appointment[];
  pastAppointments: Appointment[];
  queue: Queue | null;
  notifications: Notice[];
};

const queueStatuses = ['Bekliyor', 'Muayenede', 'Tamamlandı'] as const;
const appointmentTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Geçersiz hasta ekranı yanıtı.');
  }
  return value as Record<string, unknown>;
}

function requiredText(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Geçersiz hasta ekranı alanı.');
  return value.trim();
}

function optionalCount(value: unknown): number | undefined {
  if (value == null) return undefined;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error('Geçersiz sıra ölçümü.');
  }
  return value;
}

function parseAppointment(item: unknown): Appointment {
  const { id, clinic, hospital, startsAt, room } = record(item);
  const date = requiredText(startsAt);
  if (!appointmentTime.test(date) || !Number.isFinite(Date.parse(date))) throw new Error('Geçersiz randevu tarihi.');
  return {
    id: requiredText(id),
    clinic: requiredText(clinic),
    hospital: requiredText(hospital),
    startsAt: date,
    room: room == null ? undefined : requiredText(room),
  };
}

function parseDashboard(payload: unknown): Dashboard {
  const { appointments, pastAppointments = [], queue, notifications = [] } = record(payload);
  if (!Array.isArray(appointments) || !Array.isArray(pastAppointments) || !Array.isArray(notifications)) {
    throw new Error('Geçersiz hasta ekranı yanıtı.');
  }

  let parsedQueue: Queue | null = null;
  if (queue != null) {
    const value = record(queue);
    const status = queueStatuses.find((item) => item === value.status);
    if (typeof value.number !== 'number' || !Number.isSafeInteger(value.number) || value.number < 1 || !status) {
      throw new Error('Geçersiz sıra bilgisi.');
    }
    parsedQueue = {
      id: value.id == null ? undefined : requiredText(value.id),
      date: value.date == null ? undefined : requiredText(value.date),
      number: value.number,
      status,
      clinic: value.clinic == null ? undefined : requiredText(value.clinic),
      peopleAhead: optionalCount(value.peopleAhead),
      estimatedWaitMinutes: optionalCount(value.estimatedWaitMinutes),
    };
  }

  return {
    appointments: appointments.map(parseAppointment).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)),
    pastAppointments: pastAppointments.map(parseAppointment)
      .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt)).slice(0, 2),
    queue: parsedQueue,
    notifications: notifications.map((item: unknown) => {
      const { id, title, message } = record(item);
      return { id: requiredText(id), title: requiredText(title), message: requiredText(message) };
    }),
  };
}

export const dashboardUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

export async function fetchDashboard(url: string, token: string, signal: AbortSignal) {
  const endpoint = new URL(url);
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || !publishableKey?.startsWith('sb_publishable_')) {
    throw new Error('Supabase bağlantı ayarları geçersiz.');
  }

  const response = await fetch(new URL('/functions/v1/mediflow-mobile-dashboard', endpoint).toString(), {
    method: 'POST',
    headers: { apikey: publishableKey, Authorization: `Bearer ${token}`, Accept: 'application/json' },
    redirect: 'error',
    signal,
  });
  if (!response.ok) throw new Error('Randevu ve sıra bilgileri alınamadı.');
  return parseDashboard(await response.json());
}

