import { Bell, BookOpen, Calendar, Flame, Shield, Snowflake, Target, Zap } from 'lucide-react';
import { PDF_PLAN_URL, TOTAL_PLAN_DAYS } from '../data/readingPlan2027';
import { NavTab, StreakStats, UserProgress } from '../types';
import { formatTime12Hour } from '../utils/reminders';
import { getProjectedFinish } from '../utils/schedule';

interface RightRailProps {
  progress: UserProgress;
  stats: StreakStats;
  onNavigate: (tab: NavTab) => void;
  onToggleReminder: () => void;
  onDownloadIcs: () => void;
}

export function RightRail({
  progress,
  stats,
  onNavigate,
  onToggleReminder,
  onDownloadIcs,
}: RightRailProps) {
  const goalPct = Math.min(100, Math.round((stats.todayReadCount / progress.dailyGoal) * 100));
  const projection = getProjectedFinish(stats.totalCompleted, progress.schedule);

  return (
    <aside className="hidden lg:flex lg:flex-col gap-5 w-[316px] shrink-0 sticky top-6 self-start">
      {/* Top Duolingo-style numeric stat bar */}
      <div className="flex items-center justify-between px-2 py-1">
        <button
          onClick={() => onNavigate('quests')}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
          title="Current reading streak"
        >
          <Flame
            size={20}
            className={stats.todayCompleted ? 'text-[#FF9600] fill-[#FF9600]' : 'text-slate-400'}
          />
          <span
            className={`font-display font-bold text-sm tabular-nums ${
              stats.todayCompleted ? 'text-[#FF9600]' : 'text-slate-500'
            }`}
          >
            {stats.currentStreak}
          </span>
        </button>

        <button
          onClick={() => onNavigate('quests')}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
          title="Total XP earned"
        >
          <Zap size={18} className="text-[#FFC800] fill-[#FFC800]" />
          <span className="font-display font-bold text-sm text-[#D9A700] tabular-nums">
            {progress.xp}
          </span>
        </button>

        <button
          onClick={() => onNavigate('profile')}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
          title="Streak Freezes available"
        >
          <Snowflake size={18} className="text-[#1CB0F6]" />
          <span className="font-display font-bold text-sm text-[#1CB0F6] tabular-nums">
            {progress.streakFreezes}
          </span>
        </button>

        <button
          onClick={() => onNavigate('plan')}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
          title="Days completed"
        >
          <BookOpen size={18} className="text-[#58CC02]" />
          <span className="font-display font-bold text-sm text-[#58CC02] tabular-nums">
            {stats.totalCompleted}/{TOTAL_PLAN_DAYS}
          </span>
        </button>
      </div>

      {/* Streak Calendar Card */}
      <section className="border-2 border-slate-200 rounded-2xl p-4 bg-white">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-display font-bold text-base text-slate-800">
            {stats.currentStreak > 0 ? `${stats.currentStreak}-day streak` : 'Start your streak'}
          </h3>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">
            Best {stats.longestStreak}
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1.5 mb-3">
          {stats.recentWeek.map((day) => (
            <div key={day.date} className="flex flex-col items-center gap-1.5">
              <span
                className={`text-xs font-bold ${
                  day.isToday ? 'text-slate-900' : 'text-slate-400'
                }`}
              >
                {day.label}
              </span>
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                  day.done
                    ? 'bg-[#FF9600] text-white border-b-2 border-[#E58000]'
                    : day.frozen
                    ? 'bg-[#1CB0F6] text-white border-b-2 border-[#1899D6]'
                    : day.isToday
                    ? 'bg-orange-50 border-2 border-dashed border-[#FF9600] text-[#FF9600]'
                    : 'bg-slate-100 text-slate-300'
                }`}
                title={day.date}
              >
                {day.frozen ? (
                  <Snowflake size={14} />
                ) : (
                  <Flame size={14} className={day.done ? 'fill-white' : ''} />
                )}
              </div>
            </div>
          ))}
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          {stats.todayCompleted
            ? 'You completed today’s reading. Your flame is glowing!'
            : stats.atRisk
            ? 'Read one day today to protect your active streak.'
            : 'Complete your first daily reading to spark a new streak.'}
        </p>

        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span className="flex items-center gap-1.5">
            <Shield size={14} className="text-[#1CB0F6]" />
            <span>{progress.streakFreezes} Streak Freeze{progress.streakFreezes === 1 ? '' : 's'}</span>
          </span>
          <span>+1 every 7 days</span>
        </div>
      </section>

      {/* Daily Goal Card */}
      <section className="border-2 border-slate-200 rounded-2xl p-4 bg-white">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-display font-bold text-base text-slate-800 flex items-center gap-2">
            <Target size={18} className="text-[#58CC02]" />
            Daily goal
          </h3>
          <button
            onClick={() => onNavigate('quests')}
            className="text-xs font-bold text-[#1CB0F6] hover:text-[#1899D6] cursor-pointer whitespace-nowrap"
          >
            View quests
          </button>
        </div>

        <div className="flex items-center justify-between text-xs font-semibold text-slate-600 mb-2 tabular-nums">
          <span>{stats.todayReadCount} of {progress.dailyGoal} reading{progress.dailyGoal === 1 ? '' : 's'} today</span>
          <span>{goalPct}%</span>
        </div>

        <div className="h-3.5 w-full rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#FFC800] transition-transform duration-300 origin-left"
            style={{ transform: `scaleX(${Math.max(goalPct / 100, stats.todayReadCount > 0 ? 0.08 : 0)})` }}
          />
        </div>

        <div className="mt-3 flex items-center justify-between text-xs text-slate-500 tabular-nums">
          <span>{stats.totalVersesRead.toLocaleString()} verses read</span>
          <span>Est. {projection.finishPretty.replace(/^[A-Za-z]+,\s*/, '')}</span>
        </div>
      </section>

      {/* Daily Reminder Quick Card */}
      <section className="border-2 border-slate-200 rounded-2xl p-4 bg-white">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-display font-bold text-base text-slate-800 flex items-center gap-2">
            <Bell size={18} className="text-[#1CB0F6]" />
            Daily reminder
          </h3>
          <button
            onClick={onToggleReminder}
            aria-label={progress.reminders.enabled ? 'Disable daily reminder' : 'Enable daily reminder'}
            className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
              progress.reminders.enabled ? 'bg-[#58CC02]' : 'bg-slate-200'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                progress.reminders.enabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <p className="text-sm font-semibold text-slate-700 tabular-nums">
          {progress.reminders.enabled
            ? `${formatTime12Hour(progress.reminders.time)} · ${
                progress.reminders.daysOfWeek.length === 7
                  ? 'Every day'
                  : `${progress.reminders.daysOfWeek.length} days/week`
              }`
            : 'Reminders paused'}
        </p>

        <div className="mt-3 flex items-center gap-2">
          <button
            onClick={() => onNavigate('reminders')}
            className="flex-1 py-2 px-3 rounded-xl border-2 border-slate-200 border-b-4 text-xs font-bold text-slate-700 hover:bg-slate-50 btn-3d cursor-pointer whitespace-nowrap"
          >
            Customize
          </button>
          <button
            onClick={onDownloadIcs}
            className="flex-1 py-2 px-3 rounded-xl bg-[#EAF8FF] border-2 border-[#BAE6FD] border-b-4 border-b-[#7DD3FC] text-xs font-bold text-[#0E72A4] hover:brightness-95 btn-3d cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Calendar size={13} />
            Calendar
          </button>
        </div>
      </section>

      {/* Original PDF Link */}
      <a
        href={PDF_PLAN_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-between border-2 border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50 transition-colors"
      >
        <span className="flex items-center gap-2.5">
          <BookOpen size={18} className="text-slate-500" />
          2027 NKJV Plan PDF
        </span>
        <span className="text-xs font-semibold text-[#1CB0F6]">Open</span>
      </a>
    </aside>
  );
}
