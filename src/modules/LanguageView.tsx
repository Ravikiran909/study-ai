import { useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { apiFetch, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { LANGUAGES_LIST } from '../lib/catalog';
import { recordLearningActivity } from '../lib/activity';
import { MarkdownView } from '../components/MarkdownView';
import type { McqQuestion, UserProfile } from '../lib/types';

type LangCat = 'grammar' | 'vocabulary' | 'sentences' | 'reading' | 'writing';

export function LanguageView({ profile }: { profile: UserProfile }) {
  const [category, setCategory] = useState<LangCat>('grammar');
  const [nativeLanguage, setNativeLanguage] = useState('English');
  const [level, setLevel] = useState<'beginner' | 'intermediate' | 'advanced'>('intermediate');
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonSummary, setLessonSummary] = useState('');
  const [nativeNote, setNativeNote] = useState('');
  const [questions, setQuestions] = useState<McqQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [writingFeedback, setWritingFeedback] = useState('');

  async function startPractice() {
    setLoading(true);
    setError('');
    setSubmitted(false);
    setAnswers({});
    setWritingFeedback('');
    try {
      const res = await apiFetch<{
        mode: 'exercise' | 'feedback';
        lessonTitle?: string;
        lessonSummary?: string;
        nativeNote?: string;
        questions?: McqQuestion[];
        feedback?: string;
      }>('/api/ai/language', {
        method: 'POST',
        body: JSON.stringify({
          category,
          nativeLanguage,
          level,
          userDraft: category === 'writing' ? draft : undefined,
        }),
      });
      if (res.mode === 'feedback') {
        setWritingFeedback(res.feedback || '');
        await recordLearningActivity({
          uid: profile.uid,
          module: 'Language Lab',
          action: 'Reviewed English writing draft',
          subject: 'English & Communication',
          durationMinutes: 10,
          pointsEarned: 15,
        });
      } else {
        setLessonTitle(res.lessonTitle || 'Language Lesson');
        setLessonSummary(res.lessonSummary || '');
        setNativeNote(res.nativeNote || '');
        setQuestions(res.questions || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load language exercise.');
    } finally {
      setLoading(false);
    }
  }

  async function submitQuiz() {
    if (submitted || questions.length === 0) return;
    setSubmitted(true);
    const correct = questions.reduce((acc, q, i) => acc + (answers[i] === q.correctIndex ? 1 : 0), 0);
    const score = Math.round((correct / questions.length) * 100);
    try {
      await addDoc(collection(db, 'languageProgress'), {
        userId: profile.uid,
        category,
        nativeLanguage,
        scorePercent: score,
        exerciseTitle: (lessonTitle || category).slice(0, 160),
        createdAt: serverTimestamp(),
      });
      await recordLearningActivity({
        uid: profile.uid,
        module: 'Language Lab',
        action: `Completed ${category} exercise (${score}%)`,
        subject: 'English & Communication',
        durationMinutes: 8,
        pointsEarned: 12,
        scorePercent: score,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'languageProgress');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Language Learning</h1>
        <p className="text-sm text-slate-600">
          Grammar, vocabulary, sentence building, reading comprehension, and writing practice with multilingual support.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row gap-3 lg:items-end">
        <div className="flex-1 flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
          {(['grammar', 'vocabulary', 'sentences', 'reading', 'writing'] as LangCat[]).map((cat) => (
            <button
              key={cat}
              onClick={() => {
                setCategory(cat);
                setQuestions([]);
                setWritingFeedback('');
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize ${category === cat ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'}`}
            >
              {cat}
            </button>
          ))}
        </div>

        <label className="text-xs font-medium text-slate-600 space-y-1">
          <span>Level</span>
          <select value={level} onChange={(e) => setLevel(e.target.value as typeof level)} className="block h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-sm">
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>
        </label>

        <label className="text-xs font-medium text-slate-600 space-y-1">
          <span>Explanation Language</span>
          <select value={nativeLanguage} onChange={(e) => setNativeLanguage(e.target.value)} className="block h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-sm">
            {LANGUAGES_LIST.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </label>

        <button onClick={startPractice} disabled={loading} className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-60 whitespace-nowrap">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
          {category === 'writing' ? 'Review Writing' : 'Start Exercise'}
        </button>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {category === 'writing' && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Writing Practice Draft</h2>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={5}
            placeholder="Write a paragraph (minimum 10 characters) for grammar, tone, and clarity feedback..."
            className="w-full p-3 rounded-lg border border-slate-200 text-sm text-slate-900"
          />
          {writingFeedback && (
            <div className="pt-4 border-t border-slate-200">
              <MarkdownView content={writingFeedback} />
            </div>
          )}
        </section>
      )}

      {category !== 'writing' && questions.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="border-b border-slate-200 pb-4 space-y-2">
            <h2 className="text-lg font-bold text-slate-900">{lessonTitle}</h2>
            <p className="text-sm text-slate-700 leading-relaxed">{lessonSummary}</p>
            {nativeNote && (
              <p className="text-xs text-violet-800 bg-violet-50 border border-violet-200 rounded-lg p-3">
                <strong>{nativeLanguage} note:</strong> {nativeNote}
              </p>
            )}
          </div>

          <div className="space-y-4">
            {questions.map((q, qIdx) => (
              <div key={qIdx} className="space-y-2 pb-4 border-b border-slate-100 last:border-b-0">
                <p className="text-sm font-semibold text-slate-900">{qIdx + 1}. {q.question}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, oIdx) => {
                    const sel = answers[qIdx] === oIdx;
                    const cor = q.correctIndex === oIdx;
                    let cls = 'border-slate-200 bg-white text-slate-800';
                    if (!submitted && sel) cls = 'border-blue-600 bg-blue-50 text-blue-900 font-medium';
                    if (submitted && cor) cls = 'border-emerald-500 bg-emerald-50 text-emerald-900';
                    if (submitted && sel && !cor) cls = 'border-red-400 bg-red-50 text-red-900';
                    return (
                      <button key={oIdx} disabled={submitted} onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))} className={`text-left px-3 py-2 rounded-lg border text-sm flex items-center justify-between gap-2 ${cls}`}>
                        <span>{opt}</span>
                        {submitted && cor && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                        {submitted && sel && !cor && <XCircle className="w-4 h-4 text-red-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
                {submitted && <p className="text-xs text-slate-600">{q.explanation}</p>}
              </div>
            ))}
          </div>

          {!submitted && (
            <div className="flex justify-end">
              <button onClick={submitQuiz} className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold">Check Answers</button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
