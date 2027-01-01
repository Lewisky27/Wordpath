import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-helium';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Please check Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sanitizeTranslation(raw: unknown): string {
  const allowed = new Set(['NKJV', 'KJV', 'WEB', 'ESV', 'NIV', 'NLT']);
  const t = typeof raw === 'string' ? raw.trim().toUpperCase() : 'NKJV';
  return allowed.has(t) ? t : 'NKJV';
}

function cleanJsonString(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith('```')) {
    return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return trimmed;
}

const app = express();
app.use(express.json({ limit: '1mb' }));

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, model: MODEL_NAME });
});

// 1. AI Bible Verse Search (by topic, question, phrase, or reference)
app.post('/api/bible/search', async (req: Request, res: Response) => {
  try {
    const rawQuery = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const translation = sanitizeTranslation(req.body?.translation);

    if (!rawQuery || rawQuery.length < 2) {
      res.status(400).json({ error: 'Please enter a topic, phrase, or Bible reference to search.' });
      return;
    }
    if (rawQuery.length > 300) {
      res.status(400).json({ error: 'Search query must be 300 characters or fewer.' });
      return;
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      store: false,
      system_instruction:
        `You are a focused, faithful Bible verse search engine. ` +
        `Given a user's topic, mood, question, partial quote, or reference, return the 5 to 7 most relevant canonical Bible verses. ` +
        `Provide accurate, readable verse text in the ${translation} style/translation where public domain (or faithful accurate wording for modern study). ` +
        `Never invent verses or references. Include the exact canonical book name, chapter number, verseRange string, and a brief 1-sentence relevance note.`,
      input: `Find Bible verses for: "${rawQuery}" (Translation preference: ${translation}).`,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: {
              type: 'string',
              description: 'A brief 1-2 sentence overview answering the search.',
            },
            results: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  reference: { type: 'string', description: 'e.g. Psalm 23:1-3 or John 3:16' },
                  book: { type: 'string', description: 'Canonical book name e.g. Psalms or John' },
                  chapter: { type: 'integer', description: 'Starting chapter number' },
                  verseRange: { type: 'string', description: 'e.g. 1-3 or 16' },
                  text: { type: 'string', description: 'The scripture text' },
                  relevanceNote: { type: 'string', description: 'One concise sentence on why this verse fits' },
                },
                required: ['reference', 'book', 'chapter', 'verseRange', 'text', 'relevanceNote'],
              },
            },
          },
          required: ['summary', 'results'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'The Bible search service returned an empty response. Please try again.' });
      return;
    }

    const parsed = JSON.parse(cleanJsonString(rawText));
    res.json({
      query: rawQuery,
      translation,
      summary: String(parsed.summary ?? ''),
      results: Array.isArray(parsed.results) ? parsed.results : [],
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to search Bible verses right now.';
    res.status(500).json({ error: message });
  }
});

// 2. Fetch full Bible passage/chapter for in-app reading & offline caching
app.post('/api/bible/passage', async (req: Request, res: Response) => {
  try {
    const rawRef = typeof req.body?.reference === 'string' ? req.body.reference.trim() : '';
    const translation = sanitizeTranslation(req.body?.translation);

    if (!rawRef || rawRef.length < 2) {
      res.status(400).json({ error: 'Please provide a valid Bible reference (e.g., Genesis 1 or Psalms 23).' });
      return;
    }
    if (rawRef.length > 160) {
      res.status(400).json({ error: 'Reference is too long.' });
      return;
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      store: false,
      system_instruction:
        `You are an accurate in-app Bible text reader. Return the requested Bible passage verse-by-verse ` +
        `in canonical order with clean verse numbers so the user can read it inside the app and save it offline. ` +
        `Use the ${translation} translation style (using exact public-domain wording for KJV/WEB, or faithful readable phrasing matching ${translation} sense and tone). ` +
        `Do not add commentary inside the verses array. Put a brief helpful heading and a 1-2 sentence study summary in separate fields.`,
      input: `Provide the complete verse-by-verse text for: "${rawRef}" (${translation}).`,
      generation_config: { thinking_level: 'minimal' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reference: { type: 'string', description: 'Normalized reference e.g. Genesis 1' },
            book: { type: 'string', description: 'Canonical book name' },
            heading: { type: 'string', description: 'Short chapter/passage heading' },
            summary: { type: 'string', description: 'Brief 1-2 sentence context summary' },
            verses: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  number: { type: 'string', description: 'Verse number e.g. 1 or 1:1 for multi-chapter' },
                  text: { type: 'string', description: 'Clean verse text without leading verse number' },
                },
                required: ['number', 'text'],
              },
            },
          },
          required: ['reference', 'book', 'heading', 'summary', 'verses'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Empty response while loading passage. Please try again.' });
      return;
    }

    const parsed = JSON.parse(cleanJsonString(rawText));
    res.json({
      reference: String(parsed.reference || rawRef),
      book: String(parsed.book || rawRef),
      translation,
      heading: String(parsed.heading || ''),
      summary: String(parsed.summary || ''),
      verses: Array.isArray(parsed.verses) ? parsed.verses : [],
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to load passage right now.';
    res.status(500).json({ error: message });
  }
});

// 3. Dedicated AI Bible Companion Q&A while reading
app.post('/api/bible/ask', async (req: Request, res: Response) => {
  try {
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const passageContext = typeof req.body?.passageContext === 'string' ? req.body.passageContext.trim().slice(0, 400) : '';
    const translation = sanitizeTranslation(req.body?.translation);

    if (!question || question.length < 2) {
      res.status(400).json({ error: 'Please ask a question about scripture.' });
      return;
    }
    if (question.length > 500) {
      res.status(400).json({ error: 'Question must be 500 characters or fewer.' });
      return;
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      store: false,
      system_instruction:
        `You are a warm, knowledgeable, respectful Bible study companion inside the WordPath reading app. ` +
        `Answer clearly and concisely (2-4 short paragraphs max) with helpful cross-references when relevant. ` +
        `Prefer referencing scripture in ${translation}.`,
      input: passageContext
        ? `While reading ${passageContext}, the user asks: ${question}`
        : question,
      generation_config: { thinking_level: 'low' },
    });

    const answer = interaction.output_text?.trim();
    if (!answer) {
      res.status(502).json({ error: 'No answer returned. Please try again.' });
      return;
    }
    res.json({ answer });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to answer right now.';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`WordPath server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
