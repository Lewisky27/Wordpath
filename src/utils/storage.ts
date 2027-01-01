import { DEFAULT_ENABLED_CONNECTOR_IDS } from '../data/bibleConnectors';
import { READING_PLAN_2027, TOTAL_PLAN_DAYS, getLocalIsoDate } from '../data/readingPlan2027';
import { StreakStats, UserProgress } from '../types';
import { DEFAULT_SCHEDULE, normalizeSchedule } from './schedule';

const STORAGE_KEY = 'wordpath_bible_2027_v1';

export const DEFAULT_PROGRESS: UserProgress = {
  completedDays: {},
  chapterChecks: {},
  xp: 0,
  dailyGoal: 1,
  streakFreezes: 1, // Friendly starter freeze like Duolingo
  usedFreezeDates: [],
  lastFreezeMilestone: 0,
  soundEffects: true,
  readerTranslation: 'NKJV',
  enabledConnectors: DEFAULT_ENABLED_CONNECTOR_IDS,
  customConnectors: [],
  schedule: DEFAULT_SCHEDULE,
  reminders: {
    enabled: true,
    time: '07:00',
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    message: 'Time for your daily Bible reading! Keep your WordPath streak alive.',
    soundEnabled: true,
    persistent: true,
  },
};

export function loadProgress(): UserProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<UserProgress>;
    return {
      ...DEFAULT_PROGRESS,
      ...parsed,
      completedDays: parsed.completedDays ?? {},
      chapterChecks: parsed.chapterChecks ?? {},
      usedFreezeDates: Array.isArray(parsed.usedFreezeDates) ? parsed.usedFreezeDates : [],
      enabledConnectors: Array.isArray(parsed.enabledConnectors)
        ? parsed.enabledConnectors
        : DEFAULT_ENABLED_CONNECTOR_IDS,
      customConnectors: Array.isArray(parsed.customConnectors) ? parsed.customConnectors : [],
      schedule: normalizeSchedule(parsed.schedule),
      reminders: {
        ...DEFAULT_PROGRESS.reminders,
        ...(parsed.reminders ?? {}),
        daysOfWeek: Array.isArray(parsed.reminders?.daysOfWeek)
          ? parsed.reminders.daysOfWeek
          : DEFAULT_PROGRESS.reminders.daysOfWeek,
      },
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export function saveProgress(progress: UserProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

function addDaysToIso(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function computeStreakStats(progress: UserProgress, now: Date = new Date()): StreakStats {
  const todayIso = getLocalIsoDate(now);
  const activeDates = new Set<string>();
  let todayReadCount = 0;
  let totalVersesRead = 0;

  for (const [dayKey, completion] of Object.entries(progress.completedDays)) {
    const dayNum = Number(dayKey);
    const planDay = READING_PLAN_2027[dayNum - 1];
    if (planDay) totalVersesRead += planDay.verses;
    if (completion?.completedDate) {
      activeDates.add(completion.completedDate);
      if (completion.completedDate === todayIso) {
        todayReadCount += 1;
      }
    }
  }

  for (const extraDate of progress.extraReadingDates ?? []) {
    if (extraDate) {
      activeDates.add(extraDate);
    }
  }

  const frozenDates = new Set<string>(progress.usedFreezeDates ?? []);
  const todayCompleted = activeDates.has(todayIso);

  // Current streak: walk backwards from today (if read today) or yesterday (grace period until midnight)
  let currentStreak = 0;
  let cursor = todayCompleted ? todayIso : addDaysToIso(todayIso, -1);
  while (true) {
    if (activeDates.has(cursor)) {
      currentStreak += 1;
      cursor = addDaysToIso(cursor, -1);
    } else if (frozenDates.has(cursor)) {
      cursor = addDaysToIso(cursor, -1);
    } else {
      break;
    }
  }

  // Longest streak across all recorded dates
  const sortedDates = Array.from(activeDates).sort();
  let longestStreak = 0;
  let run = 0;
  for (let i = 0; i < sortedDates.length; i++) {
    if (i === 0) {
      run = 1;
    } else {
      const prev = sortedDates[i - 1];
      const curr = sortedDates[i];
      if (curr === addDaysToIso(prev, 1)) {
        run += 1;
      } else {
        // Check if every day in between was frozen
        let gapDate = addDaysToIso(prev, 1);
        let bridged = true;
        let guard = 0;
        while (gapDate < curr && guard < 30) {
          if (!frozenDates.has(gapDate)) {
            bridged = false;
            break;
          }
          gapDate = addDaysToIso(gapDate, 1);
          guard += 1;
        }
        run = bridged ? run + 1 : 1;
      }
    }
    if (run > longestStreak) longestStreak = run;
  }
  longestStreak = Math.max(longestStreak, currentStreak);

  // Build 7-day rolling strip ending today
  const weekdayLetters = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const recentWeek = Array.from({ length: 7 }, (_, i) => {
    const offset = i - 6;
    const dateStr = addDaysToIso(todayIso, offset);
    const [y, m, d] = dateStr.split('-').map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    return {
      date: dateStr,
      label: weekdayLetters[dow],
      done: activeDates.has(dateStr),
      frozen: !activeDates.has(dateStr) && frozenDates.has(dateStr),
      isToday: offset === 0,
    };
  });

  const totalCompleted = Object.keys(progress.completedDays).length;
  const planProgressPct = Math.round((totalCompleted / TOTAL_PLAN_DAYS) * 100);
  const atRisk = currentStreak > 0 && !todayCompleted;

  return {
    currentStreak,
    longestStreak,
    todayCompleted,
    todayReadCount,
    totalCompleted,
    totalVersesRead,
    planProgressPct,
    recentWeek,
    atRisk,
  };
}

/**
 * Automatically spends a Streak Freeze if the user missed exactly yesterday
 * and has an active prior streak + available freeze.
 */
export function applyStreakFreezeIfNeeded(progress: UserProgress, now: Date = new Date()): UserProgress {
  if (progress.streakFreezes <= 0) return progress;
  const todayIso = getLocalIsoDate(now);
  const yesterdayIso = addDaysToIso(todayIso, -1);
  const twoDaysAgoIso = addDaysToIso(todayIso, -2);

  const activeDates = new Set<string>(
    Object.values(progress.completedDays)
      .map((c) => c.completedDate)
      .filter(Boolean)
  );
  const frozenDates = new Set<string>(progress.usedFreezeDates);

  const missedYesterday = !activeDates.has(yesterdayIso) && !frozenDates.has(yesterdayIso);
  const hadStreakBefore = activeDates.has(twoDaysAgoIso);

  if (missedYesterday && hadStreakBefore) {
    return {
      ...progress,
      streakFreezes: progress.streakFreezes - 1,
      usedFreezeDates: [...progress.usedFreezeDates, yesterdayIso],
    };
  }
  return progress;
}
