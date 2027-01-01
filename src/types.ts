export type NavTab = 'path' | 'bible' | 'library' | 'quests' | 'plan' | 'connectors' | 'reminders' | 'profile';

export type LibraryItemKind = 'pdf' | 'file' | 'book';

export interface LibraryItem {
  id: string;
  title: string;
  author: string;
  topic: string;
  kind: LibraryItemKind;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
  externalUrl?: string;
  totalUnits: number; // Chapters or pages
  unitLabel: 'pages' | 'chapters' | 'sections';
  completedUnits: number;
  targetStartDate?: string; // YYYY-MM-DD
  targetFinishDate?: string; // YYYY-MM-DD
  dailyUnitsGoal?: number; // e.g. 1 chapter or 10 pages per study day
  notes?: string;
  color: string;
  addedAt: string;
  lastReadAt?: string;
  hasBlob?: boolean;
}

export interface PlanScheduleConfig {
  startDate: string; // YYYY-MM-DD (default "2027-01-01", adjustable to today or any date)
  activeWeekdays: number[]; // 0 = Sun, 6 = Sat
  pacePerDay: number; // Readings per active day (0.5, 1, 1.5, 2, 3, etc.)
  startDayNumber: number; // 1..360 starting offset
  targetFinishDate?: string; // Optional user-picked finish goal
}

export interface ReadingDay {
  day: number;
  monthIndex: number; // 0 = Jan, 11 = Dec
  dateStr: string; // e.g. "Fri, Jan 01"
  isoDate: string; // e.g. "2027-01-01"
  main: string; // e.g. "Genesis 1–3"
  wisdom?: string; // e.g. "Psalms 1"
  verses: number; // Exact verse count from PDF
  milestone?: 'wisdom-start' | 'ot-finish' | 'proverbs-start' | 'ecclesiastes-start' | 'complete-finish';
}

export interface MonthUnit {
  index: number;
  name: string;
  shortName: string;
  startDay: number;
  endDay: number;
  color: string;
  darkColor: string;
  lightBg: string;
  textColor: string;
  theme: string;
}

export interface DayCompletion {
  day: number;
  completedAt: string; // ISO timestamp
  completedDate: string; // Local YYYY-MM-DD when user actually read it
  checkedPassages: string[];
  reflection?: string;
  xpEarned: number;
}

export interface ReminderSettings {
  enabled: boolean;
  time: string; // "HH:MM" 24-hour
  daysOfWeek: number[]; // 0 = Sun, 6 = Sat
  message: string;
  soundEnabled: boolean;
  persistent?: boolean; // Keep notification pinned in the notification bar until read/snoozed
  snoozedUntil?: number; // Epoch ms when snooze ends
  lastNotifiedDate?: string; // YYYY-MM-DD
  lastBannerDismissedDate?: string; // YYYY-MM-DD
}

export interface CustomConnectorRecord {
  id: string;
  name: string;
  shortName: string;
  description: string;
  urlTemplate: string;
  accent: string;
}

export interface UserProgress {
  completedDays: Record<number, DayCompletion>;
  chapterChecks: Record<number, string[]>; // In-progress chapter checkboxes
  xp: number;
  dailyGoal: 1 | 2 | 3; // Days to read per day
  streakFreezes: number;
  usedFreezeDates: string[]; // YYYY-MM-DD dates saved by a streak freeze
  lastFreezeMilestone: number; // Highest streak multiple of 7 rewarded
  soundEffects: boolean;
  readerTranslation: 'NKJV' | 'ESV' | 'NIV' | 'NLT' | 'KJV' | 'WEB';
  reminders: ReminderSettings;
  extraReadingDates?: string[]; // Local YYYY-MM-DD dates when user logged custom library reading
  enabledConnectors?: string[]; // IDs of active Bible app connectors
  customConnectors?: CustomConnectorRecord[];
  schedule?: PlanScheduleConfig;
}

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  todayCompleted: boolean;
  todayReadCount: number;
  totalCompleted: number;
  totalVersesRead: number;
  planProgressPct: number;
  recentWeek: Array<{
    date: string;
    label: string;
    done: boolean;
    frozen: boolean;
    isToday: boolean;
  }>;
  atRisk: boolean;
}
