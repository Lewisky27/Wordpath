import { useState } from 'react';
import { BookOpen, Download, RotateCcw, Shield, Target, Volume2 } from 'lucide-react';
import { TOTAL_PLAN_DAYS } from '../data/readingPlan2027';
import { StreakStats, UserProgress } from '../types';
import { getProjectedFinish, normalizeSchedule } from '../utils/schedule';
import { playTapSound } from '../utils/sound';
import { ScheduleAdjusterCard } from './ScheduleAdjusterCard';

interface ProfileViewProps {
  progress: UserProgress;
  stats: StreakStats;
  onUpdateProgress: (patch: Partial<UserProgress>) => void;
  onResetAll: () => void;
}

const TRANSLATIONS: Array<UserProgress['readerTranslation']> = ['NKJV', 'ESV', 'NIV', 'NLT', 'KJV', 'WEB'];
const GOALS: Array<1 | 2 | 3> = [1, 2, 3];

export function ProfileView({
  progress,
  stats,
  onUpdateProgress,
  onResetAll,
}: ProfileViewProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(progress, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'wordpath-2027-progress-backup.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const projection = getProjectedFinish(stats.totalCompleted, progress.schedule);
  const cfg = normalizeSchedule(progress.schedule);

  return (
    <div className="w-full max-w-[660px] mx-auto pb-28 lg:pb-16">
      <div className="flex items-center justify-between gap-4 pb-6 border-b-2 border-slate-100 mb-6">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-900">
            Your Reading Profile
          </h1>
          <p className="text-sm text-slate-500 mt-0.5 tabular-nums">
            Target finish: {projection.finishPretty} · Stored locally
          </p>
        </div>
        <div className="w-16 h-16 rounded-full bg-[#58CC02] border-b-4 border-[#46A302] flex items-center justify-center text-white font-display font-bold text-2xl shrink-0">
          {stats.planProgressPct}%
        </div>
      </div>

      {/* Overview Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-7">
        <div className="border-2 border-slate-200 rounded-2xl p-3.5">
          <div className="text-xs font-semibold text-slate-500">Days Done</div>
          <div className="font-display font-bold text-xl text-slate-900 mt-0.5 tabular-nums">
            {stats.totalCompleted}/{TOTAL_PLAN_DAYS}
          </div>
        </div>
        <div className="border-2 border-slate-200 rounded-2xl p-3.5">
          <div className="text-xs font-semibold text-slate-500">Best Streak</div>
          <div className="font-display font-bold text-xl text-[#FF9600] mt-0.5 tabular-nums">
            {stats.longestStreak} days
          </div>
        </div>
        <div className="border-2 border-slate-200 rounded-2xl p-3.5">
          <div className="text-xs font-semibold text-slate-500">Verses Read</div>
          <div className="font-display font-bold text-xl text-[#58CC02] mt-0.5 tabular-nums">
            {stats.totalVersesRead.toLocaleString()}
          </div>
        </div>
        <div className="border-2 border-slate-200 rounded-2xl p-3.5">
          <div className="text-xs font-semibold text-slate-500">Freezes</div>
          <div className="font-display font-bold text-xl text-[#1CB0F6] mt-0.5 tabular-nums flex items-center gap-1">
            <Shield size={16} />
            {progress.streakFreezes}
          </div>
        </div>
      </div>

      {/* Flexible Reading Schedule */}
      <div className="mb-6">
        <ScheduleAdjusterCard
          schedule={progress.schedule}
          completedCount={stats.totalCompleted}
          soundEffects={progress.soundEffects}
          onChangeSchedule={(nextSchedule) => onUpdateProgress({ schedule: nextSchedule })}
        />
      </div>

      {/* Preferences */}
      <section className="border-2 border-slate-200 rounded-2xl p-5 bg-white space-y-6 mb-6">
        {/* Daily Goal */}
        <div>
          <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2 mb-3">
            <Target size={18} className="text-[#58CC02]" />
            Daily reading pace
          </h2>
          <div className="grid grid-cols-3 gap-2.5">
            {GOALS.map((g) => {
              const active = progress.dailyGoal === g;
              return (
                <button
                  key={g}
                  onClick={() => {
                    playTapSound(progress.soundEffects);
                    onUpdateProgress({
                      dailyGoal: g,
                      schedule: { ...cfg, pacePerDay: g, targetFinishDate: undefined },
                    });
                  }}
                  className={`py-3 px-2 rounded-xl border-2 border-b-4 text-center btn-3d cursor-pointer ${
                    active
                      ? 'bg-[#F0FDE4] border-[#58CC02] text-[#2F6A00]'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="font-display font-bold text-base tabular-nums">
                    {g} day{g === 1 ? '' : 's'}
                  </div>
                  <div className="text-[11px] font-semibold opacity-80">
                    {g === 1 ? 'On track' : g === 2 ? 'Steady catch-up' : 'Sprint'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Translation Preference */}
        <div className="pt-5 border-t border-slate-100">
          <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2 mb-3">
            <BookOpen size={18} className="text-[#1CB0F6]" />
            Preferred Bible translation
          </h2>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {TRANSLATIONS.map((tr) => {
              const active = progress.readerTranslation === tr;
              return (
                <button
                  key={tr}
                  onClick={() => {
                    playTapSound(progress.soundEffects);
                    onUpdateProgress({ readerTranslation: tr });
                  }}
                  className={`py-2.5 rounded-xl border-2 border-b-4 font-display font-bold text-sm btn-3d cursor-pointer ${
                    active
                      ? 'bg-[#EAF8FF] border-[#1CB0F6] text-[#0E72A4]'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {tr}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-slate-500 mt-2">
            The 2027 PDF reading plan is balanced for NKJV; you can open links in any version above.
          </p>
        </div>

        {/* Sound Effects */}
        <div className="pt-5 border-t border-slate-100 flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-bold text-slate-800">
            <Volume2 size={18} className="text-slate-500" />
            Celebration &amp; button chimes
          </span>
          <button
            onClick={() => {
              playTapSound(!progress.soundEffects);
              onUpdateProgress({ soundEffects: !progress.soundEffects });
            }}
            aria-label="Toggle sound effects"
            className={`w-12 h-7 rounded-full p-0.5 transition-colors cursor-pointer ${
              progress.soundEffects ? 'bg-[#58CC02]' : 'bg-slate-200'
            }`}
          >
            <span
              className={`block w-6 h-6 rounded-full bg-white shadow-sm transition-transform ${
                progress.soundEffects ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Data Backup & Reset */}
      <section className="border-2 border-slate-200 rounded-2xl p-5 bg-white space-y-4">
        <h2 className="font-display font-bold text-base text-slate-900">
          Backup &amp; data
        </h2>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={handleExportBackup}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border-2 border-slate-200 border-b-4 text-sm font-bold text-slate-700 hover:bg-slate-50 btn-3d cursor-pointer"
          >
            <Download size={16} />
            Export progress JSON
          </button>

          {!confirmReset ? (
            <button
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border-2 border-red-200 border-b-4 text-sm font-bold text-[#D63232] hover:bg-red-50 btn-3d cursor-pointer"
            >
              <RotateCcw size={16} />
              Reset progress
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  onResetAll();
                  setConfirmReset(false);
                }}
                className="px-4 py-2.5 rounded-xl bg-[#FF4B4B] border-b-4 border-[#D63232] text-sm font-bold text-white btn-3d cursor-pointer"
              >
                Confirm reset
              </button>
              <button
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2.5 rounded-xl border-2 border-slate-200 text-sm font-bold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
