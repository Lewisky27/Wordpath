import {
  CachedBiblePassage,
  getCachedPassage,
  saveCachedPassage,
} from './bibleCacheDb';

export interface BibleSearchResult {
  reference: string;
  book: string;
  chapter: number;
  verseRange: string;
  text: string;
  relevanceNote: string;
}

export interface BibleSearchResponse {
  query: string;
  translation: string;
  summary: string;
  results: BibleSearchResult[];
}

export async function searchBibleVerses(
  query: string,
  translation: string
): Promise<BibleSearchResponse> {
  const res = await fetch('/api/bible/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, translation }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Failed to search Bible verses.');
  }
  return data as BibleSearchResponse;
}

/**
 * Loads a passage from the offline IndexedDB library first (instant & offline-safe).
 * If missing and online, fetches via our server-side Gemini Bible model and automatically caches it offline!
 */
export async function loadBiblePassage(
  reference: string,
  translation: string,
  forceRefresh = false
): Promise<{ passage: CachedBiblePassage; fromOfflineCache: boolean }> {
  if (!forceRefresh) {
    const cached = await getCachedPassage(reference, translation);
    if (cached) {
      return { passage: cached, fromOfflineCache: true };
    }
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error(
      'You are offline and this passage is not saved in your Offline Bible Library yet.'
    );
  }

  const res = await fetch('/api/bible/passage', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reference, translation }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Could not load this Bible passage.');
  }

  const saved = await saveCachedPassage({
    reference: data.reference || reference,
    book: data.book || reference,
    translation: data.translation || translation,
    heading: data.heading || '',
    summary: data.summary || '',
    verses: Array.isArray(data.verses) ? data.verses : [],
  });

  // Also save under the exact requested reference key if normalized name differs
  if (saved.reference.toLowerCase().trim() !== reference.toLowerCase().trim()) {
    await saveCachedPassage({
      reference,
      book: saved.book,
      translation: saved.translation,
      heading: saved.heading,
      summary: saved.summary,
      verses: saved.verses,
    });
  }

  return { passage: saved, fromOfflineCache: false };
}

export async function askBibleCompanion(
  question: string,
  passageContext: string,
  translation: string
): Promise<string> {
  const res = await fetch('/api/bible/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, passageContext, translation }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Could not get an answer right now.');
  }
  return String(data.answer ?? '');
}
