import { DragEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  BookPlus,
  CalendarClock,
  Download,
  ExternalLink,
  FileText,
  FileUp,
  Library,
  Minus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { PDF_PLAN_URL } from '../data/readingPlan2027';
import { LibraryItem, LibraryItemKind } from '../types';
import {
  deleteLibraryItem,
  formatFileSize,
  getAllLibraryItems,
  getLibraryBlob,
  saveLibraryItem,
} from '../utils/libraryDb';
import { getLibraryBookPaceSummary } from '../utils/schedule';
import { playCorrectSound, playTapSound } from '../utils/sound';

interface LibraryViewProps {
  soundEffects: boolean;
  onLogReadingSession: (xpAmount: number) => void;
}

const BOOK_COLORS = [
  '#58CC02',
  '#1CB0F6',
  '#CE82FF',
  '#FF9600',
  '#FF4B4B',
  '#00CD9C',
  '#2B70C9',
];

const SUGGESTED_TOPICS = [
  'Faith & Devotional',
  'History',
  'Science',
  'Biography',
  'Business',
  'Fiction',
  'Study Notes',
  'Self-Growth',
  'Other',
];

function inferKindFromFile(file: File): LibraryItemKind {
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    return 'pdf';
  }
  return 'file';
}

function stripExtension(name: string): string {
  return name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
}

