import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Bookmark,
  BookmarkCheck,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  FileText,
  Headphones,
  History,
  Loader2,
  MessageSquare,
  Mic,
  Paperclip,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch, auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { LANGUAGES_LIST } from '../lib/catalog';
import { recordLearningActivity } from '../lib/activity';
import { MarkdownView } from '../components/MarkdownView';
import { TutorVoiceAgent, type TutorVoiceName } from '../components/TutorVoiceAgent';
import type {
  ActiveTutorDocument,
  AiUsageStats,
  KnowledgeLevel,
  LearningToolId,
  ProviderStatus,
  PublicModelInfo,
  ResponseLength,
  SavedAnswer,
  TutorDocumentRecord,
  TutorEducationLevel,
  TutorMessage,
  TutorSession,
  UserProfile,
} from '../lib/types';

const TUTOR_SUBJECTS = [
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Computer Science',
  'Programming',
  'Engineering',
  'English',
  'Economics',
  'History',
  'Geography',
  'General Knowledge',
  'Research & Project Assistance',
];

const EDUCATION_OPTIONS: { value: TutorEducationLevel; label: string }[] = [
  { value: 'school', label: 'School' },
  { value: 'diploma', label: 'Diploma' },
  { value: 'undergraduate', label: 'Undergraduate' },
  { value: 'engineering', label: 'Engineering' },
  { value: 'postgraduate', label: 'Postgraduate' },
  { value: 'research', label: 'Research' },
];

const KNOWLEDGE_OPTIONS: { value: KnowledgeLevel; label: string }[] = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
];

const LENGTH_OPTIONS: { value: ResponseLength; label: string; hint: string }[] = [
  { value: 'quick', label: 'Quick', hint: 'Concise core answer (~100–180 words)' },
  { value: 'standard', label: 'Standard', hint: 'Balanced explanation (~300–500 words)' },
  { value: 'detailed', label: 'Detailed', hint: 'Textbook depth (~750–1,400 words)' },
  { value: 'expert', label: 'Expert', hint: 'Derivations & rigor (~1,000–1,800 words)' },
];

const LEARNING_TOOLS: { id: LearningToolId; label: string; placeholder: string }[] = [
  { id: 'eli_beginner', label: 'Explain Like Beginner', placeholder: 'Topic or formula to explain simply...' },
  { id: 'real_life_examples', label: 'Real-Life Examples', placeholder: 'Concept to illustrate with real-world cases...' },
  { id: 'study_notes', label: 'Study Notes', placeholder: 'Chapter or topic for structured revision notes...' },
  { id: 'mcqs', label: 'Generate MCQs', placeholder: 'Topic to build 5 practice MCQs for...' },
  { id: 'flashcards', label: 'Flashcards', placeholder: 'Topic to generate 8 study flashcards...' },
  { id: 'practice_questions', label: 'Practice Qs', placeholder: 'Topic for tiered Easy/Medium/Hard problems...' },
  { id: 'compare_concepts', label: 'Compare Concepts', placeholder: 'e.g., BFS vs DFS, or Mitosis vs Meiosis...' },
  { id: 'mind_map', label: 'Mind Map', placeholder: 'Topic to outline as a concept hierarchy...' },
  { id: 'revision_plan', label: 'Revision Plan', placeholder: 'Exam subject & days left to prepare...' },
  { id: 'translate', label: 'Translate', placeholder: 'Text or concept to translate accurately...' },
  { id: 'assignment_outline', label: 'Assignment Outline', placeholder: 'Essay or project prompt to outline...' },
  { id: 'research_explainer', label: 'Research Breakdown', placeholder: 'Paper or research problem to break down...' },
];

const STARTER_PROMPTS = [
  {
    subject: 'Mathematics',
    prompt: 'Derive the solution to the linear first-order differential equation dy/dx + P(x)y = Q(x) step by step with a worked example and practice problems.',
  },
  {
    subject: 'Programming',
    prompt: 'Explain Dijkstra’s shortest path algorithm in Python with complete code, sample input/output, time & space complexity, and common pitfalls.',
  },
  {
    subject: 'Physics',
    prompt: 'Explain Maxwell’s equations intuitively and mathematically, connecting each law to real-world engineering applications.',
  },
  {
    subject: 'Research & Project Assistance',
    prompt: 'Help me design a clear methodology and evaluation plan for a machine learning project predicting energy consumption.',
  },
];

function mapInitialEducation(level?: string): TutorEducationLevel {
  if (level === 'school') return 'school';
  if (level === 'engineering') return 'engineering';
  if (level === 'educator') return 'postgraduate';
  return 'undergraduate';
}

