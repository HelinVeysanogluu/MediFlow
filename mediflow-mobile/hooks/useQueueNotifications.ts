import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type Notice, type Queue } from '../lib/dashboard';
import { enablePhoneNotifications, hasPhonePermission, listenForNotificationPress, showQueueNotification } from '../lib/device-notifications';
import { emptyNotificationHistory, parseNotificationHistory, reminderForQueue, type InboxNotice, type NotificationHistory } from '../lib/queue-reminders';

export default function useQueueNotifications(userId: string, queue: Queue | null | undefined, dashboardNotices: Notice[], onOpen: () => void) {
  const [history, setHistory] = useState(emptyNotificationHistory);
  const [ready, setReady] = useState(false);
  const [phoneEnabled, setPhoneEnabled] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const active = useRef(false);
  const current = useRef(emptyNotificationHistory);
  const writes = useRef<Promise<void>>(Promise.resolve());
  const storageKey = `mediflow:notifications:${encodeURIComponent(userId)}`;

  const saveHistory = useCallback((next: NotificationHistory) => {
    current.current = next;
    setHistory(next);
    const serialized = JSON.stringify(next);
    writes.current = writes.current.then(() => AsyncStorage.setItem(storageKey, serialized)).catch(() => {
      if (active.current) setMessage('Bildirim geçmişi bu cihazda kaydedilemedi.');
    });
  }, [storageKey]);

  useEffect(() => {
    active.current = true;
    AsyncStorage.getItem(storageKey).then(value => {
      if (!active.current) return;
      const stored = parseNotificationHistory(value);
      current.current = stored;
      setHistory(stored);
    }).catch(() => {
      if (active.current) setMessage('Bildirim geçmişi bu cihazda okunamadı.');
    }).finally(() => { if (active.current) setReady(true); });
    hasPhonePermission().then(value => { if (active.current) setPhoneEnabled(value); }).catch(() => {});
    const stopListening = listenForNotificationPress(onOpen);
    return () => { active.current = false; stopListening(); };
  }, [storageKey, onOpen]);

  useEffect(() => {
    if (!ready) return;
    const notice = reminderForQueue(queue);
    const stored = current.current;
    if (!notice || stored.seenQueueIds.includes(notice.id)) return;
    saveHistory({ ...stored, reminders: [notice, ...stored.reminders].slice(0, 30), seenQueueIds: [...stored.seenQueueIds, notice.id] });
    void showQueueNotification(notice, () => active.current).catch(() => {
      if (active.current) setMessage('Telefon bildirimi gösterilemedi. Uyarıyı bildirim listesinde görebilirsin.');
    });
  }, [queue, ready, saveHistory]);

  const remoteRows = [...new Map(dashboardNotices.map(notice => [notice.id, notice])).values()];
  const notices: InboxNotice[] = ready ? [
    ...history.reminders.map(notice => ({ ...notice, source: 'queue' as const })),
    ...remoteRows.filter(notice => !history.hiddenDashboardIds.includes(notice.id))
      .map(notice => ({ ...notice, source: 'dashboard' as const, read: history.readDashboardIds.includes(notice.id) })),
  ] : [];

  function setNoticeRead(notice: InboxNotice, read: boolean) {
    if (!ready) return;
    const stored = current.current;
    if (notice.source === 'queue') {
      saveHistory({ ...stored, reminders: stored.reminders.map(row => row.id === notice.id ? { ...row, read } : row) });
    } else {
      const otherIds = stored.readDashboardIds.filter(id => id !== notice.id);
      saveHistory({ ...stored, readDashboardIds: read ? [...otherIds, notice.id] : otherIds });
    }
  }

  function markAllRead() {
    if (!ready) return;
    const stored = current.current;
    const visibleIds = remoteRows.filter(row => !stored.hiddenDashboardIds.includes(row.id)).map(row => row.id);
    saveHistory({ ...stored, reminders: stored.reminders.map(row => ({ ...row, read: true })),
      readDashboardIds: [...new Set([...stored.readDashboardIds, ...visibleIds])] });
  }

  function removeNotice(notice: InboxNotice) {
    if (!ready) return;
    const stored = current.current;
    if (notice.source === 'queue') {
      saveHistory({ ...stored, reminders: stored.reminders.filter(row => row.id !== notice.id) });
    } else if (!stored.hiddenDashboardIds.includes(notice.id)) {
      saveHistory({ ...stored, hiddenDashboardIds: [...stored.hiddenDashboardIds, notice.id],
        readDashboardIds: stored.readDashboardIds.filter(id => id !== notice.id) });
    }
  }

  async function enablePhone() {
    if (requesting) return;
    setRequesting(true);
    try {
      const enabled = await enablePhoneNotifications();
      if (active.current) {
        setPhoneEnabled(enabled);
        setMessage(enabled ? 'Telefon bildirimleri açık.' : 'Bildirim izni kapalı. Telefon ayarlarından bu uygulamaya bildirim izni verebilirsin.');
      }
    } catch {
      if (active.current) setMessage('Bildirim izni alınamadı. Telefon ayarlarını kontrol et.');
    } finally {
      if (active.current) setRequesting(false);
    }
  }

  return { notices, unread: notices.filter(row => !row.read).length, ready, phoneEnabled, requesting, message, enablePhone,
    setNoticeRead, markAllRead, removeNotice };
}
