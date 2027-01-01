export interface BibleConnector {
  id: string;
  name: string;
  shortName: string;
  category: 'Mobile & Reading' | 'Study & Lexicon' | 'Commentary' | 'Custom';
  description: string;
  urlTemplate: string; // Supports {ref}, {refDash}, {book}, {bookSlug}, {usfm}, {chapter}, {version}, {youversionId}
  builtIn: boolean;
  accent: string;
}

export const BUILT_IN_CONNECTORS: BibleConnector[] = [
  {
    id: 'youversion',
    name: 'YouVersion Bible',
    shortName: 'YouVersion',
    category: 'Mobile & Reading',
    description: 'Opens exact chapters in the YouVersion web or mobile app with audio and highlights.',
    urlTemplate: 'https://www.bible.com/bible/{youversionId}/{usfm}.{chapter}.{version}',
    builtIn: true,
    accent: '#C9422B',
  },
  {
    id: 'biblegateway',
    name: 'Bible Gateway',
    shortName: 'Gateway',
    category: 'Mobile & Reading',
    description: 'Loads full multi-chapter passages with parallel translation options.',
    urlTemplate: 'https://www.biblegateway.com/passage/?search={refDash}&version={version}',
    builtIn: true,
    accent: '#2B70C9',
  },
  {
    id: 'blueletterbible',
    name: 'Blue Letter Bible',
    shortName: 'BLB',
    category: 'Study & Lexicon',
    description: 'Deep study with Greek/Hebrew interlinear, Strong’s concordance, and cross-references.',
    urlTemplate: 'https://www.blueletterbible.org/{blbVersion}/{blbBook}/{chapter}/1/',
    builtIn: true,
    accent: '#1E4E8C',
  },
  {
    id: 'biblehub',
    name: 'Bible Hub',
    shortName: 'Bible Hub',
    category: 'Commentary',
    description: 'Parallel translations, classic commentaries, and verse-by-verse word studies.',
    urlTemplate: 'https://biblehub.com/{bookSlug}/{chapter}.htm',
    builtIn: true,
    accent: '#2E7D32',
  },
  {
    id: 'stepbible',
    name: 'STEP Bible',
    shortName: 'STEP',
    category: 'Study & Lexicon',
    description: 'Free Tyndale House original-language Bible research tool.',
    urlTemplate: 'https://www.stepbible.org/?q=version={stepVersion}|reference={usfm}.{chapter}',
    builtIn: true,
    accent: '#6B46C1',
  },
  {
    id: 'logos',
    name: 'Logos Bible App',
    shortName: 'Logos',
    category: 'Study & Lexicon',
    description: 'Opens your passage directly inside the Logos web reader for library lookups.',
    urlTemplate: 'https://app.logos.com/books/LLS%3A1.0.710/references/bible.{usfm}.{chapter}',
    builtIn: true,
    accent: '#0B63A3',
  },
  {
    id: 'olivetree',
    name: 'Olive Tree Bible',
    shortName: 'Olive Tree',
    category: 'Mobile & Reading',
    description: 'Quickly search and launch readings inside Olive Tree on web or mobile.',
    urlTemplate: 'https://read.olivetree.com/search?q={refDash}',
    builtIn: true,
    accent: '#5C8D3E',
  },
];

