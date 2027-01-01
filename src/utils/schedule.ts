import { TOTAL_PLAN_DAYS } from '../data/readingPlan2027';
import { PlanScheduleConfig } from '../types';

export const DEFAULT_SCHEDULE: PlanScheduleConfig = {
  startDate: '2027-01-01',
  activeWeekdays: [0, 1, 2, 3, 4, 5, 6],
  pacePerDay: 1,
  startDayNumber: 1,
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function parseIsoToUtcDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return new Date(Date.UTC(2027, 0, 1));
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatUtcDateToIso(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatUtcDatePretty(date: Date, includeYear = false): string {
  const wd = WEEKDAYS[date.getUTCDay()];
  const mon = MONTHS_SHORT[date.getUTCMonth()];
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return includeYear ? `${wd}, ${mon} ${dd}, ${date.getUTCFullYear()}` : `${wd}, ${mon} ${dd}`;
}

export function normalizeSchedule(raw?: Partial<PlanScheduleConfig>): PlanScheduleConfig {
  const activeWeekdays =
    Array.isArray(raw?.activeWeekdays) && raw!.activeWeekdays.length > 0
      ? raw!.activeWeekdays
      : DEFAULT_SCHEDULE.activeWeekdays;
  const pacePerDay = raw?.pacePerDay && raw.pacePerDay > 0 ? raw.pacePerDay : 1;
  const startDayNumber =
    raw?.startDayNumber && raw.startDayNumber >= 1 && raw.startDayNumber <= TOTAL_PLAN_DAYS
      ? Math.round(raw.startDayNumber)
      : 1;
  return {
    startDate: raw?.startDate || DEFAULT_SCHEDULE.startDate,
    activeWeekdays,
    pacePerDay,
    startDayNumber,
    targetFinishDate: raw?.targetFinishDate,
  };
}

/**
 * Counts how many scheduled reading sessions (active weekdays) exist
 * between startIso and endIso inclusive.
 */
export function countActiveSessionsBetween(
  startIso: string,
  endIso: string,
  activeWeekdays: number[]
): number {
  const start = parseIsoToUtcDate(startIso);
  const end = parseIsoToUtcDate(endIso);
  if (end < start) return 1;
  const allowed = new Set(activeWeekdays.length > 0 ? activeWeekdays : [0, 1, 2, 3, 4, 5, 6]);
  let count = 0;
  const cursor = new Date(start.getTime());
  let guard = 0;
  while (cursor <= end && guard < 1500) {
    if (allowed.has(cursor.getUTCDay())) count += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    guard += 1;
  }
  return Math.max(1, count);
}

/**
 * Advances N active reading sessions forward from startIso.
 */
export function addActiveSessions(
  startIso: string,
  sessionsToAdd: number,
  activeWeekdays: number[]
): Date {
  const start = parseIsoToUtcDate(startIso);
  const allowed = new Set(activeWeekdays.length > 0 ? activeWeekdays : [0, 1, 2, 3, 4, 5, 6]);

  // First ensure start date lands on an active weekday
  const cursor = new Date(start.getTime());
  let safety = 0;
  while (!allowed.has(cursor.getUTCDay()) && safety < 14) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    safety += 1;
  }

  let remaining = Math.max(0, sessionsToAdd);
  let guard = 0;
  while (remaining > 0 && guard < 2000) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    if (allowed.has(cursor.getUTCDay())) {
      remaining -= 1;
    }
    guard += 1;
  }
  return cursor;
}

/**
 * Computes the personalized scheduled calendar date for any plan day number (1–360)
 * based on the user's chosen startDate, pacePerDay, activeWeekdays, and startDayNumber.
 */
export function getScheduledDateForDay(
  dayNumber: number,
  schedule?: Partial<PlanScheduleConfig>
): { isoDate: string; dateStr: string; prettyWithYear: string; isBeforeStart: boolean } {
  const cfg = normalizeSchedule(schedule);
  if (dayNumber < cfg.startDayNumber) {
    const startDt = parseIsoToUtcDate(cfg.startDate);
    return {
      isoDate: formatUtcDateToIso(startDt),
      dateStr: 'Prior',
      prettyWithYear: 'Before chosen start',
      isBeforeStart: true,
    };
  }
  const deltaDays = dayNumber - cfg.startDayNumber;
  const sessionOffset = Math.floor(deltaDays / cfg.pacePerDay);
  const targetDt = addActiveSessions(cfg.startDate, sessionOffset, cfg.activeWeekdays);
  return {
    isoDate: formatUtcDateToIso(targetDt),
    dateStr: formatUtcDatePretty(targetDt, false),
    prettyWithYear: formatUtcDatePretty(targetDt, true),
    isBeforeStart: false,
  };
}

