import { CalendarClock, RotateCcw } from 'lucide-react';
import { TOTAL_PLAN_DAYS, getLocalIsoDate } from '../data/readingPlan2027';
import { PlanScheduleConfig } from '../types';
import {
  DEFAULT_SCHEDULE,
  computePaceForTargetDate,
  getProjectedFinish,
  normalizeSchedule,
} from '../utils/schedule';
import { playCorrectSound, playTapSound } from '../utils/sound';

interface ScheduleAdjusterCardProps {
  schedule?: PlanScheduleConfig;
  completedCount: number;
  soundEffects: boolean;
  onChangeSchedule: (next: PlanScheduleConfig) => void;
  compact?: boolean;
}

const PACE_OPTIONS = [
  { value: 0.5, label: '0.5×', hint: 'Gentle' },
  { value: 1, label: '1×', hint: '1/day' },
  { value: 1.5, label: '1.5×', hint: 'Catch-up' },
  { value: 2, label: '2×', hint: 'Fast' },
  { value: 3, label: '3×', hint: 'Sprint' },
];

const WEEKDAY_BTNS = [
  { idx: 0, short: 'S', label: 'Sunday' },
  { idx: 1, short: 'M', label: 'Monday' },
  { idx: 2, short: 'T', label: 'Tuesday' },
  { idx: 3, short: 'W', label: 'Wednesday' },
  { idx: 4, short: 'T', label: 'Thursday' },
  { idx: 5, short: 'F', label: 'Friday' },
  { idx: 6, short: 'S', label: 'Saturday' },
];

