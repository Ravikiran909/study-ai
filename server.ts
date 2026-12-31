import express, { type Request, type Response, type NextFunction } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import multer from 'multer';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import { createServer as createViteServer } from 'vite';
import { getPublicModelRegistry, type ProviderId } from './server/ai/registry.ts';
import {
  buildSystemInstruction,
  type KnowledgeLevel,
  type LearningToolId,
  type ResponseLength,
  type TutorEducationLevel,
} from './server/ai/prompts.ts';
import { invokeProvider } from './server/ai/providers.ts';
import { selectModelForRequest } from './server/ai/routing.ts';
import { chunkDocument, extractDocumentText, retrieveRelevantChunks } from './server/ai/documents.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize Firebase Admin with projectId only (zero IAM required for verifyIdToken)
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

// Initialize Gemini API server-side client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Dedicated v1beta client for Gemini Audio (STT & TTS models require v1beta)
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_STT_MODEL = 'gemini-3.5-transcribe';
const GEMINI_TTS_MODEL = 'gemini-3.8-flash-lite-tts';

const VOICE_NAMES = ['Zephyr', 'Kore', 'Puck', 'Charon', 'Fenrir'] as const;

const LANGUAGE_BCP47: Record<string, string> = {
  english: 'en-US',
  hindi: 'hi-IN',
  kannada: 'kn-IN',
  tamil: 'ta-IN',
  telugu: 'te-IN',
  malayalam: 'ml-IN',
  marathi: 'mr-IN',
  bengali: 'bn-IN',
  gujarati: 'gu-IN',
  punjabi: 'pa-IN',
  urdu: 'ur-PK',
  spanish: 'es-ES',
  french: 'fr-FR',
  german: 'de-DE',
  italian: 'it-IT',
  portuguese: 'pt-BR',
  arabic: 'ar-XA',
  japanese: 'ja-JP',
  korean: 'ko-KR',
  chinese: 'zh-CN',
  russian: 'ru-RU',
};

function resolveLanguageCode(language: string): string {
  const key = (language || 'english').trim().toLowerCase();
  if (LANGUAGE_BCP47[key]) return LANGUAGE_BCP47[key];
  const matched = Object.keys(LANGUAGE_BCP47).find((k) => key.includes(k));
  return matched ? LANGUAGE_BCP47[matched] : 'en-US';
}

function normalizeAudioMime(rawMime: string, fileName: string): string {
  const base = (rawMime || '').split(';')[0].trim().toLowerCase();
  if (base === 'audio/mpeg' || base === 'audio/mp3') return 'audio/mp3';
  if (base === 'audio/x-m4a' || base === 'audio/m4a' || base === 'audio/mp4') return 'audio/mp4';
  if (base === 'audio/wav' || base === 'audio/x-wav' || base === 'audio/wave') return 'audio/wav';
  if (base === 'audio/ogg' || base === 'audio/opus') return 'audio/ogg';
  if (base === 'audio/webm' || base === 'video/webm') return 'audio/webm';
  if (base === 'audio/flac') return 'audio/flac';
  const lower = (fileName || '').toLowerCase();
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.mp3')) return 'audio/mp3';
  if (lower.endsWith('.m4a') || lower.endsWith('.mp4')) return 'audio/mp4';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  return 'audio/webm';
}