/**
 * Computes the user's projected completion date and summary stats.
 */
export function getProjectedFinish(
  completedCount: number,
  schedule?: Partial<PlanScheduleConfig>
): {
  finishIso: string;
  finishPretty: string;
  remainingReadings: number;
  sessionsNeeded: number;
  isCustomSchedule: boolean;
} {
  const cfg = normalizeSchedule(schedule);
  const totalSpan = Math.max(0, TOTAL_PLAN_DAYS - cfg.startDayNumber + 1);
  const sessionsTotal = Math.ceil(totalSpan / cfg.pacePerDay);
  const finishDt = addActiveSessions(cfg.startDate, Math.max(0, sessionsTotal - 1), cfg.activeWeekdays);

  const remainingReadings = Math.max(0, TOTAL_PLAN_DAYS - completedCount);
  const sessionsNeeded = Math.ceil(remainingReadings / cfg.pacePerDay);
  const isCustomSchedule =
    cfg.startDate !== DEFAULT_SCHEDULE.startDate ||
    cfg.pacePerDay !== DEFAULT_SCHEDULE.pacePerDay ||
    cfg.activeWeekdays.length !== 7 ||
    cfg.startDayNumber !== 1;

  return {
    finishIso: formatUtcDateToIso(finishDt),
    finishPretty: formatUtcDatePretty(finishDt, true),
    remainingReadings,
    sessionsNeeded,
    isCustomSchedule,
  };
}

/**
 * Computes the required daily pace to finish remaining readings by a chosen target finish date.
 */
export function computePaceForTargetDate(
  startIso: string,
  targetFinishIso: string,
  startDayNumber: number,
  activeWeekdays: number[]
): number {
  const remaining = Math.max(1, TOTAL_PLAN_DAYS - startDayNumber + 1);
  const availableSessions = countActiveSessionsBetween(startIso, targetFinishIso, activeWeekdays);
  const rawPace = remaining / availableSessions;
  // Round to nearest 0.25 step, clamped between 0.5 and 6 readings/day
  return Math.max(0.5, Math.min(6, Math.round(rawPace * 4) / 4));
}

/**
 * Computes a flexible pace summary string for ANY custom book/PDF/file in the Library.
 */
export function getLibraryBookPaceSummary(
  totalUnits: number,
  completedUnits: number,
  unitLabel: string,
  targetFinishDate?: string,
  dailyUnitsGoal?: number,
  targetStartDate?: string
): string | null {
  const remaining = Math.max(0, totalUnits - completedUnits);
  if (remaining === 0) return 'Completed!';

  const today = formatUtcDateToIso(new Date());
  const effectiveStart =
    targetStartDate && targetStartDate > today ? targetStartDate : today;
  const startsLater = Boolean(targetStartDate && targetStartDate > today);

  if (targetFinishDate) {
    const daysLeft = countActiveSessionsBetween(effectiveStart, targetFinishDate, [0, 1, 2, 3, 4, 5, 6]);
    const needed = remaining / daysLeft;
    const neededLabel =
      needed < 1 ? `~1 every ${Math.round(1 / needed)} days` : `~${Math.ceil(needed * 10) / 10} ${unitLabel}/day`;
    const dt = parseIsoToUtcDate(targetFinishDate);
    const prefix = startsLater
      ? `Starts ${formatUtcDatePretty(parseIsoToUtcDate(effectiveStart), false)} · `
      : '';
    return `${prefix}${neededLabel} to finish by ${formatUtcDatePretty(dt, true)}`;
  }

  if (dailyUnitsGoal && dailyUnitsGoal > 0) {
    const daysNeeded = Math.ceil(remaining / dailyUnitsGoal);
    const estDate = addActiveSessions(effectiveStart, daysNeeded - 1, [0, 1, 2, 3, 4, 5, 6]);
    const prefix = startsLater
      ? `Starts ${formatUtcDatePretty(parseIsoToUtcDate(effectiveStart), false)} · `
      : '';
    return `${prefix}At ${dailyUnitsGoal}/day · finishes ~${formatUtcDatePretty(estDate, true)}`;
  }

  if (startsLater && targetStartDate) {
    return `Starts ${formatUtcDatePretty(parseIsoToUtcDate(targetStartDate), true)}`;
  }

  return null;
}
