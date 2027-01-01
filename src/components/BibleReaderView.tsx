import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  HardDrive,
  Loader2,
  MessageSquare,
  Plug,
  Search,
  Send,
  Sparkles,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  BUILT_IN_CONNECTORS,
  DEFAULT_ENABLED_CONNECTOR_IDS,
  buildConnectorUrl,
} from '../data/bibleConnectors';
import { BIBLE_BOOKS } from '../data/bibleBooks';
import { READING_PLAN_2027 } from '../data/readingPlan2027';
import { CustomConnectorRecord, ReadingDay } from '../types';
import {
  BibleSearchResponse,
  askBibleCompanion,
  loadBiblePassage,
  searchBibleVerses,
} from '../utils/bibleApi';
import {
  CachedBiblePassage,
  OfflineVerseMatch,
  clearAllCachedPassages,
  deleteCachedPassage,
  getAllCachedPassages,
  searchOfflineLibrary,
} from '../utils/bibleCacheDb';
import { playCorrectSound, playTapSound } from '../utils/sound';

interface BibleReaderViewProps {
  translation: string;
  soundEffects: boolean;
  nextReadingDay: ReadingDay;
  initialReference?: string | null;
  onClearInitialReference?: () => void;
  onLogBibleRead?: (xpAmount: number) => void;
  enabledConnectorIds?: string[];
  customConnectors?: CustomConnectorRecord[];
  onOpenConnectors?: () => void;
}

type BibleSubTab = 'read' | 'search' | 'offline';

const QUICK_SEARCHES = [
  'Comfort during hard times',
  'Strength when feeling tired',
  'Wisdom for decisions',
  'Love and forgiveness',
  'Peace over anxiety',
];