function toSpeakableText(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' (code example shown on screen) ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\$\$?([\s\S]*?)\$\$?/g, (_, expr: string) =>
      expr
        .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '$1 over $2')
        .replace(/\\sqrt\{([^}]+)\}/g, 'square root of $1')
        .replace(/\\cdot|\\times/g, ' times ')
        .replace(/\\pm/g, ' plus or minus ')
        .replace(/\\leq/g, ' less than or equal to ')
        .replace(/\\geq/g, ' greater than or equal to ')
        .replace(/\\neq/g, ' not equal to ')
        .replace(/\\approx/g, ' approximately ')
        .replace(/\\infty/g, ' infinity ')
        .replace(/\\pi/g, ' pi ')
        .replace(/\\theta/g, ' theta ')
        .replace(/\\alpha/g, ' alpha ')
        .replace(/\\beta/g, ' beta ')
        .replace(/\\lambda/g, ' lambda ')
        .replace(/\\Delta/g, ' delta ')
        .replace(/\\sum/g, ' sum ')
        .replace(/\\int/g, ' integral ')
        .replace(/\\[a-zA-Z]+/g, ' ')
        .replace(/[{}^_]/g, ' ')
    )
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/\|/g, ', ')
    .replace(/[*_~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 2800);
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s.`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// Configure multer memory storage for PDF extraction in Smart Notes (max 10 MB)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files (.pdf) are supported.'));
    }
  },
});

// Configure multer memory storage for AI Tutor document learning (PDF, DOCX, TXT, max 10 MB)
const tutorDocUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const lower = file.originalname.toLowerCase();
    const okMime =
      file.mimetype === 'application/pdf' ||
      file.mimetype === 'text/plain' ||
      file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    const okExt = lower.endsWith('.pdf') || lower.endsWith('.docx') || lower.endsWith('.txt');
    if (okMime || okExt) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Please upload PDF (.pdf), Word (.docx), or Text (.txt) files.'));
    }
  },
});

// Configure multer memory storage for Voice Agent / dictation audio (max 10 MB)
const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const baseMime = (file.mimetype || '').split(';')[0].trim().toLowerCase();
    const lower = (file.originalname || '').toLowerCase();
    const okMime =
      baseMime.startsWith('audio/') || baseMime === 'video/webm';
    const okExt = /\.(webm|wav|mp3|m4a|mp4|ogg|flac)$/i.test(lower);
    if (okMime || okExt) {
      cb(null, true);
    } else {
      cb(new Error('Only audio files (webm, wav, mp3, m4a, ogg, flac) are supported.'));
    }
  },
});

// Per-user sliding-window rate limiter (30 requests per minute)
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 30;
const rateBuckets = new Map<string, number[]>();

function checkRateLimit(uid: string): boolean {
  const now = Date.now();
  const recent = (rateBuckets.get(uid) || []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX) {
    rateBuckets.set(uid, recent);
    return false;
  }
  recent.push(now);
  rateBuckets.set(uid, recent);
  return true;
}

// Per-user in-memory usage tracker
interface UsageRecord {
  totalRequests: number;
  totalEstimatedTokens: number;
  errors: number;
  byProvider: Record<string, number>;
  byModel: Record<string, number>;
  lastRequestAt: string | null;
}

const usageByUser = new Map<string, UsageRecord>();

function getOrCreateUsage(uid: string): UsageRecord {
  let rec = usageByUser.get(uid);
  if (!rec) {
    rec = {
      totalRequests: 0,
      totalEstimatedTokens: 0,
      errors: 0,
      byProvider: {},
      byModel: {},
      lastRequestAt: null,
    };
    usageByUser.set(uid, rec);
  }
  return rec;
}

function recordUsageSuccess(
  uid: string,
  provider: ProviderId,
  modelId: string,
  inputText: string,
  outputText: string,
  exactTokens?: number
): void {
  const rec = getOrCreateUsage(uid);
  const est = exactTokens && exactTokens > 0 ? exactTokens : Math.max(1, Math.round((inputText.length + outputText.length) / 4));
  rec.totalRequests += 1;
  rec.totalEstimatedTokens += est;
  rec.byProvider[provider] = (rec.byProvider[provider] || 0) + 1;
  rec.byModel[modelId] = (rec.byModel[modelId] || 0) + 1;
  rec.lastRequestAt = new Date().toISOString();
}

function recordUsageError(uid: string): void {
  const rec = getOrCreateUsage(uid);
  rec.errors += 1;
}

interface AuthedRequest extends Request {
  uid?: string;
  userEmail?: string;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.uid = decoded.uid;
    req.userEmail = decoded.email;
    next();
  } catch (err) {
    console.error('Token verification failed:', err instanceof Error ? err.message : 'unknown');
    res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
  }
}

function handleGeminiError(res: Response, err: unknown, fallbackMsg: string): void {
  const msg = err instanceof Error ? err.message : String(err);
  console.error('Gemini API error:', msg);
  if (msg.includes('API_KEY') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    res.status(502).json({
      error: 'AI service configuration issue. Please verify the Gemini API key in Settings > Secrets.',
    });
    return;
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    res.status(429).json({
      error: 'AI request rate limit reached. Please wait a moment and try again.',
    });
    return;
  }
  res.status(500).json({ error: fallbackMsg });
}

function safeParseJson<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  const cleaned = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    const parsed = JSON.parse(cleaned);
    return parsed && typeof parsed === 'object' ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

// Health endpoint (public, minimal)
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// 0. Centralized AI Model Registry & Usage
app.get('/api/ai/models', requireAuth, (_req: AuthedRequest, res: Response) => {
  res.json(getPublicModelRegistry());
});

app.get('/api/ai/usage', requireAuth, (req: AuthedRequest, res: Response) => {
  const uid = req.uid || 'anonymous';
  res.json(getOrCreateUsage(uid));
});

// 0b. AI Tutor Document Extraction (PDF, DOCX, TXT)
app.post(
  '/api/ai/tutor-doc',
  requireAuth,
  tutorDocUpload.single('file'),
  async (req: AuthedRequest, res: Response) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Please upload a PDF, DOCX, or TXT file.' });
        return;
      }

      let extracted: { text: string; pages: number; fileType: 'pdf' | 'docx' | 'txt' };
      try {
        extracted = await extractDocumentText(req.file.buffer, req.file.originalname, req.file.mimetype);
      } catch (docErr) {
        console.error('Tutor doc extraction failed:', docErr);
        res.status(422).json({
          error: 'Could not extract readable text from this document. It may be encrypted, corrupted, or image-only. No fake summary was generated.',
        });
        return;
      }

      const cleanText = extracted.text.replace(/\s+/g, ' ').trim();
      if (cleanText.length < 30) {
        res.status(422).json({
          error: 'Insufficient readable text was extracted from this file (it may be scanned or empty). Please upload a text-selectable PDF, DOCX, or TXT document.',
        });
        return;
      }

      const chunks = chunkDocument(cleanText);
      const wordCount = cleanText.split(/\s+/).filter(Boolean).length;

      res.json({
        fileName: req.file.originalname.slice(0, 200),
        fileType: extracted.fileType,
        pageCount: extracted.pages,
        wordCount,
        chunks,
        preview: cleanText.slice(0, 500),
      });
    } catch (err) {
      console.error('Tutor doc upload error:', err);
      res.status(500).json({ error: 'Failed to process the uploaded document.' });
    }
  }
);

// 1. Advanced Multi-Model AI Personal Tutor
const EDUCATION_LEVELS = ['school', 'diploma', 'undergraduate', 'engineering', 'postgraduate', 'research'] as const;
const KNOWLEDGE_LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
const RESPONSE_LENGTHS = ['quick', 'standard', 'detailed', 'expert'] as const;
const LEARNING_TOOLS = [
  'eli_beginner',
  'real_life_examples',
  'study_notes',
  'mcqs',
  'flashcards',
  'practice_questions',
  'compare_concepts',
  'mind_map',
  'revision_plan',
  'translate',
  'assignment_outline',
  'research_explainer',
] as const;

const tutorSchema = z.object({
  message: z.string().trim().min(1).max(20000),
  subject: z.string().min(1).max(100).catch('General Knowledge'),
  educationLevel: z.string().min(1).max(40).catch('undergraduate'),
  knowledgeLevel: z.enum(KNOWLEDGE_LEVELS).nullish().transform((v) => v ?? 'intermediate'),
  responseLength: z.enum(RESPONSE_LENGTHS).nullish().transform((v) => v ?? undefined),
  responseStyle: z.enum(['simple', 'step_by_step', 'examples', 'practice']).nullish().transform((v) => v ?? undefined),
  language: z.string().min(1).max(60).catch('English'),
  modelId: z.string().min(1).max(120).catch('auto'),
  learningTool: z.enum(LEARNING_TOOLS).nullable().optional(),
  voiceMode: z.boolean().optional(),
  document: z
    .object({
      fileName: z.string().min(1).max(255),
      chunks: z
        .array(
          z.object({
            index: z.number().int().min(1).max(100),
            text: z.string().min(1).max(5000),
          })
        )
        .max(60),
    })
    .nullable()
    .optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(60000),
      })
    )
    .max(40)
    .nullish()
    .transform((items) =>
      (items ?? [])
        .filter((h) => typeof h.content === 'string' && h.content.trim().length > 0)
        .slice(-20)
        .map((h) => ({ role: h.role, content: h.content.slice(0, 12000) }))
    ),
});

function normalizeEduLevel(raw: string): TutorEducationLevel {
  if ((EDUCATION_LEVELS as readonly string[]).includes(raw)) {
    return raw as TutorEducationLevel;
  }
  if (raw === 'college') return 'undergraduate';
  if (raw === 'educator') return 'postgraduate';
  return 'undergraduate';
}

app.post('/api/ai/tutor', requireAuth, async (req: AuthedRequest, res: Response) => {
  const uid = req.uid || 'anonymous';
  if (!checkRateLimit(uid)) {
    res.status(429).json({
      error: 'Too many requests. Please wait a minute before sending another question (limit: 30/min).',
    });
    return;
  }

  const parsed = tutorSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const fieldPath = firstIssue?.path?.join('.') || 'request';
    console.warn('Tutor payload validation failed:', JSON.stringify(parsed.error.issues));
    res.status(400).json({
      error: `Invalid tutor request (${fieldPath}: ${firstIssue?.message || 'invalid value'}).`,
    });
    return;
  }

  const {
    message,
    subject,
    educationLevel,
    knowledgeLevel,
    responseLength: explicitLength,
    responseStyle,
    language,
    modelId,
    learningTool,
    voiceMode,
    document,
    history,
  } = parsed.data;

  const responseLength: ResponseLength =
    explicitLength || (responseStyle === 'simple' ? 'quick' : 'detailed');

  const normalizedEdu = normalizeEduLevel(educationLevel);
  const hasDocument = Boolean(document && document.chunks && document.chunks.length > 0);

  let citedSections: { fileName: string; section: number }[] = [];
  let documentContext = '';
  if (hasDocument && document) {
    const relevant = retrieveRelevantChunks(document.chunks, message, 5);
    citedSections = relevant.map((c) => ({ fileName: document.fileName, section: c.index }));
    documentContext = relevant
      .map((c) => `[Doc: ${document.fileName}, Section ${c.index}]\n${c.text}`)
      .join('\n\n');
  }

  let route;
  try {
    route = selectModelForRequest({
      requestedModelId: modelId,
      subject,
      message,
      responseLength,
      hasDocument,
    });
  } catch (routeErr) {
    recordUsageError(uid);
    res.status(400).json({
      error: routeErr instanceof Error ? routeErr.message : 'Selected AI model is unavailable.',
    });
    return;
  }

  const baseInstruction = buildSystemInstruction({
    subject,
    educationLevel: normalizedEdu,
    knowledgeLevel: knowledgeLevel as KnowledgeLevel,
    responseLength: voiceMode ? 'quick' : responseLength,
    language,
    learningTool: (learningTool || null) as LearningToolId | null,
    documentContext,
  });

  const systemInstruction = voiceMode
    ? `${baseInstruction}\n\nVOICE AGENT MODE: The student is speaking with you live by voice. Respond warmly and conversationally in clear spoken sentences (around 80-160 words). Avoid Markdown tables, ASCII diagrams, or long raw code blocks; explain concepts, formulas, and steps smoothly as a patient tutor would speak aloud.`
    : baseInstruction;

  try {
    const result = await invokeProvider({
      modelId: route.model.id,
      systemInstruction,
      userMessage: message,
      history,
      maxOutputTokens: route.model.maxOutputTokens,
    });

    const exactTokens =
      result.inputTokens !== undefined || result.outputTokens !== undefined
        ? (result.inputTokens || 0) + (result.outputTokens || 0)
        : undefined;
    recordUsageSuccess(uid, result.provider, result.modelId, systemInstruction + message, result.text, exactTokens);

    res.json({
      reply: result.text,
      provider: result.provider,
      providerLabel: route.model.providerLabel,
      modelId: route.model.id,
      modelName: route.model.name,
      autoSelected: route.autoSelected,
      routingReason: route.reason,
      citedSections,
    });
  } catch (err) {
    recordUsageError(uid);
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`Tutor provider error (${route.model.providerLabel} / ${route.model.id}):`, msg);
    if (msg.toLowerCase().includes('timed out')) {
      res.status(504).json({ error: msg });
      return;
    }
    if (msg.includes('API_KEY') || msg.includes('not configured') || msg.includes('401') || msg.includes('403') || msg.includes('PERMISSION_DENIED')) {
      res.status(502).json({
        error: `${route.model.providerLabel} rejected the request due to API key configuration. Verify its secret in Settings > Secrets.`,
      });
      return;
    }
    if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429') || msg.toLowerCase().includes('rate limit')) {
      res.status(429).json({
        error: `${route.model.providerLabel} rate limit reached. Please wait a moment and try again.`,
      });
      return;
    }
    res.status(502).json({
      error: msg.length > 0 && msg.length < 240 ? msg : `Failed to get a response from ${route.model.name}.`,
    });
  }
});

// 2. Smart Notes AI — real PDF extraction + Gemini synthesis
async function extractPdfText(buffer: Buffer): Promise<{ text: string; pages: number }> {
  const mod = await import('pdf-parse') as unknown as {
    default?: ((buf: Buffer) => Promise<{ text: string; numpages: number }>) | { PDFParse?: new (opts: { data: Buffer }) => { getText: () => Promise<{ text: string; total: number }>; destroy?: () => Promise<void> } };
    PDFParse?: new (opts: { data: Buffer }) => { getText: () => Promise<{ text: string; total: number }>; destroy?: () => Promise<void> };
  };

  if (typeof mod.default === 'function') {
    const result = await mod.default(buffer);
    return { text: result.text || '', pages: result.numpages || 1 };
  }
  const PDFParseClass = mod.PDFParse || (typeof mod.default === 'object' && mod.default?.PDFParse);
  if (PDFParseClass) {
    const parser = new PDFParseClass({ data: buffer });
    const result = await parser.getText();
    if (parser.destroy) {
      await parser.destroy().catch(() => {});
    }
    return { text: result.text || '', pages: result.total || 1 };
  }
  throw new Error('PDF parser module is unavailable.');
}

app.post(
  '/api/notes/analyze-pdf',
  requireAuth,
  upload.single('file'),
  async (req: AuthedRequest, res: Response) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Please upload a PDF file.' });
        return;
      }
      const subject = typeof req.body.subject === 'string' ? req.body.subject.slice(0, 80) : 'General';
      const titleInput = typeof req.body.title === 'string' ? req.body.title.trim().slice(0, 180) : '';

      let extractedText = '';
      let pageCount = 1;
      try {
        const parsedPdf = await extractPdfText(req.file.buffer);
        extractedText = parsedPdf.text.replace(/\s+/g, ' ').trim();
        pageCount = parsedPdf.pages;
      } catch (pdfErr) {
        console.error('PDF extraction failed:', pdfErr);
        res.status(422).json({
          error: 'Document text extraction failed. The PDF may be corrupted, encrypted, or image-only. No summary was generated.',
        });
        return;
      }

      if (extractedText.length < 40) {
        res.status(422).json({
          error: 'Insufficient readable text was extracted from this PDF (it may be scanned or image-based). Please upload a text-selectable PDF or paste chapter notes directly. No summary was generated.',
        });
        return;
      }

      const trimmedText = extractedText.slice(0, 28000);
      const wordCount = extractedText.split(/\s+/).filter(Boolean).length;
      const noteResult = await generateSmartNotes(trimmedText, subject, titleInput || req.file.originalname.replace(/\.pdf$/i, ''));

      res.json({
        ...noteResult,
        sourceFileName: req.file.originalname.slice(0, 200),
        pageCount,
        wordCount,
        extractedPreview: trimmedText.slice(0, 600),
      });
    } catch (err) {
      handleGeminiError(res, err, 'Failed to analyze the uploaded document. Please try again.');
    }
  }
);

const textNotesSchema = z.object({
  title: z.string().min(1).max(180),
  subject: z.string().min(1).max(80).default('General'),
  content: z.string().min(40).max(30000),
});

app.post('/api/notes/analyze-text', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = textNotesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a title and at least 40 characters of study text.' });
    return;
  }
  try {
    const { title, subject, content } = parsed.data;
    const wordCount = content.split(/\s+/).filter(Boolean).length;
    const noteResult = await generateSmartNotes(content.slice(0, 28000), subject, title);
    res.json({
      ...noteResult,
      sourceFileName: 'Pasted Study Text',
      pageCount: 1,
      wordCount,
      extractedPreview: content.slice(0, 600),
    });
  } catch (err) {
    handleGeminiError(res, err, 'Failed to generate study notes from the text.');
  }
});

async function generateSmartNotes(sourceText: string, subject: string, title: string) {
  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    system_instruction:
      'You are an academic study assistant. Analyze ONLY the supplied source text and return strictly grounded study materials. Do not invent facts outside the source text.',
    input: `Subject: ${subject}\nDocument title: ${title}\n\nSOURCE TEXT:\n${sourceText}\n\nGenerate a concise chapter summary, structured revision notes in Markdown, key definitions, flashcards (Q/A pairs), and important exam questions strictly grounded in the text above.`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          summary: { type: 'string' },
          revisionNotes: { type: 'string' },
          definitions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                term: { type: 'string' },
                definition: { type: 'string' },
              },
              required: ['term', 'definition'],
            },
          },
          flashcards: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                front: { type: 'string' },
                back: { type: 'string' },
              },
              required: ['front', 'back'],
            },
          },
          importantQuestions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question: { type: 'string' },
                guidance: { type: 'string' },
              },
              required: ['question', 'guidance'],
            },
          },
        },
        required: ['title', 'summary', 'revisionNotes', 'definitions', 'flashcards', 'importantQuestions'],
      },
    },
  });

  const data = safeParseJson<{
    title: string;
    summary: string;
    revisionNotes: string;
    definitions: { term: string; definition: string }[];
    flashcards: { front: string; back: string }[];
    importantQuestions: { question: string; guidance: string }[];
  }>(interaction.output_text, {
    title,
    summary: '',
    revisionNotes: '',
    definitions: [],
    flashcards: [],
    importantQuestions: [],
  });

  return {
    title: (typeof data.title === 'string' && data.title.trim() ? data.title : title).slice(0, 180),
    subject,
    summary: (typeof data.summary === 'string' ? data.summary : '').slice(0, 8000),
    revisionNotes: (typeof data.revisionNotes === 'string' ? data.revisionNotes : '').slice(0, 10000),
    definitions: (Array.isArray(data.definitions) ? data.definitions : []).slice(0, 20),
    flashcards: (Array.isArray(data.flashcards) ? data.flashcards : []).slice(0, 20),
    importantQuestions: (Array.isArray(data.importantQuestions) ? data.importantQuestions : []).slice(0, 15),
  };
}

// 3. Exam Preparation — Generate MCQs, Short Answer, or Long Answer questions
const examSchema = z.object({
  subject: z.string().min(1).max(120),
  topic: z.string().min(1).max(160),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced']),
  count: z.number().int().min(2).max(15).default(6),
  educationLevel: z.string().max(80).default('college'),
  questionType: z.enum(['mcq', 'short', 'long']).default('mcq'),
});

app.post('/api/ai/exam-questions', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = examSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid exam generation parameters.' });
    return;
  }
  const { subject, topic, difficulty, count, educationLevel, questionType } = parsed.data;
  try {
    if (questionType === 'short' || questionType === 'long') {
      const targetMarks = questionType === 'short' ? 3 : 8;
      const depthDesc =
        questionType === 'short'
          ? 'concise 3-5 sentence exam-ready model answers with 3-4 key scoring points'
          : 'comprehensive structured long-answer model solutions (introduction, core explanation/derivation, example, conclusion) with 5-7 key scoring points';
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction:
          'You are an experienced academic examiner preparing level-appropriate practice questions with accurate model answers and marking key points.',
        input: `Generate ${count} ${questionType === 'short' ? 'short-answer' : 'long-answer'} exam questions (~${targetMarks} marks each) for Subject: "${subject}", Topic: "${topic}", Difficulty: "${difficulty}", Student Level: "${educationLevel}". Provide ${depthDesc}.`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              subjectiveQuestions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    question: { type: 'string' },
                    marks: { type: 'integer' },
                    modelAnswer: { type: 'string' },
                    keyPoints: { type: 'array', items: { type: 'string' } },
                  },
                  required: ['question', 'marks', 'modelAnswer', 'keyPoints'],
                },
              },
            },
            required: ['subjectiveQuestions'],
          },
        },
      });
      const payload = safeParseJson<{
        subjectiveQuestions?: { question: string; marks: number; modelAnswer: string; keyPoints: string[] }[];
      }>(interaction.output_text, { subjectiveQuestions: [] });

      const valid = (Array.isArray(payload.subjectiveQuestions) ? payload.subjectiveQuestions : [])
        .filter((q) => typeof q?.question === 'string' && typeof q?.modelAnswer === 'string' && q.question.trim().length > 0)
        .slice(0, count)
        .map((q) => ({
          question: q.question.trim(),
          marks: typeof q.marks === 'number' && q.marks >= 1 && q.marks <= 20 ? q.marks : targetMarks,
          modelAnswer: q.modelAnswer.trim(),
          keyPoints: Array.isArray(q.keyPoints) ? q.keyPoints.filter((p) => typeof p === 'string').slice(0, 8) : [],
        }));

      if (valid.length === 0) {
        res.status(502).json({ error: 'Could not generate valid subjective questions. Please try again.' });
        return;
      }
      res.json({ questionType, source: 'ai_generated', questions: [], subjectiveQuestions: valid });
      return;
    }

    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        'You are an expert academic examiner. Produce accurate, unambiguous multiple-choice questions with exactly 4 distinct options, 1 correct index (0-3), and a clear educational explanation.',
      input: `Generate ${count} multiple-choice questions for Subject: "${subject}", Topic: "${topic}", Difficulty: "${difficulty}", Level: "${educationLevel}".`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            questions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  question: { type: 'string' },
                  options: { type: 'array', items: { type: 'string' } },
                  correctIndex: { type: 'integer' },
                  explanation: { type: 'string' },
                },
                required: ['question', 'options', 'correctIndex', 'explanation'],
              },
            },
          },
          required: ['questions'],
        },
      },
    });
    const payload = safeParseJson<{
      questions: { question: string; options: string[]; correctIndex: number; explanation: string }[];
    }>(interaction.output_text, { questions: [] });

    const validQuestions = (Array.isArray(payload.questions) ? payload.questions : [])
      .filter((q) => Array.isArray(q.options) && q.options.length === 4 && q.correctIndex >= 0 && q.correctIndex <= 3)
      .slice(0, count);

    if (validQuestions.length === 0) {
      res.status(502).json({ error: 'Could not generate valid exam questions. Please try again.' });
      return;
    }
    res.json({ questionType: 'mcq', source: 'ai_generated', questions: validQuestions });
  } catch (err) {
    handleGeminiError(res, err, 'Failed to generate exam questions.');
  }
});

// 3b. Level-adapted Smart Subject Lesson Generator
const subjectLessonSchema = z.object({
  subject: z.string().min(1).max(120),
  chapterTitle: z.string().min(1).max(180),
  topics: z.array(z.string().max(120)).max(20).default([]),
  educationCategory: z.string().max(40).default('undergraduate'),
  boardOrUniversity: z.string().max(140).optional(),
  courseName: z.string().max(140).optional(),
  semester: z.string().max(40).optional(),
  mode: z.enum(['full_lesson', 'formula_sheet', 'revision_guide', 'practice_questions']).default('full_lesson'),
});

app.post('/api/ai/subject-lesson', requireAuth, async (req: AuthedRequest, res: Response) => {
  const uid = req.uid || 'anonymous';
  if (!checkRateLimit(uid)) {
    res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
    return;
  }
  const parsed = subjectLessonSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid subject lesson request.' });
    return;
  }
  const { subject, chapterTitle, topics, educationCategory, boardOrUniversity, courseName, semester, mode } = parsed.data;
  const levelCtx = [
    `Education Track: ${educationCategory}`,
    boardOrUniversity ? `Board/University: ${boardOrUniversity}` : '',
    courseName ? `Course/Stream: ${courseName}` : '',
    semester ? `Class/Semester: ${semester}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  const modePrompt: Record<string, string> = {
    full_lesson:
      'Write a rich, exam-ready lesson covering: 1. Introduction & Learning Objectives, 2. Key Definitions, 3. Core Concepts & Step-by-Step Explanations (with LaTeX formulas using $...$ / $$...$$ where relevant), 4. Worked Examples, 5. Common Mistakes to Avoid, 6. Real-World Applications, 7. 5 Practice Questions with brief hints.',
    formula_sheet:
      'Create a crisp, well-organized Formula & Key Concept Sheet in Markdown using LaTeX ($...$ and $$...$$). For every formula/law/syntax rule, state symbol meanings, units, and when to apply it.',
    revision_guide:
      'Generate a high-yield Quick Revision Guide in Markdown: bullet-point summary, comparison tables where helpful, memory tips, must-know definitions, and likely exam focus areas.',
    practice_questions:
      'Generate 8 graduated practice questions (3 short, 3 medium numerical/analytical, 2 long-answer) with concise solution outlines / marking points.',
  };

  try {
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        'You are a dedicated academic teacher tailoring explanations accurately to the student’s exact education level (from 10th Standard board level up to Engineering/UG degree level). Use clean Markdown, LaTeX math ($...$ / $$...$$), and fenced code blocks where appropriate.',
      input: `${levelCtx}\nSubject: ${subject}\nChapter: ${chapterTitle}\n${topics.length ? `Topics: ${topics.join(', ')}\n` : ''}\nTask: ${modePrompt[mode]}`,
      store: false,
    });
    res.json({
      source: 'ai_generated',
      content: interaction.output_text?.trim() || 'No lesson content was generated.',
    });
  } catch (err) {
    handleGeminiError(res, err, 'Failed to generate subject lesson.');
  }
});

