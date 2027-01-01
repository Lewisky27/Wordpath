import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BookMarked,
  BookOpen,
  CalendarDays,
  Compass,
  Flame,
  Library,
  Plug,
  Snowflake,
  Trophy,
  User,
  X,
  Zap,
} from 'lucide-react';
import { BibleReaderView } from './components/BibleReaderView';
import { BrandMark } from './components/BrandMark';
import { ConnectorsView } from './components/ConnectorsView';
import { FullPlanView } from './components/FullPlanView';
import { LessonModal } from './components/LessonModal';
import { LibraryView } from './components/LibraryView';
import { ProfileView } from './components/ProfileView';
import { QuestsView } from './components/QuestsView';
import { ReadingPath } from './components/ReadingPath';
import { RemindersView } from './components/RemindersView';
import { RightRail } from './components/RightRail';
import {
  READING_PLAN_2027,
  getDayByNumber,
  getLocalIsoDate,
  getTodayPlanDayNumber,
} from './data/readingPlan2027';
import { NavTab, ReadingDay, ReminderSettings, UserProgress } from './types';
import {
  downloadReminderIcs,
  isPastReminderTime,
  registerNotificationServiceWorker,
  showBrowserNotification,
} from './utils/reminders';
import { playTapSound } from './utils/sound';
import {
  DEFAULT_PROGRESS,
  applyStreakFreezeIfNeeded,
  computeStreakStats,
  loadProgress,
  saveProgress,
} from './utils/storage';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Compass }> = [
  { id: 'path', label: 'Path', icon: Compass },
  { id: 'bible', label: 'Bible', icon: BookOpen },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'quests', label: 'Quests', icon: Trophy },
  { id: 'plan', label: 'Plan', icon: CalendarDays },
  { id: 'connectors', label: 'Connectors', icon: Plug },
  { id: 'reminders', label: 'Reminders', icon: Bell },
  { id: 'profile', label: 'Profile', icon: User },
];

