import { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDocs, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { Check, GraduationCap, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  EDUCATION_CATEGORIES,
  getBroadEducationLevel,
  getCategoryMeta,
  getSubjectsForSelection,
} from '../lib/educationCatalog';
import type { AcademicBoard, AcademicCourse, EducationCategory, UserProfile } from '../lib/types';

export function EducationOnboardingModal({
  profile,
  onCompleted,
  onDismiss,
}: {
  profile: UserProfile;
  onCompleted: (updated: UserProfile) => void;
  onDismiss: () => void;
}) {
  const [category, setCategory] = useState<EducationCategory>(profile.educationCategory || 'school_10');
  const [board, setBoard] = useState<string>('');
  const [courseName, setCourseName] = useState<string>('');
  const [branch, setBranch] = useState<string>('');
  const [academicYear, setAcademicYear] = useState<string>('');
  const [semester, setSemester] = useState<string>('');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [customBoards, setCustomBoards] = useState<AcademicBoard[]>([]);
  const [customCourses, setCustomCourses] = useState<AcademicCourse[]>([]);
  const [saving, setSaving] = useState(false);

  const meta = getCategoryMeta(category);

  useEffect(() => {
    async function loadMeta() {
      try {
        const [bSnap, cSnap] = await Promise.all([
          getDocs(query(collection(db, 'academicBoards'), where('isActive', '==', true))),
          getDocs(query(collection(db, 'academicCourses'), where('isActive', '==', true))),
        ]);
        setCustomBoards(bSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AcademicBoard, 'id'>) })));
        setCustomCourses(cSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AcademicCourse, 'id'>) })));
      } catch {
        // Fallback to built-in catalog silently if empty or offline
      }
    }
    loadMeta();
  }, []);

  const boardOptions = useMemo(() => {
    const set = new Set<string>(meta.defaultBoards);
    customBoards.forEach((b) => set.add(b.name));
    return Array.from(set);
  }, [meta, customBoards]);

  const courseOptions = useMemo(() => {
    const set = new Set<string>(meta.defaultCourses);
    customCourses.filter((c) => c.category === category).forEach((c) => set.add(c.name));
    return Array.from(set);
  }, [meta, category, customCourses]);

  const branchOptions = useMemo(() => {
    if (!meta.hasBranch) return [];
    const set = new Set<string>(meta.defaultBranches || []);
    customCourses
      .filter((c) => c.category === category && c.branch)
      .forEach((c) => set.add(c.branch!));
    return Array.from(set);
  }, [meta, category, customCourses]);

  const suggestedSubjects = useMemo(
    () => getSubjectsForSelection({ category, courseName, branch }),
    [category, courseName, branch]
  );

  useEffect(() => {
    setBoard(meta.defaultBoards[0] || '');
    setCourseName(meta.defaultCourses[0] || '');
    setBranch(meta.defaultBranches?.[0] || '');
    setAcademicYear(meta.years[0] || '');
    setSemester(meta.semesters[0] || '');
  }, [category, meta]);

  useEffect(() => {
    setSelectedSubjects(suggestedSubjects.map((s) => s.name));
  }, [category, courseName, branch, suggestedSubjects]);

  function toggleSubject(name: string) {
    setSelectedSubjects((prev) =>
      prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name].slice(0, 15)
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const broadLevel = getBroadEducationLevel(category);
    const subjectsToSave = selectedSubjects.length > 0 ? selectedSubjects : suggestedSubjects.map((s) => s.name);
    const updates = {
      educationLevel: broadLevel,
      educationCategory: category,
      boardOrUniversity: board.slice(0, 140),
      courseName: courseName.slice(0, 140),
      branch: meta.hasBranch ? branch.slice(0, 140) : '',
      academicYear: academicYear.slice(0, 40),
      semester: semester.slice(0, 40),
      onboardingComplete: true,
      subjects: subjectsToSave.slice(0, 20),
    };
    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'publicProfiles', profile.uid), {
        educationLevel: broadLevel,
        updatedAt: serverTimestamp(),
      });
      onCompleted({ ...profile, ...updates });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl">
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Personalize your learning track
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Select your class, board/university, course, and semester so your dashboard, syllabus, AI Tutor, and exams fit your curriculum.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Skip for now"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-6">
          <div className="space-y-2.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              1. Education Level
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {EDUCATION_CATEGORIES.map((item) => {
                const active = item.id === category;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCategory(item.id)}
                    className={`text-left p-3 rounded-xl border transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 dark:border-blue-500'
                        : 'border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                        {item.group}
                      </span>
                      {active && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      {item.label}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1">
              <span>2. Board or University</span>
              <select
                value={board}
                onChange={(e) => setBoard(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
              >
                {boardOptions.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1">
              <span>3. Course / Stream</span>
              <select
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
              >
                {courseOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            {meta.hasBranch && (
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1">
                <span>4. Branch / Specialization</span>
                <select
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
                >
                  {branchOptions.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1">
                <span>Year / Class</span>
                <select
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
                >
                  {meta.years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1">
                <span>Semester</span>
                <select
                  value={semester}
                  onChange={(e) => setSemester(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
                >
                  {meta.semesters.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              5. Enrolled Subjects (tailored to your selection)
            </label>
            <div className="flex flex-wrap gap-2">
              {suggestedSubjects.map((s) => {
                const active = selectedSubjects.includes(s.name);
                return (
                  <button
                    key={s.code + s.name}
                    type="button"
                    onClick={() => toggleSubject(s.name)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                      active
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-400'
                    }`}
                  >
                    {s.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onDismiss}
              className="px-4 py-2 rounded-lg text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            >
              Skip for now
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white text-sm font-semibold disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save & Personalize Dashboard'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
