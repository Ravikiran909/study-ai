import { useEffect, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, AreaChart, Area } from 'recharts';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { EnrollmentItem, LearningActivity, QuizAttempt, StudyTask, UserProfile } from '../lib/types';

export function AnalyticsView({ profile }: { profile: UserProfile }) {
  const [activities, setActivities] = useState<LearningActivity[]>([]);
  const [quizzes, setQuizzes] = useState<QuizAttempt[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentItem[]>([]);
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const uid = profile.uid;
        const [aSnap, qSnap, eSnap, tSnap] = await Promise.all([
          getDocs(query(collection(db, 'learningActivity'), where('userId', '==', uid), limit(100))),
          getDocs(query(collection(db, 'quizAttempts'), where('userId', '==', uid), limit(60))),
          getDocs(query(collection(db, 'enrollments'), where('userId', '==', uid), limit(40))),
          getDocs(query(collection(db, 'studyTasks'), where('userId', '==', uid), limit(60))),
        ]);
        if (!active) return;
        setActivities(aSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LearningActivity, 'id'>) })));
        setQuizzes(qSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuizAttempt, 'id'>) })));
        setEnrollments(eSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EnrollmentItem, 'id'>) })));
        setTasks(tSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudyTask, 'id'>) })));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'analytics');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [profile.uid]);

  const moduleBreakdown = Object.values(
    activities.reduce<Record<string, { module: string; minutes: number; points: number }>>((acc, a) => {
      if (!acc[a.module]) acc[a.module] = { module: a.module, minutes: 0, points: 0 };
      acc[a.module].minutes += a.durationMinutes || 0;
      acc[a.module].points += a.pointsEarned || 0;
      return acc;
    }, {})
  );

  const subjectScores = Object.values(
    quizzes.reduce<Record<string, { subject: string; sum: number; count: number }>>((acc, q) => {
      if (!acc[q.subject]) acc[q.subject] = { subject: q.subject, sum: 0, count: 0 };
      acc[q.subject].sum += q.scorePercent || 0;
      acc[q.subject].count += 1;
      return acc;
    }, {})
  )
    .map((s) => ({ subject: s.subject.split(' ')[0], fullName: s.subject, avg: Math.round(s.sum / s.count), count: s.count }))
    .sort((a, b) => a.avg - b.avg);

  const totalMinutes = activities.reduce((s, a) => s + (a.durationMinutes || 0), 0);
  const completedCourses = enrollments.filter((e) => e.status === 'completed').length;
  const completedTasks = tasks.filter((t) => t.status === 'completed').length;
  const focusAreas = subjectScores.filter((s) => s.avg < 75);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Student Analytics</h1>
        <p className="text-sm text-slate-600">Real metrics derived directly from your logged sessions, quizzes, tasks, and courses.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500 font-medium">Total Study Time</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{totalMinutes} min</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500 font-medium">Quizzes Logged</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{quizzes.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500 font-medium">Courses Completed</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{completedCourses}/{enrollments.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500 font-medium">Tasks Finished</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{completedTasks}/{tasks.length}</p>
        </div>
      </div>

      {loading ? (
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Minutes by Module</h2>
            {moduleBreakdown.length === 0 ? (
              <p className="text-sm text-slate-500 py-12 text-center">No activity logged yet. Complete a tutor session, lab, or quiz to populate this chart.</p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={moduleBreakdown}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="module" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="minutes" stroke="#2563eb" fill="#dbeafe" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Average Quiz Score by Subject</h2>
            {subjectScores.length === 0 ? (
              <p className="text-sm text-slate-500 py-12 text-center">Take a quiz in Exam Prep to track subject-wise averages.</p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={subjectScores}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="subject" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip />
                    <Bar dataKey="avg" fill="#6d28d9" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>
        </div>
      )}

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Areas requiring additional practice</h2>
        {focusAreas.length === 0 ? (
          <p className="text-sm text-slate-600">
            {subjectScores.length === 0
              ? 'No quiz scores recorded yet. Complete practice quizzes to surface weak topics.'
              : 'All assessed subjects are currently at 75% or above.'}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {focusAreas.map((fa) => (
              <li key={fa.fullName} className="py-2.5 flex items-center justify-between text-sm">
                <span className="font-medium text-slate-900">{fa.fullName}</span>
                <span className="text-amber-700 font-semibold tabular-nums">{fa.avg}% avg ({fa.count} attempts)</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
