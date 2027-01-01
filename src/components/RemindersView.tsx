import { useState } from 'react';
import { Bell, Calendar, Check, Clock, Download, Pin, Send, Volume2 } from 'lucide-react';
import { PlanScheduleConfig, ReadingDay, ReminderSettings } from '../types';
import {
  downloadReminderIcs,
  formatTime12Hour,
  getNotificationPermission,
  requestNotificationPermission,
  showBrowserNotification,
} from '../utils/reminders';
import { playCorrectSound, playTapSound } from '../utils/sound';

interface RemindersViewProps {
  reminders: ReminderSettings;
  schedule?: PlanScheduleConfig;
  soundEffects: boolean;
  nextReading: ReadingDay;
  onUpdateReminders: (next: ReminderSettings) => void;
}

const DAY_LABELS = [
  { idx: 0, short: 'S', full: 'Sunday' },
  { idx: 1, short: 'M', full: 'Monday' },
  { idx: 2, short: 'T', full: 'Tuesday' },
  { idx: 3, short: 'W', full: 'Wednesday' },
  { idx: 4, short: 'T', full: 'Thursday' },
  { idx: 5, short: 'F', full: 'Friday' },
  { idx: 6, short: 'S', full: 'Saturday' },
];

const QUICK_TIMES = [
  { label: 'Morning', time: '06:30' },
  { label: 'Breakfast', time: '07:30' },
  { label: 'Midday', time: '12:30' },
  { label: 'Evening', time: '20:00' },
];

