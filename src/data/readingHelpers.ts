import { ReadingDay } from '../types';

/**
 * Expands a passage reference like "Genesis 1–3; Exodus 1" or "Psalms 116:11–19; Psalms 117"
 * into individual checkable reading items for the Duolingo-style lesson checklist.
 */
export function expandPassages(day: ReadingDay): Array<{ id: string; label: string; track: 'main' | 'wisdom' }> {
  const items: Array<{ id: string; label: string; track: 'main' | 'wisdom' }> = [];

  const parseSegment = (segment: string, track: 'main' | 'wisdom') => {
    const trimmed = segment.trim();
    if (!trimmed) return;

    // If it contains a verse colon range (e.g. "Psalms 119:1–8"), keep as one focused passage
    if (trimmed.includes(':')) {
      items.push({ id: `${track}-${trimmed}`, label: trimmed, track });
      return;
    }

    // Match "BookName Start–End" or "BookName Chapter"
    const match = trimmed.match(/^(.+?)\s+(\d+)[–-](\d+)$/);
    if (match) {
      const book = match[1].trim();
      const start = parseInt(match[2], 10);
      const end = parseInt(match[3], 10);
      if (end >= start && end - start <= 6) {
        for (let ch = start; ch <= end; ch++) {
          const label = `${book} ${ch}`;
          items.push({ id: `${track}-${label}`, label, track });
        }
        return;
      }
    }

    items.push({ id: `${track}-${trimmed}`, label: trimmed, track });
  };

  day.main.split(';').forEach((s) => parseSegment(s, 'main'));
  if (day.wisdom) {
    day.wisdom.split(';').forEach((s) => parseSegment(s, 'wisdom'));
  }

  return items;
}

export function getBibleGatewayUrl(reference: string, version: string = 'NKJV'): string {
  // Normalize en-dashes to hyphens for URL compatibility
  const cleanRef = reference.replace(/–/g, '-');
  return `https://www.biblegateway.com/passage/?search=${encodeURIComponent(cleanRef)}&version=${encodeURIComponent(version)}`;
}

export function getEstimatedMinutes(verses: number): number {
  // Typical devotional pace: ~14–16 verses per minute
  return Math.max(4, Math.round(verses / 14));
}

export interface BookQuizInfo {
  book: string;
  section: string;
  testament: 'Old Testament' | 'New Testament';
  prompt: string;
  correctOption: string;
  options: string[];
  takeaway: string;
}

