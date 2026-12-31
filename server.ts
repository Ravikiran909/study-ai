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

const GEMINI_MODEL = 'gemini-3.5-flash-lite';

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

  const systemInstruction = buildSystemInstruction({
    subject,
    educationLevel: normalizedEdu,
    knowledgeLevel: knowledgeLevel as KnowledgeLevel,
    responseLength,
    language,
    learningTool: (learningTool || null) as LearningToolId | null,
    documentContext,
  });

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

// 3. Exam Preparation — Generate MCQs
const examSchema = z.object({
  subject: z.string().min(1).max(80),
  topic: z.string().min(1).max(120),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced']),
  count: z.number().int().min(3).max(15).default(6),
  educationLevel: z.string().max(40).default('college'),
});

app.post('/api/ai/exam-questions', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = examSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid exam generation parameters.' });
    return;
  }
  const { subject, topic, difficulty, count, educationLevel } = parsed.data;
  try {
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

    const validQuestions = (payload.questions || [])
      .filter((q) => Array.isArray(q.options) && q.options.length === 4 && q.correctIndex >= 0 && q.correctIndex <= 3)
      .slice(0, count);

    if (validQuestions.length === 0) {
      res.status(502).json({ error: 'Could not generate valid exam questions. Please try again.' });
      return;
    }
    res.json({ questions: validQuestions });
  } catch (err) {
    handleGeminiError(res, err, 'Failed to generate exam questions.');
  }
});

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
  nativeLanguage: z.string().min(2).max(40).default('English'),
  level: z.enum(['beginner', 'intermediate', 'advanced']).default('intermediate'),
  userDraft: z.string().max(2000).optional(),
});

app.post('/api/ai/language', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = languageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid language exercise request.' });
    return;
  }
  const { category, nativeLanguage, level, userDraft } = parsed.data;

  if (category === 'writing' && userDraft && userDraft.trim().length >= 10) {
    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction: `You are an encouraging English writing tutor. Provide grammar corrections, clarity suggestions, improved phrasing, and explanations in ${nativeLanguage} when helpful. Use Markdown.`,
        input: `Student level: ${level}\nEvaluate this writing draft:\n\n${userDraft.trim()}`,
        store: false,
      });
      res.json({ mode: 'feedback', feedback: interaction.output_text?.trim() || '' });
      return;
    } catch (err) {
      handleGeminiError(res, err, 'Failed to review writing sample.');
      return;
    }
  }

  try {
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        'You are an English language educator. Generate a concise mini-lesson and 4 interactive multiple-choice exercises with clear explanations, including brief translation/support notes in the requested native language.',
      input: `Category: ${category}\nDifficulty: ${level}\nSupport/explanation language: ${nativeLanguage}`,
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
      lessonTitle: string;
      lessonSummary: string;
      nativeNote: string;
      questions: { question: string; options: string[]; correctIndex: number; explanation: string }[];
    }>(interaction.output_text, {
      lessonTitle: 'Language Practice',
      lessonSummary: '',
      nativeNote: '',
      questions: [],
    });
    res.json({ mode: 'exercise', ...data });
  } catch (err) {
    handleGeminiError(res, err, 'Failed to generate language exercises.');
  }
});

// 7. Multer & generic error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (
    err.message?.includes('Only PDF files') ||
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
