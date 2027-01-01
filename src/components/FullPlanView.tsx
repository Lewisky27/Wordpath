import { useMemo, useState } from 'react';
import { BookOpen, CalendarClock, Check, FileText, Search } from 'lucide-react';
import {
  MONTH_UNITS,
  PDF_PLAN_URL,
  READING_PLAN_2027,
  TOTAL_PLAN_DAYS,
} from '../data/readingPlan2027';
import { PlanScheduleConfig, ReadingDay, UserProgress } from '../types';
import { getProjectedFinish, getScheduledDateForDay } from '../utils/schedule';
import { playTapSound } from '../utils/sound';
import { ScheduleAdjusterCard } from './ScheduleAdjusterCard';

interface FullPlanViewProps {
  progress: UserProgress;
  onStartDay: (day: ReadingDay) => void;
  onToggleQuickComplete: (day: ReadingDay) => void;
  onUpdateSchedule: (next: PlanScheduleConfig) => void;
}

type StatusFilter = 'all' | 'remaining' | 'completed' | 'wisdom';

export function FullPlanView({
  progress,
  onStartDay,
  onToggleQuickComplete,
  onUpdateSchedule,
}: FullPlanViewProps) {
  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState<number | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [showSchedule, setShowSchedule] = useState(false);

  const completedTotal = Object.keys(progress.completedDays).length;
  const projection = useMemo(
    () => getProjectedFinish(completedTotal, progress.schedule),
    [completedTotal, progress.schedule]
  );

  const filteredDays = useMemo(() => {
    const q = search.trim().toLowerCase();
    return READING_PLAN_2027.filter((d) => {
      if (monthFilter !== 'all' && d.monthIndex !== monthFilter) return false;
      const done = Boolean(progress.completedDays[d.day]);
      if (statusFilter === 'completed' && !done) return false;
      if (statusFilter === 'remaining' && done) return false;
      if (statusFilter === 'wisdom' && !d.wisdom) return false;
      if (!q) return true;
      const schedDate = getScheduledDateForDay(d.day, progress.schedule).dateStr;
      return (
        d.main.toLowerCase().includes(q) ||
        (d.wisdom?.toLowerCase().includes(q) ?? false) ||
        d.dateStr.toLowerCase().includes(q) ||
        schedDate.toLowerCase().includes(q) ||
        `day ${d.day}`.includes(q)
      );
    });
  }, [search, monthFilter, statusFilter, progress.completedDays, progress.schedule]);

  return (
    <div className="w-full max-w-[760px] mx-auto pb-28 lg:pb-16">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-900">
            The Bible in a Year Plan
          </h1>
          <p className="text-sm text-slate-500 mt-0.5 tabular-nums">
            {completedTotal}/{TOTAL_PLAN_DAYS} days done · Est. finish: {projection.finishPretty}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              playTapSound(progress.soundEffects);
              setShowSchedule((v) => !v);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border-2 border-b-4 text-xs font-bold btn-3d cursor-pointer whitespace-nowrap ${
              showSchedule
                ? 'bg-[#EAF8FF] border-[#1CB0F6] text-[#0E72A4]'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <CalendarClock size={15} />
            Adjust schedule
          </button>

          <a
            href={PDF_PLAN_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border-2 border-slate-200 border-b-4 text-xs font-bold text-slate-700 hover:bg-slate-50 btn-3d whitespace-nowrap"
          >
            <FileText size={15} className="text-[#1CB0F6]" />
            Original PDF
          </a>
        </div>
      </div>

      {/* Expandable Flexible Schedule Editor */}
      {showSchedule && (
        <div className="mb-6 animate-pop-in">
          <ScheduleAdjusterCard
            schedule={progress.schedule}
            completedCount={completedTotal}
            soundEffects={progress.soundEffects}
            onChangeSchedule={onUpdateSchedule}
          />
        </div>
      )}

      {/* Plan Summary Grid */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5 mb-6 text-xs">
        <div className="rounded-xl border-2 border-slate-200 p-3">
          <div className="font-bold text-slate-800">Main Track</div>
          <div className="text-slate-500 mt-0.5">66 books · ~76v/day</div>
        </div>
        <div className="rounded-xl border-2 border-slate-200 p-3">
          <div className="font-bold text-[#1CB0F6]">Wisdom Track</div>
          <div className="text-slate-500 mt-0.5">Days 49–360 · 312 days</div>
        </div>
        <div className="rounded-xl border-2 border-slate-200 p-3">
          <div className="font-bold text-[#D97706]">OT Main Finish</div>
          <div className="text-slate-500 mt-0.5">
            Day 256 · {getScheduledDateForDay(256, progress.schedule).dateStr}
          </div>
        </div>
        <div className="rounded-xl border-2 border-slate-200 p-3">
          <div className="font-bold text-[#3F9600]">Your Finish Goal</div>
          <div className="text-slate-500 mt-0.5 truncate">{projection.finishPretty}</div>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="space-y-3 mb-5">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search book, date, or day number (e.g. Psalms, Day 49)..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm"
            />
          </div>

          <select
            value={monthFilter}
            onChange={(e) =>
              setMonthFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
            }
            aria-label="Filter by unit"
            className="px-3.5 py-2.5 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm font-semibold text-slate-700 bg-white cursor-pointer"
          >
            <option value="all">All 12 units</option>
            {MONTH_UNITS.map((m) => (
              <option key={m.index} value={m.index}>
                Unit {m.index + 1} · {m.shortName} (Days {m.startDay}–{m.endDay})
              </option>
            ))}
          </select>
        </div>

        {/* Interactive Status Segmented Tabs */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit max-w-full overflow-x-auto">
          {(
            [
              ['all', 'All'],
              ['remaining', 'Remaining'],
              ['completed', 'Completed'],
              ['wisdom', 'Wisdom Track'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setStatusFilter(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Results List */}
      <div className="text-xs font-semibold text-slate-500 mb-2 tabular-nums">
        Showing {filteredDays.length} day{filteredDays.length === 1 ? '' : 's'}
      </div>

      {filteredDays.length === 0 ? (
        <div className="border-2 border-slate-200 rounded-2xl p-8 text-center text-slate-500">
          <BookOpen size={28} className="mx-auto mb-2 text-slate-300" />
          <p className="font-semibold text-sm">No readings match your current filter.</p>
          <button
            onClick={() => {
              setSearch('');
              setMonthFilter('all');
              setStatusFilter('all');
            }}
            className="mt-3 text-xs font-bold text-[#1CB0F6] hover:text-[#1899D6] cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="border-2 border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden bg-white">
          {filteredDays.map((day) => {
            const isDone = Boolean(progress.completedDays[day.day]);
            const scheduled = getScheduledDateForDay(day.day, progress.schedule);
            return (
              <div
                key={day.day}
                className={`flex items-center gap-3.5 px-4 py-3 transition-colors ${
                  isDone ? 'bg-[#F6FDF0]' : 'hover:bg-slate-50'
                }`}
              >
                <button
                  onClick={() => {
                    playTapSound(progress.soundEffects);
                    onToggleQuickComplete(day);
                  }}
                  aria-label={isDone ? `Mark Day ${day.day} unread` : `Mark Day ${day.day} complete`}
                  className={`w-7 h-7 rounded-lg border-2 flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                    isDone
                      ? 'bg-[#58CC02] border-[#58CC02] text-white'
                      : 'bg-white border-slate-300 hover:border-[#58CC02]'
                  }`}
                >
                  {isDone && <Check size={16} strokeWidth={3} />}
                </button>

                <button
                  onClick={() => onStartDay(day)}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                    <span className="font-bold text-slate-700">Day {day.day}</span>
                    <span aria-hidden="true">·</span>
                    <span>{scheduled.dateStr}</span>
                    <span aria-hidden="true">·</span>
                    <span>{day.verses}v</span>
                  </div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5 truncate">
                    {day.main}
                  </div>
                  {day.wisdom && (
                    <div className="text-xs font-semibold text-[#1CB0F6] truncate">
                      + {day.wisdom}
                    </div>
                  )}
                </button>

                <button
                  onClick={() => onStartDay(day)}
                  className="px-3 py-1.5 rounded-xl border-2 border-slate-200 border-b-[3px] text-xs font-bold text-slate-700 hover:bg-white btn-3d cursor-pointer whitespace-nowrap shrink-0"
                >
                  {isDone ? 'Review' : 'Read'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