const BOOK_SECTIONS: Record<string, { section: string; testament: 'Old Testament' | 'New Testament'; takeaway: string }> = {
  Genesis: { section: 'Pentateuch (Law)', testament: 'Old Testament', takeaway: 'God creates with purpose and keeps His covenant promises across generations.' },
  Exodus: { section: 'Pentateuch (Law)', testament: 'Old Testament', takeaway: 'God hears the cries of His people and rescues them to live in His presence.' },
  Leviticus: { section: 'Pentateuch (Law)', testament: 'Old Testament', takeaway: 'A holy God makes a gracious way for imperfect people to draw near.' },
  Numbers: { section: 'Pentateuch (Law)', testament: 'Old Testament', takeaway: 'Faithfulness through the wilderness grows out of trusting God’s leading.' },
  Deuteronomy: { section: 'Pentateuch (Law)', testament: 'Old Testament', takeaway: 'Remembering what God has done fuels wholehearted love and obedience.' },
  Joshua: { section: 'Historical Books', testament: 'Old Testament', takeaway: 'Be strong and courageous—every promise of God stands true.' },
  Judges: { section: 'Historical Books', testament: 'Old Testament', takeaway: 'Even when people stumble repeatedly, God responds to cries for mercy.' },
  Ruth: { section: 'Historical Books', testament: 'Old Testament', takeaway: 'Steadfast loyalty and quiet kindness sit at the heart of redemption.' },
  '1 Samuel': { section: 'Historical Books', testament: 'Old Testament', takeaway: 'God looks at the heart rather than outward appearances.' },
  '2 Samuel': { section: 'Historical Books', testament: 'Old Testament', takeaway: 'God’s grace restores the repentant and establishes a lasting kingdom.' },
  '1 Kings': { section: 'Historical Books', testament: 'Old Testament', takeaway: 'True wisdom begins with humility and a divided heart leads astray.' },
  '2 Kings': { section: 'Historical Books', testament: 'Old Testament', takeaway: 'God calls His people back to Himself through faithful prophetic voices.' },
  '1 Chronicles': { section: 'Historical Books', testament: 'Old Testament', takeaway: 'Every story and lineage belongs inside God’s larger tapestry of grace.' },
  '2 Chronicles': { section: 'Historical Books', testament: 'Old Testament', takeaway: 'Seeking God with humility brings renewal even in hard seasons.' },
  Ezra: { section: 'Historical Books', testament: 'Old Testament', takeaway: 'Rebuilding begins with worship and anchoring life back in Scripture.' },
  Nehemiah: { section: 'Historical Books', testament: 'Old Testament', takeaway: 'Prayerful perseverance strengthens hands to rebuild what feels broken.' },
  Esther: { section: 'Historical Books', testament: 'Old Testament', takeaway: 'God’s providence works quietly behind the scenes for such a time as this.' },
  Job: { section: 'Wisdom & Poetry', testament: 'Old Testament', takeaway: 'Honest questions and trust in God’s greatness can live side by side.' },
  Psalms: { section: 'Wisdom & Poetry', testament: 'Old Testament', takeaway: 'Every human emotion—joy, grief, hope, and awe—belongs in prayer.' },
  Proverbs: { section: 'Wisdom & Poetry', testament: 'Old Testament', takeaway: 'Everyday wisdom grows when reverence for God shapes our choices.' },
  Ecclesiastes: { section: 'Wisdom & Poetry', testament: 'Old Testament', takeaway: 'Lasting meaning comes from receiving each day as a gift from God.' },
  'Song of Solomon': { section: 'Wisdom & Poetry', testament: 'Old Testament', takeaway: 'Covenant love is celebrated as a radiant and faithful gift.' },
  Isaiah: { section: 'Major Prophets', testament: 'Old Testament', takeaway: 'Even in judgment, God promises comfort, renewal, and a coming Servant.' },
  Jeremiah: { section: 'Major Prophets', testament: 'Old Testament', takeaway: 'God writes a new covenant of mercy upon willing hearts.' },
  Lamentations: { section: 'Major Prophets', testament: 'Old Testament', takeaway: 'In deepest sorrow, God’s mercies remain new every morning.' },
  Ezekiel: { section: 'Major Prophets', testament: 'Old Testament', takeaway: 'God breathes fresh life into dry places and gives a new heart.' },
  Daniel: { section: 'Major Prophets', testament: 'Old Testament', takeaway: 'Quiet courage and faithfulness shine brightest in unfamiliar places.' },
  Hosea: { section: 'Minor Prophets', testament: 'Old Testament', takeaway: 'God’s relentless love refuses to give up on wandering people.' },
  Joel: { section: 'Minor Prophets', testament: 'Old Testament', takeaway: 'God promises to restore lost years and pour out His Spirit.' },
  Amos: { section: 'Minor Prophets', testament: 'Old Testament', takeaway: 'Genuine worship overflows in justice and compassion for the vulnerable.' },
  Obadiah: { section: 'Minor Prophets', testament: 'Old Testament', takeaway: 'Humility endures while pride eventually falls.' },
  Jonah: { section: 'Minor Prophets', testament: 'Old Testament', takeaway: 'God’s compassion stretches wider than our comfort zones.' },
  Micah: { section: 'Minor Prophets', testament: 'Old Testament', takeaway: 'Do justly, love mercy, and walk humbly with your God.' },
  Nahum: { section: 'Minor Prophets', testament: 'Old Testament', takeaway: 'The Lord is a stronghold in times of trouble.' },
  Habakkuk: { section: 'Minor Prophets', testament: 'Old Testament', takeaway: 'Faith chooses joy in God even before seeing the full picture.' },
  Zephaniah: { section: 'Minor Prophets', testament: 'Old Testament', takeaway: 'The Lord rejoices over His people with singing.' },
  Haggai: { section: 'Minor Prophets', testament: 'Old Testament', takeaway: 'Take courage and keep building—God’s presence is with you.' },
  Zechariah: { section: 'Minor Prophets', testament: 'Old Testament', takeaway: 'Not by might nor by power, but by My Spirit, says the Lord.' },
  Malachi: { section: 'Minor Prophets', testament: 'Old Testament', takeaway: 'God invites wholehearted faithfulness as a new dawn approaches.' },
  Matthew: { section: 'Gospels', testament: 'New Testament', takeaway: 'The promised King brings God’s kingdom near and walks with us always.' },
  Mark: { section: 'Gospels', testament: 'New Testament', takeaway: 'Jesus acts with compassion, urgency, and humble servant strength.' },
  Luke: { section: 'Gospels', testament: 'New Testament', takeaway: 'Good news of great joy is for outsiders, the weary, and every nation.' },
  John: { section: 'Gospels', testament: 'New Testament', takeaway: 'Believe and abide—Christ is the light and life of the world.' },
  Acts: { section: 'Church History', testament: 'New Testament', takeaway: 'The Spirit empowers ordinary believers to carry good news forward.' },
  Romans: { section: 'Paul’s Letters', testament: 'New Testament', takeaway: 'Nothing can separate us from the love of God in Christ Jesus.' },
  '1 Corinthians': { section: 'Paul’s Letters', testament: 'New Testament', takeaway: 'Love patiently builds up the body of Christ in unity.' },
  '2 Corinthians': { section: 'Paul’s Letters', testament: 'New Testament', takeaway: 'God’s strength is made perfect right in the middle of our weakness.' },
  Galatians: { section: 'Paul’s Letters', testament: 'New Testament', takeaway: 'Walk in the freedom of grace and bear the fruit of the Spirit.' },
  Ephesians: { section: 'Paul’s Letters', testament: 'New Testament', takeaway: 'You are rooted in grace and created for purposeful good works.' },
  Philippians: { section: 'Paul’s Letters', testament: 'New Testament', takeaway: 'Rejoice in the Lord and let peace guard your heart and mind.' },
  Colossians: { section: 'Paul’s Letters', testament: 'New Testament', takeaway: 'Christ holds all things together—let gratitude shape your days.' },
  '1 Thessalonians': { section: 'Paul’s Letters', testament: 'New Testament', takeaway: 'Encourage one another and stay grounded in hope.' },
  '2 Thessalonians': { section: 'Paul’s Letters', testament: 'New Testament', takeaway: 'Stand firm and do not grow weary in doing good.' },
  '1 Timothy': { section: 'Paul’s Letters', testament: 'New Testament', takeaway: 'Guard your life and faith with gentleness, love, and steadiness.' },
  '2 Timothy': { section: 'Paul’s Letters', testament: 'New Testament', takeaway: 'Scripture equips us to run the race faithfully to the finish.' },
  Titus: { section: 'Paul’s Letters', testament: 'New Testament', takeaway: 'Grace trains us to live upright, kind, and hopeful lives.' },
  Philemon: { section: 'Paul’s Letters', testament: 'New Testament', takeaway: 'Reconciliation in Christ transforms every relationship.' },
  Hebrews: { section: 'General Letters', testament: 'New Testament', takeaway: 'Fix your eyes on Jesus and hold fast to an unshakable hope.' },
  James: { section: 'General Letters', testament: 'New Testament', takeaway: 'Living faith expresses itself through wise words and active mercy.' },
  '1 Peter': { section: 'General Letters', testament: 'New Testament', takeaway: 'Cast your cares on God and shine with living hope.' },
  '2 Peter': { section: 'General Letters', testament: 'New Testament', takeaway: 'Keep growing in grace and knowledge with steady patience.' },
  '1 John': { section: 'General Letters', testament: 'New Testament', takeaway: 'We love because God first loved us—walk in the light.' },
  '2 John': { section: 'General Letters', testament: 'New Testament', takeaway: 'Truth and love belong together in every Christian step.' },
  '3 John': { section: 'General Letters', testament: 'New Testament', takeaway: 'Generous hospitality strengthens fellow workers in the truth.' },
  Jude: { section: 'General Letters', testament: 'New Testament', takeaway: 'Keep yourself in the love of God—He is able to keep you from stumbling.' },
  Revelation: { section: 'Prophecy & Completion', testament: 'New Testament', takeaway: 'God makes all things new and dwells with His people forever.' },
};