// 3c. Teacher/Admin Academic Document Extraction (PDF, DOCX, TXT)
app.post(
  '/api/academic/extract-doc',
  requireAuth,
  tutorDocUpload.single('file'),
  async (req: AuthedRequest, res: Response) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Please upload a PDF, DOCX, or TXT document.' });
        return;
      }
      const extracted = await extractDocumentText(req.file.buffer, req.file.originalname, req.file.mimetype);
      const cleanText = extracted.text.replace(/\s+/g, ' ').trim();
      if (cleanText.length < 20) {
        res.status(422).json({
          error: 'Could not extract sufficient text from this document. It may be scanned or image-only.',
        });
        return;
      }
      res.json({
        fileName: req.file.originalname.slice(0, 200),
        fileType: extracted.fileType,
        pageCount: extracted.pages,
        wordCount: cleanText.split(/\s+/).filter(Boolean).length,
        extractedText: cleanText.slice(0, 24000),
      });
    } catch (err) {
      console.error('Academic doc extract error:', err);
      res.status(422).json({
        error: 'Document extraction failed. Please upload a text-selectable PDF, DOCX, or TXT file.',
      });
    }
  }
);

// 4. Coding Academy — AI Code Explanation & Review (never executes user code on server!)
const codeExplainSchema = z.object({
  language: z.enum(['c', 'cpp', 'java', 'python', 'javascript', 'html', 'css', 'sql']),
  code: z.string().min(1).max(15000),
  task: z.enum(['explain', 'review', 'optimize', 'debug']).default('explain'),
  question: z.string().max(500).optional(),
});