// USFM 3-letter codes used by YouVersion, STEP Bible, and Logos
const USFM_CODES: Record<string, string> = {
  Genesis: 'GEN',
  Exodus: 'EXO',
  Leviticus: 'LEV',
  Numbers: 'NUM',
  Deuteronomy: 'DEU',
  Joshua: 'JOS',
  Judges: 'JDG',
  Ruth: 'RUT',
  '1 Samuel': '1SA',
  '2 Samuel': '2SA',
  '1 Kings': '1KI',
  '2 Kings': '2KI',
  '1 Chronicles': '1CH',
  '2 Chronicles': '2CH',
  Ezra: 'EZR',
  Nehemiah: 'NEH',
  Esther: 'EST',
  Job: 'JOB',
  Psalms: 'PSA',
  Proverbs: 'PRO',
  Ecclesiastes: 'ECC',
  'Song of Solomon': 'SNG',
  Isaiah: 'ISA',
  Jeremiah: 'JER',
  Lamentations: 'LAM',
  Ezekiel: 'EZK',
  Daniel: 'DAN',
  Hosea: 'HOS',
  Joel: 'JOL',
  Amos: 'AMO',
  Obadiah: 'OBA',
  Jonah: 'JON',
  Micah: 'MIC',
  Nahum: 'NAM',
  Habakkuk: 'HAB',
  Zephaniah: 'ZEP',
  Haggai: 'HAG',
  Zechariah: 'ZEC',
  Malachi: 'MAL',
  Matthew: 'MAT',
  Mark: 'MRK',
  Luke: 'LUK',
  John: 'JHN',
  Acts: 'ACT',
  Romans: 'ROM',
  '1 Corinthians': '1CO',
  '2 Corinthians': '2CO',
  Galatians: 'GAL',
  Ephesians: 'EPH',
  Philippians: 'PHP',
  Colossians: 'COL',
  '1 Thessalonians': '1TH',
  '2 Thessalonians': '2TH',
  '1 Timothy': '1TI',
  '2 Timothy': '2TI',
  Titus: 'TIT',
  Philemon: 'PHM',
  Hebrews: 'HEB',
  James: 'JAS',
  '1 Peter': '1PE',
  '2 Peter': '2PE',
  '1 John': '1JN',
  '2 John': '2JN',
  '3 John': '3JN',
  Jude: 'JUD',
  Revelation: 'REV',
};

const YOUVERSION_VERSION_IDS: Record<string, string> = {
  NKJV: '114',
  NIV: '111',
  ESV: '59',
  NLT: '116',
  KJV: '1',
  WEB: '206',
};

function parseFirstBookAndChapter(reference: string): { book: string; chapter: number } {
  const firstSeg = reference.split(';')[0].trim();
  const match = firstSeg.match(/^([1-3]?\s?[A-Za-z ]+?)\s+(\d+)/);
  if (match) {
    return { book: match[1].trim(), chapter: parseInt(match[2], 10) || 1 };
  }
  return { book: 'Genesis', chapter: 1 };
}

function normalizeBookKey(raw: string): string {
  const lower = raw.toLowerCase().trim();
  if (lower === 'psalm') return 'Psalms';
  const match = Object.keys(USFM_CODES).find((k) => k.toLowerCase() === lower);
  return match ?? raw;
}

export function buildConnectorUrl(
  connector: BibleConnector,
  reference: string,
  version: string = 'NKJV'
): string {
  const { book: rawBook, chapter } = parseFirstBookAndChapter(reference);
  const book = normalizeBookKey(rawBook);
  const usfm = USFM_CODES[book] ?? 'GEN';
  const bookSlug = book
    .toLowerCase()
    .replace(/^song of solomon$/, 'songs')
    .replace(/\s+/g, '_');
  const blbBook = usfm.toLowerCase();
  const upperVer = version.toUpperCase();
  const youversionId = YOUVERSION_VERSION_IDS[upperVer] ?? '114';
  const blbVersion = upperVer.toLowerCase();
  const stepVersion = upperVer === 'NKJV' ? 'ESV' : upperVer;
  const refDash = reference.replace(/–/g, '-');

  return connector.urlTemplate
    .replace(/\{refDash\}/g, encodeURIComponent(refDash))
    .replace(/\{ref\}/g, encodeURIComponent(reference))
    .replace(/\{book\}/g, encodeURIComponent(book))
    .replace(/\{bookSlug\}/g, bookSlug)
    .replace(/\{blbBook\}/g, blbBook)
    .replace(/\{usfm\}/g, usfm)
    .replace(/\{chapter\}/g, String(chapter))
    .replace(/\{version\}/g, encodeURIComponent(upperVer))
    .replace(/\{blbVersion\}/g, encodeURIComponent(blbVersion))
    .replace(/\{stepVersion\}/g, encodeURIComponent(stepVersion))
    .replace(/\{youversionId\}/g, youversionId);
}

export const DEFAULT_ENABLED_CONNECTOR_IDS = ['youversion', 'biblegateway', 'blueletterbible'];
