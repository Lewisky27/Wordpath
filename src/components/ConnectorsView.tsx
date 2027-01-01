import { FormEvent, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Plug,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  BUILT_IN_CONNECTORS,
  BibleConnector,
  DEFAULT_ENABLED_CONNECTOR_IDS,
  buildConnectorUrl,
} from '../data/bibleConnectors';
import { READING_PLAN_2027 } from '../data/readingPlan2027';
import { CustomConnectorRecord, ReadingDay, UserProgress } from '../types';
import { getScheduledDateForDay, normalizeSchedule } from '../utils/schedule';
import { playCorrectSound, playTapSound } from '../utils/sound';

interface ConnectorsViewProps {
  progress: UserProgress;
  nextReadingDay: ReadingDay;
  onUpdateProgress: (patch: Partial<UserProgress>) => void;
}

const CUSTOM_COLORS = ['#2B70C9', '#58CC02', '#CE82FF', '#FF9600', '#00CD9C', '#C9422B'];

export function ConnectorsView({
  progress,
  nextReadingDay,
  onUpdateProgress,
}: ConnectorsViewProps) {
  const enabledIds = progress.enabledConnectors ?? DEFAULT_ENABLED_CONNECTOR_IDS;
  const customRecords = progress.customConnectors ?? [];

  const allConnectors: BibleConnector[] = useMemo(() => {
    const customMapped: BibleConnector[] = customRecords.map((c) => ({
      ...c,
      category: 'Custom',
      builtIn: false,
    }));
    return [...BUILT_IN_CONNECTORS, ...customMapped];
  }, [customRecords]);

  // Add custom connector form
  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState('');
  const [urlTemplate, setUrlTemplate] = useState('');
  const [description, setDescription] = useState('');
  const [accent, setAccent] = useState(CUSTOM_COLORS[0]);
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);

  const toggleConnector = (id: string) => {
    playTapSound(progress.soundEffects);
    const exists = enabledIds.includes(id);
    const nextIds = exists ? enabledIds.filter((x) => x !== id) : [...enabledIds, id];
    onUpdateProgress({ enabledConnectors: nextIds });
  };

  const handleAddCustom = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedUrl = urlTemplate.trim();

    if (!trimmedName) {
      setFormError('Please enter a name for the Bible app or site.');
      return;
    }
    // Validate safe URL scheme (allow https://, http://, or mobile app schemes like logos4://)
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmedUrl)) {
      setFormError('URL template must start with https:// (or an app scheme like youversion://).');
      return;
    }
    if (/^javascript:/i.test(trimmedUrl)) {
      setFormError('That URL scheme is not allowed.');
      return;
    }

    const record: CustomConnectorRecord = {
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmedName,
      shortName: trimmedName.split(/\s+/)[0].slice(0, 14),
      description: description.trim() || 'Custom Bible app or study tool connector.',
      urlTemplate: trimmedUrl,
      accent,
    };

    onUpdateProgress({
      customConnectors: [...customRecords, record],
      enabledConnectors: [...enabledIds, record.id],
    });
    playCorrectSound(progress.soundEffects);
    setName('');
    setUrlTemplate('');
    setDescription('');
    setFormError(null);
    setShowAddForm(false);
  };

  const handleDeleteCustom = (id: string) => {
    onUpdateProgress({
      customConnectors: customRecords.filter((c) => c.id !== id),
      enabledConnectors: enabledIds.filter((x) => x !== id),
    });
  };

  const handleDownloadCsv = () => {
    playCorrectSound(progress.soundEffects);
    const header = ['Day', 'Scheduled Date', 'Main Reading', 'Wisdom Reading', 'Verses', 'Completed', 'Completed On', 'Reflection'];
    const rows = READING_PLAN_2027.map((d) => {
      const done = progress.completedDays[d.day];
      const sched = getScheduledDateForDay(d.day, progress.schedule);
      const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;
      return [
        d.day,
        escape(sched.isBeforeStart ? d.dateStr : sched.isoDate),
        escape(d.main),
        escape(d.wisdom ?? ''),
        d.verses,
        done ? 'Yes' : 'No',
        done ? done.completedDate : '',
        escape(done?.reflection ?? ''),
      ].join(',');
    });

    const cfg = normalizeSchedule(progress.schedule);
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `WordPath-Bible-Progress-${cfg.startDate}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyMarkdown = async () => {
    const completedList = READING_PLAN_2027.filter((d) => Boolean(progress.completedDays[d.day]));
    const cfg = normalizeSchedule(progress.schedule);
    const startIdx = Math.max(0, Math.min(READING_PLAN_2027.length - 31, cfg.startDayNumber - 1));
    const lines = [
      `# WordPath — Bible Reading Plan (${completedList.length}/360 days)`,
      '',
      `Schedule start: ${cfg.startDate} (Day ${cfg.startDayNumber}) · Pace: ${cfg.pacePerDay}x`,
      `Next up: Day ${nextReadingDay.day} · ${nextReadingDay.main}${nextReadingDay.wisdom ? ` + ${nextReadingDay.wisdom}` : ''}`,
      '',
      ...READING_PLAN_2027.slice(startIdx, startIdx + 31).map((d) => {
        const mark = progress.completedDays[d.day] ? 'x' : ' ';
        const sched = getScheduledDateForDay(d.day, progress.schedule);
        return `- [${mark}] Day ${d.day} (${sched.dateStr}): ${d.main}${d.wisdom ? ` + ${d.wisdom}` : ''}`;
      }),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedMarkdown(true);
      playCorrectSound(progress.soundEffects);
      setTimeout(() => setCopiedMarkdown(false), 2000);
    } catch {
      // Clipboard may be unavailable
    }
  };

  const previewUrl = useMemo(() => {
    if (!urlTemplate.trim()) return '';
    return buildConnectorUrl(
      {
        id: 'preview',
        name: name || 'Preview',
        shortName: 'Preview',
        category: 'Custom',
        description: '',
        urlTemplate: urlTemplate.trim(),
        builtIn: false,
        accent,
      },
      nextReadingDay.main,
      progress.readerTranslation
    );
  }, [urlTemplate, name, accent, nextReadingDay.main, progress.readerTranslation]);

  return (
    <div className="w-full max-w-[740px] mx-auto pb-28 lg:pb-16">
      {/* Header Banner */}
      <div className="rounded-2xl bg-[#00CD9C] border-b-4 border-[#00A37C] p-6 text-white mb-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-white/90">
              {enabledIds.length} active · {progress.readerTranslation} default
            </p>
            <h1 className="font-display font-bold text-2xl sm:text-3xl mt-0.5">
              Bible App Connectors
            </h1>
            <p className="text-sm text-white/95 mt-1 max-w-lg">
              Choose which Bible apps and study tools appear inside your daily readings for instant one-tap handoffs — or add your own custom app URL.
            </p>
          </div>
          <button
            onClick={() => {
              playTapSound(progress.soundEffects);
              setShowAddForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-[#007559] border-b-4 border-black/15 font-display font-bold text-xs sm:text-sm btn-3d cursor-pointer whitespace-nowrap"
          >
            <Plus size={16} />
            Add custom app
          </button>
        </div>
      </div>

      {/* Custom Connector Builder Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddCustom}
          className="border-2 border-[#00CD9C] bg-[#E6FBF6]/50 rounded-2xl p-5 mb-6 space-y-4 animate-pop-in"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-lg text-[#00614A]">
              Connect a custom Bible app or study site
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="conn-name">
                App / Site name
              </label>
              <input
                id="conn-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Accordance, e-Sword, Church Bible"
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 bg-white focus:border-[#00CD9C] focus:outline-none text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="conn-desc">
                Short note (optional)
              </label>
              <input
                id="conn-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Audio commentary, interlinear, etc."
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 bg-white focus:border-[#00CD9C] focus:outline-none text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="conn-url">
              Deep link URL template
            </label>
            <input
              id="conn-url"
              type="text"
              value={urlTemplate}
              onChange={(e) => {
                setUrlTemplate(e.target.value);
                setFormError(null);
              }}
              placeholder="https://example.com/read?passage={refDash}&version={version}"
              className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 bg-white focus:border-[#00CD9C] focus:outline-none text-sm font-mono"
            />
            <p className="text-[11px] text-slate-600 mt-1.5 leading-relaxed">
              Placeholders: <code>{'{refDash}'}</code>, <code>{'{book}'}</code>, <code>{'{usfm}'}</code>,{' '}
              <code>{'{chapter}'}</code>, <code>{'{version}'}</code>
            </p>
            {previewUrl && (
              <p className="text-[11px] font-semibold text-[#007559] mt-1 truncate">
                Preview for Day {nextReadingDay.day}: {previewUrl}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-600 mr-1">Badge color</span>
            {CUSTOM_COLORS.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => setAccent(c)}
                className={`w-6 h-6 rounded-full cursor-pointer ${
                  accent === c ? 'ring-2 ring-offset-2 ring-slate-700' : ''
                }`}
                style={{ backgroundColor: c }}
                aria-label={`Select color ${c}`}
              />
            ))}
          </div>

          {formError && (
            <p className="text-xs font-bold text-[#B82828]">{formError}</p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setFormError(null);
              }}
              className="px-4 py-2 rounded-xl border-2 border-slate-200 bg-white text-xs font-bold text-slate-600 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#58CC02] border-b-4 border-[#46A302] text-white font-display font-bold text-xs btn-3d cursor-pointer"
            >
              Save connector
            </button>
          </div>
        </form>
      )}

      {/* Built-in & Custom Connector Cards */}
      <div className="grid sm:grid-cols-2 gap-3.5 mb-8">
        {allConnectors.map((conn) => {
          const isEnabled = enabledIds.includes(conn.id);
          const testUrl = buildConnectorUrl(
            conn,
            nextReadingDay.main,
            progress.readerTranslation
          );

          return (
            <article
              key={conn.id}
              className={`border-2 rounded-2xl p-4 bg-white flex flex-col justify-between gap-3.5 transition-colors ${
                isEnabled ? 'border-[#58CC02]' : 'border-slate-200'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                      style={{
                        backgroundColor: conn.accent,
                        borderBottom: '3px solid rgba(0,0,0,0.2)',
                      }}
                    >
                      <Plug size={18} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display font-bold text-base text-slate-900 truncate">
                        {conn.name}
                      </h3>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {conn.category}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => toggleConnector(conn.id)}
                    aria-label={isEnabled ? `Disable ${conn.name}` : `Enable ${conn.name}`}
                    className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                      isEnabled ? 'bg-[#58CC02]' : 'bg-slate-200'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                        isEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <p className="text-xs text-slate-600 mt-3 leading-relaxed">
                  {conn.description}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
                <a
                  href={testUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1CB0F6] hover:text-[#1899D6] whitespace-nowrap"
                >
                  <ExternalLink size={13} />
                  Open Day {nextReadingDay.day}
                </a>

                {!conn.builtIn ? (
                  <button
                    onClick={() => handleDeleteCustom(conn.id)}
                    aria-label={`Remove ${conn.name}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-[#FF4B4B] hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                ) : (
                  <span className="text-[11px] font-bold text-slate-400">
                    {isEnabled ? 'Shown in reader' : 'Hidden'}
                  </span>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Sync / Export to External Notes & Study Apps */}
      <section className="border-2 border-slate-200 rounded-2xl p-5 bg-white">
        <h2 className="font-display font-bold text-lg text-slate-900 flex items-center gap-2 mb-1">
          <Link2 size={18} className="text-[#1CB0F6]" />
          Export plan &amp; reflections to other apps
        </h2>
        <p className="text-xs text-slate-500 mb-4 leading-relaxed">
          Move your 2027 reading progress, dates, and saved journal notes into spreadsheets, Notion, Obsidian, Logos, or a church group tracker anytime.
        </p>

        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1CB0F6] border-b-4 border-[#1899D6] text-white font-display font-bold text-xs btn-3d cursor-pointer whitespace-nowrap"
          >
            <Download size={14} />
            Export CSV (360 days)
          </button>

          <button
            onClick={handleCopyMarkdown}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border-2 border-slate-200 border-b-4 text-slate-700 font-display font-bold text-xs btn-3d cursor-pointer hover:bg-slate-50 whitespace-nowrap"
          >
            {copiedMarkdown ? (
              <Check size={14} className="text-[#58CC02]" />
            ) : (
              <Copy size={14} />
            )}
            {copiedMarkdown ? 'Copied checklist!' : 'Copy Markdown checklist'}
          </button>
        </div>
      </section>
    </div>
  );
}