export function BibleReaderView({
  translation,
  soundEffects,
  nextReadingDay,
  initialReference,
  onClearInitialReference,
  onLogBibleRead,
  enabledConnectorIds,
  customConnectors,
  onOpenConnectors,
}: BibleReaderViewProps) {
  const activeConnectors = useMemo(() => {
    const ids = enabledConnectorIds ?? DEFAULT_ENABLED_CONNECTOR_IDS;
    const all = [
      ...BUILT_IN_CONNECTORS,
      ...(customConnectors ?? []).map((c) => ({
        ...c,
        category: 'Custom' as const,
        builtIn: false,
      })),
    ];
    return all.filter((c) => ids.includes(c.id));
  }, [enabledConnectorIds, customConnectors]);
  const [subTab, setSubTab] = useState<BibleSubTab>('read');
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Reader state
  const [selectedBook, setSelectedBook] = useState<string>('Genesis');
  const [selectedChapter, setSelectedChapter] = useState<number>(1);
  const [activeRef, setActiveRef] = useState<string>(initialReference || 'Genesis 1');
  const [passage, setPassage] = useState<CachedBiblePassage | null>(null);
  const [fromOffline, setFromOffline] = useState(false);
  const [loadingPassage, setLoadingPassage] = useState(false);
  const [passageError, setPassageError] = useState<string | null>(null);
  const [fontScale, setFontScale] = useState<'sm' | 'base' | 'lg'>('base');

  // Ask AI Companion state
  const [showAskPanel, setShowAskPanel] = useState(false);
  const [askQuestion, setAskQuestion] = useState('');
  const [askLoading, setAskLoading] = useState(false);
  const [askAnswer, setAskAnswer] = useState<string | null>(null);
  const [askError, setAskError] = useState<string | null>(null);

  // AI Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResult, setSearchResult] = useState<BibleSearchResponse | null>(null);
  const [offlineSearchMatches, setOfflineSearchMatches] = useState<OfflineVerseMatch[]>([]);

  // Offline Library state
  const [cachedPassages, setCachedPassages] = useState<CachedBiblePassage[]>([]);
  const [offlineFilter, setOfflineFilter] = useState('');
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number; label: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const flashToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  // Track online/offline state
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const refreshCacheList = useCallback(async () => {
    const list = await getAllCachedPassages();
    setCachedPassages(list);
  }, []);

  useEffect(() => {
    refreshCacheList();
  }, [refreshCacheList]);

  const openPassage = useCallback(
    async (reference: string, forceRefresh = false) => {
      setSubTab('read');
      setActiveRef(reference);
      setLoadingPassage(true);
      setPassageError(null);
      setAskAnswer(null);
      setAskError(null);

      // Update book/chapter dropdowns if reference matches "Book N"
      const match = reference.trim().match(/^([1-3]?\s?[A-Za-z ]+?)\s+(\d+)$/);
      if (match) {
        const bName = match[1].trim();
        const chNum = parseInt(match[2], 10);
        const found = BIBLE_BOOKS.find(
          (b) => b.name.toLowerCase() === bName.toLowerCase()
        );
        if (found && chNum >= 1 && chNum <= found.chapters) {
          setSelectedBook(found.name);
          setSelectedChapter(chNum);
        }
      }

      try {
        const { passage: loaded, fromOfflineCache } = await loadBiblePassage(
          reference,
          translation,
          forceRefresh
        );
        setPassage(loaded);
        setFromOffline(fromOfflineCache);
        await refreshCacheList();
      } catch (err) {
        setPassage(null);
        setPassageError(
          err instanceof Error ? err.message : 'Unable to open this passage.'
        );
      } finally {
        setLoadingPassage(false);
      }
    },
    [translation, refreshCacheList]
  );

  // Consume initialReference sent from LessonModal
  useEffect(() => {
    if (initialReference) {
      openPassage(initialReference);
      onClearInitialReference?.();
    }
  }, [initialReference, openPassage, onClearInitialReference]);

  // Initial load on first mount if no passage yet
  useEffect(() => {
    if (!passage && !loadingPassage && !passageError && !initialReference) {
      openPassage(activeRef);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentBookMeta = useMemo(
    () => BIBLE_BOOKS.find((b) => b.name === selectedBook) ?? BIBLE_BOOKS[0],
    [selectedBook]
  );

  const handleBookChange = (bookName: string) => {
    playTapSound(soundEffects);
    setSelectedBook(bookName);
    setSelectedChapter(1);
    openPassage(`${bookName} 1`);
  };

  const handleChapterChange = (ch: number) => {
    playTapSound(soundEffects);
    setSelectedChapter(ch);
    openPassage(`${selectedBook} ${ch}`);
  };

  const handlePrevChapter = () => {
    if (selectedChapter > 1) {
      handleChapterChange(selectedChapter - 1);
      return;
    }
    const idx = BIBLE_BOOKS.findIndex((b) => b.name === selectedBook);
    if (idx > 0) {
      const prevBook = BIBLE_BOOKS[idx - 1];
      setSelectedBook(prevBook.name);
      setSelectedChapter(prevBook.chapters);
      openPassage(`${prevBook.name} ${prevBook.chapters}`);
    }
  };

  const handleNextChapter = () => {
    if (selectedChapter < currentBookMeta.chapters) {
      handleChapterChange(selectedChapter + 1);
      return;
    }
    const idx = BIBLE_BOOKS.findIndex((b) => b.name === selectedBook);
    if (idx >= 0 && idx < BIBLE_BOOKS.length - 1) {
      const nextBook = BIBLE_BOOKS[idx + 1];
      setSelectedBook(nextBook.name);
      setSelectedChapter(1);
      openPassage(`${nextBook.name} 1`);
    }
  };

  const handleAiSearch = async (e?: FormEvent, overrideQuery?: string) => {
    if (e) e.preventDefault();
    const q = (overrideQuery ?? searchQuery).trim();
    if (!q) return;
    if (overrideQuery) setSearchQuery(overrideQuery);

    playTapSound(soundEffects);
    setSearching(true);
    setSearchError(null);
    setOfflineSearchMatches([]);

    try {
      if (!isOnline) {
        const local = await searchOfflineLibrary(q);
        setOfflineSearchMatches(local);
        setSearchResult(null);
        if (local.length === 0) {
          setSearchError('You are offline and no saved verses matched that search.');
        }
        return;
      }

      const data = await searchBibleVerses(q, translation);
      setSearchResult(data);
      playCorrectSound(soundEffects);
    } catch (err) {
      // Fall back to showing offline matches if any exist
      const local = await searchOfflineLibrary(q);
      if (local.length > 0) {
        setOfflineSearchMatches(local);
      }
      setSearchError(
        err instanceof Error ? err.message : 'Unable to search Bible verses.'
      );
    } finally {
      setSearching(false);
    }
  };

  const handleAskCompanion = async (e: FormEvent) => {
    e.preventDefault();
    const q = askQuestion.trim();
    if (!q) return;
    setAskLoading(true);
    setAskError(null);
    try {
      const ans = await askBibleCompanion(q, activeRef, translation);
      setAskAnswer(ans);
      playCorrectSound(soundEffects);
    } catch (err) {
      setAskError(err instanceof Error ? err.message : 'Could not answer right now.');
    } finally {
      setAskLoading(false);
    }
  };

  const handleDownloadNext7Days = async () => {
    if (!isOnline || batchProgress) return;
    const startIdx = Math.max(0, nextReadingDay.day - 1);
    const days = READING_PLAN_2027.slice(startIdx, startIdx + 7);
    const refs: string[] = [];
    days.forEach((d) => {
      refs.push(d.main);
      if (d.wisdom) refs.push(d.wisdom);
    });

    setBatchProgress({ current: 0, total: refs.length, label: refs[0] || '' });
    let savedCount = 0;

    for (let i = 0; i < refs.length; i++) {
      setBatchProgress({ current: i + 1, total: refs.length, label: refs[i] });
      try {
        await loadBiblePassage(refs[i], translation, false);
        savedCount += 1;
      } catch {
        // Continue downloading the remaining readings
      }
    }

    await refreshCacheList();
    setBatchProgress(null);
    playCorrectSound(soundEffects);
    flashToast(`Saved ${savedCount} passages offline for the next 7 days.`);
  };

  const totalOfflineVerses = useMemo(
    () => cachedPassages.reduce((sum, p) => sum + p.verses.length, 0),
    [cachedPassages]
  );

  const filteredOffline = useMemo(() => {
    const q = offlineFilter.trim().toLowerCase();
    if (!q) return cachedPassages;
    return cachedPassages.filter(
      (p) =>
        p.reference.toLowerCase().includes(q) ||
        p.book.toLowerCase().includes(q) ||
        p.verses.some((v) => v.text.toLowerCase().includes(q))
    );
  }, [cachedPassages, offlineFilter]);

  const verseSizeClass =
    fontScale === 'sm'
      ? 'text-[15px] leading-relaxed'
      : fontScale === 'lg'
      ? 'text-[20px] leading-[1.85]'
      : 'text-[17px] leading-[1.75]';

  return (
    <div className="w-full max-w-[780px] mx-auto pb-28 lg:pb-16">
      {/* Header Banner */}
      <div className="rounded-2xl bg-[#2B70C9] border-b-4 border-[#1E549B] p-5 sm:p-6 text-white mb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-white/90">
              <span>{translation}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                {isOnline ? <Wifi size={13} /> : <WifiOff size={13} />}
                {isOnline ? 'Online' : 'Offline mode'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{cachedPassages.length} saved offline</span>
            </div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl mt-0.5">
              In-App Bible &amp; AI Search
            </h1>
            <p className="text-xs sm:text-sm text-white/90 mt-1">
              Read scripture right inside WordPath — every passage automatically saves to your offline Bible library.
            </p>
          </div>

          <button
            onClick={() => openPassage(nextReadingDay.main)}
            className="px-4 py-2.5 rounded-xl bg-white text-[#1E549B] border-b-4 border-black/15 font-display font-bold text-xs sm:text-sm btn-3d cursor-pointer whitespace-nowrap"
          >
            Open Day {nextReadingDay.day}
          </button>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl w-fit mb-5">
        {(
          [
            ['read', 'Read', BookOpen],
            ['search', 'AI Verse Search', Sparkles],
            ['offline', `Offline Library (${cachedPassages.length})`, HardDrive],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => {
              playTapSound(soundEffects);
              setSubTab(id);
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              subTab === id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Icon size={14} />
            {label}
          </button>
        ))}
      </div>

      {toast && (
        <div className="mb-4 rounded-xl bg-[#F0FDE4] border-2 border-[#58CC02] px-4 py-2.5 text-xs font-bold text-[#2F6A00]">
          {toast}
        </div>
      )}

      {/* TAB 1: IN-APP BIBLE READER */}
      {subTab === 'read' && (
        <div>
          {/* Book / Chapter Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 mb-4 pb-4 border-b-2 border-slate-100">
            <div className="flex items-center gap-2">
              <select
                value={selectedBook}
                onChange={(e) => handleBookChange(e.target.value)}
                aria-label="Select Bible book"
                className="px-3 py-2 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm font-bold text-slate-800 bg-white cursor-pointer"
              >
                <optgroup label="Old Testament">
                  {BIBLE_BOOKS.filter((b) => b.testament === 'OT').map((b) => (
                    <option key={b.name} value={b.name}>
                      {b.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="New Testament">
                  {BIBLE_BOOKS.filter((b) => b.testament === 'NT').map((b) => (
                    <option key={b.name} value={b.name}>
                      {b.name}
                    </option>
                  ))}
                </optgroup>
              </select>

              <select
                value={selectedChapter}
                onChange={(e) => handleChapterChange(Number(e.target.value))}
                aria-label="Select chapter"
                className="px-3 py-2 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm font-bold text-slate-800 bg-white cursor-pointer tabular-nums"
              >
                {Array.from({ length: currentBookMeta.chapters }, (_, i) => i + 1).map((ch) => (
                  <option key={ch} value={ch}>
                    Ch. {ch}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              {/* Font size controls */}
              <div className="flex items-center border-2 border-slate-200 rounded-xl overflow-hidden">
                {(['sm', 'base', 'lg'] as const).map((sz) => (
                  <button
                    key={sz}
                    onClick={() => setFontScale(sz)}
                    aria-label={`Set text size ${sz}`}
                    className={`px-2.5 py-1.5 text-xs font-bold cursor-pointer ${
                      fontScale === sz
                        ? 'bg-slate-800 text-white'
                        : 'bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {sz === 'sm' ? 'A-' : sz === 'base' ? 'A' : 'A+'}
                  </button>
                ))}
              </div>

              <button
                onClick={() => {
                  playTapSound(soundEffects);
                  setShowAskPanel((v) => !v);
                }}
                className={`px-3 py-2 rounded-xl border-2 border-b-[3px] text-xs font-bold btn-3d cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                  showAskPanel
                    ? 'bg-[#EAF8FF] border-[#1CB0F6] text-[#0E72A4]'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <MessageSquare size={14} />
                Ask AI
              </button>
            </div>
          </div>

          {/* Slide-Down AI Study Companion */}
          {showAskPanel && (
            <div className="mb-5 rounded-2xl border-2 border-[#BAE6FD] bg-[#F4FAFF] p-4 animate-pop-in">
              <form onSubmit={handleAskCompanion} className="flex gap-2">
                <input
                  type="text"
                  value={askQuestion}
                  onChange={(e) => setAskQuestion(e.target.value)}
                  placeholder={`Ask about ${activeRef} (context, meaning, cross-references)...`}
                  className="flex-1 px-3.5 py-2.5 rounded-xl border-2 border-slate-200 bg-white focus:border-[#1CB0F6] focus:outline-none text-sm"
                />
                <button
                  type="submit"
                  disabled={askLoading || !askQuestion.trim()}
                  className="px-4 py-2.5 rounded-xl bg-[#1CB0F6] border-b-4 border-[#1899D6] text-white text-xs font-bold btn-3d cursor-pointer disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
                >
                  {askLoading ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  Ask
                </button>
              </form>

              {askError && (
                <p className="mt-2.5 text-xs font-semibold text-[#B82828]">{askError}</p>
              )}

              {askAnswer && (
                <div className="mt-3 pt-3 border-t border-[#BAE6FD] text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                  {askAnswer}
                </div>
              )}
            </div>
          )}

          {/* Reading Surface */}
          {loadingPassage ? (
            <div className="border-2 border-slate-200 rounded-2xl p-12 text-center">
              <Loader2 size={28} className="mx-auto text-[#1CB0F6] animate-spin mb-3" />
              <p className="font-display font-bold text-base text-slate-700">
                Loading {activeRef}...
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Saving automatically to your offline Bible library.
              </p>
            </div>
          ) : passageError ? (
            <div className="border-2 border-red-200 bg-red-50/50 rounded-2xl p-6 text-center">
              <p className="font-bold text-sm text-[#B82828]">{passageError}</p>
              {isOnline && (
                <button
                  onClick={() => openPassage(activeRef, true)}
                  className="mt-3 px-4 py-2 rounded-xl bg-[#1CB0F6] border-b-4 border-[#1899D6] text-white text-xs font-bold btn-3d cursor-pointer"
                >
                  Try again
                </button>
              )}
            </div>
          ) : passage ? (
            <article className="border-2 border-slate-200 rounded-2xl bg-white p-5 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-3 mb-5 pb-4 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                    <span>{passage.translation}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-[#3F9600]">
                      <Check size={13} strokeWidth={3} />
                      {fromOffline ? 'Loaded offline' : 'Saved offline'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{passage.verses.length} verses</span>
                  </div>
                  <h2 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 mt-1">
                    {passage.reference}
                  </h2>
                  {passage.heading && (
                    <p className="text-sm font-semibold text-[#1CB0F6] mt-0.5">
                      {passage.heading}
                    </p>
                  )}
                </div>

                {onLogBibleRead && (
                  <button
                    onClick={() => {
                      playCorrectSound(soundEffects);
                      onLogBibleRead(15);
                      flashToast(`Logged reading for ${passage.reference} · +15 XP`);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#58CC02] border-b-[3px] border-[#46A302] text-white text-xs font-bold btn-3d cursor-pointer whitespace-nowrap"
                  >
                    Mark read (+15 XP)
                  </button>
                )}
              </div>

              {passage.summary && (
                <p className="text-xs sm:text-sm text-slate-600 bg-slate-50 rounded-xl p-3.5 mb-6 leading-relaxed">
                  {passage.summary}
                </p>
              )}

              <div className={`space-y-2.5 text-slate-800 ${verseSizeClass}`}>
                {passage.verses.map((v, i) => (
                  <p key={`${v.number}-${i}`}>
                    <sup className="font-display font-bold text-xs text-[#1CB0F6] mr-1.5 select-none tabular-nums">
                      {v.number}
                    </sup>
                    <span>{v.text}</span>
                  </p>
                ))}
              </div>

              <div className="mt-8 pt-5 border-t border-slate-100 flex items-center justify-between">
                <button
                  onClick={handlePrevChapter}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border-2 border-slate-200 border-b-4 text-xs font-bold text-slate-700 hover:bg-slate-50 btn-3d cursor-pointer"
                >
                  <ChevronLeft size={15} />
                  Previous
                </button>
                <span className="text-xs font-semibold text-slate-400 tabular-nums">
                  {passage.reference}
                </span>
                <button
                  onClick={handleNextChapter}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#58CC02] border-b-4 border-[#46A302] text-white text-xs font-bold btn-3d cursor-pointer"
                >
                  Next
                  <ChevronRight size={15} />
                </button>
              </div>

              {/* Connected Bible Apps Strip */}
              <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1 mr-1">
                  <Plug size={12} />
                  Open in:
                </span>
                {activeConnectors.map((conn) => (
                  <a
                    key={conn.id}
                    href={buildConnectorUrl(conn, passage.reference, translation)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-slate-700 whitespace-nowrap"
                  >
                    {conn.shortName}
                    <ExternalLink size={11} className="text-slate-400" />
                  </a>
                ))}
                {onOpenConnectors && (
                  <button
                    onClick={onOpenConnectors}
                    className="text-[11px] font-bold text-[#1CB0F6] hover:text-[#1899D6] ml-1 cursor-pointer whitespace-nowrap"
                  >
                    Manage apps
                  </button>
                )}
              </div>

              <p className="mt-4 text-[11px] text-slate-400 leading-relaxed">
                Scripture text retrieved by the in-app Bible AI ({passage.translation} style) and cached on your device for offline reading.
              </p>
            </article>
          ) : null}
        </div>
      )}

      {/* TAB 2: AI BIBLE VERSE SEARCH */}
      {subTab === 'search' && (
        <div>
          <form onSubmit={handleAiSearch} className="flex flex-col sm:flex-row gap-2.5 mb-4">
            <div className="relative flex-1">
              <Search
                size={18}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ask or search any topic, verse, or question (e.g. 'peace over anxiety')..."
                className="w-full pl-11 pr-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm font-medium"
              />
            </div>
            <button
              type="submit"
              disabled={searching || !searchQuery.trim()}
              className="px-6 py-3 rounded-2xl bg-[#58CC02] border-b-4 border-[#46A302] text-white font-display font-bold text-sm btn-3d cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              {searching ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
              Search verses
            </button>
          </form>

          {/* Suggested Search Prompts */}
          <div className="flex flex-wrap gap-1.5 mb-6">
            {QUICK_SEARCHES.map((prompt) => (
              <button
                key={prompt}
                onClick={() => handleAiSearch(undefined, prompt)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
              >
                {prompt}
              </button>
            ))}
          </div>

          {searchError && (
            <div className="mb-4 rounded-xl border-2 border-red-200 bg-red-50/50 px-4 py-3 text-xs font-semibold text-[#B82828]">
              {searchError}
            </div>
          )}

          {searching && (
            <div className="border-2 border-slate-200 rounded-2xl p-10 text-center">
              <Loader2 size={26} className="mx-auto text-[#1CB0F6] animate-spin mb-2" />
              <p className="font-display font-bold text-sm text-slate-700">
                Searching scripture with AI...
              </p>
            </div>
          )}

          {!searching && searchResult && (
            <div className="space-y-4">
              {searchResult.summary && (
                <div className="rounded-2xl bg-[#EAF8FF] border-2 border-[#BAE6FD] p-4 text-sm text-[#0E72A4] leading-relaxed">
                  {searchResult.summary}
                </div>
              )}

              {searchResult.results.map((r, i) => (
                <article
                  key={`${r.reference}-${i}`}
                  className="border-2 border-slate-200 rounded-2xl p-5 bg-white"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                    <div>
                      <h3 className="font-display font-bold text-lg text-slate-900">
                        {r.reference}
                      </h3>
                      <p className="text-xs font-semibold text-slate-500">
                        {r.book} · {searchResult.translation}
                      </p>
                    </div>
                    <button
                      onClick={() => openPassage(`${r.book} ${r.chapter}`)}
                      className="px-3.5 py-2 rounded-xl bg-[#1CB0F6] border-b-[3px] border-[#1899D6] text-white text-xs font-bold btn-3d cursor-pointer whitespace-nowrap"
                    >
                      Read {r.book} {r.chapter}
                    </button>
                  </div>

                  <blockquote className="text-base text-slate-800 leading-relaxed my-3">
                    &ldquo;{r.text}&rdquo;
                  </blockquote>

                  <p className="text-xs text-slate-500">{r.relevanceNote}</p>
                </article>
              ))}
            </div>
          )}

          {!searching && offlineSearchMatches.length > 0 && (
            <div className="space-y-3 mt-4">
              <p className="text-xs font-bold text-slate-500">
                Matches found inside your Offline Bible Library:
              </p>
              {offlineSearchMatches.map((m, i) => (
                <button
                  key={`${m.passageId}-${m.verseNumber}-${i}`}
                  onClick={() => openPassage(m.reference)}
                  className="w-full text-left border-2 border-slate-200 hover:border-[#1CB0F6] rounded-2xl p-4 bg-white cursor-pointer"
                >
                  <div className="text-xs font-bold text-[#1CB0F6]">
                    {m.reference}:{m.verseNumber} · {m.translation}
                  </div>
                  <p className="text-sm text-slate-800 mt-1 leading-relaxed">{m.text}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: OFFLINE BIBLE LIBRARY */}
      {subTab === 'offline' && (
        <div>
          <div className="border-2 border-slate-200 rounded-2xl p-5 bg-white mb-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display font-bold text-lg text-slate-900">
                Your Offline Bible Shelf
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {cachedPassages.length} saved passages · {totalOfflineVerses.toLocaleString()} verses available without internet
              </p>
            </div>

            <button
              onClick={handleDownloadNext7Days}
              disabled={!isOnline || Boolean(batchProgress)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#58CC02] border-b-4 border-[#46A302] text-white font-display font-bold text-xs btn-3d cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              {batchProgress ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Download size={15} />
              )}
              {batchProgress
                ? `Saving ${batchProgress.current}/${batchProgress.total}...`
                : `Save next 7 days (${translation})`}
            </button>
          </div>

          {batchProgress && (
            <div className="mb-5 rounded-xl border-2 border-[#B7EC85] bg-[#F6FDF0] p-3.5">
              <div className="flex items-center justify-between text-xs font-bold text-[#367A00] mb-1.5 tabular-nums">
                <span>Downloading {batchProgress.label}...</span>
                <span>
                  {batchProgress.current}/{batchProgress.total}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-white overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#58CC02] transition-transform duration-200 origin-left"
                  style={{
                    transform: `scaleX(${batchProgress.current / batchProgress.total})`,
                  }}
                />
              </div>
            </div>
          )}

          {cachedPassages.length > 0 && (
            <div className="flex items-center gap-2.5 mb-4">
              <div className="relative flex-1">
                <Search
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                  type="text"
                  value={offlineFilter}
                  onChange={(e) => setOfflineFilter(e.target.value)}
                  placeholder="Search saved passages offline..."
                  className="w-full pl-9 pr-4 py-2 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm"
                />
              </div>

              {!confirmClearAll ? (
                <button
                  onClick={() => setConfirmClearAll(true)}
                  className="px-3 py-2 rounded-xl border-2 border-slate-200 text-xs font-bold text-slate-500 hover:text-[#D63232] hover:border-red-200 cursor-pointer whitespace-nowrap"
                >
                  Clear all
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={async () => {
                      await clearAllCachedPassages();
                      await refreshCacheList();
                      setConfirmClearAll(false);
                      flashToast('Offline Bible cache cleared.');
                    }}
                    className="px-3 py-2 rounded-xl bg-[#FF4B4B] text-white text-xs font-bold cursor-pointer"
                  >
                    Confirm
                  </button>
                  <button
                    onClick={() => setConfirmClearAll(false)}
                    className="px-2.5 py-2 rounded-xl border-2 border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}

          {filteredOffline.length === 0 ? (
            <div className="border-2 border-slate-200 rounded-2xl p-10 text-center">
              <HardDrive size={30} className="mx-auto text-slate-300 mb-2" />
              <p className="font-display font-bold text-base text-slate-700">
                No passages saved yet
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Open any chapter in the Read tab or click &ldquo;Save next 7 days&rdquo; above to keep scripture ready offline.
              </p>
            </div>
          ) : (
            <div className="border-2 border-slate-200 rounded-2xl divide-y divide-slate-100 bg-white overflow-hidden">
              {filteredOffline.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 transition-colors"
                >
                  <button
                    onClick={() => openPassage(item.reference)}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="text-sm font-bold text-slate-900 truncate">
                      {item.reference}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {item.translation} · {item.verses.length} verses · Saved offline
                    </div>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => openPassage(item.reference)}
                      className="px-3 py-1.5 rounded-xl border-2 border-slate-200 border-b-[3px] text-xs font-bold text-slate-700 hover:bg-white btn-3d cursor-pointer"
                    >
                      Read
                    </button>
                    <button
                      onClick={async () => {
                        await deleteCachedPassage(item.id);
                        await refreshCacheList();
                      }}
                      aria-label={`Delete ${item.reference} from offline library`}
                      className="p-2 rounded-lg text-slate-400 hover:text-[#FF4B4B] hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
