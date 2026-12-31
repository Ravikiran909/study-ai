import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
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
import {
  formatProfileSubtitle,
  getCategoryMeta,
  getPersonalizedSubjects,
  inferCategoryFromLegacy,
} from '../lib/educationCatalog';
import type {
  ClassAssignment,
  EnrollmentItem,
  LearningActivity,
  ModuleId,
  QuizAttempt,
  StudyTask,
  TopicProgress,
  UserProfile,
} from '../lib/types';

interface DashboardProps {
  profile: UserProfile;
  onNavigate: (mod: ModuleId) => void;
  onOpenOnboarding?: () => void;
}

export function DashboardView({ profile, onNavigate, onOpenOnboarding }: DashboardProps) {
  const [loading, setLoading] = useState(true);
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [activities, setActivities] = useState<LearningActivity[]>([]);
  const [quizzes, setQuizzes] = useState<QuizAttempt[]>([]);
  const [notesCount, setNotesCount] = useState(0);
  const [postsCount, setPostsCount] = useState(0);
  const [enrollments, setEnrollments] = useState<EnrollmentItem[]>([]);
  const [topicProgress, setTopicProgress] = useState<TopicProgress[]>([]);
  const [assignments, setAssignments] = useState<ClassAssignment[]>([]);

  const category = inferCategoryFromLegacy(profile);
  const catMeta = getCategoryMeta(category);
  const personalizedSubjects = useMemo(() => getPersonalizedSubjects(profile), [profile]);
  const isHigherEd = category === 'diploma' || category === 'undergraduate' || category === 'engineering';

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const uid = profile.uid;
        const [taskSnap, actSnap, quizSnap, noteSnap, enrSnap, postSnap, topicSnap, assignSnap] = await Promise.all([
          getDocs(query(collection(db, 'studyTasks'), where('userId', '==', uid), limit(30))),
          getDocs(query(collection(db, 'learningActivity'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(12))).catch(() =>
            getDocs(query(collection(db, 'learningActivity'), where('userId', '==', uid), limit(12)))
          ),
          getDocs(query(collection(db, 'quizAttempts'), where('userId', '==', uid), limit(30))),
          getDocs(query(collection(db, 'studyNotes'), where('userId', '==', uid), limit(30))),
          getDocs(query(collection(db, 'enrollments'), where('userId', '==', uid), limit(20))),
          getDocs(query(collection(db, 'communityPosts'), where('authorId', '==', uid), limit(20))),
          getDocs(query(collection(db, 'topicProgress'), where('userId', '==', uid), limit(100))).catch(() => null),
          getDocs(query(collection(db, 'assignments'), limit(20))).catch(() => null),
        ]);
        if (!active) return;
        setTasks(taskSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudyTask, 'id'>) })));
        setActivities(actSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LearningActivity, 'id'>) })));
        setQuizzes(quizSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuizAttempt, 'id'>) })));
        setNotesCount(noteSnap.size);
        setEnrollments(enrSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EnrollmentItem, 'id'>) })));
        setPostsCount(postSnap.size);
        if (topicSnap) {
          setTopicProgress(topicSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TopicProgress, 'id'>) })));
        }
        if (assignSnap) {
          setAssignments(
            assignSnap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<ClassAssignment, 'id'>) }))
              .filter((a) => !profile.educationCategory || a.category === profile.educationCategory)
              .slice(0, 6)
          );
        }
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
  }, [profile.uid, profile.educationCategory]);

  const today = new Date().toISOString().slice(0, 10);
  const todayTasks = tasks.filter((t) => t.dueDate === today);
  const upcomingTasks = tasks.filter((t) => t.status !== 'completed').slice(0, 5);
  const completedTasksCount = tasks.filter((t) => t.status === 'completed').length;
  const completedCoursesCount = enrollments.filter((e) => e.status === 'completed').length;

  const completedChaptersSet = useMemo(() => {
    const s = new Set<string>();
    topicProgress.filter((t) => t.status === 'completed').forEach((t) => s.add(t.chapterId));
    return s;
  }, [topicProgress]);

  const totalCatalogChapters = personalizedSubjects.reduce((sum, s) => sum + s.chapters.length, 0);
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

  // Real data-driven recommendations
  const recommendations: { title: string; reason: string; target: ModuleId; cta: string }[] = [];
  if (!profile.onboardingComplete && profile.role === 'student') {
    recommendations.push({
      title: 'Set your exact class, board/university & semester',
      reason: 'Personalize your syllabus chapters, subjects, exam prep, and career pathways.',
      target: 'profile',
      cta: 'Complete Setup',
    });
  }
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
  if (completedChaptersSet.size === 0 && personalizedSubjects.length > 0) {
    recommendations.push({
      title: `Start ${personalizedSubjects[0].name}`,
      reason: `Begin reviewing your ${catMeta.shortLabel} curriculum with step-by-step explanations in the AI Tutor.`,
      target: 'tutor',
      cta: 'Open AI Tutor',
    });
  }
  if (notesCount === 0) {
    recommendations.push({
      title: 'Create your first Smart Notes guide',
      reason: 'Upload a lecture PDF or paste notes to build summaries, flashcards, and revision guides.',
      target: 'notes',
      cta: 'Open Smart Notes',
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
    { id: 'tutor', label: 'AI Tutor', desc: 'Multi-model Q&A', icon: MessageSquare },
    { id: 'notes', label: 'Smart Notes', desc: 'PDF summaries & cards', icon: FileText },
    { id: 'exams', label: 'Exam Prep', desc: 'MCQs, short/long & papers', icon: ClipboardList },
    ...(isHigherEd
      ? [{ id: 'coding' as ModuleId, label: 'Coding Academy', desc: '8 languages + review', icon: Code2 }]
      : []),
    { id: 'labs', label: 'Virtual Labs', desc: 'Interactive STEM labs', icon: FlaskConical },
    { id: 'language', label: 'Language Lab', desc: 'Multilingual practice', icon: Languages },
    { id: 'planner', label: 'Study Planner', desc: 'Timetable & deadlines', icon: CalendarDays },
    { id: 'career', label: 'Career Guidance', desc: 'Pathways & roadmaps', icon: Compass },
    { id: 'classroom', label: 'Classroom', desc: 'Curated courses', icon: Video },
    { id: 'community', label: 'Community', desc: 'Groups & peer Q&A', icon: Users },
  ];
  const visibleQuickModules = quickModules.slice(0, 10);

  const firstName = profile.displayName.split(' ')[0] || 'Learner';

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
            {formatProfileSubtitle(profile)}
            {profile.role === 'admin' ? ' · Administrator' : profile.role === 'teacher' ? ' · Educator' : ''}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Welcome back, {firstName}
          </h1>
          {!profile.onboardingComplete && profile.role === 'student' && onOpenOnboarding && (
            <button
              type="button"
              onClick={onOpenOnboarding}
              className="text-xs font-semibold text-violet-700 dark:text-violet-400 hover:underline"
            >
              Choose your exact board, course &amp; semester to personalize everything →
            </button>
          )}
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={() => onNavigate('tutor')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors whitespace-nowrap"
          >
            Ask AI Tutor
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Completed Chapters</span>
            <GraduationCap className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-2">
            {completedChaptersSet.size}
            {totalCatalogChapters > 0 ? <span className="text-sm font-medium text-slate-400">/{totalCatalogChapters}</span> : null}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {profile.completedLessons} total lessons logged
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Quiz Average</span>
            <Target className="w-4 h-4 text-violet-600 dark:text-violet-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-2">
            {avgQuizScore !== null ? `${avgQuizScore}%` : '—'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {quizzes.length > 0 ? `${quizzes.length} attempts logged` : 'No quizzes taken yet'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Learning Streak</span>
            <Flame className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-2">{profile.streak} days</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">{profile.points} total points</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Achievement Badges</span>
            <Trophy className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-2">
            {earnedBadges.length}/{BADGE_DEFINITIONS.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Earned from verified activity</p>
        </div>
      </div>

      {/* Personalized Enrolled Subjects Row */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Your {catMeta.shortLabel} subjects
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {profile.boardOrUniversity || catMeta.defaultBoards[0]} · {profile.semester || catMeta.semesters[0]}
            </p>
          </div>
          <button
            onClick={() => onNavigate('profile')}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
          >
            Edit subjects
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {personalizedSubjects.slice(0, 4).map((subj) => {
            const done = subj.chapters.filter((ch) => completedChaptersSet.has(ch.id)).length;
            const pct = Math.round((done / Math.max(1, subj.chapters.length)) * 100);
            return (
              <button
                key={subj.code + subj.name}
                type="button"
                onClick={() => onNavigate('tutor')}
                className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 rounded-xl p-4 space-y-2.5 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{subj.code}</span>
                  <span className="text-xs font-semibold tabular-nums text-blue-600 dark:text-blue-400">{pct}%</span>
                </div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{subj.name}</p>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-blue-600 to-violet-600" style={{ width: `${pct}%` }} />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {done}/{subj.chapters.length} chapters done
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main 2-column workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          {/* Daily Study Goal */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Daily study goal</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {todayMinutes} min logged across recent sessions · Goal {profile.dailyGoalMinutes} min
                </p>
              </div>
              <button
                onClick={() => onNavigate('profile')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                Adjust goal
              </button>
            </div>
            <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-blue-600 to-violet-600 transition-all duration-300"
                style={{ width: `${goalPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span>{goalPct}% of daily target</span>
              <span>{completedTasksCount} planner tasks finished</span>
            </div>
          </section>

          {/* Today's Timetable */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Today&apos;s timetable</h2>
              <button
                onClick={() => onNavigate('planner')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                Open Planner
              </button>
            </div>
            {loading ? (
              <div className="space-y-2.5">
                {[1, 2].map((i) => (
                  <div key={i} className="h-12 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : todayTasks.length === 0 ? (
              <div className="border border-dashed border-slate-200 dark:border-slate-700 rounded-lg p-5 text-center space-y-2">
                <p className="text-sm text-slate-600 dark:text-slate-400">No study sessions scheduled for today ({today}).</p>
                <button
                  onClick={() => onNavigate('planner')}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Schedule your first session
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {todayTasks.map((task) => (
                  <div key={task.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className={`text-sm font-medium truncate ${task.status === 'completed' ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'}`}>
                        {task.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        {task.subject} · {task.startTime || 'Flexible'} · {task.durationMinutes} min
                      </p>
                    </div>
                    <span className={`text-xs font-medium shrink-0 ${task.status === 'completed' ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-400'}`}>
                      {task.status === 'completed' ? 'Done' : task.priority}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Recommendations */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Recommended next steps</h2>
            {recommendations.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                You are on track across all tracked modules. Try a chapter test or ask the AI Tutor for deeper revision problems.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {recommendations.slice(0, 3).map((rec) => (
                  <div key={rec.title} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{rec.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{rec.reason}</p>
                    </div>
                    <button
                      onClick={() => onNavigate(rec.target)}
                      className="text-xs font-semibold text-violet-700 dark:text-violet-400 hover:underline whitespace-nowrap shrink-0"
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
          {/* Teacher Assignments */}
          {assignments.length > 0 && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Class assignments</h2>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {assignments.map((a) => (
                  <li key={a.id} className="py-2.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{a.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {a.subjectName} · Due {a.dueDate} · {a.maxMarks} marks
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Upcoming Planner Tasks */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Upcoming tasks</h2>
            {upcomingTasks.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">No pending tasks in your Study Planner.</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {upcomingTasks.map((t) => (
                  <li key={t.id} className="py-2.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{t.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {t.subject} · Due {t.dueDate}
                      </p>
                    </div>
                    <CheckCircle2 className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0 mt-0.5" />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Recent Activity */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Recent activity</h2>
              <button
                onClick={() => onNavigate('analytics')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                Analytics
              </button>
            </div>
            {loading ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-10 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : activities.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Your tutoring sessions, completed chapters, notes, and quizzes will appear here.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {activities.slice(0, 6).map((act) => (
                  <li key={act.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm text-slate-900 dark:text-slate-100 truncate">{act.action}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {act.module} · {act.subject}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-blue-700 dark:text-blue-400 tabular-nums whitespace-nowrap">
                      +{act.pointsEarned} pts
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Earned Badges */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Achievement badges</h2>
              <button
                onClick={() => onNavigate('gamification')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                View all
              </button>
            </div>
            {earnedBadges.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Complete lessons, quizzes, or study tasks to unlock badges automatically.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2">
                {earnedBadges.slice(0, 4).map((b) => (
                  <div key={b.id} className="flex items-center gap-3 py-1.5">
                    <Award className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{b.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{b.description}</p>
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
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Quick access</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {visibleQuickModules.map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.id}
                onClick={() => onNavigate(mod.id)}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 rounded-xl p-4 text-left transition-colors group"
              >
                <Icon className="w-4 h-4 text-slate-500 dark:text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors" />
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-2.5">{mod.label}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{mod.desc}</p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
