import { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDocs, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { Save } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { DEFAULT_SUBJECTS } from '../lib/catalog';
import {
  EDUCATION_CATEGORIES,
  getBroadEducationLevel,
  getCategoryMeta,
  getSubjectsForSelection,
  inferCategoryFromLegacy,
} from '../lib/educationCatalog';
import type { AcademicBoard, AcademicCourse, EducationCategory, UserProfile } from '../lib/types';

export function ProfileView({
  profile,
  onUpdated,
}: {
  profile: UserProfile;
  onUpdated: (next: UserProfile) => void;
}) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [educationCategory, setEducationCategory] = useState<EducationCategory>(
    inferCategoryFromLegacy(profile)
  );
  const [boardOrUniversity, setBoardOrUniversity] = useState(profile.boardOrUniversity || '');
  const [courseName, setCourseName] = useState(profile.courseName || '');
  const [branch, setBranch] = useState(profile.branch || '');
  const [academicYear, setAcademicYear] = useState(profile.academicYear || '');
  const [semester, setSemester] = useState(profile.semester || '');
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(profile.dailyGoalMinutes);
  const [subjects, setSubjects] = useState<string[]>(profile.subjects || []);
  const [interestsText, setInterestsText] = useState((profile.interests || []).join(', '));
  const [bio, setBio] = useState(profile.bio || '');
  const [customBoards, setCustomBoards] = useState<AcademicBoard[]>([]);
  const [customCourses, setCustomCourses] = useState<AcademicCourse[]>([]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const meta = getCategoryMeta(educationCategory);

  useEffect(() => {
    async function loadOptions() {
      try {
        const [bSnap, cSnap] = await Promise.all([
          getDocs(query(collection(db, 'academicBoards'), where('isActive', '==', true))),
          getDocs(query(collection(db, 'academicCourses'), where('isActive', '==', true))),
        ]);
        setCustomBoards(bSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AcademicBoard, 'id'>) })));
        setCustomCourses(cSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AcademicCourse, 'id'>) })));
      } catch {
        // Fallback to catalog
      }
    }
    loadOptions();
  }, []);

  const boardOptions = useMemo(() => {
    const s = new Set<string>(meta.defaultBoards);
    customBoards.forEach((b) => s.add(b.name));
    if (boardOrUniversity) s.add(boardOrUniversity);
    return Array.from(s);
  }, [meta, customBoards, boardOrUniversity]);

  const courseOptions = useMemo(() => {
    const s = new Set<string>(meta.defaultCourses);
    customCourses.filter((c) => c.category === educationCategory).forEach((c) => s.add(c.name));
    if (courseName) s.add(courseName);
    return Array.from(s);
  }, [meta, customCourses, educationCategory, courseName]);

  const branchOptions = useMemo(() => {
    if (!meta.hasBranch) return [];
    const s = new Set<string>(meta.defaultBranches || []);
    customCourses
      .filter((c) => c.category === educationCategory && c.branch)
      .forEach((c) => s.add(c.branch!));
    if (branch) s.add(branch);
    return Array.from(s);
  }, [meta, customCourses, educationCategory, branch]);

  const availableSubjects = useMemo(() => {
    const recommended = getSubjectsForSelection({ category: educationCategory, courseName, branch }).map((s) => s.name);
    return Array.from(new Set([...recommended, ...DEFAULT_SUBJECTS]));
  }, [educationCategory, courseName, branch]);

  function handleCategoryChange(next: EducationCategory) {
    setEducationCategory(next);
    const nextMeta = getCategoryMeta(next);
    setBoardOrUniversity(nextMeta.defaultBoards[0] || '');
    setCourseName(nextMeta.defaultCourses[0] || '');
    setBranch(nextMeta.defaultBranches?.[0] || '');
    setAcademicYear(nextMeta.years[0] || '');
    setSemester(nextMeta.semesters[0] || '');
  }

  function toggleSubject(s: string) {
    setSubjects((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s].slice(0, 16)));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSaving(true);
    setNotice('');
    const interests = interestsText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 15);
    const goal = Math.max(10, Math.min(720, Number(dailyGoalMinutes) || 60));
    const broadLevel = profile.role === 'teacher' || profile.role === 'admin'
      ? 'educator'
      : getBroadEducationLevel(educationCategory);
    const payload = {
      displayName: displayName.trim().slice(0, 100),
      educationLevel: broadLevel,
      educationCategory,
      boardOrUniversity: (boardOrUniversity || meta.defaultBoards[0] || '').slice(0, 140),
      courseName: (courseName || meta.defaultCourses[0] || '').slice(0, 140),
      branch: meta.hasBranch ? branch.slice(0, 140) : '',
      academicYear: (academicYear || meta.years[0] || '').slice(0, 40),
      semester: (semester || meta.semesters[0] || '').slice(0, 40),
      onboardingComplete: true,
      dailyGoalMinutes: goal,
      subjects: subjects.slice(0, 20),
      interests,
      bio: bio.trim().slice(0, 500),
    };
    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'publicProfiles', profile.uid), {
        displayName: payload.displayName,
        educationLevel: broadLevel,
        updatedAt: serverTimestamp(),
      });
      onUpdated({ ...profile, ...payload });
      setNotice('Education profile and preferences saved across all modules.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Profile &amp; Education Track
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Manage your education level, board or university, course, branch, semester, enrolled subjects, and daily study goal.
        </p>
      </div>

      <form onSubmit={handleSave} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1">
            <span>Full Name</span>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1">
            <span>Account Email</span>
            <input
              value={profile.email}
              disabled
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-sm text-slate-500 dark:text-slate-400"
            />
          </label>
        </div>

        <div className="border-t border-slate-100 dark:border-slate-800 pt-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Academic Details</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1">
              <span>Education Level</span>
              <select
                value={educationCategory}
                onChange={(e) => handleCategoryChange(e.target.value as EducationCategory)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
              >
                {EDUCATION_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.group} — {c.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1">
              <span>Board or University</span>
              <select
                value={boardOrUniversity || boardOptions[0] || ''}
                onChange={(e) => setBoardOrUniversity(e.target.value)}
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
              <span>Course / Stream</span>
              <select
                value={courseName || courseOptions[0] || ''}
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
                <span>Branch / Specialization</span>
                <select
                  value={branch || branchOptions[0] || ''}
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

            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1">
              <span>Class / Year</span>
              <select
                value={academicYear || meta.years[0] || ''}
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
              <span>Current Semester / Term</span>
              <select
                value={semester || meta.semesters[0] || ''}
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

            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1">
              <span>Daily Study Goal (minutes)</span>
              <input
                type="number"
                min={10}
                max={720}
                value={dailyGoalMinutes}
                onChange={(e) => setDailyGoalMinutes(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </label>
          </div>
        </div>

        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1">
          <span>Career &amp; Academic Interests (comma separated)</span>
          <input
            value={interestsText}
            onChange={(e) => setInterestsText(e.target.value)}
            className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
          />
        </label>

        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400">Enrolled / Focus Subjects</p>
          <div className="flex flex-wrap gap-2">
            {availableSubjects.map((s) => {
              const active = subjects.includes(s);
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => toggleSubject(s)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                    active
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-400'
                  }`}
                >
                  {s}
                </button>
              );
            })}
          </div>
        </div>

        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1">
          <span>Short Bio</span>
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={3}
            maxLength={500}
            className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
          />
        </label>

        {notice && (
          <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">{notice}</p>
        )}

        <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
          <span className="text-xs text-slate-500 dark:text-slate-400 capitalize">
            Account role: {profile.role}
          </span>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>
    </div>
  );
}
