import { useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { AlertCircle, CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { apiFetch, db } from '../lib/firebase';
import { LANGUAGES_LIST } from '../lib/catalog';
import { recordLearningActivity } from '../lib/activity';
import { MarkdownView } from '../components/MarkdownView';
import type { McqQuestion, UserProfile } from '../lib/types';

type LangCat = 'grammar' | 'vocabulary' | 'sentences' | 'reading' | 'writing';

export function LanguageView({ profile }: { profile: UserProfile }) {
  const [category, setCategory] = useState<LangCat>('grammar');
  const [targetLanguage, setTargetLanguage] = useState('English');
  const [nativeLanguage, setNativeLanguage] = useState('English');
  const [level, setLevel] = useState<'beginner' | 'intermediate' | 'advanced'>('intermediate');
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonSummary, setLessonSummary] = useState('');
  const [nativeNote, setNativeNote] = useState('');
  const [questions, setQuestions] = useState<McqQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [scorePercent, setScorePercent] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState<number>(0);
  const [writingFeedback, setWritingFeedback] = useState('');

  function switchCategory(cat: LangCat) {
    setCategory(cat);
    setQuestions([]);
    setAnswers({});
    setSubmitted(false);
    setScorePercent(null);
    setCorrectCount(0);
    setWritingFeedback('');
    setError('');
  }

  async function startPractice() {
    setError('');
    if (category === 'writing' && draft.trim().length < 10) {
      setError('Please write at least 10 characters before requesting writing feedback.');
      return;
    }

    setLoading(true);
    setSubmitted(false);
    setScorePercent(null);
    setCorrectCount(0);
    setAnswers({});
    setWritingFeedback('');
    setQuestions([]);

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
          targetLanguage,
          nativeLanguage,
          level,
          userDraft: category === 'writing' ? draft.trim() : undefined,
        }),
      });

      if (res.mode === 'feedback') {
        const fb = typeof res.feedback === 'string' ? res.feedback.trim() : '';
        if (!fb) {
          setError('No writing feedback was returned. Please try again.');
          return;
        }
        setWritingFeedback(fb);
        try {
          await recordLearningActivity({
            uid: profile.uid,
            module: 'Language Lab',
            action: `Reviewed ${targetLanguage} writing draft (${nativeLanguage} feedback)`,
            subject: 'English & Communication',
            durationMinutes: 10,
            pointsEarned: 15,
          });
        } catch (logErr) {
          console.warn('Could not log writing activity:', logErr);
        }
      } else {
        const safeQuestions = (Array.isArray(res.questions) ? res.questions : []).filter(
          (q) =>
            q &&
            typeof q.question === 'string' &&
            Array.isArray(q.options) &&
            q.options.length >= 2 &&
            typeof q.correctIndex === 'number'
        );
        if (safeQuestions.length === 0) {
          setError('Could not load practice questions. Please click Start Exercise again.');
          return;
        }
        setLessonTitle(res.lessonTitle || 'Language Lesson');
        setLessonSummary(res.lessonSummary || '');
        setNativeNote(res.nativeNote || '');
        setQuestions(safeQuestions);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load language exercise.');
    } finally {
      setLoading(false);
    }
  }

  async function submitQuiz() {
    if (submitted || saving || questions.length === 0) return;
    if (Object.keys(answers).length === 0) {
      setError('Please select at least one answer before checking.');
      return;
    }

    setError('');
    setSaving(true);
    const correct = questions.reduce((acc, q, i) => acc + (answers[i] === q.correctIndex ? 1 : 0), 0);
    const score = Math.round((correct / questions.length) * 100);
    setCorrectCount(correct);
    setScorePercent(score);
    setSubmitted(true);

    try {
      await addDoc(collection(db, 'languageProgress'), {
        userId: profile.uid,
        category,
        nativeLanguage: nativeLanguage.slice(0, 40),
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
      console.error('Failed to save language progress:', err);
      setError('Answers checked, but progress could not be saved to your account right now.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Language Lab</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Grammar, vocabulary, sentence building, reading comprehension, and writing practice with multilingual support.
        </p>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row gap-3 lg:items-end">
        <div className="flex-1 flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {(['grammar', 'vocabulary', 'sentences', 'reading', 'writing'] as LangCat[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => switchCategory(cat)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize transition-colors ${
                category === cat
                  ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <label className="text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1">
          <span>Level</span>
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value as typeof level)}
            className="block h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
          >
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>
        </label>

        <label className="text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1">
          <span>Language to Learn</span>
          <select
            value={targetLanguage}
            onChange={(e) => setTargetLanguage(e.target.value)}
            className="block h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
          >
            {LANGUAGES_LIST.map((l) => (
              <option key={l} value={l}>{l}</option>
            ))}
          </select>
        </label>

        <label className="text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1">
          <span>Explain In</span>
          <select
            value={nativeLanguage}
            onChange={(e) => setNativeLanguage(e.target.value)}
            className="block h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
          >
            {LANGUAGES_LIST.map((l) => (
              <option key={l} value={l}>{l}</option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={startPractice}
          disabled={loading}
          className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-60 whitespace-nowrap"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
          {category === 'writing' ? 'Review Writing' : 'Start Exercise'}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {category === 'writing' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {targetLanguage} Writing Practice Draft
          </h2>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={5}
            placeholder={`Write in ${targetLanguage} (min 10 chars). Feedback will be written in ${nativeLanguage}...`}
            className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
          />
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {draft.trim().length} / 10,000 characters
          </p>
          {writingFeedback && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <MarkdownView content={writingFeedback} />
            </div>
          )}
        </section>
      )}

      {category !== 'writing' && questions.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-4 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">{lessonTitle}</h2>
              {submitted && scorePercent !== null && (
                <div className="text-sm font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                  Score: {correctCount}/{questions.length} ({scorePercent}%)
                </div>
              )}
            </div>
            {lessonSummary && (
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{lessonSummary}</p>
            )}
            {nativeNote && (
              <p className="text-xs text-violet-800 dark:text-violet-200 bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800 rounded-lg p-3">
                <strong>{nativeLanguage} note:</strong> {nativeNote}
              </p>
            )}
          </div>

          <div className="space-y-4">
            {questions.map((q, qIdx) => (
              <div key={qIdx} className="space-y-2 pb-4 border-b border-slate-100 dark:border-slate-800 last:border-b-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {qIdx + 1}. {q.question}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(Array.isArray(q.options) ? q.options : []).map((opt, oIdx) => {
                    const sel = answers[qIdx] === oIdx;
                    const cor = q.correctIndex === oIdx;
                    let cls =
                      'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:border-blue-400';
                    if (!submitted && sel) {
                      cls = 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-100 font-medium';
                    }
                    if (submitted && cor) {
                      cls = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                    }
                    if (submitted && sel && !cor) {
                      cls = 'border-red-400 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200';
                    }
                    return (
                      <button
                        key={oIdx}
                        type="button"
                        disabled={submitted}
                        onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                        className={`text-left px-3 py-2 rounded-lg border text-sm flex items-center justify-between gap-2 transition-colors ${cls}`}
                      >
                        <span>{opt}</span>
                        {submitted && cor && <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                        {submitted && sel && !cor && <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
                {submitted && q.explanation && (
                  <p className="text-xs text-slate-600 dark:text-slate-400">{q.explanation}</p>
                )}
              </div>
            ))}
          </div>

          {!submitted && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={submitQuiz}
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-60"
              >
                {saving ? 'Checking...' : 'Check Answers'}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