export function ScheduleAdjusterCard({
  schedule,
  completedCount,
  soundEffects,
  onChangeSchedule,
}: ScheduleAdjusterCardProps) {
  const cfg = normalizeSchedule(schedule);
  const projection = getProjectedFinish(completedCount, cfg);

  const update = (patch: Partial<PlanScheduleConfig>) => {
    onChangeSchedule({ ...cfg, ...patch });
  };

  const handleStartToday = () => {
    playCorrectSound(soundEffects);
    update({ startDate: getLocalIsoDate(new Date()) });
  };

  const handleToggleWeekday = (idx: number) => {
    playTapSound(soundEffects);
    const exists = cfg.activeWeekdays.includes(idx);
    const next = exists
      ? cfg.activeWeekdays.filter((d) => d !== idx)
      : [...cfg.activeWeekdays, idx].sort((a, b) => a - b);
    if (next.length === 0) return;
    update({ activeWeekdays: next });
  };

  const handleTargetFinishChange = (targetIso: string) => {
    if (!targetIso) {
      update({ targetFinishDate: undefined });
      return;
    }
    const pace = computePaceForTargetDate(
      cfg.startDate,
      targetIso,
      cfg.startDayNumber,
      cfg.activeWeekdays
    );
    playTapSound(soundEffects);
    update({ targetFinishDate: targetIso, pacePerDay: pace });
  };

  return (
    <section className="border-2 border-slate-200 rounded-2xl p-5 bg-white space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-lg text-slate-900 flex items-center gap-2">
            <CalendarClock size={20} className="text-[#1CB0F6]" />
            Flexible Reading Schedule
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
            Joined mid-year or prefer your own pace? Adjust your start date, rest days, or target finish anytime.
          </p>
        </div>

        <button
          onClick={handleStartToday}
          className="px-3.5 py-2 rounded-xl bg-[#EAF8FF] border-2 border-[#BAE6FD] border-b-[3px] text-xs font-bold text-[#0E72A4] hover:bg-[#DCF3FF] btn-3d cursor-pointer whitespace-nowrap"
        >
          Start today
        </button>
      </div>

      {/* Projected Finish Summary */}
      <div className="rounded-xl bg-[#F6FDF0] border-2 border-[#B7EC85] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div>
          <span className="font-bold text-[#367A00]">Projected finish:</span>{' '}
          <span className="font-semibold text-slate-800">{projection.finishPretty}</span>
        </div>
        <span className="font-bold text-[#3F9600] tabular-nums">
          {projection.sessionsNeeded} reading session{projection.sessionsNeeded === 1 ? '' : 's'} left
        </span>
      </div>

      {/* Start Date & Start Day Offset */}
      <div className="grid sm:grid-cols-2 gap-3.5">
        <div>
          <label htmlFor="sched-start-date" className="block text-xs font-bold text-slate-700 mb-1.5">
            Plan start date
          </label>
          <input
            id="sched-start-date"
            type="date"
            value={cfg.startDate}
            onChange={(e) => {
              if (!e.target.value) return;
              update({ startDate: e.target.value, targetFinishDate: undefined });
            }}
            className="w-full px-3.5 py-2 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm font-semibold text-slate-800 tabular-nums"
          />
        </div>

        <div>
          <label htmlFor="sched-start-day" className="block text-xs font-bold text-slate-700 mb-1.5">
            Begin from day (1–{TOTAL_PLAN_DAYS})
          </label>
          <input
            id="sched-start-day"
            type="number"
            min={1}
            max={TOTAL_PLAN_DAYS}
            value={cfg.startDayNumber}
            onChange={(e) => {
              const val = Math.max(1, Math.min(TOTAL_PLAN_DAYS, Number(e.target.value) || 1));
              update({ startDayNumber: val });
            }}
            className="w-full px-3.5 py-2 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm font-semibold text-slate-800 tabular-nums"
          />
        </div>
      </div>

      {/* Pace Buttons */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-slate-700">Reading pace</span>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">
            {cfg.pacePerDay} day{cfg.pacePerDay === 1 ? '' : 's'} per session
          </span>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {PACE_OPTIONS.map((opt) => {
            const active = Math.abs(cfg.pacePerDay - opt.value) < 0.01;
            return (
              <button
                key={opt.value}
                onClick={() => {
                  playTapSound(soundEffects);
                  update({ pacePerDay: opt.value, targetFinishDate: undefined });
                }}
                className={`py-2 px-1 rounded-xl border-2 border-b-[3px] text-center btn-3d cursor-pointer ${
                  active
                    ? 'bg-[#F0FDE4] border-[#58CC02] text-[#2F6A00]'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="font-display font-bold text-sm tabular-nums">{opt.label}</div>
                <div className="text-[10px] font-semibold opacity-75">{opt.hint}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Target Finish Date Calculator */}
      <div>
        <label htmlFor="sched-target-finish" className="block text-xs font-bold text-slate-700 mb-1.5">
          Or pick a target finish date (auto-sets pace)
        </label>
        <input
          id="sched-target-finish"
          type="date"
          value={cfg.targetFinishDate ?? ''}
          onChange={(e) => handleTargetFinishChange(e.target.value)}
          className="w-full px-3.5 py-2 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm font-semibold text-slate-800 tabular-nums"
        />
      </div>

      {/* Active Reading Days */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <span className="text-xs font-bold text-slate-700">Reading days each week</span>
          <div className="flex items-center gap-2 text-[11px] font-bold">
            <button
              onClick={() => update({ activeWeekdays: [1, 2, 3, 4, 5] })}
              className="text-[#1CB0F6] hover:underline cursor-pointer"
            >
              Mon–Fri
            </button>
            <button
              onClick={() => update({ activeWeekdays: [1, 2, 3, 4, 5, 6] })}
              className="text-[#1CB0F6] hover:underline cursor-pointer"
            >
              6 days
            </button>
            <button
              onClick={() => update({ activeWeekdays: [0, 1, 2, 3, 4, 5, 6] })}
              className="text-[#1CB0F6] hover:underline cursor-pointer"
            >
              Every day
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {WEEKDAY_BTNS.map((d) => {
            const active = cfg.activeWeekdays.includes(d.idx);
            return (
              <button
                key={d.idx}
                onClick={() => handleToggleWeekday(d.idx)}
                aria-label={d.label}
                aria-pressed={active}
                className={`h-10 rounded-xl font-display font-bold text-xs border-2 border-b-[3px] btn-3d cursor-pointer ${
                  active
                    ? 'bg-[#58CC02] border-[#46A302] text-white'
                    : 'bg-white border-slate-200 text-slate-400 hover:bg-slate-50'
                }`}
              >
                {d.short}
              </button>
            );
          })}
        </div>
      </div>

      {projection.isCustomSchedule && (
        <div className="pt-2 border-t border-slate-100 flex justify-end">
          <button
            onClick={() => {
              playTapSound(soundEffects);
              onChangeSchedule(DEFAULT_SCHEDULE);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <RotateCcw size={13} />
            Reset to original 2027 dates (Jan 1 – Dec 26)
          </button>
        </div>
      )}
    </section>
  );
}
