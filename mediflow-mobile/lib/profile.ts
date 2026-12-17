import 'react-native-url-polyfill/auto';
import { type User } from 'firebase/auth';

export function todayInTurkey(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}

export function ageFromBirthDate(birthDate: string, today = todayInTurkey()) {
  const [year, month, day] = birthDate.split('-').map(Number);
  const [currentYear, currentMonth, currentDay] = today.split('-').map(Number);
  return currentYear - year - (currentMonth < month || (currentMonth === month && currentDay < day) ? 1 : 0);
}

export function parseBirthDate(input: string, today = todayInTurkey()): string | null {
  if (!input.trim()) return null;
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(input.trim());
  if (!match) throw new Error('Doğum tarihini GG.AA.YYYY biçiminde yaz.');
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  const date = new Date(`${iso}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== iso) {
    throw new Error('Geçerli bir doğum tarihi gir.');
  }
  if (iso > today || ageFromBirthDate(iso, today) > 130) {
    throw new Error('Doğum tarihini kontrol et.');
  }
  return iso;
}

export function displayBirthDate(value: string | null) {
  return value ? value.split('-').reverse().join('.') : '';
}

export class ProfileRequestError extends Error {}

export async function requestProfile(user: User, method: 'GET' | 'PUT', signal: AbortSignal, birthDate?: string | null) {
  const base = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!base?.startsWith('https://') || !key) throw new ProfileRequestError('Profil bağlantısı ayarlanmamış.');
  const apiKey = key;
  const url = new URL('/functions/v1/mediflow-mobile-dashboard', base);
  url.searchParams.set('resource', 'profile');
  async function send(forceRefresh: boolean) {
    const token = await user.getIdToken(forceRefresh).catch(() => {
      throw new ProfileRequestError('Oturum yenilenemedi. Çıkış yapıp tekrar giriş yap.');
    });
    return fetch(url.toString(), {
      method, headers: { apikey: apiKey, Authorization: `Bearer ${token}`, ...(method === 'PUT' ? { 'Content-Type': 'application/json' } : {}) },
      ...(method === 'PUT' ? { body: JSON.stringify({ birthDate }) } : {}), signal, redirect: 'error',
    }).catch(() => { throw new ProfileRequestError('Profil bağlantısı kurulamadı. İnternet bağlantını kontrol edip tekrar dene.'); });
  }
  let response = await send(false);
  if (response.status === 401 && !signal.aborted) response = await send(true);
  if (response.status === 401 || response.status === 403) {
    throw new ProfileRequestError('Profil için oturum doğrulanamadı. Çıkış yapıp tekrar giriş yap.');
  }
  if (response.status === 404 || response.status === 405 || response.status >= 500) {
    throw new ProfileRequestError('Doğum tarihi servisi yanıt vermedi. Biraz sonra tekrar dene.');
  }
  if (!response.ok) throw new ProfileRequestError('Profil bilgileri işlenemedi. Lütfen tekrar dene.');
  const result: unknown = await response.json();
  if (!result || typeof result !== 'object' || !('birthDate' in result)) {
    throw new Error('Profil hizmetine ulaşılamadı. Lütfen tekrar dene.');
  }
  const value = result.birthDate;
  if (value !== null && (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))) {
    throw new Error('Profil bilgileri okunamadı.');
  }
  return value as string | null;
}