app.post('/api/ai/code-assist', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = codeExplainSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid code review request.' });
    return;
  }
  const { language, code, task, question } = parsed.data;
  const taskPrompts: Record<string, string> = {
    explain: 'Explain what this code does line by line, including key concepts and time/space complexity.',
    review: 'Review this code for correctness, edge cases, readability, and best practices.',
    optimize: 'Suggest cleaner or faster improvements while explaining the trade-offs.',
    debug: 'Identify potential bugs, logic errors, or syntax issues and show the corrected version.',
  };

  try {
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        'You are a patient computer science mentor. Provide clear Markdown feedback with code examples. Do not claim to have executed the code in a runtime.',
      input: `Language: ${language.toUpperCase()}\nTask: ${taskPrompts[task]}${question ? `\nStudent question: ${question}` : ''}\n\nCode:\n\`\`\`${language}\n${code}\n\`\`\``,
      store: false,
    });
    res.json({ feedback: interaction.output_text?.trim() || 'No feedback generated.' });
  } catch (err) {
    handleGeminiError(res, err, 'Failed to analyze code right now.');
  }
});

// 5. Career Guidance AI
const careerSchema = z.object({
  educationLevel: z.string().min(1).max(40),
  targetRole: z.string().min(2).max(140),
  interests: z.array(z.string().max(60)).min(1).max(15),
  currentSkills: z.array(z.string().max(60)).max(20),
  goalType: z.enum(['roadmap', 'skill_gap', 'resume', 'interview']).default('roadmap'),
});

