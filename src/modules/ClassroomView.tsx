import { useEffect, useState } from 'react';
import { collection, doc, getDocs, limit, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { BookOpen, CheckCircle2, ExternalLink } from 'lucide-react';
import { db, handleFirestoreError, isSafeHttpUrl, OperationType } from '../lib/firebase';
import { COURSE_IMAGES, CURATED_COURSES } from '../lib/catalog';
import { recordLearningActivity } from '../lib/activity';
import type { CourseItem, EnrollmentItem, UserProfile } from '../lib/types';

export function ClassroomView({ profile }: { profile: UserProfile }) {
  const [customCourses, setCustomCourses] = useState<CourseItem[]>([]);
  const [enrollments, setEnrollments] = useState<Record<string, EnrollmentItem>>({});
  const [category, setCategory] = useState('All');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [courseSnap, enrSnap] = await Promise.all([
          getDocs(query(collection(db, 'courses'), where('isPublished', '==', true), limit(30))),
          getDocs(query(collection(db, 'enrollments'), where('userId', '==', profile.uid), limit(40))),
        ]);
        if (!active) return;
        setCustomCourses(courseSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CourseItem, 'id'>) })));
        const map: Record<string, EnrollmentItem> = {};
        enrSnap.docs.forEach((d) => {
          const data = d.data() as Omit<EnrollmentItem, 'id'>;
          map[data.courseId] = { id: d.id, ...data };
        });
        setEnrollments(map);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'courses');
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [profile.uid]);

  const curatedWithIds: CourseItem[] = CURATED_COURSES.map((c, idx) => ({
    ...c,
    id: `curated-${idx + 1}`,
    createdBy: 'edusmart-curriculum',
  }));
  const allCourses = [...customCourses, ...curatedWithIds];
  const categories = ['All', ...Array.from(new Set(allCourses.map((c) => c.category)))];
  const filtered = category === 'All' ? allCourses : allCourses.filter((c) => c.category === category);

  async function handleEnroll(course: CourseItem) {
    const id = `${profile.uid}_${course.id}`;
    try {
      await setDoc(doc(db, 'enrollments', id), {
        userId: profile.uid,
        courseId: course.id,
        courseTitle: course.title.slice(0, 160),
        subjectName: course.subjectName.slice(0, 100),
        progressPercent: 0,
        completedLessons: 0,
        totalLessons: course.lessonCount,
        status: 'enrolled',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setEnrollments((prev) => ({
        ...prev,
        [course.id]: {
          id,
          userId: profile.uid,
          courseId: course.id,
          courseTitle: course.title,
          subjectName: course.subjectName,
          progressPercent: 0,
          completedLessons: 0,
          totalLessons: course.lessonCount,
          status: 'enrolled',
        },
      }));
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `enrollments/${id}`);
    }
  }

  async function advanceLesson(course: CourseItem) {
    const enr = enrollments[course.id];
    if (!enr || enr.status === 'completed') return;
    const nextCompleted = Math.min(course.lessonCount, enr.completedLessons + 1);
    const nextPct = Math.round((nextCompleted / course.lessonCount) * 100);
    const nextStatus: 'enrolled' | 'completed' = nextCompleted >= course.lessonCount ? 'completed' : 'enrolled';
    try {
      await updateDoc(doc(db, 'enrollments', enr.id), {
        completedLessons: nextCompleted,
        progressPercent: nextPct,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setEnrollments((prev) => ({
        ...prev,
        [course.id]: { ...enr, completedLessons: nextCompleted, progressPercent: nextPct, status: nextStatus },
      }));
      await recordLearningActivity({
        uid: profile.uid,
        module: 'Virtual Classroom',
        action: `Completed lesson ${nextCompleted}/${course.lessonCount} in ${course.title.slice(0, 45)}`,
        subject: course.subjectName,
        durationMinutes: 25,
        pointsEarned: nextStatus === 'completed' ? 40 : 12,
        incrementLessons: 1,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `enrollments/${enr.id}`);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Virtual Classroom</h1>
          <p className="text-sm text-slate-600">
            Open university lectures, structured learning resources, and tracked lesson progress.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                category === cat ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((course) => {
          const enr = enrollments[course.id];
          const img = COURSE_IMAGES[course.imageKey || 'cs'] || COURSE_IMAGES.cs;
          return (
            <article key={course.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="h-40 bg-slate-100 overflow-hidden">
                <img src={img} alt={course.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <p className="text-xs text-slate-500">{course.category} · {course.level} · {course.lessonCount} lessons</p>
                  <h2 className="text-base font-semibold text-slate-900 leading-snug">{course.title}</h2>
                  <p className="text-xs font-medium text-violet-700">{course.instructorName}</p>
                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">{course.description}</p>
                </div>

                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-4 text-xs">
                    {course.videoUrl && isSafeHttpUrl(course.videoUrl) && (
                      <a href={course.videoUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline">
                        Course Archive <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {course.resourceUrl && isSafeHttpUrl(course.resourceUrl) && (
                      <a href={course.resourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900">
                        Materials <BookOpen className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  {!enr ? (
                    <button
                      onClick={() => handleEnroll(course)}
                      className="w-full h-9 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
                    >
                      Enroll &amp; Track Progress
                    </button>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs text-slate-600 tabular-nums">
                        <span>{enr.completedLessons}/{enr.totalLessons} lessons</span>
                        <span className="font-semibold text-slate-900">{enr.progressPercent}%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-blue-600" style={{ width: `${enr.progressPercent}%` }} />
                      </div>
                      {enr.status === 'completed' ? (
                        <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-emerald-700 py-1">
                          <CheckCircle2 className="w-4 h-4" /> Completed
                        </div>
                      ) : (
                        <button
                          onClick={() => advanceLesson(course)}
                          className="w-full h-8 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold"
                        >
                          Log Next Lesson Complete
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
