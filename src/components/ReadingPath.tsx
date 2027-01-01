import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Crown,
  FileText,
  Sparkles,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import {
  MONTH_UNITS,
  PDF_PLAN_URL,
  READING_PLAN_2027,
  getDayByNumber,
} from '../data/readingPlan2027';
import { getEstimatedMinutes, getMilestoneLabel } from '../data/readingHelpers';
import { PlanScheduleConfig, ReadingDay, UserProgress } from '../types';
import { getScheduledDateForDay } from '../utils/schedule';
import { playTapSound } from '../utils/sound';
import { ScheduleAdjusterCard } from './ScheduleAdjusterCard';

interface ReadingPathProps {
  progress: UserProgress;
  selectedMonthIndex: number;
  onSelectMonth: (monthIndex: number) => void;
  onStartDay: (day: ReadingDay) => void;
  onToggleQuickComplete: (day: ReadingDay) => void;
  onUpdateSchedule?: (next: PlanScheduleConfig) => void;
  todayPlanDayNumber: number;
}

// Gentle horizontal S-curve offsets for Duolingo winding stepping-stone trail
const S_CURVE_OFFSETS = [0, 44, 72, 44, 0, -44, -72, -44];

export function ReadingPath({
  progress,
  selectedMonthIndex,
  onSelectMonth,
  onStartDay,
  onToggleQuickComplete,
  onUpdateSchedule,
  todayPlanDayNumber,
}: ReadingPathProps) {
  const [activePopoverDay, setActivePopoverDay] = useState<number | null>(null);
  const [showSchedule, setShowSchedule] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const month = MONTH_UNITS[selectedMonthIndex];

  const monthDays = useMemo(
    () => READING_PLAN_2027.filter((d) => d.monthIndex === selectedMonthIndex),
    [selectedMonthIndex]
  );

  // Determine the next unread day in the plan starting from the user's chosen startDayNumber
  const nextUnreadDay = useMemo(() => {
    const startFrom = progress.schedule?.startDayNumber ?? 1;
    for (const d of READING_PLAN_2027) {
      if (d.day >= startFrom && !progress.completedDays[d.day]) return d.day;
    }
    for (const d of READING_PLAN_2027) {
      if (!progress.completedDays[d.day]) return d.day;
    }
    return 360;
  }, [progress.completedDays, progress.schedule?.startDayNumber]);

  const monthCompletedCount = useMemo(
    () => monthDays.filter((d) => Boolean(progress.completedDays[d.day])).length,
    [monthDays, progress.completedDays]
  );

  const monthProgressPct = Math.round((monthCompletedCount / monthDays.length) * 100);

  // Close popover on outside click
  useEffect(() => {
    if (activePopoverDay === null) return;
    const handleClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setActivePopoverDay(null);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [activePopoverDay]);

  const handleNodeClick = (day: ReadingDay) => {
    playTapSound(progress.soundEffects);
    setActivePopoverDay((prev) => (prev === day.day ? null : day.day));
  };

  return (
    <div className="w-full max-w-[600px] mx-auto pb-28 lg:pb-16">
      {/* Month Unit Selector Strip */}
      <div className="mb-4 flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {MONTH_UNITS.map((unit) => {
          const isActive = unit.index === selectedMonthIndex;
          const unitDays = READING_PLAN_2027.filter((d) => d.monthIndex === unit.index);
          const unitDone = unitDays.filter((d) => Boolean(progress.completedDays[d.day])).length;
          const isUnitComplete = unitDone === unitDays.length;

          return (
            <button
              key={unit.index}
              onClick={() => {
                playTapSound(progress.soundEffects);
                setActivePopoverDay(null);
                onSelectMonth(unit.index);
              }}
              className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap border-2 ${
                isActive
                  ? 'text-white border-transparent'
                  : isUnitComplete
                  ? 'bg-[#F0FDE4] text-[#367A00] border-[#B7EC85]'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
              style={
                isActive
                  ? {
                      backgroundColor: unit.color,
                      borderBottom: `3px solid ${unit.darkColor}`,
                    }
                  : undefined
              }
            >
              {unit.shortName}
            </button>
          );
        })}
      </div>

      {/* Signature Duolingo Sticky Unit Banner */}
      <div
        className="sticky top-14 lg:top-4 z-20 rounded-2xl px-5 py-4 text-white mb-10 transition-colors"
        style={{
          backgroundColor: month.color,
          borderBottom: `4px solid ${month.darkColor}`,
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold text-white/90">
              <span>Unit {month.index + 1}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                Days {month.startDay}–{month.endDay}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {monthCompletedCount}/{monthDays.length} done
              </span>
            </div>
            <h1 className="font-display font-bold text-xl sm:text-2xl leading-tight mt-0.5 truncate">
              Unit {month.index + 1} · {month.shortName}
            </h1>
            <p className="text-xs sm:text-sm font-medium text-white/95 mt-0.5 truncate">
              {(() => {
                const startSched = getScheduledDateForDay(month.startDay, progress.schedule);
                const endSched = getScheduledDateForDay(month.endDay, progress.schedule);
                if (endSched.isBeforeStart) return 'Before chosen start date';
                const startLabel = startSched.isBeforeStart ? 'Start' : startSched.dateStr;
                return `${startLabel} – ${endSched.dateStr}`;
              })()}
            </p>
          </div>

          <div className="shrink-0 flex items-center gap-1.5">
            {onUpdateSchedule && (
              <button
                onClick={() => {
                  playTapSound(progress.soundEffects);
                  setShowSchedule((prev) => !prev);
                }}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  showSchedule
                    ? 'bg-white text-slate-900 border-white'
                    : 'bg-black/15 hover:bg-black/25 border-white/30 text-white'
                }`}
                title="Adjust start date, reading days, or pace"
              >
                <CalendarClock size={15} />
                <span className="hidden sm:inline">Schedule</span>
              </button>
            )}
            <a
              href={PDF_PLAN_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black/15 hover:bg-black/25 border border-white/30 text-xs font-bold text-white transition-colors whitespace-nowrap"
              title="View original PDF reading plan"
            >
              <FileText size={15} />
              <span className="hidden sm:inline">Guidebook</span>
            </a>
          </div>
        </div>

        {/* Unit completion hairline bar */}
        <div className="mt-3 h-2 w-full rounded-full bg-black/15 overflow-hidden">
          <div
            className="h-full rounded-full bg-white transition-transform duration-300 origin-left"
            style={{ transform: `scaleX(${monthProgressPct / 100})` }}
          />
        </div>
      </div>

      {/* Inline Flexible Schedule Adjuster right from the Home Path */}
      {showSchedule && onUpdateSchedule && (
        <div className="mb-8 animate-pop-in">
          <ScheduleAdjusterCard
            schedule={progress.schedule}
            completedCount={Object.keys(progress.completedDays).length}
            soundEffects={progress.soundEffects}
            onChangeSchedule={onUpdateSchedule}
          />
        </div>
      )}

      {/* Quick jump to today/next unread if viewing a different month */}
      {getDayByNumber(nextUnreadDay).monthIndex !== selectedMonthIndex && (
        <div className="mb-8 flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-slate-50 border-2 border-slate-200">
          <div className="text-sm text-slate-700">
            <span className="font-bold">Next up:</span> Day {nextUnreadDay} ·{' '}
            {getDayByNumber(nextUnreadDay).main}
          </div>
          <button
            onClick={() => onSelectMonth(getDayByNumber(nextUnreadDay).monthIndex)}
            className="px-3.5 py-1.5 rounded-xl bg-[#58CC02] border-b-[3px] border-[#46A302] text-white text-xs font-bold btn-3d cursor-pointer whitespace-nowrap"
          >
            Jump there
          </button>
        </div>
      )}

      {/* Duolingo Winding Stepping-Stone Path */}
      <div className="relative flex flex-col items-center gap-5 pt-2">
        {monthDays.map((day, idx) => {
          const isCompleted = Boolean(progress.completedDays[day.day]);
          const isNextUp = day.day === nextUnreadDay;
          const isTodayCalendar = day.day === todayPlanDayNumber;
          const isMilestone = Boolean(day.milestone);
          const offsetX = S_CURVE_OFFSETS[idx % S_CURVE_OFFSETS.length];
          const milestoneLabel = getMilestoneLabel(day.milestone);
          const isOpen = activePopoverDay === day.day;

          // Node color logic
          let bg = '#E5E7EB';
          let borderBottom = '#C4C9D4';
          let iconColor = '#9CA3AF';

          if (isCompleted) {
            bg = isMilestone ? '#FFC800' : month.color;
            borderBottom = isMilestone ? '#D9A700' : month.darkColor;
            iconColor = '#FFFFFF';
          } else if (isNextUp) {
            bg = month.color;
            borderBottom = month.darkColor;
            iconColor = '#FFFFFF';
          } else if (isMilestone) {
            bg = '#FFF3BF';
            borderBottom = '#E5C235';
            iconColor = '#9A7400';
          }

          return (
            <div
              key={day.day}
              className="relative flex flex-col items-center w-full"
            >
              {/* Milestone Divider Banner inside the path */}
              {milestoneLabel && (
                <div className="w-full flex items-center gap-3 my-4 px-2">
                  <div className="h-[2px] flex-1 bg-slate-200 rounded-full" />
                  <span className="text-xs font-bold text-slate-600 flex items-center gap-1.5 whitespace-nowrap">
                    {day.milestone === 'complete-finish' ? (
                      <Crown size={15} className="text-[#FFC800] fill-[#FFC800]" />
                    ) : day.milestone === 'ot-finish' ? (
                      <Trophy size={15} className="text-[#FF9600]" />
                    ) : (
                      <Sparkles size={15} className="text-[#1CB0F6]" />
                    )}
                    {milestoneLabel}
                  </span>
                  <div className="h-[2px] flex-1 bg-slate-200 rounded-full" />
                </div>
              )}

              {/* Node Anchor */}
              <div
                className="relative flex flex-col items-center"
                style={{ transform: `translateX(${offsetX}px)` }}
              >
                {/* Floating Duolingo "START" tooltip above the current active node */}
                {isNextUp && !isOpen && (
                  <div className="absolute -top-11 z-10 animate-float-gentle pointer-events-none">
                    <div
                      className="px-3.5 py-1.5 rounded-xl bg-white border-2 border-slate-200 shadow-sm font-display font-bold text-xs tracking-wide whitespace-nowrap"
                      style={{ color: month.textColor }}
                    >
                      {isTodayCalendar ? 'TODAY' : 'START'}
                    </div>
                    <div className="w-2.5 h-2.5 bg-white border-r-2 border-b-2 border-slate-200 rotate-45 mx-auto -mt-1.5" />
                  </div>
                )}

                {/* Active glowing ring around next-up node */}
                <div
                  className={`rounded-full p-1.5 transition-all ${
                    isNextUp ? 'ring-4 ring-offset-0' : ''
                  }`}
                  style={isNextUp ? { ['--tw-ring-color' as string]: `${month.color}40` } : undefined}
                >
                  <button
                    onClick={() => handleNodeClick(day)}
                    aria-label={`Day ${day.day}: ${day.main}${day.wisdom ? ' plus ' + day.wisdom : ''}${
                      isCompleted ? ' (completed)' : ''
                    }`}
                    className="relative w-[72px] h-[68px] rounded-full flex flex-col items-center justify-center btn-3d cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1CB0F6]"
                    style={{
                      backgroundColor: bg,
                      borderBottom: `6px solid ${borderBottom}`,
                      color: iconColor,
                    }}
                  >
                    {isCompleted ? (
                      <Check size={28} strokeWidth={3.2} />
                    ) : day.milestone === 'complete-finish' ? (
                      <Crown size={28} strokeWidth={2.5} />
                    ) : day.milestone === 'ot-finish' ? (
                      <Trophy size={26} strokeWidth={2.4} />
                    ) : isNextUp ? (
                      <Star size={28} className="fill-white" />
                    ) : (
                      <BookOpen size={24} strokeWidth={2.4} />
                    )}
                  </button>
                </div>

                {/* Compact unboxed day label beside/below node */}
                <div className="mt-1.5 text-center pointer-events-none select-none">
                  <div className="text-xs font-bold text-slate-700 tabular-nums whitespace-nowrap">
                    Day {day.day}
                    {day.wisdom && (
                      <span className="text-[#1CB0F6] font-bold"> +W</span>
                    )}
                  </div>
                  <div className="text-[11px] font-medium text-slate-500 max-w-[160px] truncate">
                    {day.main}
                  </div>
                </div>

                {/* Interactive Lesson Popover (Duolingo node card) */}
                {isOpen && (
                  <div
                    ref={popoverRef}
                    className="absolute top-[94px] z-30 w-[284px] sm:w-[304px] rounded-2xl p-4 shadow-xl animate-pop-in text-left"
                    style={{
                      backgroundColor: isCompleted ? month.color : isNextUp ? month.color : '#FFFFFF',
                      border: isCompleted || isNextUp ? `2px solid ${month.darkColor}` : '2px solid #E5E7EB',
                      color: isCompleted || isNextUp ? '#FFFFFF' : '#3C3C3C',
                      left: offsetX > 30 ? 'auto' : '50%',
                      right: offsetX > 30 ? '-24px' : 'auto',
                      transform: offsetX > 30 ? 'none' : offsetX < -30 ? 'translateX(-30%)' : 'translateX(-50%)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <span
                        className={`text-xs font-bold tabular-nums ${
                          isCompleted || isNextUp ? 'text-white/90' : 'text-slate-500'
                        }`}
                      >
                        Day {day.day} · {getScheduledDateForDay(day.day, progress.schedule).dateStr} · {day.verses}v
                      </span>
                      <button
                        onClick={() => setActivePopoverDay(null)}
                        className={`p-0.5 rounded-lg cursor-pointer ${
                          isCompleted || isNextUp
                            ? 'text-white/80 hover:text-white'
                            : 'text-slate-400 hover:text-slate-700'
                        }`}
                        aria-label="Close day preview"
                      >
                        <X size={16} />
                      </button>
                    </div>

                    <h3 className="font-display font-bold text-lg leading-snug">
                      {day.main}
                    </h3>

                    {day.wisdom && (
                      <p
                        className={`text-sm font-semibold mt-0.5 ${
                          isCompleted || isNextUp ? 'text-white/95' : 'text-[#1CB0F6]'
                        }`}
                      >
                        + {day.wisdom}
                      </p>
                    )}

                    <p
                      className={`text-xs mt-1.5 ${
                        isCompleted || isNextUp ? 'text-white/85' : 'text-slate-500'
                      }`}
                    >
                      ~{getEstimatedMinutes(day.verses)} min read ·{' '}
                      {isCompleted ? 'Completed' : 'Earn +25 XP'}
                      {day.wisdom && !isCompleted ? ' (+10 Wisdom bonus)' : ''}
                    </p>

                    <div className="mt-3.5 flex items-center gap-2">
                      <button
                        onClick={() => {
                          setActivePopoverDay(null);
                          onStartDay(day);
                        }}
                        className={`flex-1 py-2.5 px-4 rounded-xl font-display font-bold text-sm btn-3d cursor-pointer whitespace-nowrap ${
                          isCompleted || isNextUp
                            ? 'bg-white border-b-4 border-black/15'
                            : 'bg-[#58CC02] text-white border-b-4 border-[#46A302]'
                        }`}
                        style={
                          isCompleted || isNextUp ? { color: month.textColor } : undefined
                        }
                      >
                        {isCompleted ? 'Review' : 'Start reading'}
                      </button>

                      <button
                        onClick={() => {
                          playTapSound(progress.soundEffects);
                          onToggleQuickComplete(day);
                        }}
                        className={`py-2.5 px-3 rounded-xl font-bold text-xs btn-3d cursor-pointer border-b-4 whitespace-nowrap ${
                          isCompleted || isNextUp
                            ? 'bg-black/15 border-black/25 text-white hover:bg-black/25'
                            : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                        }`}
                        title={isCompleted ? 'Mark as unread' : 'Quick check off'}
                      >
                        {isCompleted ? 'Undo' : 'Done'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Previous / Next Unit Navigation Footer */}
      <div className="mt-12 flex items-center justify-between gap-4 px-2">
        <button
          disabled={selectedMonthIndex === 0}
          onClick={() => {
            setActivePopoverDay(null);
            onSelectMonth(selectedMonthIndex - 1);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl border-2 border-slate-200 border-b-4 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed btn-3d cursor-pointer"
        >
          <ChevronLeft size={16} />
          {selectedMonthIndex > 0 ? MONTH_UNITS[selectedMonthIndex - 1].shortName : 'Start'}
        </button>

        <span className="text-xs font-bold text-slate-500 tabular-nums">
          Unit {selectedMonthIndex + 1} of 12
        </span>

        <button
          disabled={selectedMonthIndex === 11}
          onClick={() => {
            setActivePopoverDay(null);
            onSelectMonth(selectedMonthIndex + 1);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl border-2 border-slate-200 border-b-4 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed btn-3d cursor-pointer"
        >
          {selectedMonthIndex < 11 ? MONTH_UNITS[selectedMonthIndex + 1].shortName : 'Finish'}
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}
