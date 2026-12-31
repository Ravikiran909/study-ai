import { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { Check, FileCheck2, ShieldAlert, Trash2, Upload, X } from 'lucide-react';
import { apiFetch, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { EDUCATION_CATEGORIES } from '../lib/educationCatalog';
import type {
  AcademicBoard,
  AcademicCourse,
  ClassAssignment,
  ContentReport,
  CourseItem,
  EducationCategory,
  QuestionPaper,
  SubjectItem,
  SyllabusDocument,
  UserProfile,
  UserRole,
} from '../lib/types';

type AdminTab =
  | 'users'
  | 'boards'
  | 'academicCourses'
  | 'subjects'
  | 'syllabus'
  | 'papers'
  | 'assignments'
  | 'courses'
  | 'moderation';

export function AdminView({ profile }: { profile: UserProfile }) {
  const isAdmin = profile.role === 'admin';
  const isEducator = isAdmin || profile.role === 'teacher';

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [boards, setBoards] = useState<AcademicBoard[]>([]);
  const [academicCourses, setAcademicCourses] = useState<AcademicCourse[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [syllabusDocs, setSyllabusDocs] = useState<SyllabusDocument[]>([]);
  const [papers, setPapers] = useState<QuestionPaper[]>([]);
  const [assignments, setAssignments] = useState<ClassAssignment[]>([]);
  const [reports, setReports] = useState<ContentReport[]>([]);
  const [tab, setTab] = useState<AdminTab>(isAdmin ? 'users' : 'syllabus');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Board form
  const [bName, setBName] = useState('');
  const [bKind, setBKind] = useState<'board' | 'university'>('university');
  const [bRegion, setBRegion] = useState('Karnataka');
  const [bDesc, setBDesc] = useState('');

  // Academic course / branch form
  const [acCat, setAcCat] = useState<EducationCategory>('engineering');
  const [acName, setAcName] = useState('');
  const [acBranch, setAcBranch] = useState('');
  const [acBoard, setAcBoard] = useState('VTU (Visvesvaraya Technological University)');
  const [acYears, setAcYears] = useState(4);
  const [acSems, setAcSems] = useState(8);

  // Subject form
  const [subName, setSubName] = useState('');
  const [subCode, setSubCode] = useState('');
  const [subCat, setSubCat] = useState('Engineering');

  // Syllabus upload form
  const [syTitle, setSyTitle] = useState('');
  const [syCat, setSyCat] = useState<EducationCategory>('engineering');
  const [syBoard, setSyBoard] = useState('VTU');
  const [syCourse, setSyCourse] = useState('BE / BTech');
  const [sySem, setSySem] = useState('Semester 3');
  const [sySub, setSySub] = useState('');
  const [syTopics, setSyTopics] = useState('');
  const [syFileName, setSyFileName] = useState('');
  const [syText, setSyText] = useState('');
  const [extracting, setExtracting] = useState(false);

  // Question Paper upload form
  const [qpTitle, setQpTitle] = useState('');
  const [qpCat, setQpCat] = useState<EducationCategory>('engineering');
  const [qpBoard, setQpBoard] = useState('VTU');
  const [qpCourse, setQpCourse] = useState('BE / BTech');
  const [qpSub, setQpSub] = useState('');
  const [qpSem, setQpSem] = useState('Semester 3');
  const [qpYear, setQpYear] = useState('2025');
  const [qpType, setQpType] = useState<'previous_year' | 'model_official' | 'verified_practice'>('previous_year');
  const [qpFileName, setQpFileName] = useState('');
  const [qpText, setQpText] = useState('');

  // Assignment form
  const [asTitle, setAsTitle] = useState('');
  const [asCat, setAsCat] = useState<EducationCategory>('engineering');
  const [asSub, setAsSub] = useState('');
  const [asSem, setAsSem] = useState('Semester 3');
  const [asDue, setAsDue] = useState('');
  const [asMarks, setAsMarks] = useState(20);
  const [asDesc, setAsDesc] = useState('');

  // Classroom course form
  const [cTitle, setCTitle] = useState('');
  const [cSub, setCSub] = useState('Computer Science');
  const [cInstructor, setCInstructor] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cVideoUrl, setCVideoUrl] = useState('');
  const [cLessons, setCLessons] = useState(8);

  useEffect(() => {
    if (!isEducator) return;
    let active = true;
    async function load() {
      try {
        const [bSnap, acSnap, sSnap, cSnap, sySnap, qpSnap, asSnap] = await Promise.all([
          getDocs(query(collection(db, 'academicBoards'), limit(50))).catch(() => null),
          getDocs(query(collection(db, 'academicCourses'), limit(50))).catch(() => null),
          getDocs(query(collection(db, 'subjects'), limit(50))).catch(() => null),
          getDocs(query(collection(db, 'courses'), limit(50))).catch(() => null),
          getDocs(query(collection(db, 'syllabusDocuments'), limit(50))).catch(() => null),
          getDocs(query(collection(db, 'questionPapers'), limit(50))).catch(() => null),
          getDocs(query(collection(db, 'assignments'), limit(50))).catch(() => null),
        ]);
        if (!active) return;
        if (bSnap) setBoards(bSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AcademicBoard, 'id'>) })));
        if (acSnap) setAcademicCourses(acSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AcademicCourse, 'id'>) })));
        if (sSnap) setSubjects(sSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubjectItem, 'id'>) })));
        if (cSnap) setCourses(cSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CourseItem, 'id'>) })));
        if (sySnap) setSyllabusDocs(sySnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SyllabusDocument, 'id'>) })));
        if (qpSnap) setPapers(qpSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuestionPaper, 'id'>) })));
        if (asSnap) setAssignments(asSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClassAssignment, 'id'>) })));

        if (isAdmin) {
          const [uSnap, rSnap] = await Promise.all([
            getDocs(query(collection(db, 'users'), limit(50))),
            getDocs(query(collection(db, 'contentReports'), limit(50))),
          ]);
          if (!active) return;
          setUsers(uSnap.docs.map((d) => d.data() as UserProfile));
          setReports(rSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ContentReport, 'id'>) })));
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'admin');
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [isAdmin, isEducator]);

  if (!isEducator) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center max-w-md mx-auto space-y-2">
        <ShieldAlert className="w-7 h-7 text-amber-600 mx-auto" />
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Educator or Admin access required</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          This console is restricted to verified teachers and platform administrators.
        </p>
      </div>
    );
  }

  async function extractFile(file: File, target: 'syllabus' | 'paper') {
    setExtracting(true);
    setError('');
    setNotice('');
    try {
      const form = new FormData();
      form.append('file', file);
      const data = await apiFetch<{ fileName: string; extractedText: string }>('/api/academic/extract-doc', {
        method: 'POST',
        body: form,
      });
      if (target === 'syllabus') {
        setSyFileName(data.fileName);
        setSyText(data.extractedText);
      } else {
        setQpFileName(data.fileName);
        setQpText(data.extractedText);
      }
      setNotice(`Extracted text from ${data.fileName}. Review and click publish below.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'File extraction failed.');
    } finally {
      setExtracting(false);
    }
  }

  async function updateRole(uid: string, role: UserRole) {
    try {
      await updateDoc(doc(db, 'users', uid), { role, updatedAt: serverTimestamp() });
      await updateDoc(doc(db, 'publicProfiles', uid), { role, updatedAt: serverTimestamp() });
      setUsers((prev) => prev.map((u) => (u.uid === uid ? { ...u, role } : u)));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  }

  async function addBoard(e: React.FormEvent) {
    e.preventDefault();
    if (!bName.trim()) return;
    try {
      const ref = await addDoc(collection(db, 'academicBoards'), {
        name: bName.trim().slice(0, 140),
        kind: bKind,
        region: bRegion.trim().slice(0, 80),
        description: bDesc.trim().slice(0, 500),
        isActive: true,
        createdBy: profile.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setBoards((p) => [{ id: ref.id, name: bName.trim(), kind: bKind, region: bRegion.trim(), description: bDesc.trim(), isActive: true, createdBy: profile.uid }, ...p]);
      setBName('');
      setBDesc('');
      setNotice('Board / University added.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'academicBoards');
    }
  }

  async function addAcademicCourse(e: React.FormEvent) {
    e.preventDefault();
    if (!acName.trim()) return;
    try {
      const payload = {
        category: acCat,
        name: acName.trim().slice(0, 140),
        branch: acBranch.trim().slice(0, 140),
        boardOrUniversity: acBoard.trim().slice(0, 140) || 'General',
        durationYears: Math.max(1, Math.min(6, Number(acYears) || 3)),
        semesters: Math.max(1, Math.min(12, Number(acSems) || 6)),
        description: `${acName.trim()} course added by educator.`,
        isActive: true,
        createdBy: profile.uid,
      };
      const ref = await addDoc(collection(db, 'academicCourses'), { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      setAcademicCourses((p) => [{ id: ref.id, ...payload }, ...p]);
      setAcName('');
      setAcBranch('');
      setNotice('Course / branch added and available in student onboarding.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'academicCourses');
    }
  }

  async function publishSyllabus(e: React.FormEvent) {
    e.preventDefault();
    if (!syTitle.trim() || !sySub.trim()) return;
    try {
      const payload = {
        title: syTitle.trim().slice(0, 180),
        category: syCat,
        boardOrUniversity: syBoard.trim().slice(0, 140) || 'General',
        courseName: syCourse.trim().slice(0, 140) || 'General',
        semester: sySem.trim().slice(0, 40) || 'Annual',
        subjectName: sySub.trim().slice(0, 120),
        fileName: (syFileName || 'manual-entry.txt').slice(0, 200),
        extractedText: syText.slice(0, 24000),
        topicsSummary: syTopics.slice(0, 3900),
        isVerified: true,
        uploadedBy: profile.uid,
        uploaderName: profile.displayName.slice(0, 100),
      };
      const ref = await addDoc(collection(db, 'syllabusDocuments'), { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      setSyllabusDocs((p) => [{ id: ref.id, ...payload }, ...p]);
      setSyTitle('');
      setSySub('');
      setSyTopics('');
      setSyFileName('');
      setSyText('');
      setNotice('Verified syllabus document published.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'syllabusDocuments');
    }
  }

  async function publishPaper(e: React.FormEvent) {
    e.preventDefault();
    if (!qpTitle.trim() || !qpSub.trim() || !qpText.trim()) return;
    try {
      const payload = {
        title: qpTitle.trim().slice(0, 180),
        category: qpCat,
        boardOrUniversity: qpBoard.trim().slice(0, 140) || 'General',
        courseName: qpCourse.trim().slice(0, 140) || 'General',
        subjectName: qpSub.trim().slice(0, 120),
        semester: qpSem.trim().slice(0, 40) || 'Annual',
        examYear: qpYear.trim().slice(0, 20) || '2025',
        paperType: qpType,
        fileName: (qpFileName || 'uploaded-paper.txt').slice(0, 200),
        contentText: qpText.slice(0, 24000),
        isOfficial: qpType !== 'verified_practice',
        uploadedBy: profile.uid,
        uploaderName: profile.displayName.slice(0, 100),
      };
      const ref = await addDoc(collection(db, 'questionPapers'), { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      setPapers((p) => [{ id: ref.id, ...payload }, ...p]);
      setQpTitle('');
      setQpSub('');
      setQpFileName('');
      setQpText('');
      setNotice('Official / verified question paper published to Exam Prep.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'questionPapers');
    }
  }

  async function publishAssignment(e: React.FormEvent) {
    e.preventDefault();
    if (!asTitle.trim() || !asSub.trim() || !asDue.trim() || !asDesc.trim()) return;
    try {
      const payload = {
        title: asTitle.trim().slice(0, 160),
        description: asDesc.trim().slice(0, 2000),
        category: asCat,
        subjectName: asSub.trim().slice(0, 120),
        semester: asSem.trim().slice(0, 40) || 'Annual',
        dueDate: asDue.trim().slice(0, 20),
        maxMarks: Math.max(1, Math.min(1000, Number(asMarks) || 20)),
        createdBy: profile.uid,
        creatorName: profile.displayName.slice(0, 100),
      };
      const ref = await addDoc(collection(db, 'assignments'), { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      setAssignments((p) => [{ id: ref.id, ...payload }, ...p]);
      setAsTitle('');
      setAsSub('');
      setAsDesc('');
      setNotice('Assignment published to student dashboards.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'assignments');
    }
  }

  async function addSubject(e: React.FormEvent) {
    e.preventDefault();
    if (!subName.trim() || !subCode.trim()) return;
    try {
      const ref = await addDoc(collection(db, 'subjects'), {
        name: subName.trim().slice(0, 100),
        code: subCode.trim().toUpperCase().slice(0, 30),
        category: subCat,
        level: 'all',
        description: `${subName.trim()} curriculum subject.`,
        isActive: true,
        createdBy: profile.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSubjects((prev) => [{ id: ref.id, name: subName.trim(), code: subCode.trim().toUpperCase(), category: subCat, level: 'all', description: '', isActive: true, createdBy: profile.uid }, ...prev]);
      setSubName('');
      setSubCode('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'subjects');
    }
  }

  async function addCourse(e: React.FormEvent) {
    e.preventDefault();
    if (!cTitle.trim() || !cInstructor.trim() || !cDesc.trim()) return;
    try {
      const ref = await addDoc(collection(db, 'courses'), {
        title: cTitle.trim().slice(0, 160),
        subjectName: cSub.slice(0, 100),
        category: 'Custom',
        level: 'college',
        instructorName: cInstructor.trim().slice(0, 100),
        description: cDesc.trim().slice(0, 1500),
        videoUrl: cVideoUrl.trim().slice(0, 500),
        imageKey: 'cs',
        lessonCount: Math.max(1, Math.min(200, cLessons)),
        durationMinutes: cLessons * 30,
        isPublished: true,
        createdBy: profile.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCourses((prev) => [{ id: ref.id, title: cTitle.trim(), subjectName: cSub, category: 'Custom', level: 'college', instructorName: cInstructor.trim(), description: cDesc.trim(), videoUrl: cVideoUrl.trim(), imageKey: 'cs', lessonCount: cLessons, durationMinutes: cLessons * 30, isPublished: true, createdBy: profile.uid }, ...prev]);
      setCTitle('');
      setCInstructor('');
      setCDesc('');
      setCVideoUrl('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'courses');
    }
  }

  async function resolveReport(report: ContentReport, action: 'restore' | 'remove') {
    try {
      await updateDoc(doc(db, 'contentReports', report.id), {
        status: action === 'remove' ? 'reviewed' : 'dismissed',
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'communityPosts', report.postId), {
        status: action === 'remove' ? 'removed' : 'active',
        updatedAt: serverTimestamp(),
      });
      setReports((prev) => prev.map((r) => (r.id === report.id ? { ...r, status: action === 'remove' ? 'reviewed' : 'dismissed' } : r)));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `contentReports/${report.id}`);
    }
  }

  const tabs: { id: AdminTab; label: string; adminOnly?: boolean }[] = [
    { id: 'users', label: 'Users & Roles', adminOnly: true },
    { id: 'boards', label: 'Boards & Univs', adminOnly: true },
    { id: 'academicCourses', label: 'Courses & Branches' },
    { id: 'syllabus', label: 'Verified Syllabus' },
    { id: 'papers', label: 'Question Papers' },
    { id: 'assignments', label: 'Assignments' },
    { id: 'subjects', label: 'Subjects' },
    { id: 'courses', label: 'Classroom Courses' },
    { id: 'moderation', label: 'Moderation', adminOnly: true },
  ];

  const inputCls = 'h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {isAdmin ? 'Admin & Educator Console' : 'Teacher Resource Console'}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Manage verified syllabus uploads, official question papers, assignments, courses, and platform settings.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {isAdmin && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Registered Users</p>
            <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">{users.length}</p>
          </div>
        )}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Verified Syllabuses</p>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">{syllabusDocs.length}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Official Papers</p>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">{papers.length}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Assignments</p>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">{assignments.length}</p>
        </div>
      </div>

      {notice && <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs font-medium text-emerald-700 dark:text-emerald-300">{notice}</div>}
      {error && <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">{error}</div>}

      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto">
        {tabs.filter((t) => !t.adminOnly || isAdmin).map((t) => (
          <button
            key={t.id}
            onClick={() => { setTab(t.id); setNotice(''); setError(''); }}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
              tab === t.id ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'users' && isAdmin && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-left">
                <th className="py-2 pr-3 font-medium">Name</th>
                <th className="py-2 pr-3 font-medium">Email</th>
                <th className="py-2 pr-3 font-medium">Track</th>
                <th className="py-2 pr-3 font-medium">Points</th>
                <th className="py-2 font-medium">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {users.map((u) => (
                <tr key={u.uid}>
                  <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">{u.displayName}</td>
                  <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-400">{u.email}</td>
                  <td className="py-2.5 pr-3 text-xs text-slate-500">{u.educationCategory || u.educationLevel}</td>
                  <td className="py-2.5 pr-3 tabular-nums text-slate-700 dark:text-slate-300">{u.points}</td>
                  <td className="py-2.5">
                    <select value={u.role} onChange={(e) => updateRole(u.uid, e.target.value as UserRole)} className="h-8 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs">
                      <option value="student">Student</option>
                      <option value="teacher">Teacher</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {tab === 'boards' && isAdmin && (
        <section className="space-y-4">
          <form onSubmit={addBoard} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input value={bName} onChange={(e) => setBName(e.target.value)} placeholder="Board or University name" required className={inputCls} />
            <select value={bKind} onChange={(e) => setBKind(e.target.value as 'board' | 'university')} className={inputCls}>
              <option value="board">Education Board</option>
              <option value="university">University</option>
            </select>
            <input value={bRegion} onChange={(e) => setBRegion(e.target.value)} placeholder="Region (e.g. Karnataka)" className={inputCls} />
            <button type="submit" className="h-9 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium">Add Board / Univ</button>
            <input value={bDesc} onChange={(e) => setBDesc(e.target.value)} placeholder="Short description (optional)" className={`${inputCls} sm:col-span-2 lg:col-span-4`} />
          </form>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
            {boards.length === 0 ? <p className="p-5 text-sm text-slate-500">Built-in boards/universities are active. Add custom ones above.</p> : boards.map((b) => (
              <div key={b.id} className="px-5 py-3 flex items-center justify-between text-sm">
                <div><span className="font-semibold text-slate-900 dark:text-slate-100">{b.name}</span> <span className="text-xs text-slate-500">· {b.kind} · {b.region}</span></div>
                <button onClick={async () => { await deleteDoc(doc(db, 'academicBoards', b.id)); setBoards((p) => p.filter((x) => x.id !== b.id)); }} className="text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'academicCourses' && (
        <section className="space-y-4">
          <form onSubmit={addAcademicCourse} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <select value={acCat} onChange={(e) => setAcCat(e.target.value as EducationCategory)} className={inputCls}>
              {EDUCATION_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
            <input value={acName} onChange={(e) => setAcName(e.target.value)} placeholder="Course name (e.g. Robotics Engg)" required className={inputCls} />
            <input value={acBranch} onChange={(e) => setAcBranch(e.target.value)} placeholder="Branch (optional)" className={inputCls} />
            <input value={acBoard} onChange={(e) => setAcBoard(e.target.value)} placeholder="Board / University" className={inputCls} />
            <div className="flex gap-2">
              <input type="number" min={1} max={6} value={acYears} onChange={(e) => setAcYears(Number(e.target.value))} className={`${inputCls} w-24`} title="Years" />
              <input type="number" min={1} max={12} value={acSems} onChange={(e) => setAcSems(Number(e.target.value))} className={`${inputCls} w-24`} title="Semesters" />
            </div>
            <button type="submit" className="h-9 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium">Add Course / Branch</button>
          </form>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
            {academicCourses.length === 0 ? <p className="p-5 text-sm text-slate-500">Default 10th-to-Engineering courses are active. Add extra courses above.</p> : academicCourses.map((ac) => (
              <div key={ac.id} className="px-5 py-3 flex items-center justify-between text-sm">
                <div><span className="font-semibold text-slate-900 dark:text-slate-100">{ac.name}</span> <span className="text-xs text-slate-500">{ac.branch ? `(${ac.branch}) · ` : ''}{ac.category} · {ac.boardOrUniversity}</span></div>
                {isAdmin && <button onClick={async () => { await deleteDoc(doc(db, 'academicCourses', ac.id)); setAcademicCourses((p) => p.filter((x) => x.id !== ac.id)); }} className="text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>}
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'syllabus' && (
        <section className="space-y-4">
          <form onSubmit={publishSyllabus} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-emerald-600" /> Upload Verified Syllabus Document
              </h2>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                <Upload className="w-3.5 h-3.5" /> {extracting ? 'Extracting...' : 'Load PDF/DOCX/TXT'}
                <input type="file" accept=".pdf,.docx,.txt" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) extractFile(f, 'syllabus'); }} />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <input value={syTitle} onChange={(e) => setSyTitle(e.target.value)} placeholder="Syllabus title" required className={inputCls} />
              <select value={syCat} onChange={(e) => setSyCat(e.target.value as EducationCategory)} className={inputCls}>
                {EDUCATION_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.shortLabel}</option>)}
              </select>
              <input value={syBoard} onChange={(e) => setSyBoard(e.target.value)} placeholder="Board / University" className={inputCls} />
              <input value={syCourse} onChange={(e) => setSyCourse(e.target.value)} placeholder="Course / Stream" className={inputCls} />
              <input value={sySem} onChange={(e) => setSySem(e.target.value)} placeholder="Semester / Class" className={inputCls} />
              <input value={sySub} onChange={(e) => setSySub(e.target.value)} placeholder="Subject name" required className={inputCls} />
            </div>
            <textarea value={syTopics} onChange={(e) => setSyTopics(e.target.value)} placeholder="Unit / topic outline summary" rows={2} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100" />
            <textarea value={syText} onChange={(e) => setSyText(e.target.value)} placeholder="Verified syllabus text (auto-filled when loading PDF/DOCX/TXT)" rows={4} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100" />
            <button type="submit" className="h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium">Publish Verified Syllabus</button>
          </form>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
            {syllabusDocs.length === 0 ? <p className="p-5 text-sm text-slate-500">No verified syllabus documents uploaded yet.</p> : syllabusDocs.map((d) => (
              <div key={d.id} className="px-5 py-3 flex items-center justify-between text-sm">
                <div><p className="font-semibold text-slate-900 dark:text-slate-100">{d.title}</p><p className="text-xs text-slate-500">{d.boardOrUniversity} · {d.subjectName} · {d.semester}</p></div>
                <button onClick={async () => { await deleteDoc(doc(db, 'syllabusDocuments', d.id)); setSyllabusDocs((p) => p.filter((x) => x.id !== d.id)); }} className="text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'papers' && (
        <section className="space-y-4">
          <form onSubmit={publishPaper} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-emerald-600" /> Upload Official / Previous-Year Question Paper
              </h2>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                <Upload className="w-3.5 h-3.5" /> {extracting ? 'Extracting...' : 'Load PDF/DOCX/TXT'}
                <input type="file" accept=".pdf,.docx,.txt" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) extractFile(f, 'paper'); }} />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input value={qpTitle} onChange={(e) => setQpTitle(e.target.value)} placeholder="Paper title" required className={inputCls} />
              <select value={qpCat} onChange={(e) => setQpCat(e.target.value as EducationCategory)} className={inputCls}>
                {EDUCATION_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.shortLabel}</option>)}
              </select>
              <input value={qpBoard} onChange={(e) => setQpBoard(e.target.value)} placeholder="Board / Univ" className={inputCls} />
              <input value={qpCourse} onChange={(e) => setQpCourse(e.target.value)} placeholder="Course / Stream" className={inputCls} />
              <input value={qpSub} onChange={(e) => setQpSub(e.target.value)} placeholder="Subject" required className={inputCls} />
              <input value={qpSem} onChange={(e) => setQpSem(e.target.value)} placeholder="Semester / Class" className={inputCls} />
              <input value={qpYear} onChange={(e) => setQpYear(e.target.value)} placeholder="Year (e.g. 2025)" className={inputCls} />
              <select value={qpType} onChange={(e) => setQpType(e.target.value as typeof qpType)} className={inputCls}>
                <option value="previous_year">Previous Year (Official)</option>
                <option value="model_official">Model Paper (Official)</option>
                <option value="verified_practice">Verified Practice</option>
              </select>
            </div>
            <textarea value={qpText} onChange={(e) => setQpText(e.target.value)} placeholder="Question paper text (auto-filled when loading PDF/DOCX/TXT)" required rows={5} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100" />
            <button type="submit" className="h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium">Publish Official Paper</button>
          </form>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
            {papers.length === 0 ? <p className="p-5 text-sm text-slate-500">No question papers uploaded yet.</p> : papers.map((p) => (
              <div key={p.id} className="px-5 py-3 flex items-center justify-between text-sm">
                <div><p className="font-semibold text-slate-900 dark:text-slate-100">{p.title}</p><p className="text-xs text-slate-500">{p.boardOrUniversity} · {p.subjectName} · {p.examYear}</p></div>
                <button onClick={async () => { await deleteDoc(doc(db, 'questionPapers', p.id)); setPapers((prev) => prev.filter((x) => x.id !== p.id)); }} className="text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'assignments' && (
        <section className="space-y-4">
          <form onSubmit={publishAssignment} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input value={asTitle} onChange={(e) => setAsTitle(e.target.value)} placeholder="Assignment title" required className={inputCls} />
            <select value={asCat} onChange={(e) => setAsCat(e.target.value as EducationCategory)} className={inputCls}>
              {EDUCATION_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.shortLabel}</option>)}
            </select>
            <input value={asSub} onChange={(e) => setAsSub(e.target.value)} placeholder="Subject" required className={inputCls} />
            <input value={asSem} onChange={(e) => setAsSem(e.target.value)} placeholder="Semester / Class" className={inputCls} />
            <input type="date" value={asDue} onChange={(e) => setAsDue(e.target.value)} required className={inputCls} />
            <input type="number" min={1} max={1000} value={asMarks} onChange={(e) => setAsMarks(Number(e.target.value))} placeholder="Max Marks" className={inputCls} />
            <textarea value={asDesc} onChange={(e) => setAsDesc(e.target.value)} placeholder="Instructions & deliverables" required rows={2} className="sm:col-span-2 lg:col-span-3 p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100" />
            <button type="submit" className="h-9 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium w-fit">Publish Assignment</button>
          </form>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
            {assignments.length === 0 ? <p className="p-5 text-sm text-slate-500">No assignments created yet.</p> : assignments.map((a) => (
              <div key={a.id} className="px-5 py-3 flex items-center justify-between text-sm">
                <div><p className="font-semibold text-slate-900 dark:text-slate-100">{a.title}</p><p className="text-xs text-slate-500">{a.subjectName} · Due {a.dueDate} · {a.maxMarks} marks</p></div>
                <button onClick={async () => { await deleteDoc(doc(db, 'assignments', a.id)); setAssignments((p) => p.filter((x) => x.id !== a.id)); }} className="text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'subjects' && (
        <section className="space-y-4">
          <form onSubmit={addSubject} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input value={subName} onChange={(e) => setSubName(e.target.value)} placeholder="Subject name" required className={inputCls} />
            <input value={subCode} onChange={(e) => setSubCode(e.target.value)} placeholder="Code (e.g. CS201)" required className={inputCls} />
            <input value={subCat} onChange={(e) => setSubCat(e.target.value)} placeholder="Category" className={inputCls} />
            <button type="submit" className="h-9 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium">Add Subject</button>
          </form>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
            {subjects.length === 0 ? <p className="p-5 text-sm text-slate-500">No custom subjects created yet.</p> : subjects.map((s) => (
              <div key={s.id} className="px-5 py-3 flex items-center justify-between text-sm">
                <div><span className="font-semibold text-slate-900 dark:text-slate-100">{s.name}</span> <span className="text-xs text-slate-500 font-mono">{s.code} · {s.category}</span></div>
                {isAdmin && <button onClick={async () => { await deleteDoc(doc(db, 'subjects', s.id)); setSubjects((p) => p.filter((x) => x.id !== s.id)); }} className="text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>}
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'courses' && (
        <section className="space-y-4">
          <form onSubmit={addCourse} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input value={cTitle} onChange={(e) => setCTitle(e.target.value)} placeholder="Course title" required className={inputCls} />
            <input value={cSub} onChange={(e) => setCSub(e.target.value)} placeholder="Subject" required className={inputCls} />
            <input value={cInstructor} onChange={(e) => setCInstructor(e.target.value)} placeholder="Instructor / Source" required className={inputCls} />
            <input type="url" value={cVideoUrl} onChange={(e) => setCVideoUrl(e.target.value)} placeholder="Legitimate lecture/archive HTTPS URL" className={inputCls} />
            <textarea value={cDesc} onChange={(e) => setCDesc(e.target.value)} placeholder="Course description" required className="sm:col-span-2 p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100" rows={2} />
            <div className="flex items-center gap-3 sm:col-span-2 justify-between">
              <label className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-2">Lessons: <input type="number" min={1} max={100} value={cLessons} onChange={(e) => setCLessons(Number(e.target.value))} className="w-20 h-8 px-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded" /></label>
              <button type="submit" className="h-9 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium">Publish Course</button>
            </div>
          </form>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
            {courses.length === 0 ? <p className="p-5 text-sm text-slate-500">No custom courses published yet.</p> : courses.map((c) => (
              <div key={c.id} className="px-5 py-3 flex items-center justify-between text-sm">
                <div><p className="font-semibold text-slate-900 dark:text-slate-100">{c.title}</p><p className="text-xs text-slate-500">{c.instructorName} · {c.lessonCount} lessons</p></div>
                {isAdmin && <button onClick={async () => { await deleteDoc(doc(db, 'courses', c.id)); setCourses((p) => p.filter((x) => x.id !== c.id)); }} className="text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>}
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'moderation' && isAdmin && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
          {reports.length === 0 ? <p className="p-5 text-sm text-slate-500">No reported posts in the queue.</p> : reports.map((r) => (
            <div key={r.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{r.postTitle}</p>
                <p className="text-xs text-slate-500 mt-0.5">{r.reason} · Status: {r.status}</p>
              </div>
              {r.status === 'open' && (
                <div className="flex gap-2">
                  <button onClick={() => resolveReport(r, 'restore')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"><Check className="w-3.5 h-3.5" /> Restore</button>
                  <button onClick={() => resolveReport(r, 'remove')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700"><X className="w-3.5 h-3.5" /> Remove</button>
                </div>
              )}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
