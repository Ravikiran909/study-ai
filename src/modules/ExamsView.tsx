import { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, getDocs, limit, query, serverTimestamp, where } from 'firebase/firestore';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { CheckCircle2, Clock, FileCheck2, Loader2, Sparkles, XCircle } from 'lucide-react';
import { apiFetch, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { DEFAULT_SUBJECTS } from '../lib/catalog';
import { formatProfileSubtitle, getPersonalizedSubjects } from '../lib/educationCatalog';
import { recordLearningActivity } from '../lib/activity';
import { MarkdownView } from '../components/MarkdownView';
import type { McqQuestion, QuestionPaper, QuizAttempt, SubjectiveQuestion, UserProfile } from '../lib/types';

export function ExamsView({ profile }: { profile: UserProfile }) {
  const personalizedSubjects = useMemo(() => getPersonalizedSubjects(profile), [profile]);
  const subjectOptions = useMemo(() => {
    const s = new Set<string>(personalizedSubjects.map((p) => p.name));
    DEFAULT_SUBJECTS.forEach((d) => s.add(d));
    return Array.from(s);
  }, [personalizedSubjects]);

  const [tab, setTab] = useState<'ai' | 'official'>('ai');
  const [subject, setSubject] = useState(subjectOptions[0] || DEFAULT_SUBJECTS[0]);
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState<'beginner' | 'intermediate' | 'advanced'>('intermediate');
  const [questionType, setQuestionType] = useState<'mcq' | 'short' | 'long'>('mcq');
  const [mode, setMode] = useState<'practice' | 'timed_mock'>('practice');
  const [count, setCount] = useState(6);

  const [questions, setQuestions] = useState<McqQuestion[]>([]);
  const [subjective, setSubjective] = useState<SubjectiveQuestion[]>([]);
  const [revealedAnswers, setRevealedAnswers] = useState<Record<number, boolean>>({});
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [startTime, setStartTime] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState<QuizAttempt[]>([]);
  const [officialPapers, setOfficialPapers] = useState<QuestionPaper[]>([]);
  const [selectedPaper, setSelectedPaper] = useState<QuestionPaper | null>(null);

  useEffect(() => {
    const matched = personalizedSubjects.find((s) => s.name === subject);
    if (matched && matched.chapters[0] && !topic) {
      setTopic(matched.chapters[0].title);
    } else if (!topic) {
      setTopic('Core Concepts & Problem Solving');
    }
  }, [subject, personalizedSubjects, topic]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [histSnap, papersSnap] = await Promise.all([
          getDocs(query(collection(db, 'quizAttempts'), where('userId', '==', profile.uid), limit(40))),
          getDocs(query(collection(db, 'questionPapers'), limit(40))).catch(() => null),
        ]);
        if (!active) return;
        setHistory(histSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuizAttempt, 'id'>) })));
        if (papersSnap) {
          setOfficialPapers(papersSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuestionPaper, 'id'>) })));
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
    if (questionType !== 'mcq' || mode !== 'timed_mock' || questions.length === 0 || submitted || secondsLeft <= 0) return;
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
  }, [questionType, mode, questions.length, submitted, secondsLeft]);

  async function startExam(e: React.FormEvent) {
    e.preventDefault();
    if (!topic.trim()) return;
    setLoading(true);
    setError('');
    setSubmitted(false);
    setAnswers({});
    setRevealedAnswers({});
    setQuestions([]);
    setSubjective([]);
    try {
      const res = await apiFetch<{
        questionType: 'mcq' | 'short' | 'long';
        questions?: McqQuestion[];
        subjectiveQuestions?: SubjectiveQuestion[];
      }>('/api/ai/exam-questions', {
        method: 'POST',
        body: JSON.stringify({
          subject,
          topic: topic.trim(),
          difficulty,
          count: questionType === 'mcq' ? count : Math.min(count, 6),
          educationLevel: formatProfileSubtitle(profile),
          questionType,
        }),
      });
      if (res.questionType === 'mcq') {
        setQuestions(res.questions || []);
        setStartTime(Date.now());
        setSecondsLeft(mode === 'timed_mock' ? (res.questions?.length || 0) * 60 : 0);
      } else {
        setSubjective(res.subjectiveQuestions || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate questions.');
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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Exam Preparation</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Practice AI-generated MCQs, short-answer, and long-answer questions or browse official verified papers uploaded by educators.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start">
          <button
            type="button"
            onClick={() => setTab('ai')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium ${tab === 'ai' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs' : 'text-slate-600 dark:text-slate-400'}`}
          >
            AI Practice Generator
          </button>
          <button
            type="button"
            onClick={() => setTab('official')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium ${tab === 'official' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs' : 'text-slate-600 dark:text-slate-400'}`}
          >
            Official / Verified Papers ({officialPapers.length})
          </button>
        </div>
      </div>

      {tab === 'ai' && (
        <>
          <form onSubmit={startExam} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-end">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1">
              <span>Subject</span>
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
              >
                {subjectOptions.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1 lg:col-span-2">
              <span>Chapter / Topic</span>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g., Sorting Algorithms, Electrostatics"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1">
              <span>Question Type</span>
              <select
                value={questionType}
                onChange={(e) => setQuestionType(e.target.value as typeof questionType)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="mcq">MCQ Quiz</option>
                <option value="short">Short Answer (3m)</option>
                <option value="long">Long Answer (8m)</option>
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1">
              <span>Difficulty</span>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1">
              <span>Mode / Count</span>
              <div className="flex gap-1.5">
                {questionType === 'mcq' && (
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value as typeof mode)}
                    className="flex-1 h-9 px-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="practice">Practice</option>
                    <option value="timed_mock">Timed</option>
                  </select>
                )}
                <select
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  className="w-16 h-9 px-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                >
                  {(questionType === 'mcq' ? [4, 6, 8, 10] : [2, 4, 6]).map((n) => (
                    <option key={n} value={n}>{n} Q</option>
                  ))}
                </select>
              </div>
            </label>
            <button
              type="submit"
              disabled={loading}
              className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-60 whitespace-nowrap"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              {loading ? 'Generating...' : 'Generate'}
            </button>
          </form>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300" role="alert">
              {error}
            </div>
          )}

          {/* Active MCQ Quiz */}
          {questions.length > 0 && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div>
                  <p className="text-[11px] font-semibold text-violet-700 dark:text-violet-400">AI-Generated Practice Test</p>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{subject}: {topic}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {difficulty} · {questions.length} questions · {Object.keys(answers).length} answered
                  </p>
                </div>
                {mode === 'timed_mock' && !submitted && (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-semibold tabular-nums">
                    <Clock className="w-3.5 h-3.5" />
                    {formatTimer(secondsLeft)}
                  </div>
                )}
                {submitted && (
                  <div className="text-right">
                    <p className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">{currentScore}%</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Saved to history</p>
                  </div>
                )}
              </div>

              <div className="space-y-5">
                {questions.map((q, qIdx) => {
                  const chosen = answers[qIdx];
                  return (
                    <div key={qIdx} className="space-y-2.5 pb-5 border-b border-slate-100 dark:border-slate-800 last:border-b-0 last:pb-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {qIdx + 1}. {q.question}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt, oIdx) => {
                          const isSelected = chosen === oIdx;
                          const isCorrect = q.correctIndex === oIdx;
                          let style = 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-blue-400 text-slate-800 dark:text-slate-200';
                          if (!submitted && isSelected) style = 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200 font-medium';
                          if (submitted && isCorrect) style = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 font-medium';
                          if (submitted && isSelected && !isCorrect) style = 'border-red-400 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200';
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
                        <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg p-3">
                          <span className="font-semibold text-slate-800 dark:text-slate-100">Explanation: </span>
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

          {/* Subjective Short / Long Answer Mode */}
          {subjective.length > 0 && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
              <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
                <p className="text-[11px] font-semibold text-violet-700 dark:text-violet-400">
                  AI-Generated {questionType === 'short' ? 'Short-Answer' : 'Long-Answer'} Practice Set
                </p>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{subject}: {topic}</h2>
              </div>
              <div className="space-y-4">
                {subjective.map((q, idx) => (
                  <div key={idx} className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Q{idx + 1}. {q.question}
                      </p>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400 shrink-0">
                        {q.marks} marks
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRevealedAnswers((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                      className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      {revealedAnswers[idx] ? 'Hide model answer' : 'Show model answer & key points'}
                    </button>
                    {revealedAnswers[idx] && (
                      <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
                        <MarkdownView content={q.modelAnswer} />
                        {q.keyPoints.length > 0 && (
                          <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Key Scoring Points</p>
                            <ul className="list-disc pl-4 text-xs text-slate-600 dark:text-slate-400 space-y-0.5">
                              {q.keyPoints.map((kp) => <li key={kp}>{kp}</li>)}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {tab === 'official' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-3">
            {officialPapers.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-sm text-slate-500 dark:text-slate-400">
                No official or previous-year question papers have been uploaded yet. Teachers and administrators can upload verified papers from the Teacher/Admin Console.
              </div>
            ) : (
              officialPapers.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPaper(p)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors ${
                    selectedPaper?.id === p.id
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-500'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-emerald-400'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    <FileCheck2 className="w-3.5 h-3.5" />
                    {p.isOfficial ? 'Official / Verified Paper' : 'Verified Practice Paper'} · {p.examYear}
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">{p.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {p.boardOrUniversity} • {p.courseName} • {p.subjectName}
                  </p>
                </button>
              ))
            )}
          </div>
          <div className="lg:col-span-7">
            {selectedPaper ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <FileCheck2 className="w-4 h-4" /> Official / Verified Upload ({selectedPaper.examYear})
                  </span>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1">{selectedPaper.title}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Uploaded by {selectedPaper.uploaderName} • {selectedPaper.fileName}
                  </p>
                </div>
                <div className="max-h-[480px] overflow-y-auto p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                  {selectedPaper.contentText}
                </div>
              </div>
            ) : (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Select an official paper on the left to read its content.
              </div>
            )}
          </div>
        </div>
      )}

      {/* History & Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Exam result history</h2>
          {history.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">Complete your first MCQ practice quiz or timed mock test to see history here.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 text-left">
                    <th className="py-2 pr-3 font-medium">Topic</th>
                    <th className="py-2 pr-3 font-medium">Subject</th>
                    <th className="py-2 pr-3 font-medium">Level</th>
                    <th className="py-2 text-right font-medium">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {history.slice(0, 12).map((h) => (
                    <tr key={h.id}>
                      <td className="py-2.5 pr-3 text-slate-900 dark:text-slate-100 font-medium">{h.topic}</td>
                      <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-400">{h.subject}</td>
                      <td className="py-2.5 pr-3 text-slate-500 dark:text-slate-400 capitalize">{h.difficulty}</td>
                      <td className="py-2.5 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {h.scorePercent}% ({h.correctAnswers}/{h.totalQuestions})
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Subject performance</h2>
          {subjectStats.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">Scores by subject will chart here as you complete tests.</p>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={subjectStats}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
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
