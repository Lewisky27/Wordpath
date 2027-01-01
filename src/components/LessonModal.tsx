import { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Flame,
  Loader2,
  Shield,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import {
  BUILT_IN_CONNECTORS,
  DEFAULT_ENABLED_CONNECTOR_IDS,
  buildConnectorUrl,
} from '../data/bibleConnectors';
import {
  expandPassages,
  getBookQuiz,
  getEstimatedMinutes,
  getMilestoneLabel,
} from '../data/readingHelpers';
import { ReadingDay, UserProgress } from '../types';
import { loadBiblePassage } from '../utils/bibleApi';
import { CachedBiblePassage } from '../utils/bibleCacheDb';
import { getScheduledDateForDay } from '../utils/schedule';
import {
  playCorrectSound,
  playFanfareSound,
  playTapSound,
  playWrongSound,
} from '../utils/sound';

interface LessonModalProps {
  day: ReadingDay;
  progress: UserProgress;
  currentStreakAfter: number;
  earnedFreeze: boolean;
  alreadyCompleted: boolean;
  onClose: () => void;
  onToggleChapter: (dayNumber: number, passageId: string) => void;
  onCompleteDay: (day: ReadingDay, checkedPassages: string[], reflection: string) => void;
}

const CONFETTI_PIECES = [
  { left: '12%', color: '#58CC02', delay: '0ms' },
  { left: '22%', color: '#FFC800', delay: '80ms' },
  { left: '34%', color: '#1CB0F6', delay: '40ms' },
  { left: '46%', color: '#FF9600', delay: '120ms' },
  { left: '58%', color: '#CE82FF', delay: '60ms' },
  { left: '70%', color: '#58CC02', delay: '150ms' },
  { left: '82%', color: '#FF4B4B', delay: '90ms' },
  { left: '28%', color: '#FF9600', delay: '200ms' },
  { left: '64%', color: '#FFC800', delay: '170ms' },
  { left: '76%', color: '#1CB0F6', delay: '210ms' },
];

export function LessonModal({
  day,
  progress,
  currentStreakAfter,
  earnedFreeze,
  alreadyCompleted,
  onClose,
  onToggleChapter,
  onCompleteDay,
}: LessonModalProps) {
  const passages = useMemo(() => expandPassages(day), [day]);
  const quiz = useMemo(() => getBookQuiz(day), [day]);
  const milestoneLabel = getMilestoneLabel(day.milestone);

  const initialChecked =
    progress.completedDays[day.day]?.checkedPassages ??
    progress.chapterChecks[day.day] ??
    [];

  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [quizChecked, setQuizChecked] = useState<boolean>(false);
  const [quizCorrect, setQuizCorrect] = useState<boolean>(false);
  const [reflection, setReflection] = useState<string>(
    progress.completedDays[day.day]?.reflection ?? ''
  );
  const [copied, setCopied] = useState(false);

  // In-app scripture reader state (auto-saves offline!)
  const [inlinePassage, setInlinePassage] = useState<CachedBiblePassage | null>(null);
  const [inlineFromOffline, setInlineFromOffline] = useState(false);
  const [inlineLoading, setInlineLoading] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  const handleOpenInlinePassage = async (reference: string) => {
    playTapSound(progress.soundEffects);
    setInlineLoading(true);
    setInlineError(null);
    try {
      const { passage, fromOfflineCache } = await loadBiblePassage(
        reference,
        progress.readerTranslation
      );
      setInlinePassage(passage);
      setInlineFromOffline(fromOfflineCache);
      playCorrectSound(progress.soundEffects);
    } catch (err) {
      setInlineError(err instanceof Error ? err.message : 'Unable to load scripture.');
    } finally {
      setInlineLoading(false);
    }
  };

  const checkedSet = new Set(initialChecked);
  const checkedCount = passages.filter((p) => checkedSet.has(p.id)).length;
  const xpReward = day.wisdom ? 35 : 25;

  const progressFraction =
    step === 0
      ? 0.25
      : step === 1
      ? quizChecked && quizCorrect
        ? 0.65
        : 0.5
      : step === 2
      ? 0.85
      : 1;

  const fullReference = day.wisdom ? `${day.main}; ${day.wisdom}` : day.main;

  const handleCopyReference = async () => {
    try {
      await navigator.clipboard.writeText(`${fullReference} (${progress.readerTranslation})`);
      setCopied(true);
      playTapSound(progress.soundEffects);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be blocked in some contexts
    }
  };

  const handleCheckAll = () => {
    playTapSound(progress.soundEffects);
    passages.forEach((p) => {
      if (!checkedSet.has(p.id)) {
        onToggleChapter(day.day, p.id);
      }
    });
  };

  const handleQuizCheck = () => {
    if (!selectedOption) return;
    const isCorrect = selectedOption === quiz.correctOption;
    setQuizChecked(true);
    setQuizCorrect(isCorrect);
    if (isCorrect) {
      playCorrectSound(progress.soundEffects);
    } else {
      playWrongSound(progress.soundEffects);
    }
  };

  const handleFinish = () => {
    const allIds = passages.map((p) => p.id);
    const savedIds = checkedCount > 0 ? Array.from(checkedSet) : allIds;
    onCompleteDay(day, savedIds, reflection.trim());
    playFanfareSound(progress.soundEffects);
    setStep(3);
  };

  const handlePrimaryAction = () => {
    if (step === 0) {
      playTapSound(progress.soundEffects);
      setStep(1);
    } else if (step === 1) {
      if (!quizChecked) {
        handleQuizCheck();
      } else if (quizCorrect) {
        playTapSound(progress.soundEffects);
        setStep(2);
      } else {
        // Retry quiz
        setQuizChecked(false);
        setSelectedOption(null);
      }
    } else if (step === 2) {
      handleFinish();
    } else {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-white flex flex-col">
      {/* Top Progress Header */}
      <header className="w-full max-w-4xl mx-auto px-4 sm:px-6 pt-5 pb-3 flex items-center gap-4">
        <button
          onClick={onClose}
          aria-label="Close reading session"
          className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <X size={24} />
        </button>

        <div className="flex-1 h-4 rounded-full bg-slate-200 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#58CC02] transition-transform duration-300 origin-left"
            style={{ transform: `scaleX(${progressFraction})` }}
          />
        </div>

        <div className="flex items-center gap-1.5 text-sm font-bold text-slate-600 tabular-nums shrink-0">
          <BookOpen size={17} className="text-[#58CC02]" />
          <span>Day {day.day}</span>
        </div>
      </header>

      {/* Main Step Content */}
      <main className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 flex flex-col items-center">
        <div className="w-full max-w-xl my-auto">
          {step === 0 && (
            <div className="animate-pop-in">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-500 mb-2 tabular-nums">
                <span>{getScheduledDateForDay(day.day, progress.schedule).prettyWithYear}</span>
                <span aria-hidden="true">·</span>
                <span>{day.verses} verses</span>
                <span aria-hidden="true">·</span>
                <span>~{getEstimatedMinutes(day.verses)} min</span>
              </div>

              <h2 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 leading-tight">
                {day.main}
              </h2>

              {day.wisdom && (
                <p className="font-display font-semibold text-lg text-[#1CB0F6] mt-1">
                  Wisdom Track: {day.wisdom}
                </p>
              )}

              {milestoneLabel && (
                <div className="mt-3 px-4 py-2.5 rounded-xl bg-[#FFF9E2] border-2 border-[#FFE066] text-sm font-bold text-[#8E6D00] flex items-center gap-2">
                  <Sparkles size={16} className="shrink-0" />
                  <span>{milestoneLabel}</span>
                </div>
              )}

              {/* In-App Scripture Reader Actions (No leaving the app!) */}
              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <button
                  onClick={() => handleOpenInlinePassage(day.main)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1CB0F6] border-b-4 border-[#1899D6] text-white font-bold text-sm btn-3d cursor-pointer whitespace-nowrap"
                >
                  <BookOpen size={16} />
                  Read {day.main}
                </button>

                {day.wisdom && (
                  <button
                    onClick={() => handleOpenInlinePassage(day.wisdom!)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#EAF8FF] border-2 border-[#BAE6FD] border-b-4 border-b-[#7DD3FC] text-[#0E72A4] font-bold text-sm btn-3d cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen size={16} />
                    Read {day.wisdom}
                  </button>
                )}

                <button
                  onClick={handleCopyReference}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border-2 border-slate-200 border-b-4 text-slate-700 font-bold text-sm btn-3d cursor-pointer whitespace-nowrap"
                >
                  {copied ? <Check size={16} className="text-[#58CC02]" /> : <Copy size={16} />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>

              {/* Quick Connected Bible App Links */}
              {(() => {
                const ids = progress.enabledConnectors ?? DEFAULT_ENABLED_CONNECTOR_IDS;
                const all = [
                  ...BUILT_IN_CONNECTORS,
                  ...(progress.customConnectors ?? []).map((c) => ({
                    ...c,
                    category: 'Custom' as const,
                    builtIn: false,
                  })),
                ].filter((c) => ids.includes(c.id));
                if (all.length === 0) return null;
                return (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-400 mr-1">
                      Also open in:
                    </span>
                    {all.map((conn) => (
                      <a
                        key={conn.id}
                        href={buildConnectorUrl(conn, day.main, progress.readerTranslation)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors whitespace-nowrap"
                      >
                        {conn.shortName}
                        <ExternalLink size={10} />
                      </a>
                    ))}
                  </div>
                );
              })()}

              {/* Inline In-App Passage Viewer */}
              {inlineLoading && (
                <div className="mt-5 rounded-2xl border-2 border-slate-200 bg-slate-50 p-6 text-center">
                  <Loader2 size={22} className="mx-auto text-[#1CB0F6] animate-spin mb-2" />
                  <p className="text-xs font-bold text-slate-600">
                    Loading passage and saving to your offline Bible library...
                  </p>
                </div>
              )}

              {inlineError && (
                <div className="mt-5 rounded-2xl border-2 border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-[#B82828]">
                  {inlineError}
                </div>
              )}

              {!inlineLoading && inlinePassage && (
                <div className="mt-5 rounded-2xl border-2 border-[#BAE6FD] bg-white p-5 max-h-[340px] overflow-y-auto animate-pop-in">
                  <div className="flex items-start justify-between gap-2 pb-3 mb-3 border-b border-slate-100 sticky top-0 bg-white">
                    <div>
                      <h4 className="font-display font-bold text-lg text-slate-900">
                        {inlinePassage.reference}
                      </h4>
                      <p className="text-[11px] font-bold text-[#3F9600]">
                        {inlinePassage.translation} ·{' '}
                        {inlineFromOffline ? 'Loaded offline' : 'Saved offline'}
                      </p>
                    </div>
                    <button
                      onClick={() => setInlinePassage(null)}
                      aria-label="Hide scripture panel"
                      className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="space-y-2 text-[15px] leading-relaxed text-slate-800">
                    {inlinePassage.verses.map((v, i) => (
                      <p key={`${v.number}-${i}`}>
                        <sup className="font-display font-bold text-[11px] text-[#1CB0F6] mr-1 select-none tabular-nums">
                          {v.number}
                        </sup>
                        {v.text}
                      </p>
                    ))}
                  </div>
                </div>
              )}

              {/* Interactive Chapter Checklist */}
              <div className="mt-7">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-display font-bold text-base text-slate-800">
                    Check off chapters as you read
                  </h3>
                  {checkedCount < passages.length && (
                    <button
                      onClick={handleCheckAll}
                      className="text-xs font-bold text-[#58CC02] hover:text-[#46A302] cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                </div>

                <div className="space-y-2.5">
                  {passages.map((p) => {
                    const isChecked = checkedSet.has(p.id);
                    return (
                      <div
                        key={p.id}
                        className={`w-full flex items-center justify-between gap-2 px-4 py-3 rounded-2xl border-2 border-b-4 transition-all ${
                          isChecked
                            ? 'bg-[#F0FDE4] border-[#58CC02] text-[#2F6A00]'
                            : 'bg-white border-slate-200 text-slate-800'
                        }`}
                      >
                        <button
                          onClick={() => {
                            playTapSound(progress.soundEffects);
                            onToggleChapter(day.day, p.id);
                          }}
                          className="flex items-center gap-3 flex-1 text-left cursor-pointer"
                        >
                          <span
                            className={`w-6 h-6 rounded-lg flex items-center justify-center border-2 transition-colors shrink-0 ${
                              isChecked
                                ? 'bg-[#58CC02] border-[#58CC02] text-white'
                                : 'bg-white border-slate-300'
                            }`}
                          >
                            {isChecked && <Check size={15} strokeWidth={3} />}
                          </span>
                          <span className="font-semibold text-sm sm:text-base">{p.label}</span>
                        </button>

                        <button
                          onClick={() => handleOpenInlinePassage(p.label)}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold text-[#1CB0F6] hover:bg-[#EAF8FF] cursor-pointer whitespace-nowrap"
                        >
                          Read
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="animate-pop-in">
              <p className="text-xs font-bold text-[#1CB0F6] mb-2">
                Quick check-in · {quiz.testament}
              </p>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 leading-snug mb-6">
                {quiz.prompt}
              </h2>

              <div className="space-y-3">
                {quiz.options.map((opt, idx) => {
                  const isSelected = selectedOption === opt;
                  let style =
                    'bg-white border-slate-200 text-slate-800 hover:bg-slate-50';
                  if (quizChecked && opt === quiz.correctOption) {
                    style = 'bg-[#F0FDE4] border-[#58CC02] text-[#2F6A00]';
                  } else if (quizChecked && isSelected && !quizCorrect) {
                    style = 'bg-[#FFF0F0] border-[#FF4B4B] text-[#B82828]';
                  } else if (isSelected) {
                    style = 'bg-[#EAF8FF] border-[#1CB0F6] text-[#0E72A4]';
                  }

                  return (
                    <button
                      key={opt}
                      disabled={quizChecked && quizCorrect}
                      onClick={() => {
                        if (quizChecked) return;
                        playTapSound(progress.soundEffects);
                        setSelectedOption(opt);
                      }}
                      className={`w-full flex items-center gap-3.5 px-4 py-4 rounded-2xl border-2 border-b-4 text-left font-bold text-base btn-3d cursor-pointer disabled:cursor-default ${style}`}
                    >
                      <span className="w-7 h-7 rounded-lg border-2 border-current/25 flex items-center justify-center text-xs font-bold shrink-0 tabular-nums">
                        {idx + 1}
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>

              <button
                onClick={() => {
                  playTapSound(progress.soundEffects);
                  setStep(2);
                }}
                className="mt-5 text-xs font-bold text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                Skip check-in
              </button>
            </div>
          )}

          {step === 2 && (
            <div className="animate-pop-in">
              <p className="text-xs font-bold text-[#58CC02] mb-2">
                Pause &amp; reflect · {quiz.book}
              </p>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 leading-snug">
                One thought to carry with you
              </h2>
              <p className="mt-3 text-base text-slate-600 leading-relaxed bg-[#F7F9FC] border-2 border-slate-200 rounded-2xl p-4">
                {quiz.takeaway}
              </p>

              <label
                htmlFor="reflection-note"
                className="block mt-6 mb-2 text-sm font-bold text-slate-700"
              >
                Personal note or favorite verse (optional)
              </label>
              <textarea
                id="reflection-note"
                rows={4}
                value={reflection}
                onChange={(e) => setReflection(e.target.value)}
                placeholder="Write a verse, prayer, or takeaway from today’s reading..."
                className="w-full rounded-2xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none p-4 text-sm text-slate-800 resize-none"
              />
              <p className="mt-2 text-xs text-slate-400">
                Saved privately in your browser on this device.
              </p>
            </div>
          )}

          {step === 3 && (
            <div className="relative text-center animate-pop-in py-4 overflow-hidden">
              {/* Compositor-only confetti pieces */}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-44 overflow-hidden" aria-hidden="true">
                {CONFETTI_PIECES.map((piece, i) => (
                  <span
                    key={i}
                    className="absolute top-0 w-3 h-3 rounded-sm animate-confetti"
                    style={{
                      left: piece.left,
                      backgroundColor: piece.color,
                      animationDelay: piece.delay,
                    }}
                  />
                ))}
              </div>

              <div className="relative inline-flex items-center justify-center w-24 h-24 rounded-full bg-[#FFC800] border-b-[6px] border-[#D9A700] mb-5">
                <Flame size={46} className="text-white fill-white" />
              </div>

              <h2 className="font-display font-bold text-3xl text-slate-900">
                {alreadyCompleted ? 'Great review!' : 'Reading complete!'}
              </h2>
              <p className="mt-2 text-base text-slate-600">
                Day {day.day} · {fullReference}
              </p>

              {/* Reward Stat Trio */}
              <div className="mt-7 grid grid-cols-3 gap-3">
                <div className="rounded-2xl border-2 border-[#FFC800] overflow-hidden">
                  <div className="bg-[#FFC800] py-1 text-xs font-bold text-white">XP Earned</div>
                  <div className="py-4 font-display font-bold text-2xl text-[#C79600] flex items-center justify-center gap-1 tabular-nums">
                    <Zap size={20} className="fill-[#FFC800] text-[#FFC800]" />
                    +{alreadyCompleted ? 5 : xpReward}
                  </div>
                </div>

                <div className="rounded-2xl border-2 border-[#FF9600] overflow-hidden">
                  <div className="bg-[#FF9600] py-1 text-xs font-bold text-white">Streak</div>
                  <div className="py-4 font-display font-bold text-2xl text-[#D97706] flex items-center justify-center gap-1 tabular-nums">
                    <Flame size={20} className="fill-[#FF9600] text-[#FF9600]" />
                    {currentStreakAfter}d
                  </div>
                </div>

                <div className="rounded-2xl border-2 border-[#58CC02] overflow-hidden">
                  <div className="bg-[#58CC02] py-1 text-xs font-bold text-white">Verses</div>
                  <div className="py-4 font-display font-bold text-2xl text-[#3F9600] tabular-nums">
                    {day.verses}
                  </div>
                </div>
              </div>

              {earnedFreeze && (
                <div className="mt-5 px-4 py-3 rounded-2xl bg-[#EAF8FF] border-2 border-[#1CB0F6] text-sm font-bold text-[#0E72A4] flex items-center justify-center gap-2">
                  <Shield size={18} />
                  <span>7-day milestone! You earned +1 Streak Freeze.</span>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Bottom Sticky Duolingo Action Bar */}
      <footer
        className={`w-full border-t-2 px-4 sm:px-6 py-4 sm:py-5 transition-colors ${
          step === 1 && quizChecked
            ? quizCorrect
              ? 'bg-[#D7FFB8] border-[#A5EB70]'
              : 'bg-[#FFDFE0] border-[#FFB5B8]'
            : 'bg-white border-slate-200'
        }`}
      >
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-4">
          {/* Left status message */}
          <div className="min-w-0">
            {step === 0 && (
              <div className="text-sm font-semibold text-slate-600 tabular-nums">
                {checkedCount} of {passages.length} chapters checked
              </div>
            )}
            {step === 1 && !quizChecked && (
              <button
                onClick={() => setStep(0)}
                className="text-sm font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Back to reading
              </button>
            )}
            {step === 1 && quizChecked && quizCorrect && (
              <div className="flex items-center gap-2.5 text-[#367A00]">
                <CheckCircle2 size={28} className="shrink-0" />
                <div>
                  <div className="font-display font-bold text-lg leading-tight">Nicely done!</div>
                  <div className="text-xs font-semibold hidden sm:block">
                    {quiz.book} is part of {quiz.section}.
                  </div>
                </div>
              </div>
            )}
            {step === 1 && quizChecked && !quizCorrect && (
              <div className="text-[#B82828]">
                <div className="font-display font-bold text-lg leading-tight">Not quite</div>
                <div className="text-xs font-semibold">
                  Try another option — {quiz.book} is in the {quiz.testament}.
                </div>
              </div>
            )}
            {step === 2 && (
              <button
                onClick={() => setStep(1)}
                className="text-sm font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Back
              </button>
            )}
          </div>

          {/* Right chunky CTA */}
          <button
            onClick={handlePrimaryAction}
            disabled={step === 1 && !quizChecked && !selectedOption}
            className={`px-7 py-3 rounded-2xl font-display font-bold text-sm sm:text-base tracking-wide btn-3d cursor-pointer disabled:bg-slate-200 disabled:border-slate-300 disabled:text-slate-400 disabled:cursor-not-allowed whitespace-nowrap shrink-0 ${
              step === 1 && quizChecked && !quizCorrect
                ? 'bg-[#FF4B4B] border-b-4 border-[#D63232] text-white'
                : 'bg-[#58CC02] border-b-4 border-[#46A302] text-white'
            }`}
          >
            {step === 0
              ? 'Continue'
              : step === 1
              ? !quizChecked
                ? 'Check'
                : quizCorrect
                ? 'Continue'
                : 'Try again'
              : step === 2
              ? alreadyCompleted
                ? 'Finish review'
                : 'Complete day'
              : 'Continue'}
          </button>
        </div>
      </footer>
    </div>
  );
}