function downloadMarkdown(fileName: string, content: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

type SidebarTab = 'history' | 'saved' | 'docs' | 'models';

export function TutorView({ profile }: { profile: UserProfile }) {
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('history');
  const [sessions, setSessions] = useState<TutorSession[]>([]);
  const [savedAnswers, setSavedAnswers] = useState<SavedAnswer[]>([]);
  const [docRecords, setDocRecords] = useState<TutorDocumentRecord[]>([]);
  const [models, setModels] = useState<PublicModelInfo[]>([]);
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [usage, setUsage] = useState<AiUsageStats | null>(null);
  const [loadingModels, setLoadingModels] = useState(true);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [subject, setSubject] = useState<string>(TUTOR_SUBJECTS[0]);
  const [educationLevel, setEducationLevel] = useState<TutorEducationLevel>(() => mapInitialEducation(profile.educationLevel));
  const [knowledgeLevel, setKnowledgeLevel] = useState<KnowledgeLevel>('intermediate');
  const [responseLength, setResponseLength] = useState<ResponseLength>('detailed');
  const [language, setLanguage] = useState<string>('English');
  const [selectedModelId, setSelectedModelId] = useState<string>('auto');
  const [activeTool, setActiveTool] = useState<LearningToolId | null>(null);
  const [showTools, setShowTools] = useState<boolean>(true);

  const [attachedDoc, setAttachedDoc] = useState<ActiveTutorDocument | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [savedIdxSet, setSavedIdxSet] = useState<Record<number, boolean>>({});
  const [previewSaved, setPreviewSaved] = useState<SavedAnswer | null>(null);

  // Voice Agent, Read Aloud (TTS), and Mic Dictation (STT) state
  const [voiceAgentOpen, setVoiceAgentOpen] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState<TutorVoiceName>('Zephyr');
  const [speakingIdx, setSpeakingIdx] = useState<number | null>(null);
  const [loadingTtsIdx, setLoadingTtsIdx] = useState<number | null>(null);
  const [dictating, setDictating] = useState(false);
  const [transcribingMic, setTranscribingMic] = useState(false);

  const endRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesRef = useRef<TutorMessage[]>(messages);
  messagesRef.current = messages;
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsUrlRef = useRef<string | null>(null);
  const dictateRecorderRef = useRef<MediaRecorder | null>(null);
  const dictateStreamRef = useRef<MediaStream | null>(null);
  const dictateChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    return () => {
      if (ttsAudioRef.current) {
        ttsAudioRef.current.pause();
        ttsAudioRef.current = null;
      }
      if (ttsUrlRef.current) {
        URL.revokeObjectURL(ttsUrlRef.current);
        ttsUrlRef.current = null;
      }
      if (dictateRecorderRef.current && dictateRecorderRef.current.state !== 'inactive') {
        try {
          dictateRecorderRef.current.stop();
        } catch {
          // Ignore stop errors on unmount
        }
      }
      if (dictateStreamRef.current) {
        dictateStreamRef.current.getTracks().forEach((t) => t.stop());
        dictateStreamRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function loadData() {
      setLoadingList(true);
      try {
        const [sessSnap, savedSnap, docsSnap] = await Promise.all([
          getDocs(query(collection(db, 'tutorSessions'), where('userId', '==', profile.uid), limit(30))),
          getDocs(query(collection(db, 'savedAnswers'), where('userId', '==', profile.uid), limit(40))),
          getDocs(query(collection(db, 'tutorDocuments'), where('userId', '==', profile.uid), limit(25))),
        ]);
        if (!active) return;
        setSessions(sessSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TutorSession, 'id'>) })));
        setSavedAnswers(savedSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavedAnswer, 'id'>) })));
        setDocRecords(docsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TutorDocumentRecord, 'id'>) })));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'tutorSessions');
      } finally {
        if (active) setLoadingList(false);
      }
    }
    loadData();
    return () => {
      active = false;
    };
  }, [profile.uid]);

  async function refreshModelsAndUsage() {
    setLoadingModels(true);
    try {
      const [reg, u] = await Promise.all([
        apiFetch<{ models: PublicModelInfo[]; providers: ProviderStatus[] }>('/api/ai/models'),
        apiFetch<AiUsageStats>('/api/ai/usage'),
      ]);
      setModels(reg.models);
      setProviders(reg.providers);
      setUsage(u);
    } catch (err) {
      console.error('Failed to load AI models registry:', err);
    } finally {
      setLoadingModels(false);
    }
  }

  useEffect(() => {
    refreshModelsAndUsage();
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  const groupedModels = useMemo(() => {
    const groups: Record<string, PublicModelInfo[]> = {};
    for (const m of models) {
      if (!groups[m.providerLabel]) groups[m.providerLabel] = [];
      groups[m.providerLabel].push(m);
    }
    return groups;
  }, [models]);

  const configuredProviderCount = providers.filter((p) => p.configured).length;
  const availableModelCount = models.filter((m) => m.available).length;

  function startNewChat() {
    setActiveId(null);
    setMessages([]);
    setSavedIdxSet({});
    setError('');
    setPreviewSaved(null);
  }

  function selectSession(s: TutorSession) {
    setActiveId(s.id);
    setMessages(s.messages || []);
    setSubject(s.subject || TUTOR_SUBJECTS[0]);
    setEducationLevel(mapInitialEducation(s.educationLevel));
    if (s.knowledgeLevel) setKnowledgeLevel(s.knowledgeLevel);
    if (s.responseLength) setResponseLength(s.responseLength);
    if (s.language) setLanguage(s.language);
    if (s.modelId && models.some((m) => m.id === s.modelId && m.available)) {
      setSelectedModelId(s.modelId);
    }
    setSavedIdxSet({});
    setPreviewSaved(null);
    setError('');
  }

  async function deleteSession(id: string) {
    try {
      await deleteDoc(doc(db, 'tutorSessions', id));
      setSessions((prev) => prev.filter((s) => s.id !== id));
      if (activeId === id) startNewChat();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `tutorSessions/${id}`);
    }
  }

  async function deleteSavedAnswer(id: string) {
    try {
      await deleteDoc(doc(db, 'savedAnswers', id));
      setSavedAnswers((prev) => prev.filter((a) => a.id !== id));
      if (previewSaved?.id === id) setPreviewSaved(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `savedAnswers/${id}`);
    }
  }

  async function deleteDocRecord(id: string) {
    try {
      await deleteDoc(doc(db, 'tutorDocuments', id));
      setDocRecords((prev) => prev.filter((d) => d.id !== id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `tutorDocuments/${id}`);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setUploadingDoc(true);
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('Please sign in to upload documents.');
      const token = await user.getIdToken();
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/ai/tutor-doc', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Document upload failed (HTTP ${res.status}).`);
      }

      const uploaded = data as ActiveTutorDocument;
      setAttachedDoc(uploaded);

      const metaRef = await addDoc(collection(db, 'tutorDocuments'), {
        userId: profile.uid,
        fileName: uploaded.fileName.slice(0, 200),
        fileType: uploaded.fileType,
        wordCount: uploaded.wordCount,
        pageCount: uploaded.pageCount,
        chunkCount: uploaded.chunks.length,
        createdAt: serverTimestamp(),
      });
      setDocRecords((prev) => [
        {
          id: metaRef.id,
          userId: profile.uid,
          fileName: uploaded.fileName,
          fileType: uploaded.fileType,
          wordCount: uploaded.wordCount,
          pageCount: uploaded.pageCount,
          chunkCount: uploaded.chunks.length,
        },
        ...prev,
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to extract document text.');
    } finally {
      setUploadingDoc(false);
    }
  }

  async function sendPrompt(
    promptText: string,
    baseMessages: TutorMessage[],
    options?: { voiceMode?: boolean }
  ): Promise<{ reply: string; modelName: string } | null> {
    if (!promptText || sending) return null;
    setError('');
    setPreviewSaved(null);

    const userMsg: TutorMessage = {
      role: 'user',
      content: promptText,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...baseMessages, userMsg].slice(-38);
    setMessages(nextHistory);
    setSending(true);

    try {
      const res = await apiFetch<{
        reply: string;
        provider: string;
        providerLabel: string;
        modelId: string;
        modelName: string;
        autoSelected: boolean;
        routingReason: string;
        citedSections: { fileName: string; section: number }[];
      }>('/api/ai/tutor', {
        method: 'POST',
        body: JSON.stringify({
          message: promptText,
          subject,
          educationLevel,
          knowledgeLevel,
          responseLength,
          language,
          modelId: selectedModelId,
          learningTool: activeTool,
          voiceMode: Boolean(options?.voiceMode),
          document: attachedDoc
            ? {
                fileName: attachedDoc.fileName.slice(0, 200),
                chunks: attachedDoc.chunks
                  .filter((c) => typeof c.text === 'string' && c.text.trim().length > 0)
                  .slice(0, 40)
                  .map((c) => ({ index: c.index, text: c.text.slice(0, 4500) })),
              }
            : null,
          history: baseMessages
            .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim().length > 0)
            .slice(-12)
            .map((m) => ({ role: m.role, content: m.content.slice(0, 12000) })),
        }),
      });

      const assistantMsg: TutorMessage = {
        role: 'assistant',
        content: res.reply,
        timestamp: new Date().toISOString(),
        provider: res.provider,
        providerLabel: res.providerLabel,
        modelId: res.modelId,
        modelName: res.modelName,
        routingReason: res.routingReason,
        responseLength,
        citedSections: res.citedSections || [],
      };
      const updatedMsgs = [...nextHistory, assistantMsg].slice(-40);
      setMessages(updatedMsgs);

      const sessionTitle = (promptText.length > 60 ? `${promptText.slice(0, 60)}...` : promptText).slice(0, 160);
      const sessionPayload: Record<string, unknown> = {
        subject,
        educationLevel,
        knowledgeLevel,
        responseLength,
        language,
        provider: res.provider,
        modelId: res.modelId,
        modelName: res.modelName,
        messageCount: updatedMsgs.length,
        lastMessage: res.reply.slice(0, 560),
        messages: updatedMsgs,
        updatedAt: serverTimestamp(),
      };
      if (attachedDoc) {
        sessionPayload.attachedDocName = attachedDoc.fileName.slice(0, 200);
      }

      if (!activeId) {
        const ref = await addDoc(collection(db, 'tutorSessions'), {
          userId: profile.uid,
          title: sessionTitle,
          ...sessionPayload,
          createdAt: serverTimestamp(),
        });
        const newSession: TutorSession = {
          id: ref.id,
          userId: profile.uid,
          title: sessionTitle,
          subject,
          educationLevel,
          knowledgeLevel,
          responseLength,
          language,
          provider: res.provider,
          modelId: res.modelId,
          modelName: res.modelName,
          attachedDocName: attachedDoc?.fileName,
          messageCount: updatedMsgs.length,
          lastMessage: res.reply.slice(0, 560),
          messages: updatedMsgs,
        };
        setActiveId(ref.id);
        setSessions((prev) => [newSession, ...prev]);
      } else {
        await updateDoc(doc(db, 'tutorSessions', activeId), sessionPayload);
        setSessions((prev) =>
          prev.map((s) =>
            s.id === activeId
              ? {
                  ...s,
                  subject,
                  educationLevel,
                  knowledgeLevel,
                  responseLength,
                  language,
                  provider: res.provider,
                  modelId: res.modelId,
                  modelName: res.modelName,
                  attachedDocName: attachedDoc?.fileName ?? s.attachedDocName,
                  messageCount: updatedMsgs.length,
                  messages: updatedMsgs,
                }
              : s
          )
        );
      }

      // Refresh server usage counters quietly
      apiFetch<AiUsageStats>('/api/ai/usage').then(setUsage).catch(() => {});

      await recordLearningActivity({
        uid: profile.uid,
        module: 'AI Tutor',
        action: `Studied ${subject} (${res.modelName}): ${promptText.slice(0, 50)}`,
        subject,
        durationMinutes: responseLength === 'detailed' || responseLength === 'expert' ? 8 : 5,
        pointsEarned: responseLength === 'detailed' || responseLength === 'expert' ? 8 : 5,
      });

      return { reply: res.reply, modelName: res.modelName };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach AI Tutor.');
      return null;
    } finally {
      setSending(false);
    }
  }

  function stopTtsPlayback() {
    if (ttsAudioRef.current) {
      ttsAudioRef.current.onended = null;
      ttsAudioRef.current.onerror = null;
      ttsAudioRef.current.pause();
      ttsAudioRef.current = null;
    }
    if (ttsUrlRef.current) {
      URL.revokeObjectURL(ttsUrlRef.current);
      ttsUrlRef.current = null;
    }
    setSpeakingIdx(null);
  }

  async function handleToggleSpeakMessage(idx: number, content: string) {
    if (speakingIdx === idx) {
      stopTtsPlayback();
      return;
    }
    stopTtsPlayback();
    setLoadingTtsIdx(idx);
    setError('');
    try {
      const res = await apiFetch<{ audioBase64: string; mimeType: string }>('/api/ai/tts', {
        method: 'POST',
        body: JSON.stringify({
          text: content.slice(0, 3500),
          voice: selectedVoice,
          language,
        }),
      });
      const binary = atob(res.audioBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([bytes], { type: res.mimeType || 'audio/wav' }));
      ttsUrlRef.current = url;
      const audio = new Audio(url);
      ttsAudioRef.current = audio;
      setSpeakingIdx(idx);
      audio.onended = () => stopTtsPlayback();
      audio.onerror = () => {
        stopTtsPlayback();
        setError('Could not play spoken audio in this browser.');
      };
      await audio.play();
    } catch (err) {
      stopTtsPlayback();
      setError(err instanceof Error ? err.message : 'Could not generate spoken audio.');
    } finally {
      setLoadingTtsIdx(null);
    }
  }

  async function handleToggleDictation() {
    if (dictating) {
      if (dictateRecorderRef.current && dictateRecorderRef.current.state === 'recording') {
        dictateRecorderRef.current.stop();
      }
      return;
    }
    if (transcribingMic) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone dictation is not supported in this browser.');
      return;
    }
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      dictateStreamRef.current = stream;
      const preferred = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/wav'].find(
        (m) => MediaRecorder.isTypeSupported(m)
      );
      const recorder = preferred ? new MediaRecorder(stream, { mimeType: preferred }) : new MediaRecorder(stream);
      dictateRecorderRef.current = recorder;
      dictateChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) dictateChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        const mime = recorder.mimeType || preferred || 'audio/webm';
        const blob = new Blob(dictateChunksRef.current, { type: mime });
        dictateChunksRef.current = [];
        dictateRecorderRef.current = null;
        if (dictateStreamRef.current) {
          dictateStreamRef.current.getTracks().forEach((t) => t.stop());
          dictateStreamRef.current = null;
        }
        setDictating(false);
        if (blob.size < 400) {
          setError('Recording was too short. Please try speaking again.');
          return;
        }
        setTranscribingMic(true);
        try {
          const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : mime.includes('wav') ? 'wav' : 'webm';
          const formData = new FormData();
          formData.append('audio', blob, `dictation.${ext}`);
          const res = await apiFetch<{ transcript: string }>('/api/ai/transcribe', {
            method: 'POST',
            body: formData,
          });
          if (res.transcript?.trim()) {
            setInput((prev) => (prev.trim() ? `${prev.trim()} ${res.transcript.trim()}` : res.transcript.trim()));
            textareaRef.current?.focus();
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not transcribe voice input.');
        } finally {
          setTranscribingMic(false);
        }
      };
      recorder.start(250);
      setDictating(true);
    } catch {
      setError('Microphone permission was denied. Allow mic access to use voice dictation.');
      setDictating(false);
    }
  }

  async function handleVoiceMessage(transcript: string): Promise<{ reply: string; modelName?: string } | null> {
    return sendPrompt(transcript, messagesRef.current, { voiceMode: true });
  }

  async function handleSend(e?: React.FormEvent) {
    e?.preventDefault();
    const prompt = input.trim();
    if (!prompt || sending) return;
    setInput('');
    await sendPrompt(prompt, messages);
  }

  async function handleRegenerate(assistantIdx: number) {
    if (sending) return;
    const prevUserIdx = assistantIdx - 1;
    if (prevUserIdx < 0 || messages[prevUserIdx]?.role !== 'user') return;
    const promptToRetry = messages[prevUserIdx].content;
    const baseHistory = messages.slice(0, prevUserIdx);
    await sendPrompt(promptToRetry, baseHistory);
  }

  async function handleCopyMessage(idx: number, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1800);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  }

  async function handleSaveAnswer(idx: number) {
    const msg = messages[idx];
    if (!msg || msg.role !== 'assistant' || savedIdxSet[idx]) return;
    const promptText =
      idx > 0 && messages[idx - 1]?.role === 'user' ? messages[idx - 1].content : `${subject} question`;
    const title = (promptText.length > 90 ? `${promptText.slice(0, 90)}...` : promptText).slice(0, 180);
    const respLen: ResponseLength = msg.responseLength || responseLength;

    try {
      const ref = await addDoc(collection(db, 'savedAnswers'), {
        userId: profile.uid,
        title,
        subject,
        provider: (msg.provider || 'gemini').slice(0, 40),
        modelName: (msg.modelName || 'Gemini Helium').slice(0, 120),
        responseLength: respLen,
        prompt: promptText.slice(0, 4000),
        content: msg.content.slice(0, 30000),
        createdAt: serverTimestamp(),
      });
      setSavedIdxSet((prev) => ({ ...prev, [idx]: true }));
      setSavedAnswers((prev) => [
        {
          id: ref.id,
          userId: profile.uid,
          title,
          subject,
          provider: msg.provider || 'gemini',
          modelName: msg.modelName || 'Gemini Helium',
          responseLength: respLen,
          prompt: promptText,
          content: msg.content,
        },
        ...prev,
      ]);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'savedAnswers');
    }
  }

  function handleExportChat() {
    if (messages.length === 0) return;
    const lines = [
      `# EduSmart AI Tutor — ${subject}`,
      `Education Level: ${educationLevel} | Knowledge: ${knowledgeLevel} | Depth: ${responseLength} | Language: ${language}`,
      attachedDoc ? `Document: ${attachedDoc.fileName}` : '',
      '',
      ...messages.flatMap((m) => {
        if (m.role === 'user') return [`## Student`, '', m.content, ''];
        const meta = m.modelName ? ` (${m.modelName}${m.providerLabel ? ` · ${m.providerLabel}` : ''})` : '';
        return [`## AI Tutor${meta}`, '', m.content, ''];
      }),
    ];
    const slug = subject.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadMarkdown(`edusmart-tutor-${slug}.md`, lines.filter((l) => l !== undefined).join('\n'));
  }

  function handleExportSingle(msg: TutorMessage, idx: number) {
    const promptText = idx > 0 && messages[idx - 1]?.role === 'user' ? messages[idx - 1].content : '';
    const md = [
      `# EduSmart AI Tutor — ${subject}`,
      msg.modelName ? `Model: ${msg.modelName} (${msg.providerLabel || msg.provider || 'AI'})` : '',
      '',
      promptText ? `## Question\n\n${promptText}\n` : '',
      `## Explanation\n\n${msg.content}`,
    ]
      .filter(Boolean)
      .join('\n');
    downloadMarkdown(`edusmart-answer-${idx + 1}.md`, md);
  }

  const activeToolInfo = LEARNING_TOOLS.find((t) => t.id === activeTool);

  return (
    <div className="space-y-4">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Multi-Model AI Tutor
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Detailed subject explanations with LaTeX math, highlighted code, document Q&A, and real provider routing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => {
              stopTtsPlayback();
              setVoiceAgentOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-xs font-semibold text-blue-700 dark:text-blue-300 whitespace-nowrap"
          >
            <Headphones className="w-3.5 h-3.5" />
            Voice Agent
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingDoc}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap disabled:opacity-50"
          >
            {uploadingDoc ? <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" /> : <Upload className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
            Upload PDF / DOCX / TXT
          </button>
          <button
            type="button"
            onClick={handleExportChat}
            disabled={messages.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            Export
          </button>
          <button
            type="button"
            onClick={startNewChat}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white text-xs font-medium whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New Chat
          </button>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2.5">
          <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 space-y-1">
            <span>AI Model</span>
            <select
              value={selectedModelId}
              onChange={(e) => setSelectedModelId(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            >
              <option value="auto">Auto Routing (Smart)</option>
              {Object.entries(groupedModels).map(([providerLabel, list]) => (
                <optgroup key={providerLabel} label={providerLabel}>
                  {list.map((m) => (
                    <option key={m.id} value={m.id} disabled={!m.available}>
                      {m.name} {m.available ? '' : '(Not configured)'}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 space-y-1">
            <span>Subject Mode</span>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            >
              {TUTOR_SUBJECTS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>

          <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 space-y-1">
            <span>Answer Depth</span>
            <select
              value={responseLength}
              onChange={(e) => setResponseLength(e.target.value as ResponseLength)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            >
              {LENGTH_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </label>

          <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 space-y-1">
            <span>Education Level</span>
            <select
              value={educationLevel}
              onChange={(e) => setEducationLevel(e.target.value as TutorEducationLevel)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            >
              {EDUCATION_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </label>

          <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 space-y-1">
            <span>Knowledge Level</span>
            <select
              value={knowledgeLevel}
              onChange={(e) => setKnowledgeLevel(e.target.value as KnowledgeLevel)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            >
              {KNOWLEDGE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </label>

          <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 space-y-1">
            <span>Language</span>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            >
              {LANGUAGES_LIST.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </label>
        </div>

        {/* Learning Tools Toggle & Row */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowTools((v) => !v)}
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400"
            >
              <Wrench className="w-3.5 h-3.5" />
              AI Learning Tools {activeToolInfo ? `— Active: ${activeToolInfo.label}` : ''}
            </button>
            <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {activeTool && (
                <button
                  type="button"
                  onClick={() => setActiveTool(null)}
                  className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                >
                  Clear tool
                </button>
              )}
              <span>
                {configuredProviderCount}/{providers.length || 4} providers connected · {availableModelCount} models ready
              </span>
            </div>
          </div>

          {showTools && (
            <div className="flex flex-wrap gap-1.5">
              {LEARNING_TOOLS.map((tool) => {
                const isSelected = activeTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => setActiveTool(isSelected ? null : tool.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-400 dark:hover:border-blue-500'
                    }`}
                  >
                    {tool.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Sidebar: History | Saved | Docs | Models */}
        <aside className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col h-[580px] overflow-hidden">
          <div className="grid grid-cols-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80">
            {(
              [
                { id: 'history', label: 'Chats', icon: History },
                { id: 'saved', label: 'Saved', icon: Bookmark },
                { id: 'docs', label: 'Docs', icon: FileText },
                { id: 'models', label: 'Models', icon: Cpu },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = sidebarTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSidebarTab(tab.id)}
                  className={`py-2.5 px-1 flex flex-col items-center gap-1 text-[10px] font-semibold border-b-2 transition-colors ${
                    active
                      ? 'border-blue-600 text-blue-700 dark:text-blue-400 bg-white dark:bg-slate-900'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto p-3">
            {sidebarTab === 'history' && (
              <>
                {loadingList ? (
                  <div className="space-y-2">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="h-12 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse" />
                    ))}
                  </div>
                ) : sessions.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed p-1">
                    Your tutoring conversations save automatically after your first question.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {sessions.map((s) => (
                      <div
                        key={s.id}
                        onClick={() => selectSession(s)}
                        className={`group flex items-start justify-between gap-2 p-2.5 rounded-lg cursor-pointer transition-colors ${
                          activeId === s.id
                            ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-100 border border-blue-200 dark:border-blue-900'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-transparent'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium truncate">{s.title}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                            {s.subject}{s.modelName ? ` · ${s.modelName}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label="Delete conversation"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteSession(s.id);
                          }}
                          className="p-1 text-slate-400 hover:text-red-600 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {sidebarTab === 'saved' && (
              <>
                {savedAnswers.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed p-1">
                    Click Save beneath any tutor explanation to bookmark it for exam revision.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {savedAnswers.map((a) => (
                      <div
                        key={a.id}
                        onClick={() => setPreviewSaved(a)}
                        className={`flex items-start justify-between gap-2 p-2.5 rounded-lg cursor-pointer border transition-colors ${
                          previewSaved?.id === a.id
                            ? 'bg-violet-50 dark:bg-violet-950/40 border-violet-200 dark:border-violet-800'
                            : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">{a.title}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                            {a.subject} · {a.modelName}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label="Delete saved answer"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteSavedAnswer(a.id);
                          }}
                          className="p-1 text-slate-400 hover:text-red-600 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {sidebarTab === 'docs' && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingDoc}
                  className="w-full py-2 px-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 flex items-center justify-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Attach PDF, DOCX, or TXT
                </button>
                {docRecords.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed p-1">
                    Uploaded files are chunked on the server so the tutor cites exact sections when answering.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {docRecords.map((d) => (
                      <div
                        key={d.id}
                        className="flex items-start justify-between gap-2 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">{d.fileName}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                            {d.fileType.toUpperCase()} · {d.wordCount.toLocaleString()} words · {d.chunkCount} sections
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label="Remove document record"
                          onClick={() => deleteDocRecord(d.id)}
                          className="p-1 text-slate-400 hover:text-red-600 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <p className="text-[11px] text-slate-400 dark:text-slate-500 leading-relaxed">
                  Only document metadata is stored in history. Re-upload a file to attach its full text to a new session.
                </p>
              </div>
            )}

            {sidebarTab === 'models' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Provider Status</span>
                  <button
                    type="button"
                    onClick={refreshModelsAndUsage}
                    className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingModels ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>

                <div className="space-y-2">
                  {providers.map((p) => (
                    <div
                      key={p.id}
                      className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">{p.label}</span>
                        {p.configured ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3 h-3" /> Ready
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                            <XCircle className="w-3 h-3" /> Unconfigured
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                        {p.configured ? `${p.modelCount} models enabled` : `Server env: ${p.envVar}`}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                  <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">Session Usage</h3>
                  {usage ? (
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        <div className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">{usage.totalRequests}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Requests</div>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        <div className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                          {usage.totalEstimatedTokens > 999
                            ? `${(usage.totalEstimatedTokens / 1000).toFixed(1)}k`
                            : usage.totalEstimatedTokens}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Tokens</div>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        <div className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">{usage.errors}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Errors</div>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500">No requests recorded yet.</p>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                  <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">Available Models</h3>
                  {models.map((m) => (
                    <div key={m.id} className="text-[11px] py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-b-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`font-medium ${m.available ? 'text-slate-800 dark:text-slate-100' : 'text-slate-400 dark:text-slate-500'}`}>
                          {m.name}
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500">{m.provider}</span>
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {m.capabilities.join(', ')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Main Chat Pane */}
        <section className="lg:col-span-9 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl h-[580px] flex flex-col overflow-hidden">
          {previewSaved ? (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-violet-50/50 dark:bg-violet-950/30">
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {previewSaved.title}
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Saved · {previewSaved.subject} · {previewSaved.modelName} ({previewSaved.responseLength})
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => downloadMarkdown('edusmart-saved-answer.md', `# ${previewSaved.title}\n\n${previewSaved.content}`)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" /> Export
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewSaved(null)}
                    className="p-1.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 text-slate-500"
                    aria-label="Close saved preview"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Question</p>
                  <p className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap">{previewSaved.prompt}</p>
                </div>
                <MarkdownView content={previewSaved.content} />
              </div>
            </div>
          ) : (
            <>
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
                {messages.length === 0 && (
                  <div className="h-full flex flex-col items-center justify-center text-center max-w-2xl mx-auto space-y-4 py-6">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white flex items-center justify-center">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div className="space-y-1.5">
                      <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                        Deep Academic Tutoring, Built for Mastery
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
                        Detailed answers default to textbook depth with LaTeX equations, syntax-highlighted code, real-world examples, and optional PDF/DOCX/TXT grounding.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full pt-2 text-left">
                      {STARTER_PROMPTS.map((item) => (
                        <button
                          key={item.prompt}
                          type="button"
                          onClick={() => {
                            setSubject(item.subject);
                            setInput(item.prompt);
                            textareaRef.current?.focus();
                          }}
                          className="p-3 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-800/50 hover:border-blue-400 dark:hover:border-blue-500 text-left transition-colors"
                        >
                          <div className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 mb-1">
                            {item.subject}
                          </div>
                          <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2 leading-relaxed">
                            {item.prompt}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((m, idx) => (
                  <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    {m.role === 'user' ? (
                      <div className="max-w-[85%] sm:max-w-[78%] rounded-2xl rounded-br-sm px-4 py-3 text-sm bg-blue-600 text-white leading-relaxed">
                        <p className="whitespace-pre-wrap">{m.content}</p>
                      </div>
                    ) : (
                      <div className="w-full max-w-[96%] space-y-1.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 px-1">
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {m.modelName || 'AI Tutor'}
                          </span>
                          {m.providerLabel && <span>· {m.providerLabel}</span>}
                          {m.responseLength && <span className="capitalize">· {m.responseLength}</span>}
                          {m.routingReason && (
                            <span className="hidden sm:inline truncate max-w-[280px]" title={m.routingReason}>
                              · {m.routingReason}
                            </span>
                          )}
                        </div>

                        <div className="rounded-xl bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 px-4 sm:px-5 py-4">
                          <MarkdownView content={m.content} />

                          {m.citedSections && m.citedSections.length > 0 && (
                            <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                              <FileText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                              <span className="font-medium">Sources:</span>
                              {m.citedSections.map((cite, ci) => (
                                <span
                                  key={`${cite.fileName}-${cite.section}-${ci}`}
                                  className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[10px]"
                                >
                                  {cite.fileName}, §{cite.section}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Response Actions */}
                        <div className="flex flex-wrap items-center gap-1 px-1">
                          <button
                            type="button"
                            onClick={() => handleToggleSpeakMessage(idx, m.content)}
                            disabled={loadingTtsIdx !== null && loadingTtsIdx !== idx}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                              speakingIdx === idx
                                ? 'bg-violet-100 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300'
                                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100'
                            } disabled:opacity-40`}
                          >
                            {loadingTtsIdx === idx ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : speakingIdx === idx ? (
                              <VolumeX className="w-3 h-3" />
                            ) : (
                              <Volume2 className="w-3 h-3" />
                            )}
                            {loadingTtsIdx === idx ? 'Loading...' : speakingIdx === idx ? 'Stop' : 'Listen'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyMessage(idx, m.content)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100"
                          >
                            {copiedIdx === idx ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                            {copiedIdx === idx ? 'Copied' : 'Copy'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveAnswer(idx)}
                            disabled={savedIdxSet[idx]}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100 disabled:text-violet-600 dark:disabled:text-violet-400"
                          >
                            {savedIdxSet[idx] ? <BookmarkCheck className="w-3 h-3" /> : <Bookmark className="w-3 h-3" />}
                            {savedIdxSet[idx] ? 'Saved' : 'Save'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRegenerate(idx)}
                            disabled={sending}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100 disabled:opacity-40"
                          >
                            <RefreshCw className="w-3 h-3" />
                            Regenerate
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExportSingle(m, idx)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100"
                          >
                            <Download className="w-3 h-3" />
                            Export
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                {sending && (
                  <div className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 px-1">
                    <Loader2 className="w-4 h-4 animate-spin text-blue-600 dark:text-blue-400" />
                    Generating {responseLength} {subject} explanation{selectedModelId === 'auto' ? ' (auto-routing)' : ''}...
                  </div>
                )}
                <div ref={endRef} />
              </div>

              {error && (
                <div
                  role="alert"
                  className="px-4 py-2.5 bg-red-50 dark:bg-red-950/50 border-t border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2"
                >
                  <span>{error}</span>
                  <button type="button" onClick={() => setError('')} aria-label="Dismiss error" className="shrink-0">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {attachedDoc && (
                <div className="px-4 py-2 bg-blue-50/70 dark:bg-blue-950/40 border-t border-blue-200 dark:border-blue-900 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0 text-blue-900 dark:text-blue-100">
                    <FileText className="w-3.5 h-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                    <span className="font-medium truncate">{attachedDoc.fileName}</span>
                    <span className="text-[11px] text-blue-700/80 dark:text-blue-300/80 shrink-0 tabular-nums">
                      ({attachedDoc.wordCount.toLocaleString()} words · {attachedDoc.chunks.length} sections)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachedDoc(null)}
                    aria-label="Detach document"
                    className="p-1 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900 rounded"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Input Composer */}
              <form
                onSubmit={handleSend}
                className="border-t border-slate-200 dark:border-slate-800 p-3 flex items-end gap-2 bg-white dark:bg-slate-900"
              >
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingDoc}
                  title="Attach PDF, DOCX, or TXT for grounded Q&A"
                  aria-label="Attach document"
                  className="h-10 w-10 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 disabled:opacity-50"
                >
                  {uploadingDoc ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={handleToggleDictation}
                  disabled={transcribingMic}
                  title={dictating ? 'Stop voice dictation' : 'Dictate question with microphone'}
                  aria-label={dictating ? 'Stop dictation' : 'Start voice dictation'}
                  className={`h-10 w-10 rounded-lg border flex items-center justify-center shrink-0 transition-colors disabled:opacity-50 ${
                    dictating
                      ? 'border-rose-400 bg-rose-500 text-white animate-pulse'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {transcribingMic ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : dictating ? (
                    <Square className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Mic className="w-4 h-4" />
                  )}
                </button>
                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder={
                    activeToolInfo
                      ? activeToolInfo.placeholder
                      : attachedDoc
                        ? `Ask a question about ${attachedDoc.fileName}...`
                        : `Ask ${subject} anything... (Shift+Enter for new line)`
                  }
                  className="flex-1 min-h-[40px] max-h-[160px] py-2.5 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 resize-none"
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  className="h-10 px-4 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50 transition-colors shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </>
          )}
        </section>
      </div>

      <TutorVoiceAgent
        open={voiceAgentOpen}
        onClose={() => setVoiceAgentOpen(false)}
        subject={subject}
        language={language}
        voice={selectedVoice}
        onVoiceChange={setSelectedVoice}
        onSendVoiceMessage={handleVoiceMessage}
      />
    </div>
  );
}