const ALL_SECTIONS = [
  'Pentateuch (Law)',
  'Historical Books',
  'Wisdom & Poetry',
  'Major Prophets',
  'Minor Prophets',
  'Gospels',
  'Church History',
  'Paul’s Letters',
  'General Letters',
  'Prophecy & Completion',
];

export function extractPrimaryBook(mainReading: string): string {
  const firstSegment = mainReading.split(';')[0].trim();
  // Strip trailing chapter numbers / ranges
  const match = firstSegment.match(/^([1-3]?\s?[A-Za-z ]+?)\s+\d+/);
  if (match) return match[1].trim();
  return firstSegment;
}

export function getBookQuiz(day: ReadingDay): BookQuizInfo {
  const book = extractPrimaryBook(day.main);
  const info = BOOK_SECTIONS[book] ?? {
    section: 'Gospels',
    testament: 'New Testament' as const,
    takeaway: 'Every chapter invites you to slow down and notice God’s faithfulness today.',
  };

  // Pick 3 deterministic distractor sections based on day number
  const others = ALL_SECTIONS.filter((s) => s !== info.section);
  const distractors: string[] = [];
  let cursor = (day.day * 3) % others.length;
  while (distractors.length < 3) {
    const candidate = others[cursor % others.length];
    if (!distractors.includes(candidate)) distractors.push(candidate);
    cursor += 2;
  }

  const options = [...distractors, info.section];
  // Deterministic shuffle
  for (let i = options.length - 1; i > 0; i--) {
    const j = (day.day * 7 + i * 5) % (i + 1);
    [options[i], options[j]] = [options[j], options[i]];
  }

  return {
    book,
    section: info.section,
    testament: info.testament,
    prompt: `Which section of the Bible does ${book} belong to?`,
    correctOption: info.section,
    options,
    takeaway: info.takeaway,
  };
}

export function getMilestoneLabel(milestone?: ReadingDay['milestone']): string | null {
  switch (milestone) {
    case 'wisdom-start':
      return 'Wisdom Track Begins (Psalms 1)';
    case 'ot-finish':
      return 'Old Testament Main Track Complete!';
    case 'proverbs-start':
      return 'Proverbs Track Begins';
    case 'ecclesiastes-start':
      return 'Ecclesiastes Track Begins';
    case 'complete-finish':
      return 'Complete 66-Book Bible Finish!';
    default:
      return null;
  }
}
