import { useEffect, useState } from 'react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Code2,
  Compass,
  FileText,
  FlaskConical,
  Flame,
  GraduationCap,
  Languages,
  MessageSquare,
  Target,
  Trophy,
  Users,
  Video,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { BADGE_DEFINITIONS } from '../lib/catalog';
import type {
  EnrollmentItem,
  LearningActivity,
  ModuleId,
  QuizAttempt,
  StudyNote,
  StudyTask,
  UserProfile,
} from '../lib/types';

interface DashboardProps {
  profile: UserProfile;
  onNavigate: (mod: ModuleId) => void;
}

export function DashboardView({ profile, onNavigate }: DashboardProps) {
  const [loading, setLoading] = useState(true);
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [activities, setActivities] = useState<LearningActivity[]>([]);
  const [quizzes, setQuizzes] = useState<QuizAttempt[]>([]);
  const [notesCount, setNotesCount] = useState(0);
  const [postsCount, setPostsCount] = useState(0);
  const [enrollments, setEnrollments] = useState<EnrollmentItem[]>([]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const uid = profile.uid;
        const [taskSnap, actSnap, quizSnap, noteSnap, enrSnap, postSnap] = await Promise.all([
          getDocs(query(collection(db, 'studyTasks'), where('userId', '==', uid), limit(30))),
          getDocs(query(collection(db, 'learningActivity'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(12))).catch(() =>
            getDocs(query(collection(db, 'learningActivity'), where('userId', '==', uid), limit(12)))
          ),
          getDocs(query(collection(db, 'quizAttempts'), where('userId', '==', uid), limit(30))),
          getDocs(query(collection(db, 'studyNotes'), where('userId', '==', uid), limit(30))),
          getDocs(query(collection(db, 'enrollments'), where('userId', '==', uid), limit(20))),
          getDocs(query(collection(db, 'communityPosts'), where('authorId', '==', uid), limit(20))),
        ]);
        if (!active) return;
        setTasks(taskSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudyTask, 'id'>) })));
        setActivities(actSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LearningActivity, 'id'>) })));
        setQuizzes(quizSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuizAttempt, 'id'>) })));
        setNotesCount(noteSnap.size);
        setEnrollments(enrSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EnrollmentItem, 'id'>) })));
        setPostsCount(postSnap.size);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'dashboard');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [profile.uid]);

  const today = new Date().toISOString().slice(0, 10);
  const todayTasks = tasks.filter((t) => t.dueDate === today);
  const upcomingTasks = tasks.filter((t) => t.status !== 'completed').slice(0, 5);
  const completedTasksCount = tasks.filter((t) => t.status === 'completed').length;
  const completedCoursesCount = enrollments.filter((e) => e.status === 'completed').length;

  const avgQuizScore =
    quizzes.length > 0
      ? Math.round(quizzes.reduce((sum, q) => sum + (q.scorePercent || 0), 0) / quizzes.length)
      : null;

  const todayMinutes = activities.reduce((sum, a) => sum + (a.durationMinutes || 0), 0);
  const goalPct = Math.min(100, Math.round((todayMinutes / Math.max(10, profile.dailyGoalMinutes)) * 100));

  const earnedBadges = BADGE_DEFINITIONS.filter((b) =>
    b.check(profile, {
      notes: notesCount,
      quizzes: quizzes.length,
      tasksDone: completedTasksCount,
      posts: postsCount,
      coursesDone: completedCoursesCount,
    })
  );

  // Real data-driven recommendations (no fabricated metrics)
  const recommendations: { title: string; reason: string; target: ModuleId; cta: string }[] = [];
  if (quizzes.length > 0) {
    const weakest = [...quizzes].sort((a, b) => a.scorePercent - b.scorePercent)[0];
    if (weakest.scorePercent < 75) {
      recommendations.push({
        title: `Review ${weakest.topic} (${weakest.subject})`,
        reason: `Your recent attempt scored ${weakest.scorePercent}%. Ask the AI Tutor for step-by-step practice.`,
        target: 'tutor',
        cta: 'Open AI Tutor',
      });
    }
  }
  if (notesCount === 0) {
    recommendations.push({
      title: 'Create your first Smart Notes guide',
      reason: 'Upload a lecture PDF or paste notes to build summaries, flashcards, and key definitions.',
      target: 'notes',
      cta: 'Open Smart Notes',
    });
  }
  if (enrollments.length === 0) {
    recommendations.push({
      title: 'Enroll in a Virtual Classroom course',
      reason: 'Pick an open-curriculum course matched to your education level and track lesson progress.',
      target: 'classroom',
      cta: 'Browse Courses',
    });
  }
  if (upcomingTasks.length === 0) {
    recommendations.push({
      title: 'Plan today’s study blocks',
      reason: 'Schedule focused tasks in your Study Planner to hit your daily target.',
      target: 'planner',
      cta: 'Add Tasks',
    });
  }

  const quickModules: { id: ModuleId; label: string; desc: string; icon: typeof BookOpen }[] = [
    { id: 'tutor', label: 'AI Tutor', desc: 'Step-by-step Q&A', icon: MessageSquare },
    { id: 'notes', label: 'Smart Notes', desc: 'PDF summaries & cards', icon: FileText },
    { id: 'exams', label: 'Exam Prep', desc: 'Timed mock tests', icon: BookOpen },
    { id: 'coding', label: 'Coding Academy', desc: '8 languages + review', icon: Code2 },
    { id: 'planner', label: 'Study Planner', desc: 'Timetable & goals', icon: CalendarDays },
    { id: 'career', label: 'Career AI', desc: 'Roadmaps & prep', icon: Compass },
    { id: 'community', label: 'Community', desc: 'Groups & discussions', icon: Users },
    { id: 'classroom', label: 'Virtual Classroom', desc: 'Curated courses', icon: Video },
    { id: 'labs', label: 'Virtual Labs', desc: 'STEM simulations', icon: FlaskConical },
    { id: 'language', label: 'Language Lab', desc: 'Grammar & writing', icon: Languages },
  ];

  const firstName = profile.displayName.split(' ')[0] || 'Learner';
  const levelLabel =
    profile.educationLevel === 'engineering'
      ? 'Engineering'
      : profile.educationLevel === 'school'
        ? 'School'
        : profile.educationLevel === 'educator'
          ? 'Educator'
          : 'College';

  return (
    <div className="space-y-8">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {levelLabel} Track · {profile.role === 'admin' ? 'Administrator' : profile.role === 'teacher' ? 'Educator' : 'Student'}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mt-1">
            Welcome back, {firstName}
          </h1>
        </div>
        <button
          onClick={() => onNavigate('tutor')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          Ask AI Tutor
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* KPI Strip (single elevation, flat hairline borders, tabular numerals) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Completed Lessons</span>
            <GraduationCap className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-2">{profile.completedLessons}</p>
          <p className="text-xs text-slate-500 mt-1">{enrollments.length} enrolled courses</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Quiz Average</span>
            <Target className="w-4 h-4 text-violet-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-2">
            {avgQuizScore !== null ? `${avgQuizScore}%` : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {quizzes.length > 0 ? `${quizzes.length} attempts logged` : 'No quizzes taken yet'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Learning Streak</span>
            <Flame className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-2">{profile.streak} days</p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">{profile.points} total points</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Achievement Badges</span>
            <Trophy className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-2">
            {earnedBadges.length}/{BADGE_DEFINITIONS.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Earned from verified activity</p>
        </div>
      </div>

      {/* Main 2-column workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          {/* Daily Study Goal */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Daily study goal</h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {todayMinutes} min logged across recent sessions · Goal {profile.dailyGoalMinutes} min
                </p>
              </div>
              <button
                onClick={() => onNavigate('profile')}
                className="text-xs font-medium text-blue-600 hover:underline whitespace-nowrap"
              >
                Adjust goal
              </button>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-blue-600 to-violet-600 transition-all duration-300"
                style={{ width: `${goalPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
              <span>{goalPct}% of daily target</span>
              <span>{completedTasksCount} planner tasks finished</span>
            </div>
          </section>

          {/* Today's Timetable */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Today&apos;s timetable</h2>
              <button
                onClick={() => onNavigate('planner')}
                className="text-xs font-medium text-blue-600 hover:underline whitespace-nowrap"
              >
                Open Planner
              </button>
            </div>
            {loading ? (
              <div className="space-y-2.5">
                {[1, 2].map((i) => (
                  <div key={i} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : todayTasks.length === 0 ? (
              <div className="border border-dashed border-slate-200 rounded-lg p-5 text-center space-y-2">
                <p className="text-sm text-slate-600">No study sessions scheduled for today ({today}).</p>
                <button
                  onClick={() => onNavigate('planner')}
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Schedule your first session
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {todayTasks.map((task) => (
                  <div key={task.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className={`text-sm font-medium truncate ${task.status === 'completed' ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                        {task.title}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {task.subject} · {task.startTime || 'Flexible'} · {task.durationMinutes} min
                      </p>
                    </div>
                    <span className={`text-xs font-medium shrink-0 ${task.status === 'completed' ? 'text-emerald-700' : 'text-slate-600'}`}>
                      {task.status === 'completed' ? 'Done' : task.priority === 'high' ? 'High' : task.priority}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* AI Recommendations */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Recommended next steps</h2>
            {recommendations.length === 0 ? (
              <p className="text-sm text-slate-600">
                You are on track across all tracked modules. Try a timed mock exam or a new Coding Academy challenge to keep building momentum.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {recommendations.slice(0, 3).map((rec) => (
                  <div key={rec.title} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900">{rec.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{rec.reason}</p>
                    </div>
                    <button
                      onClick={() => onNavigate(rec.target)}
                      className="text-xs font-semibold text-violet-700 hover:text-violet-800 whitespace-nowrap shrink-0"
                    >
                      {rec.cta}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right column */}
        <div className="lg:col-span-5 space-y-6">
          {/* Upcoming Assignments */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Upcoming tasks</h2>
            {upcomingTasks.length === 0 ? (
              <p className="text-sm text-slate-500">No pending assignments in your Study Planner.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {upcomingTasks.map((t) => (
                  <li key={t.id} className="py-2.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{t.title}</p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {t.subject} · Due {t.dueDate}
                      </p>
                    </div>
                    <CheckCircle2 className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Recent Activity */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Recent learning activity</h2>
              <button
                onClick={() => onNavigate('analytics')}
                className="text-xs font-medium text-blue-600 hover:underline whitespace-nowrap"
              >
                Analytics
              </button>
            </div>
            {loading ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-10 bg-slate-100 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : activities.length === 0 ? (
              <p className="text-sm text-slate-500">
                Your completed tutoring sessions, saved notes, quizzes, and labs will appear here.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {activities.slice(0, 6).map((act) => (
                  <li key={act.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm text-slate-900 truncate">{act.action}</p>
                      <p className="text-xs text-slate-500">
                        {act.module} · {act.subject}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-blue-700 tabular-nums whitespace-nowrap">
                      +{act.pointsEarned} pts
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Earned Badges */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Achievement badges</h2>
              <button
                onClick={() => onNavigate('gamification')}
                className="text-xs font-medium text-blue-600 hover:underline whitespace-nowrap"
              >
                View all
              </button>
            </div>
            {earnedBadges.length === 0 ? (
              <p className="text-xs text-slate-500">
                Complete lessons, quizzes, or study tasks to unlock badges automatically.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2">
                {earnedBadges.slice(0, 4).map((b) => (
                  <div key={b.id} className="flex items-center gap-3 py-1.5">
                    <Award className="w-4 h-4 text-violet-600 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-slate-900">{b.title}</p>
                      <p className="text-xs text-slate-500">{b.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Quick Module Access */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Quick access</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {quickModules.map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.id}
                onClick={() => onNavigate(mod.id)}
                className="bg-white border border-slate-200 hover:border-blue-300 rounded-xl p-4 text-left transition-colors group"
              >
                <Icon className="w-4 h-4 text-slate-500 group-hover:text-blue-600 transition-colors" />
                <p className="text-sm font-semibold text-slate-900 mt-2.5">{mod.label}</p>
                <p className="text-xs text-slate-500 mt-0.5">{mod.desc}</p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
