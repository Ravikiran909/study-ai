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
import { ShieldAlert, Trash2, Check, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { ContentReport, CourseItem, SubjectItem, UserProfile, UserRole } from '../lib/types';

export function AdminView({ profile }: { profile: UserProfile }) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [reports, setReports] = useState<ContentReport[]>([]);
  const [tab, setTab] = useState<'users' | 'subjects' | 'courses' | 'moderation'>('users');

  // Subject form
  const [subName, setSubName] = useState('');
  const [subCode, setSubCode] = useState('');
  const [subCat, setSubCat] = useState('Engineering');

  // Course form
  const [cTitle, setCTitle] = useState('');
  const [cSub, setCSub] = useState('Computer Science');
  const [cInstructor, setCInstructor] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cVideoUrl, setCVideoUrl] = useState('');
  const [cLessons, setCLessons] = useState(8);

  useEffect(() => {
    if (profile.role !== 'admin') return;
    let active = true;
    async function load() {
      try {
        const [uSnap, sSnap, cSnap, rSnap] = await Promise.all([
          getDocs(query(collection(db, 'users'), limit(50))),
          getDocs(query(collection(db, 'subjects'), limit(50))),
          getDocs(query(collection(db, 'courses'), limit(50))),
          getDocs(query(collection(db, 'contentReports'), limit(50))),
        ]);
        if (!active) return;
        setUsers(uSnap.docs.map((d) => d.data() as UserProfile));
        setSubjects(sSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubjectItem, 'id'>) })));
        setCourses(cSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CourseItem, 'id'>) })));
        setReports(rSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ContentReport, 'id'>) })));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'admin');
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [profile.role]);

  if (profile.role !== 'admin') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-md mx-auto space-y-2">
        <ShieldAlert className="w-7 h-7 text-amber-600 mx-auto" />
        <h2 className="text-lg font-semibold text-slate-900">Administrator access required</h2>
        <p className="text-sm text-slate-600">This panel is restricted to verified platform administrators.</p>
      </div>
    );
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
      setSubjects((prev) => [
        { id: ref.id, name: subName.trim(), code: subCode.trim().toUpperCase(), category: subCat, level: 'all', description: '', isActive: true, createdBy: profile.uid },
        ...prev,
      ]);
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
      setCourses((prev) => [
        { id: ref.id, title: cTitle.trim(), subjectName: cSub, category: 'Custom', level: 'college', instructorName: cInstructor.trim(), description: cDesc.trim(), videoUrl: cVideoUrl.trim(), imageKey: 'cs', lessonCount: cLessons, durationMinutes: cLessons * 30, isPublished: true, createdBy: profile.uid },
        ...prev,
      ]);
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Admin Console</h1>
        <p className="text-sm text-slate-600">Manage users, roles, subjects, classroom courses, and reported content.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5"><p className="text-xs text-slate-500">Registered Users</p><p className="text-2xl font-bold tabular-nums mt-1">{users.length}</p></div>
        <div className="bg-white border border-slate-200 rounded-xl p-5"><p className="text-xs text-slate-500">Subjects</p><p className="text-2xl font-bold tabular-nums mt-1">{subjects.length}</p></div>
        <div className="bg-white border border-slate-200 rounded-xl p-5"><p className="text-xs text-slate-500">Custom Courses</p><p className="text-2xl font-bold tabular-nums mt-1">{courses.length}</p></div>
        <div className="bg-white border border-slate-200 rounded-xl p-5"><p className="text-xs text-slate-500">Open Reports</p><p className="text-2xl font-bold tabular-nums mt-1">{reports.filter((r) => r.status === 'open').length}</p></div>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto w-fit">
        {([
          { id: 'users', label: 'Users & Roles' },
          { id: 'subjects', label: 'Subjects' },
          { id: 'courses', label: 'Courses' },
          { id: 'moderation', label: 'Moderation' },
        ] as const).map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`px-3.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'users' && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 text-left">
                <th className="py-2 pr-3 font-medium">Name</th>
                <th className="py-2 pr-3 font-medium">Email</th>
                <th className="py-2 pr-3 font-medium">Points</th>
                <th className="py-2 font-medium">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.uid}>
                  <td className="py-2.5 pr-3 font-medium text-slate-900">{u.displayName}</td>
                  <td className="py-2.5 pr-3 text-slate-600">{u.email}</td>
                  <td className="py-2.5 pr-3 tabular-nums text-slate-700">{u.points}</td>
                  <td className="py-2.5">
                    <select value={u.role} onChange={(e) => updateRole(u.uid, e.target.value as UserRole)} className="h-8 px-2 rounded-md border border-slate-200 bg-white text-xs">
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

      {tab === 'subjects' && (
        <section className="space-y-4">
          <form onSubmit={addSubject} className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input value={subName} onChange={(e) => setSubName(e.target.value)} placeholder="Subject name" required className="h-9 px-3 rounded-lg border border-slate-200 text-sm" />
            <input value={subCode} onChange={(e) => setSubCode(e.target.value)} placeholder="Code (e.g. CS201)" required className="h-9 px-3 rounded-lg border border-slate-200 text-sm" />
            <input value={subCat} onChange={(e) => setSubCat(e.target.value)} placeholder="Category" className="h-9 px-3 rounded-lg border border-slate-200 text-sm" />
            <button type="submit" className="h-9 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium">Add Subject</button>
          </form>
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {subjects.length === 0 ? <p className="p-5 text-sm text-slate-500">No custom subjects created yet.</p> : subjects.map((s) => (
              <div key={s.id} className="px-5 py-3 flex items-center justify-between text-sm">
                <div><span className="font-semibold text-slate-900">{s.name}</span> <span className="text-xs text-slate-500 font-mono">{s.code} · {s.category}</span></div>
                <button onClick={async () => { await deleteDoc(doc(db, 'subjects', s.id)); setSubjects((p) => p.filter((x) => x.id !== s.id)); }} className="text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'courses' && (
        <section className="space-y-4">
          <form onSubmit={addCourse} className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input value={cTitle} onChange={(e) => setCTitle(e.target.value)} placeholder="Course title" required className="h-9 px-3 rounded-lg border border-slate-200 text-sm" />
            <input value={cSub} onChange={(e) => setCSub(e.target.value)} placeholder="Subject" required className="h-9 px-3 rounded-lg border border-slate-200 text-sm" />
            <input value={cInstructor} onChange={(e) => setCInstructor(e.target.value)} placeholder="Instructor / Source" required className="h-9 px-3 rounded-lg border border-slate-200 text-sm" />
            <input type="url" value={cVideoUrl} onChange={(e) => setCVideoUrl(e.target.value)} placeholder="Legitimate lecture/archive HTTPS URL" className="h-9 px-3 rounded-lg border border-slate-200 text-sm" />
            <textarea value={cDesc} onChange={(e) => setCDesc(e.target.value)} placeholder="Course description" required className="sm:col-span-2 p-3 rounded-lg border border-slate-200 text-sm" rows={2} />
            <div className="flex items-center gap-3 sm:col-span-2 justify-between">
              <label className="text-xs text-slate-600 flex items-center gap-2">Lessons: <input type="number" min={1} max={100} value={cLessons} onChange={(e) => setCLessons(Number(e.target.value))} className="w-20 h-8 px-2 border border-slate-200 rounded" /></label>
              <button type="submit" className="h-9 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium">Publish Course</button>
            </div>
          </form>
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {courses.length === 0 ? <p className="p-5 text-sm text-slate-500">No custom courses published yet.</p> : courses.map((c) => (
              <div key={c.id} className="px-5 py-3 flex items-center justify-between text-sm">
                <div><p className="font-semibold text-slate-900">{c.title}</p><p className="text-xs text-slate-500">{c.instructorName} · {c.lessonCount} lessons</p></div>
                <button onClick={async () => { await deleteDoc(doc(db, 'courses', c.id)); setCourses((p) => p.filter((x) => x.id !== c.id)); }} className="text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'moderation' && (
        <section className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {reports.length === 0 ? <p className="p-5 text-sm text-slate-500">No reported posts in the queue.</p> : reports.map((r) => (
            <div key={r.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">{r.postTitle}</p>
                <p className="text-xs text-slate-500 mt-0.5">{r.reason} · Status: {r.status}</p>
              </div>
              {r.status === 'open' && (
                <div className="flex gap-2">
                  <button onClick={() => resolveReport(r, 'restore')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"><Check className="w-3.5 h-3.5" /> Restore</button>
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
