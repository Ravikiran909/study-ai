import { useEffect, useState } from 'react';
import { addDoc, collection, getDocs, limit, query, serverTimestamp, where } from 'firebase/firestore';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { CheckCircle2, Clock, Loader2, XCircle } from 'lucide-react';
import { apiFetch, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { DEFAULT_SUBJECTS } from '../lib/catalog';
import { recordLearningActivity } from '../lib/activity';
import type { McqQuestion, QuizAttempt, UserProfile } from '../lib/types';

export function ExamsView({ profile }: { profile: UserProfile }) {
  const [subject, setSubject] = useState(DEFAULT_SUBJECTS[0]);
  const [topic, setTopic] = useState('Derivatives & Integrals');
  const [difficulty, setDifficulty] = useState<'beginner' | 'intermediate' | 'advanced'>('intermediate');
  const [mode, setMode] = useState<'practice' | 'timed_mock'>('practice');
  const [count, setCount] = useState(6);

  const [questions, setQuestions] = useState<McqQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [startTime, setStartTime] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState<QuizAttempt[]>([]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const snap = await getDocs(query(collection(db, 'quizAttempts'), where('userId', '==', profile.uid), limit(40)));
        if (active) {
          setHistory(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuizAttempt, 'id'>) })));
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'quizAttempts');
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [profile.uid]);

  useEffect(() => {
    if (mode !== 'timed_mock' || questions.length === 0 || submitted || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [mode, questions.length, submitted, secondsLeft]);

  async function startExam(e: React.FormEvent) {
    e.preventDefault();
    if (!topic.trim()) return;
    setLoading(true);
    setError('');
    setSubmitted(false);
    setAnswers({});
    try {
      const res = await apiFetch<{ questions: McqQuestion[] }>('/api/ai/exam-questions', {
        method: 'POST',
        body: JSON.stringify({
          subject,
          topic: topic.trim(),
          difficulty,
          count,
          educationLevel: profile.educationLevel,
        }),
      });
      setQuestions(res.questions);
      setStartTime(Date.now());
      setSecondsLeft(mode === 'timed_mock' ? res.questions.length * 60 : 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate quiz.');
    } finally {
      setLoading(false);
    }
  }

  async function submitExam() {
    if (submitted || questions.length === 0) return;
    setSubmitted(true);
    const correct = questions.reduce((acc, q, idx) => acc + (answers[idx] === q.correctIndex ? 1 : 0), 0);
    const scorePercent = Math.round((correct / questions.length) * 100);
    const durationSeconds = Math.max(1, Math.round((Date.now() - startTime) / 1000));

    try {
      const ref = await addDoc(collection(db, 'quizAttempts'), {
        userId: profile.uid,
        subject,
        topic: topic.trim().slice(0, 120),
        difficulty,
        mode,
        totalQuestions: questions.length,
        correctAnswers: correct,
        scorePercent,
        durationSeconds,
        createdAt: serverTimestamp(),
      });
      setHistory((prev) => [
        {
          id: ref.id,
          userId: profile.uid,
          subject,
          topic: topic.trim(),
          difficulty,
          mode,
          totalQuestions: questions.length,
          correctAnswers: correct,
          scorePercent,
          durationSeconds,
        },
        ...prev,
      ]);
      await recordLearningActivity({
        uid: profile.uid,
        module: 'Exam Prep',
        action: `${mode === 'timed_mock' ? 'Mock Exam' : 'Practice'}: ${topic.trim()} (${scorePercent}%)`,
        subject,
        durationMinutes: Math.max(2, Math.round(durationSeconds / 60)),
        pointsEarned: Math.max(10, Math.round(scorePercent / 4)),
        scorePercent,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'quizAttempts');
    }
  }

  // Real subject performance averages for chart
  const subjectStats = Object.values(
    history.reduce<Record<string, { subject: string; total: number; count: number }>>((acc, item) => {
      if (!acc[item.subject]) acc[item.subject] = { subject: item.subject, total: 0, count: 0 };
      acc[item.subject].total += item.scorePercent;
      acc[item.subject].count += 1;
      return acc;
    }, {})
  ).map((s) => ({ subject: s.subject.split(' ')[0], avg: Math.round(s.total / s.count) }));

  const formatTimer = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  const currentScore = submitted
    ? Math.round((questions.reduce((acc, q, i) => acc + (answers[i] === q.correctIndex ? 1 : 0), 0) / Math.max(1, questions.length)) * 100)
    : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Exam Preparation</h1>
        <p className="text-sm text-slate-600">
          Generate topic-wise MCQ tests and timed mock exams with automatic grading and explanations.
        </p>
      </div>

      {/* Config form */}
      <form onSubmit={startExam} className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
        <label className="text-xs font-medium text-slate-600 space-y-1">
          <span>Subject</span>
          <select value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900">
            {DEFAULT_SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600 space-y-1 lg:col-span-2">
          <span>Topic</span>
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g., Sorting Algorithms, Thermodynamics"
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm text-slate-900"
          />
        </label>
        <label className="text-xs font-medium text-slate-600 space-y-1">
          <span>Difficulty</span>
          <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as typeof difficulty)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900">
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600 space-y-1">
          <span>Mode &amp; Count</span>
          <div className="flex gap-1.5">
            <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} className="flex-1 h-9 px-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900">
              <option value="practice">Practice</option>
              <option value="timed_mock">Timed</option>
            </select>
            <select value={count} onChange={(e) => setCount(Number(e.target.value))} className="w-16 h-9 px-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900">
              {[4, 6, 8, 10].map((n) => <option key={n} value={n}>{n} Q</option>)}
            </select>
          </div>
        </label>
        <button
          type="submit"
          disabled={loading}
          className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-60 whitespace-nowrap"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
          {loading ? 'Generating...' : 'Start Test'}
        </button>
      </form>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700" role="alert">
          {error}
        </div>
      )}

      {/* Active Quiz */}
      {questions.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">{subject}: {topic}</h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {difficulty} · {questions.length} questions · {Object.keys(answers).length} answered
              </p>
            </div>
            {mode === 'timed_mock' && !submitted && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold tabular-nums">
                <Clock className="w-3.5 h-3.5" />
                {formatTimer(secondsLeft)}
              </div>
            )}
            {submitted && (
              <div className="text-right">
                <p className="text-lg font-bold text-slate-900 tabular-nums">{currentScore}%</p>
                <p className="text-xs text-slate-500">Saved to history</p>
              </div>
            )}
          </div>

          <div className="space-y-5">
            {questions.map((q, qIdx) => {
              const chosen = answers[qIdx];
              return (
                <div key={qIdx} className="space-y-2.5 pb-5 border-b border-slate-100 last:border-b-0 last:pb-0">
                  <p className="text-sm font-semibold text-slate-900">
                    {qIdx + 1}. {q.question}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options.map((opt, oIdx) => {
                      const isSelected = chosen === oIdx;
                      const isCorrect = q.correctIndex === oIdx;
                      let style = 'border-slate-200 bg-white hover:border-blue-300 text-slate-800';
                      if (!submitted && isSelected) style = 'border-blue-600 bg-blue-50 text-blue-900 font-medium';
                      if (submitted && isCorrect) style = 'border-emerald-500 bg-emerald-50 text-emerald-900 font-medium';
                      if (submitted && isSelected && !isCorrect) style = 'border-red-400 bg-red-50 text-red-900';
                      return (
                        <button
                          key={oIdx}
                          disabled={submitted}
                          onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                          className={`text-left px-3.5 py-2.5 rounded-lg border text-sm transition-colors flex items-center justify-between gap-2 ${style}`}
                        >
                          <span>{opt}</span>
                          {submitted && isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                          {submitted && isSelected && !isCorrect && <XCircle className="w-4 h-4 text-red-600 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                  {submitted && (
                    <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
                      <span className="font-semibold text-slate-800">Explanation: </span>
                      {q.explanation}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {!submitted && (
            <div className="flex justify-end pt-2">
              <button
                onClick={submitExam}
                className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
              >
                Submit &amp; Evaluate
              </button>
            </div>
          )}
        </section>
      )}

      {/* History & Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Exam result history</h2>
          {history.length === 0 ? (
            <p className="text-sm text-slate-500">Complete your first practice quiz or timed mock test to see history here.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500 text-left">
                    <th className="py-2 pr-3 font-medium">Topic</th>
                    <th className="py-2 pr-3 font-medium">Subject</th>
                    <th className="py-2 pr-3 font-medium">Level</th>
                    <th className="py-2 text-right font-medium">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.slice(0, 12).map((h) => (
                    <tr key={h.id}>
                      <td className="py-2.5 pr-3 text-slate-900 font-medium">{h.topic}</td>
                      <td className="py-2.5 pr-3 text-slate-600">{h.subject}</td>
                      <td className="py-2.5 pr-3 text-slate-500 capitalize">{h.difficulty}</td>
                      <td className="py-2.5 text-right font-semibold tabular-nums text-slate-900">
                        {h.scorePercent}% ({h.correctAnswers}/{h.totalQuestions})
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Subject performance</h2>
          {subjectStats.length === 0 ? (
            <p className="text-sm text-slate-500">Scores by subject will chart here as you complete tests.</p>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={subjectStats}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="subject" tick={{ fontSize: 12, fill: '#64748b' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="avg" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
