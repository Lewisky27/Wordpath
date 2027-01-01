export interface BibleVerseItem {
  number: string;
  text: string;
}

export interface CachedBiblePassage {
  id: string; // normalized key: `${translation}::${reference.toLowerCase()}`
  reference: string;
  book: string;
  translation: string;
  heading: string;
  summary: string;
  verses: BibleVerseItem[];
  savedAt: string;
}

const DB_NAME = 'wordpath_offline_bible_v1';
const DB_VERSION = 1;
const STORE_PASSAGES = 'passages';

function makeKey(reference: string, translation: string): string {
  const normRef = reference.replace(/–/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();
  return `${translation.trim().toUpperCase()}::${normRef}`;
}

function openBibleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PASSAGES)) {
        db.createObjectStore(STORE_PASSAGES, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getCachedPassage(
  reference: string,
  translation: string
): Promise<CachedBiblePassage | null> {
  try {
    const db = await openBibleDb();
    const key = makeKey(reference, translation);
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PASSAGES, 'readonly');
      const req = tx.objectStore(STORE_PASSAGES).get(key);
      req.onsuccess = () => resolve((req.result as CachedBiblePassage) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveCachedPassage(
  passage: Omit<CachedBiblePassage, 'id' | 'savedAt'>
): Promise<CachedBiblePassage> {
  const record: CachedBiblePassage = {
    ...passage,
    id: makeKey(passage.reference, passage.translation),
    savedAt: new Date().toISOString(),
  };
  const db = await openBibleDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PASSAGES, 'readwrite');
    tx.objectStore(STORE_PASSAGES).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return record;
}

export async function getAllCachedPassages(): Promise<CachedBiblePassage[]> {
  try {
    const db = await openBibleDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PASSAGES, 'readonly');
      const req = tx.objectStore(STORE_PASSAGES).getAll();
      req.onsuccess = () => {
        const list = (req.result as CachedBiblePassage[]).sort((a, b) =>
          b.savedAt.localeCompare(a.savedAt)
        );
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function deleteCachedPassage(id: string): Promise<void> {
  const db = await openBibleDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PASSAGES, 'readwrite');
    tx.objectStore(STORE_PASSAGES).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllCachedPassages(): Promise<void> {
  const db = await openBibleDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PASSAGES, 'readwrite');
    tx.objectStore(STORE_PASSAGES).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export interface OfflineVerseMatch {
  passageId: string;
  reference: string;
  translation: string;
  verseNumber: string;
  text: string;
}

export async function searchOfflineLibrary(query: string): Promise<OfflineVerseMatch[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const all = await getAllCachedPassages();
  const matches: OfflineVerseMatch[] = [];
  for (const p of all) {
    if (p.reference.toLowerCase().includes(q) || p.book.toLowerCase().includes(q)) {
      p.verses.slice(0, 3).forEach((v) => {
        matches.push({
          passageId: p.id,
          reference: p.reference,
          translation: p.translation,
          verseNumber: v.number,
          text: v.text,
        });
      });
      continue;
    }
    for (const v of p.verses) {
      if (v.text.toLowerCase().includes(q)) {
        matches.push({
          passageId: p.id,
          reference: p.reference,
          translation: p.translation,
          verseNumber: v.number,
          text: v.text,
        });
        if (matches.length >= 40) return matches;
      }
    }
  }
  return matches;
}