export function LibraryView({ soundEffects, onLogReadingSession }: LibraryViewProps) {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | LibraryItemKind>('all');
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [isDragging, setIsDragging] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Reader modal state
  const [activeReaderItem, setActiveReaderItem] = useState<LibraryItem | null>(null);
  const [readerBlobUrl, setReaderBlobUrl] = useState<string | null>(null);
  const [readerTextContent, setReaderTextContent] = useState<string | null>(null);
  const [readerNotesDraft, setReaderNotesDraft] = useState('');

  // Add Book / File form state
  const [formKind, setFormKind] = useState<LibraryItemKind>('book');
  const [formTitle, setFormTitle] = useState('');
  const [formAuthor, setFormAuthor] = useState('');
  const [formTopic, setFormTopic] = useState('Self-Growth');
  const [formExternalUrl, setFormExternalUrl] = useState('');
  const [formTotalUnits, setFormTotalUnits] = useState(12);
  const [formUnitLabel, setFormUnitLabel] = useState<'chapters' | 'pages' | 'sections'>('chapters');
  const [formDailyGoal, setFormDailyGoal] = useState(1);
  const [formTargetStart, setFormTargetStart] = useState('');
  const [formTargetFinish, setFormTargetFinish] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formColor, setFormColor] = useState(BOOK_COLORS[1]);
  const [formFile, setFormFile] = useState<File | null>(null);

  // Edit schedule modal state for existing items
  const [editingScheduleItem, setEditingScheduleItem] = useState<LibraryItem | null>(null);
  const [editTotalUnits, setEditTotalUnits] = useState(12);
  const [editDailyGoal, setEditDailyGoal] = useState(1);
  const [editTargetStart, setEditTargetStart] = useState('');
  const [editTargetFinish, setEditTargetFinish] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const modalFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let mounted = true;
    getAllLibraryItems().then((loaded) => {
      if (mounted) {
        setItems(loaded);
        setLoading(false);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Cleanup blob URL when reader closes
  useEffect(() => {
    return () => {
      if (readerBlobUrl) {
        URL.revokeObjectURL(readerBlobUrl);
      }
    };
  }, [readerBlobUrl]);

  const showToastMessage = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const availableTopics = useMemo(() => {
    const set = new Set<string>();
    items.forEach((it) => {
      if (it.topic) set.add(it.topic);
    });
    return Array.from(set).sort();
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (kindFilter !== 'all' && it.kind !== kindFilter) return false;
      if (topicFilter !== 'all' && it.topic !== topicFilter) return false;
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
        it.author.toLowerCase().includes(q) ||
        it.topic.toLowerCase().includes(q) ||
        (it.fileName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [items, search, kindFilter, topicFilter]);

  const handleQuickUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const added: LibraryItem[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const kind = inferKindFromFile(file);
      const id = `lib_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 7)}`;
      const item: LibraryItem = {
        id,
        title: stripExtension(file.name) || file.name,
        author: 'Uploaded file',
        topic: kind === 'pdf' ? 'Study Notes' : 'Other',
        kind,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        fileSize: file.size,
        totalUnits: kind === 'pdf' ? 20 : 1,
        unitLabel: kind === 'pdf' ? 'pages' : 'sections',
        completedUnits: 0,
        color: BOOK_COLORS[(items.length + i) % BOOK_COLORS.length],
        addedAt: new Date().toISOString(),
        hasBlob: true,
      };
      await saveLibraryItem(item, file);
      added.push(item);
    }

    setItems((prev) => [...added, ...prev]);
    playCorrectSound(soundEffects);
    showToastMessage(
      added.length === 1
        ? `Added "${added[0].title}" to your library`
        : `Added ${added.length} files to your library`
    );
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    await handleQuickUploadFiles(e.dataTransfer.files);
  };

  const resetAddForm = () => {
    setFormKind('book');
    setFormTitle('');
    setFormAuthor('');
    setFormTopic('Self-Growth');
    setFormExternalUrl('');
    setFormTotalUnits(12);
    setFormUnitLabel('chapters');
    setFormDailyGoal(1);
    setFormTargetStart('');
    setFormTargetFinish('');
    setFormNotes('');
    setFormColor(BOOK_COLORS[Math.floor(Math.random() * BOOK_COLORS.length)]);
    setFormFile(null);
  };

  const handleOpenEditSchedule = (item: LibraryItem) => {
    playTapSound(soundEffects);
    setEditingScheduleItem(item);
    setEditTotalUnits(item.totalUnits);
    setEditDailyGoal(item.dailyUnitsGoal ?? 1);
    setEditTargetStart(item.targetStartDate ?? '');
    setEditTargetFinish(item.targetFinishDate ?? '');
  };

  const handleSaveEditedSchedule = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingScheduleItem) return;
    const nextTotal = Math.max(1, Number(editTotalUnits) || 1);
    const nextDaily = Math.max(0.25, Number(editDailyGoal) || 1);
    const updated: LibraryItem = {
      ...editingScheduleItem,
      totalUnits: nextTotal,
      completedUnits: Math.min(editingScheduleItem.completedUnits, nextTotal),
      dailyUnitsGoal: nextDaily,
      targetStartDate: editTargetStart || undefined,
      targetFinishDate: editTargetFinish || undefined,
    };
    await saveLibraryItem(updated);
    setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
    if (activeReaderItem?.id === updated.id) {
      setActiveReaderItem(updated);
    }
    setEditingScheduleItem(null);
    playCorrectSound(soundEffects);
    showToastMessage(`Updated pace for "${updated.title}"`);
  };

  const handleCreateItem = async (e: FormEvent) => {
    e.preventDefault();
    const finalTitle = formTitle.trim() || (formFile ? stripExtension(formFile.name) : '');
    if (!finalTitle) return;

    const id = `lib_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const inferredKind: LibraryItemKind = formFile ? inferKindFromFile(formFile) : formKind;
    const item: LibraryItem = {
      id,
      title: finalTitle,
      author: formAuthor.trim() || (formFile ? 'Uploaded file' : 'Independent'),
      topic: formTopic.trim() || 'Other',
      kind: inferredKind,
      fileName: formFile?.name,
      mimeType: formFile?.type || (formFile ? 'application/octet-stream' : undefined),
      fileSize: formFile?.size,
      externalUrl: formExternalUrl.trim() || undefined,
      totalUnits: Math.max(1, Number(formTotalUnits) || 1),
      unitLabel: formUnitLabel,
      completedUnits: 0,
      dailyUnitsGoal: Math.max(0.25, Number(formDailyGoal) || 1),
      targetStartDate: formTargetStart || undefined,
      targetFinishDate: formTargetFinish || undefined,
      notes: formNotes.trim() || undefined,
      color: formColor,
      addedAt: new Date().toISOString(),
      hasBlob: Boolean(formFile),
    };

    await saveLibraryItem(item, formFile ?? undefined);
    setItems((prev) => [item, ...prev]);
    playCorrectSound(soundEffects);
    setShowAddModal(false);
    resetAddForm();
    showToastMessage(`Added "${item.title}" to your library`);
  };

  const handleUpdateUnits = async (item: LibraryItem, delta: number) => {
    const nextUnits = Math.max(0, Math.min(item.totalUnits, item.completedUnits + delta));
    if (nextUnits === item.completedUnits) return;
    const updated: LibraryItem = {
      ...item,
      completedUnits: nextUnits,
      lastReadAt: new Date().toISOString(),
    };
    await saveLibraryItem(updated);
    setItems((prev) => prev.map((it) => (it.id === item.id ? updated : it)));
    if (activeReaderItem?.id === item.id) {
      setActiveReaderItem(updated);
    }

    if (delta > 0) {
      playCorrectSound(soundEffects);
      onLogReadingSession(15);
      showToastMessage(`Progress saved · +15 XP`);
    } else {
      playTapSound(soundEffects);
    }
  };

  const handleOpenReader = async (item: LibraryItem) => {
    playTapSound(soundEffects);
    if (readerBlobUrl) {
      URL.revokeObjectURL(readerBlobUrl);
      setReaderBlobUrl(null);
    }
    setReaderTextContent(null);
    setReaderNotesDraft(item.notes ?? '');
    setActiveReaderItem(item);

    if (item.hasBlob) {
      const blob = await getLibraryBlob(item.id);
      if (blob) {
        const isText =
          blob.type.startsWith('text/') ||
          /\.(txt|md|csv|json|log)$/i.test(item.fileName ?? '');
        if (isText) {
          const text = await blob.text();
          setReaderTextContent(text.slice(0, 120000));
        } else {
          setReaderBlobUrl(URL.createObjectURL(blob));
        }
      }
    }
  };

  const handleDownloadItem = async (item: LibraryItem) => {
    const blob = await getLibraryBlob(item.id);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = item.fileName || item.title;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSaveReaderNotes = async () => {
    if (!activeReaderItem) return;
    const updated: LibraryItem = {
      ...activeReaderItem,
      notes: readerNotesDraft.trim() || undefined,
      lastReadAt: new Date().toISOString(),
    };
    await saveLibraryItem(updated);
    setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
    setActiveReaderItem(updated);
    playCorrectSound(soundEffects);
    showToastMessage('Notes saved');
  };

  const handleDelete = async (id: string) => {
    await deleteLibraryItem(id);
    setItems((prev) => prev.filter((it) => it.id !== id));
    setConfirmDeleteId(null);
    if (activeReaderItem?.id === id) {
      setActiveReaderItem(null);
    }
    showToastMessage('Removed from library');
  };

  const closeReader = () => {
    if (readerBlobUrl) {
      URL.revokeObjectURL(readerBlobUrl);
      setReaderBlobUrl(null);
    }
    setReaderTextContent(null);
    setActiveReaderItem(null);
  };

  return (
    <div className="w-full max-w-[760px] mx-auto pb-28 lg:pb-16">
      {/* Header Banner */}
      <div className="rounded-2xl bg-[#CE82FF] border-b-4 border-[#A568CC] p-6 text-white mb-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-white/90">Any topic · Any source</p>
            <h1 className="font-display font-bold text-2xl sm:text-3xl mt-0.5">
              Personal Library
            </h1>
            <p className="text-sm text-white/95 mt-1">
              Add your own PDFs, documents, study notes, or any book to read and track streaks together.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                playTapSound(soundEffects);
                setFormKind('book');
                setShowAddModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-[#763A9E] border-b-4 border-black/15 font-display font-bold text-sm btn-3d cursor-pointer whitespace-nowrap"
            >
              <BookPlus size={17} />
              Add Book or File
            </button>
          </div>
        </div>
      </div>

      {/* Drag & Drop Quick Upload Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-2xl border-2 border-dashed p-5 mb-6 text-center transition-colors ${
          isDragging
            ? 'border-[#1CB0F6] bg-[#EAF8FF]'
            : 'border-slate-300 bg-slate-50/70 hover:bg-slate-50'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.txt,.md,.epub,.doc,.docx,.csv,.rtf,.json,application/pdf,text/*"
          onChange={(e) => {
            handleQuickUploadFiles(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />
        <FileUp size={26} className="mx-auto text-[#1CB0F6] mb-2" />
        <p className="text-sm font-bold text-slate-800">
          Drop PDFs, text files, or documents here
        </p>
        <p className="text-xs text-slate-500 mt-0.5">
          Stored privately inside your browser — read PDFs and notes right inside WordPath.
        </p>
        <button
          onClick={() => fileInputRef.current?.click()}
          className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border-2 border-slate-200 border-b-4 text-xs font-bold text-slate-700 hover:bg-slate-50 btn-3d cursor-pointer"
        >
          <Plus size={14} />
          Choose files from device
        </button>
      </div>

      {/* Toast Feedback */}
      {toast && (
        <div className="mb-4 rounded-xl bg-[#F0FDE4] border-2 border-[#58CC02] px-4 py-2.5 text-xs font-bold text-[#2F6A00]">
          {toast}
        </div>
      )}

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
              placeholder="Search title, author, topic, or filename..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm"
            />
          </div>

          {availableTopics.length > 0 && (
            <select
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              aria-label="Filter by topic"
              className="px-3.5 py-2.5 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm font-semibold text-slate-700 bg-white cursor-pointer"
            >
              <option value="all">All topics</option>
              {availableTopics.map((topic) => (
                <option key={topic} value={topic}>
                  {topic}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
          {(
            [
              ['all', 'All'],
              ['pdf', 'PDFs'],
              ['book', 'Books'],
              ['file', 'Files'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setKindFilter(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                kindFilter === id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Pinned Core Plan PDF */}
      <div className="mb-4 border-2 border-[#B7EC85] bg-[#F6FDF0] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-14 rounded-xl bg-[#58CC02] border-b-4 border-[#46A302] flex items-center justify-center text-white shrink-0">
            <BookOpen size={22} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#3F9600]">
              Core Plan · PDF · Faith &amp; Devotional
            </div>
            <h2 className="font-display font-bold text-base text-slate-900 truncate">
              The Bible in a Year 2027 (NKJV)
            </h2>
            <p className="text-xs text-slate-500">
              Complete 66-Book Balanced Plan · Jan 1 – Dec 26, 2027 (360 days)
            </p>
          </div>
        </div>
        <a
          href={PDF_PLAN_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="px-4 py-2 rounded-xl bg-white border-2 border-[#8EE04F] border-b-4 text-xs font-bold text-[#367A00] hover:bg-[#F0FDE4] btn-3d whitespace-nowrap"
        >
          Open PDF
        </a>
      </div>

      {/* Custom Library Grid */}
      {loading ? (
        <div className="py-12 text-center text-sm text-slate-400">Loading your library...</div>
      ) : filteredItems.length === 0 ? (
        <div className="border-2 border-slate-200 rounded-2xl p-8 text-center">
          <Library size={30} className="mx-auto text-slate-300 mb-2" />
          <p className="font-display font-bold text-base text-slate-700">
            {items.length === 0
              ? 'Your custom shelf is empty'
              : 'No items match that filter'}
          </p>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            {items.length === 0
              ? 'Upload any PDF, study file, article, or add any book you are reading—history, science, fiction, business, or theology.'
              : 'Try clearing your search or topic filter.'}
          </p>
          {items.length === 0 && (
            <button
              onClick={() => setShowAddModal(true)}
              className="mt-4 px-5 py-2.5 rounded-xl bg-[#58CC02] border-b-4 border-[#46A302] text-white font-display font-bold text-sm btn-3d cursor-pointer"
            >
              Add your first book
            </button>
          )}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {filteredItems.map((item) => {
            const pct = Math.min(100, Math.round((item.completedUnits / item.totalUnits) * 100));
            const paceSummary = getLibraryBookPaceSummary(
              item.totalUnits,
              item.completedUnits,
              item.unitLabel,
              item.targetFinishDate,
              item.dailyUnitsGoal,
              item.targetStartDate
            );
            return (
              <article
                key={item.id}
                className="border-2 border-slate-200 rounded-2xl p-4 bg-white flex flex-col justify-between gap-3.5"
              >
                <div>
                  <div className="flex items-start gap-3">
                    <div
                      className="w-12 h-14 rounded-xl flex items-center justify-center text-white shrink-0"
                      style={{
                        backgroundColor: item.color,
                        borderBottom: '4px solid rgba(0,0,0,0.18)',
                      }}
                    >
                      {item.kind === 'book' ? (
                        <BookOpen size={22} />
                      ) : (
                        <FileText size={22} />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-bold text-slate-500 truncate">
                        {item.kind.toUpperCase()} · {item.topic}
                        {item.fileSize ? ` · ${formatFileSize(item.fileSize)}` : ''}
                      </div>
                      <h3 className="font-display font-bold text-base text-slate-900 leading-snug line-clamp-2 mt-0.5">
                        {item.title}
                      </h3>
                      <p className="text-xs text-slate-500 truncate">{item.author}</p>
                    </div>
                  </div>

                  {/* Reading Progress */}
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-600 mb-1.5 tabular-nums">
                      <span>
                        {item.completedUnits} of {item.totalUnits} {item.unitLabel}
                      </span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-transform duration-300 origin-left"
                        style={{
                          backgroundColor: item.color,
                          transform: `scaleX(${Math.max(pct / 100, item.completedUnits > 0 ? 0.04 : 0)})`,
                        }}
                      />
                    </div>
                    {paceSummary && (
                      <p className="mt-1.5 text-[11px] font-semibold text-slate-500 flex items-center gap-1 tabular-nums">
                        <CalendarClock size={12} className="text-[#1CB0F6] shrink-0" />
                        <span className="truncate">{paceSummary}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Action Row */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleUpdateUnits(item, -1)}
                      disabled={item.completedUnits <= 0}
                      aria-label={`Decrease progress for ${item.title}`}
                      className="w-8 h-8 rounded-lg border-2 border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-35 cursor-pointer"
                    >
                      <Minus size={14} />
                    </button>
                    <button
                      onClick={() => handleUpdateUnits(item, 1)}
                      disabled={item.completedUnits >= item.totalUnits}
                      className="px-2.5 h-8 rounded-lg bg-[#F0FDE4] border-2 border-[#B7EC85] text-xs font-bold text-[#367A00] hover:bg-[#E2FAD0] disabled:opacity-40 cursor-pointer flex items-center gap-1 whitespace-nowrap"
                    >
                      <Plus size={13} />
                      Log +1
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleOpenEditSchedule(item)}
                      aria-label={`Adjust pace for ${item.title}`}
                      title="Adjust pace & target finish date"
                      className="w-8 h-8 rounded-lg text-slate-400 hover:text-[#1CB0F6] hover:bg-[#EAF8FF] flex items-center justify-center cursor-pointer"
                    >
                      <CalendarClock size={15} />
                    </button>
                    <button
                      onClick={() => handleOpenReader(item)}
                      className="px-3 h-8 rounded-lg bg-[#1CB0F6] border-b-[3px] border-[#1899D6] text-white text-xs font-bold btn-3d cursor-pointer whitespace-nowrap"
                    >
                      Open
                    </button>
                    {confirmDeleteId === item.id ? (
                      <button
                        onClick={() => handleDelete(item.id)}
                        className="px-2.5 h-8 rounded-lg bg-[#FF4B4B] text-white text-xs font-bold cursor-pointer"
                      >
                        Delete
                      </button>
                    ) : (
                      <button
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label={`Remove ${item.title}`}
                        className="w-8 h-8 rounded-lg text-slate-400 hover:text-[#FF4B4B] hover:bg-red-50 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add Book / PDF / File Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 animate-pop-in">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display font-bold text-2xl text-slate-900">
                Add to your library
              </h2>
              <button
                onClick={() => {
                  setShowAddModal(false);
                  resetAddForm();
                }}
                aria-label="Close modal"
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateItem} className="space-y-4">
              {/* Type Selector */}
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['book', 'Book'],
                    ['pdf', 'PDF'],
                    ['file', 'File / Note'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    type="button"
                    key={k}
                    onClick={() => setFormKind(k)}
                    className={`py-2.5 rounded-xl border-2 border-b-4 text-xs font-bold btn-3d cursor-pointer ${
                      formKind === k
                        ? 'bg-[#EAF8FF] border-[#1CB0F6] text-[#0E72A4]'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Optional file attachment */}
              <div>
                <input
                  ref={modalFileInputRef}
                  type="file"
                  accept=".pdf,.txt,.md,.epub,.doc,.docx,.csv,.rtf,.json,application/pdf,text/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    setFormFile(f);
                    if (f && !formTitle.trim()) {
                      setFormTitle(stripExtension(f.name));
                    }
                    if (f) {
                      const detected = inferKindFromFile(f);
                      setFormKind(detected);
                      if (detected === 'pdf') setFormUnitLabel('pages');
                    }
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => modalFileInputRef.current?.click()}
                  className="w-full py-3 px-4 rounded-xl border-2 border-dashed border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer flex items-center justify-center gap-2"
                >
                  <FileUp size={16} className="text-[#1CB0F6]" />
                  {formFile
                    ? `${formFile.name} (${formatFileSize(formFile.size)})`
                    : 'Attach PDF or file (optional)'}
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="lib-title">
                  Title
                </label>
                <input
                  id="lib-title"
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Atomic Habits, Mere Christianity, Physics Notes..."
                  className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="lib-author">
                    Author / Source
                  </label>
                  <input
                    id="lib-author"
                    type="text"
                    value={formAuthor}
                    onChange={(e) => setFormAuthor(e.target.value)}
                    placeholder="Author, website, or class"
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="lib-topic">
                    Topic / Category
                  </label>
                  <input
                    id="lib-topic"
                    type="text"
                    list="library-topics"
                    value={formTopic}
                    onChange={(e) => setFormTopic(e.target.value)}
                    placeholder="Any topic..."
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm"
                  />
                  <datalist id="library-topics">
                    {SUGGESTED_TOPICS.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="lib-units">
                    Total length
                  </label>
                  <input
                    id="lib-units"
                    type="number"
                    min={1}
                    max={5000}
                    value={formTotalUnits}
                    onChange={(e) => setFormTotalUnits(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="lib-unit-label">
                    Unit
                  </label>
                  <select
                    id="lib-unit-label"
                    value={formUnitLabel}
                    onChange={(e) =>
                      setFormUnitLabel(e.target.value as 'chapters' | 'pages' | 'sections')
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm bg-white"
                  >
                    <option value="chapters">Chapters</option>
                    <option value="pages">Pages</option>
                    <option value="sections">Sections</option>
                  </select>
                </div>
              </div>

              {/* Flexible Pace & Target Dates */}
              <div className="space-y-3 p-3.5 rounded-2xl bg-[#F7FCFF] border-2 border-[#D4EEFF]">
                <div>
                  <label className="block text-xs font-bold text-[#0E72A4] mb-1" htmlFor="lib-daily-goal">
                    Daily goal ({formUnitLabel}/day)
                  </label>
                  <input
                    id="lib-daily-goal"
                    type="number"
                    step="0.5"
                    min={0.5}
                    max={500}
                    value={formDailyGoal}
                    onChange={(e) => setFormDailyGoal(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border-2 border-slate-200 bg-white focus:border-[#1CB0F6] focus:outline-none text-sm tabular-nums"
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#0E72A4] mb-1" htmlFor="lib-target-start">
                      Start date (optional)
                    </label>
                    <input
                      id="lib-target-start"
                      type="date"
                      value={formTargetStart}
                      onChange={(e) => setFormTargetStart(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border-2 border-slate-200 bg-white focus:border-[#1CB0F6] focus:outline-none text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#0E72A4] mb-1" htmlFor="lib-target-finish">
                      Target finish (optional)
                    </label>
                    <input
                      id="lib-target-finish"
                      type="date"
                      value={formTargetFinish}
                      onChange={(e) => setFormTargetFinish(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border-2 border-slate-200 bg-white focus:border-[#1CB0F6] focus:outline-none text-sm"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="lib-url">
                  External link (optional)
                </label>
                <input
                  id="lib-url"
                  type="url"
                  value={formExternalUrl}
                  onChange={(e) => setFormExternalUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="lib-notes">
                  Notes (optional)
                </label>
                <textarea
                  id="lib-notes"
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Why you want to read this, key takeaways, or reading schedule..."
                  className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm resize-none"
                />
              </div>

              {/* Cover color picker */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-600 mr-1">Color</span>
                {BOOK_COLORS.map((c) => (
                  <button
                    type="button"
                    key={c}
                    onClick={() => setFormColor(c)}
                    aria-label={`Select color ${c}`}
                    className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                      formColor === c ? 'ring-2 ring-offset-2 ring-slate-700 scale-110' : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    resetAddForm();
                  }}
                  className="px-4 py-2.5 rounded-xl border-2 border-slate-200 text-sm font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-[#58CC02] border-b-4 border-[#46A302] text-white font-display font-bold text-sm btn-3d cursor-pointer"
                >
                  Save to Library
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Adjust Schedule / Pace Modal for Existing Library Item */}
      {editingScheduleItem && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md p-6 animate-pop-in">
            <div className="flex items-center justify-between mb-4">
              <div className="min-w-0">
                <h2 className="font-display font-bold text-xl text-slate-900">
                  Adjust reading pace
                </h2>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  {editingScheduleItem.title}
                </p>
              </div>
              <button
                onClick={() => setEditingScheduleItem(null)}
                aria-label="Close pace adjuster"
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveEditedSchedule} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="edit-total-units">
                    Total {editingScheduleItem.unitLabel}
                  </label>
                  <input
                    id="edit-total-units"
                    type="number"
                    min={1}
                    max={5000}
                    value={editTotalUnits}
                    onChange={(e) => setEditTotalUnits(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="edit-daily-goal">
                    Daily goal
                  </label>
                  <input
                    id="edit-daily-goal"
                    type="number"
                    step="0.5"
                    min={0.5}
                    max={500}
                    value={editDailyGoal}
                    onChange={(e) => setEditDailyGoal(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700" htmlFor="edit-target-start">
                      Start date (optional)
                    </label>
                    {editTargetStart && (
                      <button
                        type="button"
                        onClick={() => setEditTargetStart('')}
                        className="text-[11px] font-bold text-[#1CB0F6] hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <input
                    id="edit-target-start"
                    type="date"
                    value={editTargetStart}
                    onChange={(e) => setEditTargetStart(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700" htmlFor="edit-target-finish">
                      Finish date (optional)
                    </label>
                    {editTargetFinish && (
                      <button
                        type="button"
                        onClick={() => setEditTargetFinish('')}
                        className="text-[11px] font-bold text-[#1CB0F6] hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <input
                    id="edit-target-finish"
                    type="date"
                    value={editTargetFinish}
                    onChange={(e) => setEditTargetFinish(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none text-sm"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-[#F0FDE4] border border-[#B7EC85] px-3.5 py-2.5 text-xs font-bold text-[#2F6A00] tabular-nums">
                {getLibraryBookPaceSummary(
                  Math.max(1, Number(editTotalUnits) || 1),
                  Math.min(editingScheduleItem.completedUnits, Math.max(1, Number(editTotalUnits) || 1)),
                  editingScheduleItem.unitLabel,
                  editTargetFinish || undefined,
                  Math.max(0.25, Number(editDailyGoal) || 1),
                  editTargetStart || undefined
                ) ?? 'Set a daily goal or target dates to see your pace.'}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingScheduleItem(null)}
                  className="px-4 py-2 rounded-xl border-2 border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#58CC02] border-b-4 border-[#46A302] text-white font-display font-bold text-xs btn-3d cursor-pointer"
                >
                  Save schedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* In-App Reader Modal for PDFs, Text Files & Book Notes */}
      {activeReaderItem && (
        <div className="fixed inset-0 z-50 bg-white flex flex-col">
          <header className="border-b-2 border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
            <div className="min-w-0 flex items-center gap-3">
              <button
                onClick={closeReader}
                aria-label="Close reader"
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X size={22} />
              </button>
              <div className="min-w-0">
                <h2 className="font-display font-bold text-base sm:text-lg text-slate-900 truncate">
                  {activeReaderItem.title}
                </h2>
                <p className="text-xs text-slate-500 truncate tabular-nums">
                  {activeReaderItem.topic} · {activeReaderItem.completedUnits}/
                  {activeReaderItem.totalUnits} {activeReaderItem.unitLabel}
                  {(() => {
                    const summary = getLibraryBookPaceSummary(
                      activeReaderItem.totalUnits,
                      activeReaderItem.completedUnits,
                      activeReaderItem.unitLabel,
                      activeReaderItem.targetFinishDate,
                      activeReaderItem.dailyUnitsGoal,
                      activeReaderItem.targetStartDate
                    );
                    return summary ? ` · ${summary}` : '';
                  })()}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {activeReaderItem.hasBlob && (
                <button
                  onClick={() => handleDownloadItem(activeReaderItem)}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border-2 border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Download size={14} />
                  Download
                </button>
              )}
              {activeReaderItem.externalUrl && (
                <a
                  href={activeReaderItem.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#EAF8FF] border-2 border-[#BAE6FD] text-xs font-bold text-[#0E72A4]"
                >
                  <ExternalLink size={14} />
                  Open link
                </a>
              )}
              <button
                onClick={() => handleUpdateUnits(activeReaderItem, 1)}
                disabled={activeReaderItem.completedUnits >= activeReaderItem.totalUnits}
                className="px-3.5 py-2 rounded-xl bg-[#58CC02] border-b-[3px] border-[#46A302] text-white text-xs font-bold btn-3d cursor-pointer disabled:opacity-45 whitespace-nowrap"
              >
                +1 {activeReaderItem.unitLabel.slice(0, -1)} (+15 XP)
              </button>
            </div>
          </header>

          <div className="flex-1 overflow-hidden grid lg:grid-cols-[1fr_320px]">
            {/* Main Viewer Pane */}
            <div className="h-full overflow-y-auto bg-slate-100 flex flex-col">
              {readerBlobUrl && activeReaderItem.kind === 'pdf' ? (
                <iframe
                  src={readerBlobUrl}
                  title={activeReaderItem.title}
                  className="w-full h-full min-h-[500px] border-0 bg-white"
                />
              ) : readerTextContent !== null ? (
                <div className="max-w-3xl mx-auto w-full p-6 sm:p-10 bg-white min-h-full">
                  <pre className="whitespace-pre-wrap font-sans text-sm sm:text-base text-slate-800 leading-relaxed">
                    {readerTextContent}
                  </pre>
                </div>
              ) : readerBlobUrl ? (
                <div className="m-auto text-center p-8">
                  <FileText size={40} className="mx-auto text-slate-400 mb-3" />
                  <p className="font-display font-bold text-lg text-slate-800">
                    {activeReaderItem.fileName}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 mb-4">
                    This file type cannot be previewed inline, but it is saved safely in your library.
                  </p>
                  <button
                    onClick={() => handleDownloadItem(activeReaderItem)}
                    className="px-5 py-2.5 rounded-xl bg-[#1CB0F6] border-b-4 border-[#1899D6] text-white text-sm font-bold btn-3d cursor-pointer"
                  >
                    Download file
                  </button>
                </div>
              ) : (
                <div className="m-auto max-w-md text-center p-8">
                  <div
                    className="w-20 h-24 rounded-2xl mx-auto mb-4 flex items-center justify-center text-white"
                    style={{
                      backgroundColor: activeReaderItem.color,
                      borderBottom: '5px solid rgba(0,0,0,0.18)',
                    }}
                  >
                    <BookOpen size={36} />
                  </div>
                  <h3 className="font-display font-bold text-2xl text-slate-900">
                    {activeReaderItem.title}
                  </h3>
                  <p className="text-sm text-slate-500 mt-1">{activeReaderItem.author}</p>
                  <p className="text-xs text-slate-500 mt-4 leading-relaxed">
                    Track your progress with the button in the top bar and capture your notes or quotes on the right. Every reading session adds +15 XP to your daily habit.
                  </p>
                </div>
              )}
            </div>

            {/* Notes Sidebar */}
            <aside className="border-t-2 lg:border-t-0 lg:border-l-2 border-slate-200 bg-white p-5 flex flex-col">
              <h3 className="font-display font-bold text-base text-slate-900 mb-2">
                Reading Notes
              </h3>
              <textarea
                value={readerNotesDraft}
                onChange={(e) => setReaderNotesDraft(e.target.value)}
                placeholder="Write highlights, quotes, questions, or summaries..."
                className="flex-1 min-h-[160px] w-full rounded-2xl border-2 border-slate-200 focus:border-[#1CB0F6] focus:outline-none p-3.5 text-sm text-slate-800 resize-none"
              />
              <button
                onClick={handleSaveReaderNotes}
                className="mt-3 w-full py-2.5 rounded-xl bg-[#58CC02] border-b-4 border-[#46A302] text-white font-display font-bold text-sm btn-3d cursor-pointer"
              >
                Save notes
              </button>
            </aside>
          </div>
        </div>
      )}
    </div>
  );
}
