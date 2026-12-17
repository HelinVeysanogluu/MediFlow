import type { Queue } from './dashboard';

export const DEFAULT_STEP_SECONDS = 10;
export const FALLBACK_PEOPLE_THRESHOLD = 3;

export type QueuePace = {
  key: string;
  initialAhead: number;
  initialAt: number;
  secondsPerPerson?: number;
};

export type WaitEstimate = {
  short: string;
  long: string;
};

export function queueKey(queue: Queue) {
  return `${queue.id ?? queue.number}:${queue.date ?? ''}`;
}

export function updateQueuePace(previous: QueuePace | null, queue: Queue | null | undefined, observedAt: number): QueuePace | null {
  if (!queue || queue.status !== 'Bekliyor' || queue.peopleAhead === undefined) return null;
  const key = queueKey(queue);
  if (!previous || previous.key !== key || queue.peopleAhead > previous.initialAhead) {
    return { key, initialAhead: queue.peopleAhead, initialAt: observedAt };
  }
  const completed = previous.initialAhead - queue.peopleAhead;
  if (completed <= 0 || observedAt <= previous.initialAt) return previous;
  const elapsedSeconds = (observedAt - previous.initialAt) / 1000;
  const secondsPerPerson = Math.max(5, Math.min(1800, elapsedSeconds / completed));
  return { ...previous, secondsPerPerson };
}

export function estimateQueueWait(queue: Queue | null | undefined, pace?: QueuePace | null): WaitEstimate | null {
  if (!queue || queue.status !== 'Bekliyor') return null;

  if (queue.estimatedWaitMinutes !== undefined) {
    if (queue.estimatedWaitMinutes === 0) {
      return { short: '< 1 dk', long: 'Tahmini bekleme: 1 dakikadan az' };
    }
    return {
      short: `${queue.estimatedWaitMinutes} dk`,
      long: `Tahmini bekleme: ${queue.estimatedWaitMinutes} dk`,
    };
  }

  const ahead = queue.peopleAhead;
  if (ahead === undefined) return null;
  if (ahead === 0) return { short: '< 1 dk', long: 'Tahmini bekleme: 1 dakikadan az' };

  const observed = pace && pace.key === queueKey(queue) ? pace.secondsPerPerson : undefined;
  if (observed === undefined && ahead > FALLBACK_PEOPLE_THRESHOLD) return null;

  const totalSeconds = Math.max(1, Math.round(ahead * (observed ?? DEFAULT_STEP_SECONDS)));
  if (totalSeconds < 60) {
    return { short: `~${totalSeconds} sn`, long: `Tahmini bekleme: ~${totalSeconds} sn` };
  }
  const minutes = Math.ceil(totalSeconds / 60);
  return { short: `~${minutes} dk`, long: `Tahmini bekleme: ~${minutes} dk` };
}
