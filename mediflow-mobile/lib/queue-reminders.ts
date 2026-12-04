import { type Notice, type Queue } from './dashboard';

export type QueueReminder = Notice & { createdAt: string; read: boolean };
export type InboxNotice = Notice & { source: 'queue' | 'dashboard'; read: boolean; createdAt?: string };
export type NotificationHistory = {
  reminders: QueueReminder[];
  seenQueueIds: string[];
  readDashboardIds: string[];
  hiddenDashboardIds: string[];
};

export const emptyNotificationHistory: NotificationHistory = {
  reminders: [], seenQueueIds: [], readDashboardIds: [], hiddenDashboardIds: [],
};

export function reminderForQueue(queue: Queue | null | undefined, now = new Date()): QueueReminder | null {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
  if (!queue?.id || queue.date !== today || queue.status !== 'Bekliyor'
    || queue.peopleAhead === undefined || !Number.isInteger(queue.peopleAhead)
    || queue.peopleAhead < 0 || queue.peopleAhead > 4) return null;
  return {
    id: `queue-${queue.id}`,
    title: 'Sıranız yaklaşıyor',
    message: queue.peopleAhead === 0
      ? 'Önünüzde kimse kalmadı. Poliklinik yakınında hazır bulunun.'
      : `Önünüzde ${queue.peopleAhead} kişi kaldı. Poliklinik yakınında hazır bulunun.`,
    createdAt: now.toISOString(),
    read: false,
  };
}

function reminderRows(rows: unknown): QueueReminder[] {
  if (!Array.isArray(rows)) throw new Error('Geçersiz bildirim geçmişi.');
  return rows.filter((row): row is QueueReminder => Boolean(row) && typeof row === 'object'
    && typeof row.id === 'string' && typeof row.title === 'string' && typeof row.message === 'string'
    && typeof row.createdAt === 'string' && Number.isFinite(Date.parse(row.createdAt)) && typeof row.read === 'boolean')
    .slice(0, 30);
}

export function parseNotificationHistory(value: string | null): NotificationHistory {
  if (!value) return emptyNotificationHistory;
  const data = JSON.parse(value);
  if (Array.isArray(data)) {
    const reminders = reminderRows(data);
    return { ...emptyNotificationHistory, reminders, seenQueueIds: reminders.map(row => row.id) };
  }
  if (!data || typeof data !== 'object') throw new Error('Geçersiz bildirim geçmişi.');
  const reminders = reminderRows(data.reminders);
  const ids = (list: unknown) => Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : [];
  return {
    reminders,
    seenQueueIds: [...new Set([...ids(data.seenQueueIds), ...reminders.map(row => row.id)])],
    readDashboardIds: ids(data.readDashboardIds),
    hiddenDashboardIds: ids(data.hiddenDashboardIds),
  };
}