export function RemindersView({
  reminders,
  schedule,
  soundEffects,
  nextReading,
  onUpdateReminders,
}: RemindersViewProps) {
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission()
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);

  const flashSaved = () => {
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1600);
  };

  const toggleDayOfWeek = (idx: number) => {
    playTapSound(soundEffects);
    const exists = reminders.daysOfWeek.includes(idx);
    const nextDays = exists
      ? reminders.daysOfWeek.filter((d) => d !== idx)
      : [...reminders.daysOfWeek, idx].sort((a, b) => a - b);
    if (nextDays.length === 0) return;
    onUpdateReminders({ ...reminders, daysOfWeek: nextDays });
    flashSaved();
  };

  const handleRequestPermission = async () => {
    const result = await requestNotificationPermission();
    setPermission(result);
    if (result === 'granted') {
      playCorrectSound(soundEffects);
      const sent = await showBrowserNotification({
        title: `WordPath Reminders On · Day ${nextReading.day}`,
        body: `Daily alert set for ${formatTime12Hour(reminders.time)}. Next up: ${nextReading.main}.`,
        dayNumber: nextReading.day,
        requireInteraction: reminders.persistent ?? true,
        silent: !reminders.soundEnabled,
      });
      setFeedback(
        sent
          ? 'Notification bar alerts enabled! Check your notification bar for the welcome alert.'
          : 'Permission granted! Use "Send to notification bar" to preview.'
      );
    } else if (result === 'denied') {
      setFeedback(
        'Notifications are blocked in browser settings. Enable them for this site to see notification bar alerts, or download the .ics calendar alarm below.'
      );
    } else {
      setFeedback(
        'This browser preview does not expose the system notification bar. Open WordPath in its own tab (or install it to your home screen) or use the .ics calendar download below.'
      );
    }
  };

  const handleSendNow = async () => {
    playCorrectSound(soundEffects);
    let perm = permission;
    if (perm === 'default') {
      perm = await requestNotificationPermission();
      setPermission(perm);
    }
    const sent = await showBrowserNotification({
      title: `Daily Bible Reading — Day ${nextReading.day}`,
      body: `${reminders.message} Reading: ${nextReading.main}${nextReading.wisdom ? ` + ${nextReading.wisdom}` : ''}.`,
      dayNumber: nextReading.day,
      requireInteraction: reminders.persistent ?? true,
      silent: !reminders.soundEnabled,
    });
    if (sent) {
      setFeedback(
        'Sent to your notification bar! Tap "Read Now" or "Snooze 15m" directly from the notification tray.'
      );
    } else {
      setFeedback(
        `Preview reminder: "${reminders.message}" — Day ${nextReading.day}: ${nextReading.main}. Allow browser notifications (outside an iframe if needed) to pin this to your device notification bar.`
      );
    }
  };

  const handleScheduleQuickNudge = async (minutes: number, label: string) => {
    playTapSound(soundEffects);
    if (permission === 'default') {
      const nextPerm = await requestNotificationPermission();
      setPermission(nextPerm);
    }
    const triggerMs = Date.now() + minutes * 60 * 1000;
    onUpdateReminders({ ...reminders, snoozedUntil: triggerMs });
    setFeedback(`Quick notification bar reminder scheduled for ${label} from now.`);
  };

  const handleExportCalendar = () => {
    playCorrectSound(soundEffects);
    const refLabel = nextReading.wisdom
      ? `${nextReading.main}; ${nextReading.wisdom}`
      : nextReading.main;
    downloadReminderIcs(reminders, refLabel, schedule);
    setFeedback(
      'Calendar reminder file (.ics) downloaded using your current start date and reading days. Open it to add alerts to Google Calendar, Apple Calendar, or Outlook.'
    );
  };

  const isPersistent = reminders.persistent ?? true;
  const permissionText =
    permission === 'granted'
      ? 'Ready — alerts appear in your notification bar with Read Now and Snooze buttons.'
      : permission === 'denied'
      ? 'Blocked in browser site settings — allow Notifications for this URL to receive tray alerts.'
      : permission === 'unsupported'
      ? 'Open WordPath directly in Chrome, Edge, or Safari to enable notification bar alerts.'
      : 'Tap Enable below to let WordPath post daily reading reminders to your notification bar.';

  return (
    <div className="w-full max-w-[660px] mx-auto pb-28 lg:pb-16">
      {/* Header Banner */}
      <div className="rounded-2xl bg-[#1CB0F6] border-b-4 border-[#1899D6] p-6 text-white mb-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-white/90">Notification Bar &amp; Schedule</p>
            <h1 className="font-display font-bold text-2xl sm:text-3xl mt-0.5">
              Daily Reminders
            </h1>
            <p className="text-sm text-white/95 mt-1">
              {reminders.enabled
                ? `Scheduled for ${formatTime12Hour(reminders.time)} · ${reminders.daysOfWeek.length} days a week`
                : 'Currently paused'}
            </p>
          </div>
          <div className="w-16 h-16 rounded-2xl bg-black/15 flex items-center justify-center shrink-0">
            <Bell size={32} className="text-white" />
          </div>
        </div>
      </div>

      {/* Prominent Notification Bar Control Card */}
      <section className="border-2 border-[#BAE6FD] rounded-2xl p-5 bg-[#F2FAFF] mb-6">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div>
            <h2 className="font-display font-bold text-lg text-[#0E72A4]">
              Notification bar alerts
            </h2>
            <p className="text-xs text-[#2B6684] mt-0.5 leading-relaxed max-w-md">
              {permissionText}
            </p>
          </div>
          <span
            className={`text-xs font-bold shrink-0 ${
              permission === 'granted' ? 'text-[#367A00]' : 'text-[#0E72A4]'
            }`}
          >
            {permission === 'granted'
              ? 'Enabled'
              : permission === 'denied'
              ? 'Blocked'
              : permission === 'unsupported'
              ? 'Unavailable'
              : 'Not enabled'}
          </span>
        </div>

        <div className="flex flex-wrap gap-2.5 mt-4">
          {permission !== 'granted' && (
            <button
              onClick={handleRequestPermission}
              className="px-4 py-2.5 rounded-xl bg-[#58CC02] border-b-4 border-[#46A302] text-white font-display font-bold text-xs btn-3d cursor-pointer whitespace-nowrap"
            >
              Enable notification bar
            </button>
          )}
          <button
            onClick={handleSendNow}
            className="px-4 py-2.5 rounded-xl bg-[#1CB0F6] border-b-4 border-[#1899D6] text-white font-display font-bold text-xs btn-3d cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Send size={14} />
            Send to notification bar now
          </button>
        </div>

        {/* Sticky / Pinned option */}
        <div className="mt-4 pt-4 border-t border-[#BAE6FD] flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-xs font-bold text-[#0E72A4]">
            <Pin size={15} />
            Keep reminder pinned in notification bar until read or snoozed
          </span>
          <button
            onClick={() => {
              playTapSound(soundEffects);
              onUpdateReminders({ ...reminders, persistent: !isPersistent });
              flashSaved();
            }}
            aria-label="Toggle pinned notification bar reminder"
            className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
              isPersistent ? 'bg-[#58CC02]' : 'bg-slate-300'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                isPersistent ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Quick Nudge buttons */}
        <div className="mt-4 pt-4 border-t border-[#BAE6FD]">
          <p className="text-xs font-bold text-[#0E72A4] mb-2 flex items-center gap-1.5">
            <Clock size={14} />
            Quick reminder nudge
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => handleScheduleQuickNudge(15, '15 minutes')}
              className="px-3 py-1.5 rounded-xl bg-white border-2 border-[#BAE6FD] text-xs font-bold text-[#0E72A4] hover:bg-[#EAF8FF] cursor-pointer"
            >
              In 15 min
            </button>
            <button
              onClick={() => handleScheduleQuickNudge(60, '1 hour')}
              className="px-3 py-1.5 rounded-xl bg-white border-2 border-[#BAE6FD] text-xs font-bold text-[#0E72A4] hover:bg-[#EAF8FF] cursor-pointer"
            >
              In 1 hour
            </button>
            <button
              onClick={() => handleScheduleQuickNudge(180, '3 hours')}
              className="px-3 py-1.5 rounded-xl bg-white border-2 border-[#BAE6FD] text-xs font-bold text-[#0E72A4] hover:bg-[#EAF8FF] cursor-pointer"
            >
              In 3 hours
            </button>
          </div>
          {reminders.snoozedUntil && reminders.snoozedUntil > Date.now() && (
            <p className="mt-2 text-xs font-semibold text-[#367A00] tabular-nums">
              Next nudge scheduled for{' '}
              {new Date(reminders.snoozedUntil).toLocaleTimeString([], {
                hour: 'numeric',
                minute: '2-digit',
              })}
            </p>
          )}
        </div>
      </section>

      {feedback && (
        <div className="mb-6 rounded-xl border-2 border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-700 leading-relaxed">
          {feedback}
        </div>
      )}

      {/* Main Reminder Schedule Card */}
      <section className="border-2 border-slate-200 rounded-2xl p-5 bg-white space-y-6 mb-6">
        {/* Enable Toggle */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display font-bold text-lg text-slate-900">
              Enable daily reminder
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Triggers both an in-app banner and a notification bar alert at your scheduled time.
            </p>
          </div>
          <button
            onClick={() => {
              playTapSound(soundEffects);
              onUpdateReminders({ ...reminders, enabled: !reminders.enabled });
              flashSaved();
            }}
            aria-label="Toggle daily reminder"
            className={`w-14 h-8 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
              reminders.enabled ? 'bg-[#58CC02]' : 'bg-slate-200'
            }`}
          >
            <span
              className={`block w-6 h-6 rounded-full bg-white shadow-sm transition-transform ${
                reminders.enabled ? 'translate-x-6' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Time Picker */}
        <div className="pt-5 border-t border-slate-100">
          <label
            htmlFor="reminder-time"
            className="block font-display font-bold text-base text-slate-800 mb-3"
          >
            Reminder time
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <input
              id="reminder-time"
              type="time"
              value={reminders.time}
              onChange={(e) => {
                onUpdateReminders({ ...reminders, time: e.target.value });
                flashSaved();
              }}
              className="px-4 py-2.5 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none font-display font-bold text-lg text-slate-900 tabular-nums"
            />
            <div className="flex flex-wrap gap-1.5">
              {QUICK_TIMES.map((preset) => {
                const active = reminders.time === preset.time;
                return (
                  <button
                    key={preset.time}
                    onClick={() => {
                      playTapSound(soundEffects);
                      onUpdateReminders({ ...reminders, time: preset.time });
                      flashSaved();
                    }}
                    className={`px-3 py-2 rounded-xl border-2 text-xs font-bold cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#EAF8FF] border-[#1CB0F6] text-[#0E72A4]'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Days of Week */}
        <div className="pt-5 border-t border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display font-bold text-base text-slate-800">Repeat on</h3>
            <span className="text-xs font-semibold text-slate-500">
              {reminders.daysOfWeek.length === 7
                ? 'Every day'
                : `${reminders.daysOfWeek.length} selected`}
            </span>
          </div>
          <div className="grid grid-cols-7 gap-2">
            {DAY_LABELS.map((d) => {
              const active = reminders.daysOfWeek.includes(d.idx);
              return (
                <button
                  key={d.idx}
                  onClick={() => toggleDayOfWeek(d.idx)}
                  aria-label={d.full}
                  aria-pressed={active}
                  className={`h-12 rounded-xl font-display font-bold text-sm border-2 border-b-4 btn-3d cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#58CC02] border-[#46A302] text-white'
                      : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  {d.short}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Message */}
        <div className="pt-5 border-t border-slate-100">
          <label
            htmlFor="reminder-message"
            className="block font-display font-bold text-base text-slate-800 mb-2"
          >
            Notification message
          </label>
          <input
            id="reminder-message"
            type="text"
            value={reminders.message}
            onChange={(e) => {
              onUpdateReminders({ ...reminders, message: e.target.value });
            }}
            onBlur={flashSaved}
            maxLength={120}
            className="w-full px-4 py-2.5 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm text-slate-800"
          />
        </div>

        {/* Sound toggle */}
        <div className="pt-5 border-t border-slate-100 flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-bold text-slate-700">
            <Volume2 size={18} className="text-slate-500" />
            Play notification sound
          </span>
          <button
            onClick={() => {
              playTapSound(!reminders.soundEnabled);
              onUpdateReminders({ ...reminders, soundEnabled: !reminders.soundEnabled });
              flashSaved();
            }}
            aria-label="Toggle reminder sound"
            className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
              reminders.soundEnabled ? 'bg-[#58CC02]' : 'bg-slate-200'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                reminders.soundEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {savedToast && (
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#3F9600]">
            <Check size={14} />
            Preferences saved
          </div>
        )}
      </section>

      {/* Phone & Calendar Alarm Export */}
      <section className="border-2 border-slate-200 rounded-2xl p-5 bg-white flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-display font-bold text-base text-slate-900 flex items-center gap-1.5">
            <Calendar size={17} className="text-[#1CB0F6]" />
            Phone &amp; Calendar alarm (when browser is closed)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 max-w-md leading-relaxed">
            For guaranteed daily notification bar alarms even when your browser is completely closed, import this recurring `.ics` event tailored to your custom start date and reading days.
          </p>
        </div>
        <button
          onClick={handleExportCalendar}
          className="px-4 py-2.5 rounded-xl bg-[#58CC02] border-b-4 border-[#46A302] text-white text-xs font-bold btn-3d cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
        >
          <Download size={14} />
          Download .ics reminder
        </button>
      </section>
    </div>
  );
}