app.post('/api/ai/career', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = careerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete the career assessment fields.' });
    return;
  }
  const { educationLevel, targetRole, interests, currentSkills, goalType } = parsed.data;

  const focusMap: Record<string, string> = {
    roadmap: 'Create a structured 6-month educational learning roadmap with milestones, project ideas, and study topics.',
    skill_gap: 'Perform a clear skill gap analysis comparing current skills against typical entry-level expectations for the target role.',
    resume: 'Provide resume-building guidance: structure, bullet-point formulas, project framing, and common pitfalls to avoid.',
    interview: 'Create an interview preparation guide with technical topics, behavioral prompt frameworks, and 6 practice questions.',
  };

  try {
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        'You are an educational career advisor. Offer realistic, supportive educational suggestions and never guarantee employment, salaries, or hiring outcomes. Format in crisp Markdown.',
      input: `Student level: ${educationLevel}\nTarget role/path: ${targetRole}\nInterests: ${interests.join(', ')}\nCurrent skills: ${currentSkills.join(', ') || 'None listed yet'}\n\nTask: ${focusMap[goalType]}`,
      store: false,
    });
    res.json({ guidance: interaction.output_text?.trim() || '' });
  } catch (err) {
    handleGeminiError(res, err, 'Failed to generate career guidance.');
  }
});

