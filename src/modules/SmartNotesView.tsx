import { useEffect, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, getDocs, limit, query, serverTimestamp, where } from 'firebase/firestore';
import { Download, FileUp, Loader2, Save, Trash2, AlertCircle } from 'lucide-react';
import { apiFetch, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { DEFAULT_SUBJECTS } from '../lib/catalog';
import { recordLearningActivity } from '../lib/activity';
import { MarkdownView } from '../components/MarkdownView';
import type { StudyNote, UserProfile } from '../lib/types';

interface GeneratedNote {
  title: string;
  sourceFileName: string;
  subject: string;
  summary: string;
  revisionNotes: string;
  definitions: { term: string; definition: string }[];
  flashcards: { front: string; back: string }[];
  importantQuestions: { question: string; guidance: string }[];
  wordCount: number;
  pageCount?: number;
}

function normalizeNote(raw: Partial<GeneratedNote> | null | undefined): GeneratedNote {
  return {
    title: typeof raw?.title === 'string' && raw.title.trim() ? raw.title : 'Untitled Study Guide',
    sourceFileName: typeof raw?.sourceFileName === 'string' ? raw.sourceFileName : 'Document',
    subject: typeof raw?.subject === 'string' ? raw.subject : 'General',
    summary: typeof raw?.summary === 'string' ? raw.summary : '',
    revisionNotes: typeof raw?.revisionNotes === 'string' ? raw.revisionNotes : '',
    definitions: Array.isArray(raw?.definitions) ? raw.definitions : [],
    flashcards: Array.isArray(raw?.flashcards) ? raw.flashcards : [],
    importantQuestions: Array.isArray(raw?.importantQuestions) ? raw.importantQuestions : [],
    wordCount: typeof raw?.wordCount === 'number' && Number.isFinite(raw.wordCount) ? raw.wordCount : 0,
    pageCount: typeof raw?.pageCount === 'number' ? raw.pageCount : undefined,
  };
}

export function SmartNotesView({ profile }: { profile: UserProfile }) {
  const [savedNotes, setSavedNotes] = useState<StudyNote[]>([]);
  const [inputMode, setInputMode] = useState<'pdf' | 'text'>('pdf');
  const [subject, setSubject] = useState(DEFAULT_SUBJECTS[0]);
  const [title, setTitle] = useState('');
  const [pastedText, setPastedText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [activeNote, setActiveNote] = useState<GeneratedNote | null>(null);
  const [activeTab, setActiveTab] = useState<'summary' | 'notes' | 'flashcards' | 'definitions' | 'questions'>('summary');
  const [flippedIdx, setFlippedIdx] = useState<Record<number, boolean>>({});

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const snap = await getDocs(query(collection(db, 'studyNotes'), where('userId', '==', profile.uid), limit(30)));
        if (active) {
          setSavedNotes(
            snap.docs.map((d) => {
              const data = d.data() as Partial<StudyNote>;
              const normalized = normalizeNote(data);
              return { ...data, ...normalized, id: d.id, userId: data.userId || profile.uid };
            })
          );
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'studyNotes');
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [profile.uid]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      let result: GeneratedNote;
      if (inputMode === 'pdf') {
        if (!file) {
          setError('Please select a PDF document first.');
          setBusy(false);
          return;
        }
        const fd = new FormData();
        fd.append('file', file);
        fd.append('subject', subject);
        if (title.trim()) fd.append('title', title.trim());
        result = await apiFetch<GeneratedNote>('/api/notes/analyze-pdf', { method: 'POST', body: fd });
      } else {
        if (pastedText.trim().length < 40) {
          setError('Please paste at least 40 characters of real study text.');
          setBusy(false);
          return;
        }
        result = await apiFetch<GeneratedNote>('/api/notes/analyze-text', {
          method: 'POST',
          body: JSON.stringify({
            title: title.trim() || `${subject} Study Notes`,
            subject,
            content: pastedText.trim(),
          }),
        });
      }
      setActiveNote(normalizeNote(result));
      setActiveTab('summary');
      setFlippedIdx({});
      setSuccess('Study materials generated from your document text.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document processing failed. No summary was generated.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSave() {
    if (!activeNote || saving) return;
    setSaving(true);
    setError('');
    try {
      const safeNote = normalizeNote(activeNote);
      const payload = {
        userId: profile.uid,
        title: safeNote.title.slice(0, 180),
        sourceFileName: safeNote.sourceFileName.slice(0, 200),
        subject: safeNote.subject.slice(0, 80),
        summary: safeNote.summary.slice(0, 8000),
        revisionNotes: safeNote.revisionNotes.slice(0, 10000),
        definitions: safeNote.definitions.slice(0, 30),
        flashcards: safeNote.flashcards.slice(0, 30),
        importantQuestions: safeNote.importantQuestions.slice(0, 20),
        wordCount: safeNote.wordCount || 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const ref = await addDoc(collection(db, 'studyNotes'), payload);
      setSavedNotes((prev) => [{ id: ref.id, ...safeNote, userId: profile.uid }, ...prev]);
      await recordLearningActivity({
        uid: profile.uid,
        module: 'Smart Notes',
        action: `Saved notes: ${activeNote.title.slice(0, 60)}`,
        subject: activeNote.subject,
        durationMinutes: 10,
        pointsEarned: 15,
        incrementLessons: 1,
      });
      setSuccess('Notes saved to your personal library (+15 pts).');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'studyNotes');
    } finally {
      setSaving(false);
    }
  }

  function handleDownload() {
    if (!activeNote) return;
    const lines = [
      `# ${activeNote.title}`,
      `Subject: ${activeNote.subject} | Source: ${activeNote.sourceFileName} | Words: ${activeNote.wordCount}`,
      '',
      '## Chapter Summary',
      activeNote.summary,
      '',
      '## Revision Notes',
      activeNote.revisionNotes,
      '',
      '## Key Definitions',
      ...(activeNote.definitions || []).map((d) => `- **${d.term}**: ${d.definition}`),
      '',
      '## Important Questions',
      ...(activeNote.importantQuestions || []).map((q, i) => `${i + 1}. **${q.question}**\n   Guidance: ${q.guidance}`),
      '',
      '## Flashcards',
      ...(activeNote.flashcards || []).map((c, i) => `Q${i + 1}: ${c.front}\nA${i + 1}: ${c.back}\n`),
    ].join('\n');

    const blob = new Blob([lines], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeNote.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleDeleteSaved(id: string) {
    try {
      await deleteDoc(doc(db, 'studyNotes', id));
      setSavedNotes((prev) => prev.filter((n) => n.id !== id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `studyNotes/${id}`);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Smart Notes AI</h1>
        <p className="text-sm text-slate-600">
          Extract real text from PDF documents or pasted chapters to create grounded summaries, flashcards, definitions, and exam questions.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Upload / Paste panel */}
        <div className="lg:col-span-4 space-y-5">
          <form onSubmit={handleGenerate} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setInputMode('pdf')}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  inputMode === 'pdf' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Upload PDF
              </button>
              <button
                type="button"
                onClick={() => setInputMode('text')}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  inputMode === 'text' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Paste Text
              </button>
            </div>

            <label className="block text-xs font-medium text-slate-600 space-y-1">
              <span>Document Title (optional)</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Thermodynamics Chapter 4"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm text-slate-900"
              />
            </label>

            <label className="block text-xs font-medium text-slate-600 space-y-1">
              <span>Subject</span>
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900"
              >
                {DEFAULT_SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>

            {inputMode === 'pdf' ? (
              <label className="block border border-dashed border-slate-300 hover:border-blue-400 rounded-lg p-5 text-center cursor-pointer transition-colors">
                <FileUp className="w-5 h-5 text-blue-600 mx-auto" />
                <p className="text-sm font-medium text-slate-900 mt-2">
                  {file ? file.name : 'Choose a text-selectable PDF'}
                </p>
                <p className="text-xs text-slate-500 mt-1">Max 10 MB · Scanned image-only PDFs are rejected</p>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </label>
            ) : (
              <label className="block text-xs font-medium text-slate-600 space-y-1">
                <span>Chapter or Lecture Text</span>
                <textarea
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  rows={6}
                  placeholder="Paste your notes or chapter text here (minimum 40 characters)..."
                  className="w-full p-3 rounded-lg border border-slate-200 text-sm text-slate-900"
                />
              </label>
            )}

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2" role="alert">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            {success && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
                {success}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full h-10 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {busy ? 'Extracting & Analyzing...' : 'Generate Study Guide'}
            </button>
          </form>

          {/* Saved Notes Library */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Saved Notes ({savedNotes.length})</h2>
            {savedNotes.length === 0 ? (
              <p className="text-xs text-slate-500">Saved study guides appear here for quick revision.</p>
            ) : (
              <ul className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {savedNotes.map((note) => (
                  <li key={note.id} className="py-2.5 flex items-start justify-between gap-2">
                    <button
                      onClick={() => {
                        setActiveNote(normalizeNote(note));
                        setActiveTab('summary');
                        setFlippedIdx({});
                      }}
                      className="text-left min-w-0 flex-1"
                    >
                      <p className="text-sm font-medium text-slate-900 hover:text-blue-600 truncate">{note.title}</p>
                      <p className="text-xs text-slate-500">{note.subject} · {note.wordCount} words</p>
                    </button>
                    <button
                      aria-label="Delete saved note"
                      onClick={() => handleDeleteSaved(note.id)}
                      className="p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Output Workspace */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 min-h-[480px] flex flex-col">
          {!activeNote ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-2">
              <h3 className="text-base font-semibold text-slate-900">No study guide open</h3>
              <p className="text-sm text-slate-500">
                Upload a PDF or paste chapter text on the left, or select a previously saved note to review.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{activeNote.title}</h2>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {activeNote.subject} · {activeNote.sourceFileName} · {activeNote.wordCount} words extracted
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={handleSave}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {saving ? 'Saving...' : 'Save Notes'}
                  </button>
                  <button
                    onClick={handleDownload}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download .md
                  </button>
                </div>
              </div>

              {/* Section Tabs */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                {[
                  { id: 'summary', label: 'Summary' },
                  { id: 'notes', label: 'Revision Notes' },
                  { id: 'flashcards', label: `Flashcards (${(activeNote.flashcards || []).length})` },
                  { id: 'definitions', label: `Definitions (${(activeNote.definitions || []).length})` },
                  { id: 'questions', label: `Questions (${(activeNote.importantQuestions || []).length})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as typeof activeTab)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                      activeTab === tab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {activeTab === 'summary' && <MarkdownView content={activeNote.summary || ''} />}
              {activeTab === 'notes' && <MarkdownView content={activeNote.revisionNotes || ''} />}
              {activeTab === 'definitions' && (
                <dl className="divide-y divide-slate-100">
                  {(activeNote.definitions || []).map((d, i) => (
                    <div key={i} className="py-3">
                      <dt className="text-sm font-semibold text-slate-900">{d.term}</dt>
                      <dd className="text-sm text-slate-600 mt-1">{d.definition}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {activeTab === 'questions' && (
                <ol className="space-y-4 list-decimal list-inside">
                  {(activeNote.importantQuestions || []).map((q, i) => (
                    <li key={i} className="text-sm text-slate-900 font-medium border border-slate-200 rounded-lg p-4">
                      <span>{q.question}</span>
                      <p className="text-xs font-normal text-slate-600 mt-2">{q.guidance}</p>
                    </li>
                  ))}
                </ol>
              )}
              {activeTab === 'flashcards' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(activeNote.flashcards || []).map((card, i) => {
                    const flipped = Boolean(flippedIdx[i]);
                    return (
                      <button
                        key={i}
                        onClick={() => setFlippedIdx((prev) => ({ ...prev, [i]: !prev[i] }))}
                        className={`text-left rounded-xl border p-5 min-h-[120px] transition-colors ${
                          flipped ? 'bg-violet-50 border-violet-200' : 'bg-slate-50 border-slate-200 hover:border-blue-300'
                        }`}
                      >
                        <p className="text-[11px] font-semibold text-slate-500 mb-2">
                          {flipped ? 'Answer' : `Card ${i + 1} · Click to reveal`}
                        </p>
                        <p className="text-sm text-slate-900 leading-relaxed">
                          {flipped ? card.back : card.front}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
