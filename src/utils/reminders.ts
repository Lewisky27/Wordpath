import { PlanScheduleConfig, ReminderSettings } from '../types';
import { getProjectedFinish, normalizeSchedule } from './schedule';

export function formatTime12Hour(time24: string): string {
  const [hStr, mStr] = time24.split(':');
  const h = parseInt(hStr || '7', 10);
  const m = mStr || '00';
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${period}`;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

let swRegPromise: Promise<ServiceWorkerRegistration | null> | null = null;

export function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  if (!swRegPromise) {
    swRegPromise = navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        return navigator.serviceWorker.ready.then(() => reg).catch(() => reg);
      })
      .catch(() => null);
  }
  return swRegPromise;
}

export interface NotificationBarOptions {
  title: string;
  body: string;
  dayNumber?: number;
  requireInteraction?: boolean;
  silent?: boolean;
  tag?: string;
}

/**
 * Displays a real system notification bar alert using the Service Worker
 * registration when available (supports Android Chrome notification bar and
 * "Read Now" / "Snooze 15m" action buttons), falling back to window.Notification.
 */
export async function showBrowserNotification(
  titleOrOptions: string | NotificationBarOptions,
  legacyBody?: string
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const opts: NotificationBarOptions =
    typeof titleOrOptions === 'string'
      ? { title: titleOrOptions, body: legacyBody ?? '' }
      : titleOrOptions;

  const tag = opts.tag ?? 'wordpath-daily-reminder';
  const requireInteraction = opts.requireInteraction ?? true;

  // Prefer Service Worker notification bar API (works on Android + desktop with action buttons)
  try {
    const reg = await registerNotificationServiceWorker();
    if (reg) {
      if (navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({
          type: 'SHOW_REMINDER',
          title: opts.title,
          body: opts.body,
          tag,
          requireInteraction,
          dayNumber: opts.dayNumber ?? 1,
          silent: opts.silent ?? false,
        });
        return true;
      }
      if (typeof reg.showNotification === 'function') {
        await reg.showNotification(opts.title, {
          body: opts.body,
          icon: '/icon.svg',
          badge: '/icon.svg',
          tag,
          requireInteraction,
          silent: opts.silent ?? false,
          data: { dayNumber: opts.dayNumber ?? 1, url: '/' },
        });
        return true;
      }
    }
  } catch {
    // Fall through to window.Notification fallback
  }

  try {
    new Notification(opts.title, {
      body: opts.body,
      icon: '/icon.svg',
      badge: '/icon.svg',
      tag,
      requireInteraction,
      silent: opts.silent ?? false,
    });
    return true;
  } catch {
    return false;
  }
}

export function isPastReminderTime(time24: string, now: Date = new Date()): boolean {
  const [targetH, targetM] = time24.split(':').map((n) => parseInt(n, 10));
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const targetMinutes = (targetH || 0) * 60 + (targetM || 0);
  return nowMinutes >= targetMinutes;
}

const ICS_DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

/**
 * Generates and downloads a real RFC 5545 .ics calendar file for recurring
 * daily Bible reading reminders respecting the user's flexible schedule.
 */
export function downloadReminderIcs(
  settings: ReminderSettings,
  todayReadingLabel: string,
  schedule?: Partial<PlanScheduleConfig>
): void {
  const cfg = normalizeSchedule(schedule);
  const projection = getProjectedFinish(0, cfg);
  const startDigits = cfg.startDate.replace(/-/g, '');
  const endDigits = projection.finishIso.replace(/-/g, '');

  const [hStr, mStr] = settings.time.split(':');
  const hh = String(parseInt(hStr || '7', 10)).padStart(2, '0');
  const mm = String(parseInt(mStr || '0', 10)).padStart(2, '0');

  const endHour = String(
    (parseInt(hStr || '7', 10) + (parseInt(mStr || '0', 10) + 15 >= 60 ? 1 : 0)) % 24
  ).padStart(2, '0');
  const endMin = String((parseInt(mStr || '0', 10) + 15) % 60).padStart(2, '0');

  const chosenDays =
    settings.daysOfWeek.length < 7 ? settings.daysOfWeek : cfg.activeWeekdays;
  const byDays =
    chosenDays.length === 7
      ? `FREQ=DAILY;UNTIL=${endDigits}T235959Z`
      : `FREQ=WEEKLY;BYDAY=${chosenDays.map((d) => ICS_DAY_CODES[d]).join(',')};UNTIL=${endDigits}T235959Z`;

  const description = `${settings.message.replace(/\n/g, '\\n')}\\nStarting reference: ${todayReadingLabel} (Complete 66-Book Balanced NKJV Plan · Starts Day ${cfg.startDayNumber})`;
  const dtStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const icsLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//WordPath//Bible Reading Plan//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:wordpath-reminder-${Date.now()}@wordpath.local`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${startDigits}T${hh}${mm}00`,
    `DTEND:${startDigits}T${endHour}${endMin}00`,
    `RRULE:${byDays}`,
    'SUMMARY:Daily Bible Reading — WordPath',
    `DESCRIPTION:${description}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT0M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${settings.message.replace(/\n/g, ' ')}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const blob = new Blob([icsLines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `WordPath-Bible-Plan-${cfg.startDate}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