export default function App() {
  const [progress, setProgress] = useState<UserProgress>(() => {
    const loaded = loadProgress();
    return applyStreakFreezeIfNeeded(loaded);
  });
  const [activeTab, setActiveTab] = useState<NavTab>('path');

  const todayPlanDayNumber = useMemo(() => getTodayPlanDayNumber(), []);
  const [selectedMonthIndex, setSelectedMonthIndex] = useState<number>(() => {
    const initial = loadProgress();
    const startFrom = initial.schedule?.startDayNumber ?? 1;
    const firstUnread =
      READING_PLAN_2027.find((d) => d.day >= startFrom && !initial.completedDays[d.day]) ??
      READING_PLAN_2027.find((d) => !initial.completedDays[d.day]);
    return firstUnread ? firstUnread.monthIndex : getDayByNumber(todayPlanDayNumber).monthIndex;
  });

  const [activeLessonDay, setActiveLessonDay] = useState<ReadingDay | null>(null);
  const [lessonEarnedFreeze, setLessonEarnedFreeze] = useState(false);
  const [lessonAlreadyDone, setLessonAlreadyDone] = useState(false);
  const [showReminderBanner, setShowReminderBanner] = useState(false);
  const [bibleJumpRef, setBibleJumpRef] = useState<string | null>(null);

  // Persist progress whenever it changes
  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  const stats = useMemo(() => computeStreakStats(progress), [progress]);

  const nextReadingDay = useMemo(() => {
    const startFrom = progress.schedule?.startDayNumber ?? 1;
    const unread =
      READING_PLAN_2027.find((d) => d.day >= startFrom && !progress.completedDays[d.day]) ??
      READING_PLAN_2027.find((d) => !progress.completedDays[d.day]);
    return unread ?? getDayByNumber(todayPlanDayNumber);
  }, [progress.completedDays, progress.schedule?.startDayNumber, todayPlanDayNumber]);

  // Register Service Worker for real system notification bar alerts & handle action clicks
  useEffect(() => {
    registerNotificationServiceWorker();

    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || data.type !== 'NOTIFICATION_ACTION') return;
      if (data.action === 'read') {
        const targetDay = data.dayNumber ? getDayByNumber(Number(data.dayNumber)) : nextReadingDay;
        setActiveTab('path');
        setSelectedMonthIndex(targetDay.monthIndex);
        setLessonAlreadyDone(Boolean(progress.completedDays[targetDay.day]));
        setLessonEarnedFreeze(false);
        setActiveLessonDay(targetDay);
      } else if (data.action === 'snooze') {
        const snoozedUntil = Date.now() + 15 * 60 * 1000;
        setProgress((prev) => ({
          ...prev,
          reminders: { ...prev.reminders, snoozedUntil },
        }));
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', handleSwMessage);
  }, [nextReadingDay, progress.completedDays]);

  // Check daily reminder schedule & snooze expiry while app is open
  useEffect(() => {
    const checkReminder = async () => {
      const { reminders } = progress;
      if (!reminders.enabled) {
        setShowReminderBanner(false);
        return;
      }
      const now = new Date();
      const todayIso = getLocalIsoDate(now);
      const nowMs = now.getTime();

      // Check if a 15-minute snooze timer just finished
      if (reminders.snoozedUntil && nowMs >= reminders.snoozedUntil && !stats.todayCompleted) {
        setShowReminderBanner(true);
        setProgress((prev) => ({
          ...prev,
          reminders: { ...prev.reminders, snoozedUntil: undefined },
        }));
        await showBrowserNotification({
          title: `Reminder — Day ${nextReadingDay.day}`,
          body: `${reminders.message} Next up: ${nextReadingDay.main}.`,
          dayNumber: nextReadingDay.day,
          requireInteraction: reminders.persistent ?? true,
          silent: !reminders.soundEnabled,
        });
        return;
      }

      const isScheduledDay = reminders.daysOfWeek.includes(now.getDay());
      const pastTime = isPastReminderTime(reminders.time, now);

      if (
        isScheduledDay &&
        pastTime &&
        !stats.todayCompleted &&
        reminders.lastBannerDismissedDate !== todayIso
      ) {
        setShowReminderBanner(true);
        if (reminders.lastNotifiedDate !== todayIso) {
          const sent = await showBrowserNotification({
            title: `Daily Bible Reading — Day ${nextReadingDay.day}`,
            body: `${reminders.message} Up next: ${nextReadingDay.main}.`,
            dayNumber: nextReadingDay.day,
            requireInteraction: reminders.persistent ?? true,
            silent: !reminders.soundEnabled,
          });
          if (sent) {
            setProgress((prev) => ({
              ...prev,
              reminders: { ...prev.reminders, lastNotifiedDate: todayIso },
            }));
          }
        }
      } else {
        setShowReminderBanner(false);
      }
    };

    checkReminder();
    const timer = window.setInterval(checkReminder, 30000);
    return () => window.clearInterval(timer);
  }, [progress, stats.todayCompleted, nextReadingDay]);

  const handleStartDay = (day: ReadingDay) => {
    setLessonAlreadyDone(Boolean(progress.completedDays[day.day]));
    setLessonEarnedFreeze(false);
    setActiveLessonDay(day);
  };

  const handleToggleChapter = (dayNumber: number, passageId: string) => {
    setProgress((prev) => {
      const existing = prev.chapterChecks[dayNumber] ?? [];
      const next = existing.includes(passageId)
        ? existing.filter((id) => id !== passageId)
        : [...existing, passageId];
      return {
        ...prev,
        chapterChecks: { ...prev.chapterChecks, [dayNumber]: next },
      };
    });
  };

  const handleCompleteDay = (
    day: ReadingDay,
    checkedPassages: string[],
    reflection: string
  ) => {
    const todayIso = getLocalIsoDate();
    setProgress((prev) => {
      const wasDone = Boolean(prev.completedDays[day.day]);
      const xpEarned = wasDone ? 5 : day.wisdom ? 35 : 25;

      const updated: UserProgress = {
        ...prev,
        xp: prev.xp + xpEarned,
        completedDays: {
          ...prev.completedDays,
          [day.day]: {
            day: day.day,
            completedAt: new Date().toISOString(),
            completedDate: prev.completedDays[day.day]?.completedDate ?? todayIso,
            checkedPassages,
            reflection: reflection || undefined,
            xpEarned: prev.completedDays[day.day]?.xpEarned ?? xpEarned,
          },
        },
        chapterChecks: {
          ...prev.chapterChecks,
          [day.day]: checkedPassages,
        },
      };

      // Award +1 Streak Freeze on every new 7-day streak milestone
      if (!wasDone) {
        const nextStats = computeStreakStats(updated);
        const milestone = Math.floor(nextStats.currentStreak / 7) * 7;
        if (milestone >= 7 && milestone > updated.lastFreezeMilestone) {
          updated.streakFreezes = Math.min(5, updated.streakFreezes + 1);
          updated.lastFreezeMilestone = milestone;
          setLessonEarnedFreeze(true);
        }
      }

      return updated;
    });
  };

  const handleToggleQuickComplete = (day: ReadingDay) => {
    const todayIso = getLocalIsoDate();
    setProgress((prev) => {
      const exists = Boolean(prev.completedDays[day.day]);
      if (exists) {
        const nextCompleted = { ...prev.completedDays };
        const removed = nextCompleted[day.day];
        delete nextCompleted[day.day];
        return {
          ...prev,
          xp: Math.max(0, prev.xp - (removed?.xpEarned ?? 25)),
          completedDays: nextCompleted,
        };
      }
      const xpEarned = day.wisdom ? 35 : 25;
      const updated: UserProgress = {
        ...prev,
        xp: prev.xp + xpEarned,
        completedDays: {
          ...prev.completedDays,
          [day.day]: {
            day: day.day,
            completedAt: new Date().toISOString(),
            completedDate: todayIso,
            checkedPassages: [],
            xpEarned,
          },
        },
      };
      const nextStats = computeStreakStats(updated);
      const milestone = Math.floor(nextStats.currentStreak / 7) * 7;
      if (milestone >= 7 && milestone > updated.lastFreezeMilestone) {
        updated.streakFreezes = Math.min(5, updated.streakFreezes + 1);
        updated.lastFreezeMilestone = milestone;
      }
      return updated;
    });
  };

  const handleLogLibraryReading = (xpAmount: number) => {
    const todayIso = getLocalIsoDate();
    setProgress((prev) => {
      const prevDates = prev.extraReadingDates ?? [];
      const nextDates = prevDates.includes(todayIso) ? prevDates : [...prevDates, todayIso];
      return {
        ...prev,
        xp: prev.xp + xpAmount,
        extraReadingDates: nextDates,
      };
    });
  };

  const handleUpdateReminders = (next: ReminderSettings) => {
    setProgress((prev) => ({ ...prev, reminders: next }));
  };

  const handleUpdateSchedule = (nextSchedule: NonNullable<UserProgress['schedule']>) => {
    const prevStart = progress.schedule?.startDayNumber ?? 1;
    if (nextSchedule.startDayNumber !== prevStart) {
      setSelectedMonthIndex(getDayByNumber(nextSchedule.startDayNumber).monthIndex);
    }
    const roundedGoal = Math.min(3, Math.max(1, Math.round(nextSchedule.pacePerDay))) as 1 | 2 | 3;
    setProgress((prev) => ({
      ...prev,
      dailyGoal: roundedGoal,
      schedule: nextSchedule,
    }));
  };

  const handleToggleReminder = () => {
    playTapSound(progress.soundEffects);
    setProgress((prev) => ({
      ...prev,
      reminders: { ...prev.reminders, enabled: !prev.reminders.enabled },
    }));
  };

  const handleDismissBanner = () => {
    const todayIso = getLocalIsoDate();
    setShowReminderBanner(false);
    setProgress((prev) => ({
      ...prev,
      reminders: { ...prev.reminders, lastBannerDismissedDate: todayIso },
    }));
  };

  const handleDownloadIcs = () => {
    const refLabel = nextReadingDay.wisdom
      ? `${nextReadingDay.main}; ${nextReadingDay.wisdom}`
      : nextReadingDay.main;
    downloadReminderIcs(progress.reminders, refLabel, progress.schedule);
  };

  const handleResetAll = () => {
    setProgress(DEFAULT_PROGRESS);
    setSelectedMonthIndex(0);
    setActiveTab('path');
  };

  const mobileNavItems = NAV_ITEMS.filter((it) =>
    ['path', 'bible', 'library', 'quests', 'reminders'].includes(it.id)
  );

  return (
    <div className="min-h-screen bg-white text-[#3C3C3C]">
      {/* Mobile Compact Top Stat Strip (height ~48px, well inside 15% mobile sticky cap with bottom nav) */}
      <header className="lg:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b-2 border-slate-100 h-12 px-4 flex items-center justify-between">
        <button
          onClick={() => setActiveTab('path')}
          className="flex items-center gap-2 shrink-0 cursor-pointer"
        >
          <BrandMark size={26} />
          <span className="font-display font-bold text-lg text-[#58CC02] tracking-tight">
            WordPath
          </span>
        </button>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setActiveTab('quests')}
            className="flex items-center gap-1 text-xs font-bold tabular-nums cursor-pointer"
            aria-label="Current streak"
          >
            <Flame
              size={17}
              className={stats.todayCompleted ? 'text-[#FF9600] fill-[#FF9600]' : 'text-slate-400'}
            />
            <span className={stats.todayCompleted ? 'text-[#FF9600]' : 'text-slate-500'}>
              {stats.currentStreak}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('quests')}
            className="flex items-center gap-1 text-xs font-bold text-[#D9A700] tabular-nums cursor-pointer"
            aria-label="Total XP"
          >
            <Zap size={16} className="text-[#FFC800] fill-[#FFC800]" />
            <span>{progress.xp}</span>
          </button>

          <button
            onClick={() => setActiveTab('profile')}
            className="flex items-center gap-1 text-xs font-bold text-[#1CB0F6] tabular-nums cursor-pointer"
            aria-label="Open profile"
          >
            <Snowflake size={16} />
            <span>{progress.streakFreezes}</span>
          </button>
        </div>
      </header>

      {/* Main 3-Column Duolingo Desktop Shell */}
      <div className="max-w-[1320px] mx-auto flex min-h-screen">
        {/* Desktop Left Navigation Rail */}
        <aside className="hidden lg:flex lg:flex-col w-[248px] shrink-0 border-r-2 border-slate-100 px-4 py-6 sticky top-0 h-screen">
          <button
            onClick={() => setActiveTab('path')}
            className="flex items-center gap-2.5 px-3 mb-7 cursor-pointer text-left"
          >
            <BrandMark size={34} />
            <span className="font-display font-bold text-2xl text-[#58CC02] tracking-tight">
              WordPath
            </span>
          </button>

          <nav className="flex flex-col gap-1.5" aria-label="Main navigation">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  onClick={() => {
                    playTapSound(progress.soundEffects);
                    setActiveTab(id);
                  }}
                  className={`flex items-center gap-3.5 px-4 py-3 rounded-xl text-sm font-bold tracking-wide transition-colors cursor-pointer border-2 whitespace-nowrap ${
                    active
                      ? 'bg-[#EAF8FF] border-[#84D8FF] text-[#1899D6]'
                      : 'border-transparent text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon
                    size={22}
                    strokeWidth={active ? 2.5 : 2.1}
                    className={active ? 'text-[#1CB0F6]' : 'text-slate-500'}
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Compact Next-Up Quick Button */}
          <div className="mt-auto pt-4 border-t border-slate-100">
            <button
              onClick={() => handleStartDay(nextReadingDay)}
              className="w-full py-3 px-3 rounded-2xl bg-[#58CC02] border-b-4 border-[#46A302] text-white font-display font-bold text-sm btn-3d cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <BookMarked size={17} />
              Read Day {nextReadingDay.day}
            </button>
            <p className="text-[11px] font-medium text-slate-400 text-center mt-2.5">
              Bible in a Year · 2027 NKJV
            </p>
          </div>
        </aside>

        {/* Center Main Content + Desktop Right Rail */}
        <div className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 pt-4 lg:pt-6 flex justify-center gap-8">
          <main className="flex-1 min-w-0 max-w-[780px]">
            {/* Scheduled In-App Daily Reminder Banner */}
            {showReminderBanner && (
              <div className="mb-5 rounded-2xl bg-[#FFF9E2] border-2 border-[#FFD43B] px-4 py-3 flex items-center justify-between gap-3 animate-pop-in">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#FFC800] flex items-center justify-center text-white shrink-0">
                    <Bell size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-[#7A5900] truncate">
                      {progress.reminders.message}
                    </p>
                    <p className="text-xs text-[#9A7400] truncate">
                      Up next: Day {nextReadingDay.day} · {nextReadingDay.main}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleStartDay(nextReadingDay)}
                    className="px-3 py-1.5 rounded-xl bg-[#58CC02] border-b-[3px] border-[#46A302] text-white text-xs font-bold btn-3d cursor-pointer whitespace-nowrap"
                  >
                    Read now
                  </button>
                  <button
                    onClick={handleDismissBanner}
                    aria-label="Dismiss reminder"
                    className="p-1.5 rounded-lg text-[#9A7400] hover:bg-black/5 cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'path' && (
              <ReadingPath
                progress={progress}
                selectedMonthIndex={selectedMonthIndex}
                onSelectMonth={setSelectedMonthIndex}
                onStartDay={handleStartDay}
                onToggleQuickComplete={handleToggleQuickComplete}
                onUpdateSchedule={handleUpdateSchedule}
                todayPlanDayNumber={todayPlanDayNumber}
              />
            )}

            {activeTab === 'bible' && (
              <BibleReaderView
                translation={progress.readerTranslation}
                soundEffects={progress.soundEffects}
                nextReadingDay={nextReadingDay}
                initialReference={bibleJumpRef}
                onClearInitialReference={() => setBibleJumpRef(null)}
                onLogBibleRead={handleLogLibraryReading}
                enabledConnectorIds={progress.enabledConnectors}
                customConnectors={progress.customConnectors}
                onOpenConnectors={() => setActiveTab('connectors')}
              />
            )}

            {activeTab === 'connectors' && (
              <ConnectorsView
                progress={progress}
                nextReadingDay={nextReadingDay}
                onUpdateProgress={(patch) =>
                  setProgress((prev) => ({ ...prev, ...patch }))
                }
              />
            )}

            {activeTab === 'library' && (
              <LibraryView
                soundEffects={progress.soundEffects}
                onLogReadingSession={handleLogLibraryReading}
              />
            )}

            {activeTab === 'quests' && (
              <QuestsView progress={progress} stats={stats} />
            )}

            {activeTab === 'plan' && (
              <FullPlanView
                progress={progress}
                onStartDay={handleStartDay}
                onToggleQuickComplete={handleToggleQuickComplete}
                onUpdateSchedule={handleUpdateSchedule}
              />
            )}

            {activeTab === 'reminders' && (
              <RemindersView
                reminders={progress.reminders}
                schedule={progress.schedule}
                soundEffects={progress.soundEffects}
                nextReading={nextReadingDay}
                onUpdateReminders={handleUpdateReminders}
              />
            )}

            {activeTab === 'profile' && (
              <ProfileView
                progress={progress}
                stats={stats}
                onUpdateProgress={(patch) =>
                  setProgress((prev) => ({ ...prev, ...patch }))
                }
                onResetAll={handleResetAll}
              />
            )}
          </main>

          <RightRail
            progress={progress}
            stats={stats}
            onNavigate={(tab) => {
              playTapSound(progress.soundEffects);
              setActiveTab(tab);
            }}
            onToggleReminder={handleToggleReminder}
            onDownloadIcs={handleDownloadIcs}
          />
        </div>
      </div>

      {/* Mobile Compact Fixed Bottom Navigation Bar (height 56px) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 backdrop-blur-md border-t-2 border-slate-200 grid grid-cols-5 items-center"
      >
        {mobileNavItems.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => {
                playTapSound(progress.soundEffects);
                setActiveTab(id);
              }}
              className={`flex flex-col items-center justify-center h-full cursor-pointer transition-colors ${
                active ? 'text-[#1CB0F6]' : 'text-slate-400'
              }`}
            >
              <Icon size={21} strokeWidth={active ? 2.5 : 2} />
              <span className="text-[10px] font-bold mt-0.5 leading-none">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Full-Screen Duolingo Interactive Reading Session Modal */}
      {activeLessonDay && (
        <LessonModal
          day={activeLessonDay}
          progress={progress}
          currentStreakAfter={stats.currentStreak}
          earnedFreeze={lessonEarnedFreeze}
          alreadyCompleted={lessonAlreadyDone}
          onClose={() => setActiveLessonDay(null)}
          onToggleChapter={handleToggleChapter}
          onCompleteDay={handleCompleteDay}
        />
      )}
    </div>
  );
}