// 6. Language Learning AI
const languageSchema = z.object({
  category: z.enum(['grammar', 'vocabulary', 'sentences', 'reading', 'writing']),
  targetLanguage: z.string().min(2).max(40).default('English'),
  nativeLanguage: z.string().min(2).max(40).default('English'),
  level: z.enum(['beginner', 'intermediate', 'advanced']).default('intermediate'),
  userDraft: z.string().max(10000).optional(),
});

function buildScriptInstruction(language: string): string {
  const hints: Record<string, string> = {
    Hindi: 'Use Devanagari script (हिन्दी).',
    Kannada: 'Use Kannada script (ಕನ್ನಡ).',
    Tamil: 'Use Tamil script (தமிழ்).',
    Telugu: 'Use Telugu script (తెలుగు).',
    Spanish: 'Write naturally in Spanish (Español).',
    French: 'Write naturally in French (Français).',
    German: 'Write naturally in German (Deutsch).',
    English: 'Write clearly in English.',
  };
  return hints[language] || `Write naturally in ${language} using its standard script.`;
}

app.post('/api/ai/language', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = languageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid language exercise request. Please check your inputs and draft length.' });
    return;
  }
  const { category, targetLanguage, nativeLanguage, level, userDraft } = parsed.data;
  const nativeScriptHint = buildScriptInstruction(nativeLanguage);

  if (category === 'writing') {
    const trimmedDraft = (userDraft || '').trim();
    if (trimmedDraft.length < 10) {
      res.status(400).json({
        error: 'Please enter a writing sample of at least 10 characters before requesting feedback.',
      });
      return;
    }
    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction: [
          `You are a supportive ${targetLanguage} writing tutor.`,
          `CRITICAL OUTPUT LANGUAGE RULE: Write ALL headings, feedback, grammar explanations, clarity tips, and vocabulary notes strictly in ${nativeLanguage}. ${nativeScriptHint}`,
          nativeLanguage !== 'English'
            ? `Do NOT write explanations in English. Only keep quoted words from the student's draft and the corrected/improved ${targetLanguage} sentences in ${targetLanguage}.`
            : '',
          'Format the response clearly in Markdown with sections: Overall Assessment, Corrections, Improved Version, and Key Tips.',
        ]
          .filter(Boolean)
          .join(' '),
        input: `Target language being practiced: ${targetLanguage}\nExplanation/feedback language: ${nativeLanguage}\nStudent level: ${level}\nEvaluate this writing draft:\n\n${trimmedDraft}`,
        store: false,
      });
      const feedback = interaction.output_text?.trim();
      if (!feedback) {
        res.status(502).json({ error: 'No writing feedback was generated. Please try again.' });
        return;
      }
      res.json({ mode: 'feedback', feedback });
      return;
    } catch (err) {
      handleGeminiError(res, err, 'Failed to review writing sample.');
      return;
    }
  }

  try {
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction: [
        `You are an expert ${targetLanguage} language educator teaching a student whose explanation language is ${nativeLanguage}.`,
        `CRITICAL LANGUAGE RULES:`,
        `- Write "lessonTitle", "lessonSummary", "nativeNote", and every question's "explanation" STRICTLY in ${nativeLanguage}. ${nativeScriptHint}`,
        nativeLanguage !== 'English'
          ? `- Do NOT fall back to English for lessonTitle, lessonSummary, nativeNote, or explanation.`
          : '',
        `- Write the interactive quiz "question" and all 4 "options" to test ${targetLanguage} (${category}). If ${targetLanguage} differs from ${nativeLanguage}, the learner can be prompted in ${nativeLanguage} with ${targetLanguage} choices/sentences.`,
        `- Return exactly 4 distinct options per question and a 0-based correctIndex (0, 1, 2, or 3).`,
      ]
        .filter(Boolean)
        .join('\n'),
      input: `Category: ${category}\nTarget language to learn/practice: ${targetLanguage}\nExplanation/output language (MUST use for lesson & explanations): ${nativeLanguage}\nDifficulty: ${level}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            lessonTitle: { type: 'string' },
            lessonSummary: { type: 'string' },
            nativeNote: { type: 'string' },
            questions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  question: { type: 'string' },
                  options: { type: 'array', items: { type: 'string' } },
                  correctIndex: { type: 'integer' },
                  explanation: { type: 'string' },
                },
                required: ['question', 'options', 'correctIndex', 'explanation'],
              },
            },
          },
          required: ['lessonTitle', 'lessonSummary', 'nativeNote', 'questions'],
        },
      },
    });
    const data = safeParseJson<{
      lessonTitle?: string;
      lessonSummary?: string;
      nativeNote?: string;
      questions?: { question?: string; options?: string[]; correctIndex?: number; explanation?: string }[];
    }>(interaction.output_text, {
      lessonTitle: 'Language Practice',
      lessonSummary: '',
      nativeNote: '',
      questions: [],
    });

    const validQuestions = (Array.isArray(data.questions) ? data.questions : [])
      .filter(
        (q): q is { question: string; options: string[]; correctIndex: number; explanation: string } =>
          typeof q?.question === 'string' &&
          q.question.trim().length > 0 &&
          Array.isArray(q.options) &&
          q.options.length >= 2 &&
          q.options.every((opt) => typeof opt === 'string') &&
          typeof q.correctIndex === 'number' &&
          q.correctIndex >= 0 &&
          q.correctIndex < q.options.length
      )
      .slice(0, 6)
      .map((q) => ({
        question: q.question.trim(),
        options: q.options.slice(0, 4),
        correctIndex: Math.min(q.correctIndex, Math.min(q.options.length, 4) - 1),
        explanation: typeof q.explanation === 'string' ? q.explanation : '',
      }));

    if (validQuestions.length === 0) {
      res.status(502).json({
        error: 'Could not generate valid language exercises right now. Please try again.',
      });
      return;
    }

    res.json({
      mode: 'exercise',
      lessonTitle: typeof data.lessonTitle === 'string' && data.lessonTitle.trim() ? data.lessonTitle : 'Language Practice',
      lessonSummary: typeof data.lessonSummary === 'string' ? data.lessonSummary : '',
      nativeNote: typeof data.nativeNote === 'string' ? data.nativeNote : '',
      questions: validQuestions,
    });
  } catch (err) {
    handleGeminiError(res, err, 'Failed to generate language exercises.');
  }
});

// 6b. Voice Agent — Speech-to-Text (Gemini 3.5 Transcribe, v1beta)
app.post(
  '/api/ai/transcribe',
  requireAuth,
  audioUpload.single('audio'),
  async (req: AuthedRequest, res: Response) => {
    const uid = req.uid || 'anonymous';
    if (!checkRateLimit(uid)) {
      res.status(429).json({
        error: 'Too many voice requests. Please wait a minute and try again.',
      });
      return;
    }
    if (!req.file || !req.file.buffer || req.file.buffer.length === 0) {
      res.status(400).json({ error: 'No audio recording received. Please record your question and try again.' });
      return;
    }
    if (req.file.buffer.length < 300) {
      res.status(400).json({ error: 'Recording was too short. Please hold or speak a little longer.' });
      return;
    }
    try {
      const mimeType = normalizeAudioMime(req.file.mimetype, req.file.originalname);
      const interaction = await withTimeout(
        audioAi.interactions.create({
          model: GEMINI_STT_MODEL,
          input: [
            {
              type: 'audio',
              data: req.file.buffer.toString('base64'),
              mime_type: mimeType,
            },
            {
              type: 'text',
              text: 'Transcribe this spoken student question accurately. Preserve mathematical terms, programming keywords, and the original spoken language. Return only the exact transcript text.',
            },
          ],
          store: false,
        }),
        30_000,
        'Audio transcription'
      );

      const transcript = (interaction.output_text || '').trim();
      if (!transcript) {
        res.status(422).json({
          error: 'No clear speech was detected. Please try speaking closer to your microphone.',
        });
        return;
      }

      recordUsageSuccess(uid, 'gemini', GEMINI_STT_MODEL, '', transcript);
      res.json({ transcript });
    } catch (err) {
      recordUsageError(uid);
      handleGeminiError(res, err, 'Could not transcribe audio right now. Please try again.');
    }
  }
);

// 6c. Voice Agent — Text-to-Speech (Gemini 3.8 Flash Lite TTS, v1beta)
const ttsSchema = z.object({
  text: z.string().trim().min(1).max(4000),
  voice: z.enum(VOICE_NAMES).optional().default('Zephyr'),
  language: z.string().trim().min(1).max(60).optional().default('English'),
});

app.post('/api/ai/tts', requireAuth, async (req: AuthedRequest, res: Response) => {
  const uid = req.uid || 'anonymous';
  if (!checkRateLimit(uid)) {
    res.status(429).json({
      error: 'Too many voice requests. Please wait a minute and try again.',
    });
    return;
  }

  const parsed = ttsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid voice synthesis request.' });
    return;
  }

  const speakable = toSpeakableText(parsed.data.text);
  if (!speakable) {
    res.status(400).json({ error: 'There is no speakable text in this message.' });
    return;
  }

  const langCode = resolveLanguageCode(parsed.data.language);
  const voice = parsed.data.voice;

  try {
    const interaction = await withTimeout(
      audioAi.interactions.create({
        model: GEMINI_TTS_MODEL,
        input: [
          {
            type: 'text',
            text: speakable,
            annotations: [
              {
                type: 'speech_metadata',
                style: 'Warm, clear, articulate academic tutor speaking at a comfortable teaching pace',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [{ language: langCode, voice }],
        },
        store: false,
      }),
      35_000,
      'Voice synthesis'
    );

    const outputAudio = (interaction as unknown as {
      output_audio?: { data?: string; mime_type?: string };
    }).output_audio;

    if (!outputAudio?.data) {
      res.status(502).json({ error: 'Voice service returned empty audio. Please try again.' });
      return;
    }

    recordUsageSuccess(uid, 'gemini', GEMINI_TTS_MODEL, speakable, '');
    res.json({
      audioBase64: outputAudio.data,
      mimeType: outputAudio.mime_type || 'audio/wav',
      voice,
    });
  } catch (err) {
    recordUsageError(uid);
    handleGeminiError(res, err, 'Could not generate spoken audio right now. Please try again.');
  }
});

// 7. Multer & generic error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (
    err.message?.includes('Only PDF files') ||
    err.message?.includes('Only audio files') ||
    err.message?.includes('Unsupported file type') ||
    err.message?.includes('File too large')
  ) {
    res.status(400).json({ error: err.message });
    return;
  }
  console.error('Server error:', err);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

// Vite dev / static production serving
async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`EduSmart AI server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
