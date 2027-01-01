import { Award, BookOpen, Crown, Flame, Shield, Sparkles, Target, Trophy, Zap } from 'lucide-react';
import { TOTAL_PLAN_DAYS, TOTAL_PLAN_VERSES } from '../data/readingPlan2027';
import { StreakStats, UserProgress } from '../types';
import { getProjectedFinish, getScheduledDateForDay } from '../utils/schedule';

interface QuestsViewProps {
  progress: UserProgress;
  stats: StreakStats;
}

interface BadgeItem {
  id: string;
  title: string;
  description: string;
  current: number;
  goal: number;
  color: string;
  icon: 'flame' | 'book' | 'sparkles' | 'trophy' | 'crown' | 'zap';
}

export function QuestsView({ progress, stats }: QuestsViewProps) {
  const wisdomDaysDone = Object.keys(progress.completedDays).filter((k) => Number(k) >= 49).length;
  const otFinished = Boolean(progress.completedDays[256]);
  const fullYearFinished = stats.totalCompleted >= TOTAL_PLAN_DAYS;
  const otDate = getScheduledDateForDay(256, progress.schedule);
  const projection = getProjectedFinish(stats.totalCompleted, progress.schedule);

  const dailyQuests = [
    {
      title: `Complete ${progress.dailyGoal} reading${progress.dailyGoal === 1 ? '' : 's'} today`,
      current: Math.min(stats.todayReadCount, progress.dailyGoal),
      goal: progress.dailyGoal,
      reward: '+25 XP',
      color: '#58CC02',
    },
    {
      title: 'Reach a 7-day reading streak',
      current: Math.min(stats.currentStreak, 7),
      goal: 7,
      reward: '+1 Freeze',
      color: '#FF9600',
    },
    {
      title: 'Read 1,000 verses',
      current: Math.min(stats.totalVersesRead, 1000),
      goal: 1000,
      reward: '+100 XP',
      color: '#1CB0F6',
    },
  ];

  const badges: BadgeItem[] = [
    {
      id: 'first-step',
      title: 'First Step',
      description: 'Finish your very first reading day on your plan',
      current: Math.min(stats.totalCompleted, 1),
      goal: 1,
      color: '#58CC02',
      icon: 'book',
    },
    {
      id: 'week-flame',
      title: 'Steady Flame',
      description: 'Maintain a 7-day consecutive reading streak',
      current: Math.min(stats.longestStreak, 7),
      goal: 7,
      color: '#FF9600',
      icon: 'flame',
    },
    {
      id: 'month-one',
      title: 'First Month Finisher',
      description: 'Complete 31 days of reading at your own pace',
      current: Math.min(stats.totalCompleted, 31),
      goal: 31,
      color: '#1CB0F6',
      icon: 'zap',
    },
    {
      id: 'wisdom-walker',
      title: 'Wisdom Walker',
      description: 'Complete 14 days that include Psalms, Proverbs, or Ecclesiastes',
      current: Math.min(wisdomDaysDone, 14),
      goal: 14,
      color: '#CE82FF',
      icon: 'sparkles',
    },
    {
      id: 'ot-finish',
      title: 'Old Testament Complete',
      description: otDate.isBeforeStart
        ? 'Reach Day 256 in the reading plan'
        : `Reach Day 256 (target: ${otDate.prettyWithYear})`,
      current: otFinished ? 1 : 0,
      goal: 1,
      color: '#FFC800',
      icon: 'trophy',
    },
    {
      id: 'all-66',
      title: 'All 66 Books',
      description: `Finish all ${TOTAL_PLAN_DAYS} days (est. ${projection.finishPretty})`,
      current: fullYearFinished ? TOTAL_PLAN_DAYS : stats.totalCompleted,
      goal: TOTAL_PLAN_DAYS,
      color: '#FF4B4B',
      icon: 'crown',
    },
  ];

  const renderBadgeIcon = (icon: BadgeItem['icon'], unlocked: boolean) => {
    const className = unlocked ? 'text-white' : 'text-slate-400';
    switch (icon) {
      case 'flame':
        return <Flame size={24} className={unlocked ? 'text-white fill-white' : className} />;
      case 'book':
        return <BookOpen size={24} className={className} />;
      case 'sparkles':
        return <Sparkles size={24} className={className} />;
      case 'trophy':
        return <Trophy size={24} className={className} />;
      case 'crown':
        return <Crown size={24} className={className} />;
      default:
        return <Zap size={24} className={unlocked ? 'text-white fill-white' : className} />;
    }
  };

  return (
    <div className="w-full max-w-[680px] mx-auto pb-28 lg:pb-16">
      {/* Header Banner */}
      <div className="rounded-2xl bg-[#FF9600] border-b-4 border-[#E58000] p-6 text-white mb-7">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-white/90">Streaks &amp; Milestones</p>
            <h1 className="font-display font-bold text-2xl sm:text-3xl mt-0.5">
              {stats.currentStreak > 0 ? `${stats.currentStreak}-day streak` : 'Keep going'}
            </h1>
            <p className="text-sm text-white/95 mt-1 tabular-nums">
              {stats.totalCompleted} of {TOTAL_PLAN_DAYS} days · {stats.totalVersesRead.toLocaleString()} of{' '}
              {TOTAL_PLAN_VERSES.toLocaleString()} verses
            </p>
          </div>
          <div className="w-16 h-16 rounded-2xl bg-black/15 flex items-center justify-center shrink-0">
            <Flame size={34} className="fill-white text-white" />
          </div>
        </div>
      </div>

      {/* Key Stats Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
        <div className="border-2 border-slate-200 rounded-2xl p-3.5 text-center">
          <div className="font-display font-bold text-2xl text-[#FF9600] tabular-nums">
            {stats.currentStreak}
          </div>
          <div className="text-xs font-semibold text-slate-500 mt-0.5">Current Streak</div>
        </div>
        <div className="border-2 border-slate-200 rounded-2xl p-3.5 text-center">
          <div className="font-display font-bold text-2xl text-slate-800 tabular-nums">
            {stats.longestStreak}
          </div>
          <div className="text-xs font-semibold text-slate-500 mt-0.5">Best Streak</div>
        </div>
        <div className="border-2 border-slate-200 rounded-2xl p-3.5 text-center">
          <div className="font-display font-bold text-2xl text-[#D9A700] tabular-nums">
            {progress.xp}
          </div>
          <div className="text-xs font-semibold text-slate-500 mt-0.5">Total XP</div>
        </div>
        <div className="border-2 border-slate-200 rounded-2xl p-3.5 text-center">
          <div className="font-display font-bold text-2xl text-[#1CB0F6] tabular-nums flex items-center justify-center gap-1">
            <Shield size={18} />
            {progress.streakFreezes}
          </div>
          <div className="text-xs font-semibold text-slate-500 mt-0.5">Streak Freezes</div>
        </div>
      </div>

      {/* Daily Quests */}
      <section className="mb-9">
        <h2 className="font-display font-bold text-xl text-slate-900 mb-3 flex items-center gap-2">
          <Target size={20} className="text-[#58CC02]" />
          Active Quests
        </h2>

        <div className="border-2 border-slate-200 rounded-2xl divide-y-2 divide-slate-100">
          {dailyQuests.map((q) => {
            const pct = Math.min(100, Math.round((q.current / q.goal) * 100));
            return (
              <div key={q.title} className="p-4">
                <div className="flex items-center justify-between gap-3 mb-2">
                  <span className="font-bold text-sm sm:text-base text-slate-800">{q.title}</span>
                  <span className="text-xs font-bold text-slate-500 whitespace-nowrap">
                    {q.reward}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-4 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-transform duration-300 origin-left"
                      style={{
                        backgroundColor: q.color,
                        transform: `scaleX(${Math.max(pct / 100, q.current > 0 ? 0.04 : 0)})`,
                      }}
                    />
                  </div>
                  <span className="text-xs font-bold text-slate-500 tabular-nums w-16 text-right">
                    {q.current.toLocaleString()}/{q.goal.toLocaleString()}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Achievements Grid */}
      <section>
        <h2 className="font-display font-bold text-xl text-slate-900 mb-3 flex items-center gap-2">
          <Award size={20} className="text-[#FFC800]" />
          Achievements
        </h2>

        <div className="grid sm:grid-cols-2 gap-3.5">
          {badges.map((b) => {
            const unlocked = b.current >= b.goal;
            const pct = Math.min(100, Math.round((b.current / b.goal) * 100));
            return (
              <div
                key={b.id}
                className={`border-2 rounded-2xl p-4 flex items-start gap-3.5 ${
                  unlocked ? 'border-[#FFC800] bg-[#FFFDF2]' : 'border-slate-200 bg-white'
                }`}
              >
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: unlocked ? b.color : '#E5E7EB',
                    borderBottom: `3px solid ${unlocked ? 'rgba(0,0,0,0.18)' : '#CBD5E1'}`,
                  }}
                >
                  {renderBadgeIcon(b.icon, unlocked)}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-bold text-base text-slate-900 truncate">
                      {b.title}
                    </h3>
                    <span className="text-xs font-bold text-slate-500 tabular-nums shrink-0">
                      {b.current}/{b.goal}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    {b.description}
                  </p>
                  <div className="mt-2.5 h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-transform duration-300 origin-left"
                      style={{
                        backgroundColor: unlocked ? b.color : '#94A3B8',
                        transform: `scaleX(${pct / 100})`,
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
