import { useEffect, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, getDocs, limit, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { Bell, CheckCircle2, Circle, Plus, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { DEFAULT_SUBJECTS } from '../lib/catalog';
import { recordLearningActivity } from '../lib/activity';
import type { StudyTask, UserProfile } from '../lib/types';

export function PlannerView({ profile }: { profile: UserProfile }) {
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState(DEFAULT_SUBJECTS[0]);
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('16:00');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [priority, setPriority] = useState<StudyTask['priority']>('medium');
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed'>('all');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const snap = await getDocs(query(collection(db, 'studyTasks'), where('userId', '==', profile.uid), limit(50)));
        if (active) {
          setTasks(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudyTask, 'id'>) })));
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'studyTasks');
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [profile.uid]);

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      const ref = await addDoc(collection(db, 'studyTasks'), {
        userId: profile.uid,
        title: title.trim().slice(0, 160),
        subject,
        dueDate,
        startTime,
        durationMinutes: Math.max(5, Math.min(600, durationMinutes)),
        priority,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTasks((prev) => [
        { id: ref.id, userId: profile.uid, title: title.trim(), subject, dueDate, startTime, durationMinutes, priority, status: 'pending' },
        ...prev,
      ]);
      setTitle('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'studyTasks');
    }
  }

  async function toggleStatus(task: StudyTask) {
    const nextStatus: StudyTask['status'] = task.status === 'completed' ? 'pending' : 'completed';
    try {
      await updateDoc(doc(db, 'studyTasks', task.id), { status: nextStatus, updatedAt: serverTimestamp() });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t)));
      if (nextStatus === 'completed') {
        await recordLearningActivity({
          uid: profile.uid,
          module: 'Study Planner',
          action: `Completed task: ${task.title.slice(0, 60)}`,
          subject: task.subject,
          durationMinutes: task.durationMinutes,
          pointsEarned: 10,
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `studyTasks/${task.id}`);
    }
  }

  async function removeTask(id: string) {
    try {
      await deleteDoc(doc(db, 'studyTasks', id));
      setTasks((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `studyTasks/${id}`);
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const dueTodayCount = tasks.filter((t) => t.dueDate === today && t.status !== 'completed').length;
  const doneCount = tasks.filter((t) => t.status === 'completed').length;
  const totalMinutesDone = tasks.filter((t) => t.status === 'completed').reduce((s, t) => s + t.durationMinutes, 0);

  // Build 7-day weekly strip
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const iso = d.toISOString().slice(0, 10);
    return {
      iso,
      label: d.toLocaleDateString('en-US', { weekday: 'short' }),
      day: d.getDate(),
      count: tasks.filter((t) => t.dueDate === iso && t.status !== 'completed').length,
    };
  });

  const filtered = tasks.filter((t) =>
    filter === 'all' ? true : filter === 'completed' ? t.status === 'completed' : t.status !== 'completed'
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Study Planner</h1>
          <p className="text-sm text-slate-600">Schedule daily study blocks, manage deadlines, and track completion.</p>
        </div>
        <div className="text-xs text-slate-600 tabular-nums">
          {doneCount}/{tasks.length} tasks completed · {totalMinutesDone} min planned time finished
        </div>
      </div>

      {dueTodayCount > 0 && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2.5 text-sm text-amber-900">
          <Bell className="w-4 h-4 text-amber-600 shrink-0" />
          <span>Reminder: You have <strong className="tabular-nums">{dueTodayCount}</strong> task{dueTodayCount > 1 ? 's' : ''} scheduled for today.</span>
        </div>
      )}

      {/* Weekly Calendar Strip */}
      <div className="grid grid-cols-7 gap-2">
        {weekDays.map((day) => (
          <div
            key={day.iso}
            className={`rounded-xl border p-3 text-center ${day.iso === today ? 'bg-blue-50 border-blue-300' : 'bg-white border-slate-200'}`}
          >
            <p className="text-[11px] font-medium text-slate-500">{day.label}</p>
            <p className={`text-base font-bold tabular-nums mt-0.5 ${day.iso === today ? 'text-blue-700' : 'text-slate-900'}`}>{day.day}</p>
            <p className="text-[11px] text-slate-500 tabular-nums mt-1">{day.count > 0 ? `${day.count} due` : 'Clear'}</p>
          </div>
        ))}
      </div>

      {/* Add Task */}
      <form onSubmit={addTask} className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
        <label className="text-xs font-medium text-slate-600 space-y-1 lg:col-span-2">
          <span>Task Title</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="e.g., Practice Graph BFS problems" className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm text-slate-900" />
        </label>
        <label className="text-xs font-medium text-slate-600 space-y-1">
          <span>Subject</span>
          <select value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900">
            {DEFAULT_SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600 space-y-1">
          <span>Date &amp; Time</span>
          <div className="flex gap-1.5">
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="flex-1 h-9 px-2 rounded-lg border border-slate-200 text-xs" />
            <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-20 h-9 px-1.5 rounded-lg border border-slate-200 text-xs" />
          </div>
        </label>
        <label className="text-xs font-medium text-slate-600 space-y-1">
          <span>Minutes / Priority</span>
          <div className="flex gap-1.5">
            <input type="number" min={5} max={480} value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))} className="w-16 h-9 px-2 rounded-lg border border-slate-200 text-xs" />
            <select value={priority} onChange={(e) => setPriority(e.target.value as StudyTask['priority'])} className="flex-1 h-9 px-2 rounded-lg border border-slate-200 bg-white text-xs">
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
        </label>
        <button type="submit" className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap">
          <Plus className="w-4 h-4" /> Add Task
        </button>
      </form>

      {/* Task List */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Schedule</h2>
          <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'pending', 'completed'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize ${filter === f ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">No tasks match this filter yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {filtered.map((task) => {
              const done = task.status === 'completed';
              return (
                <li key={task.id} className="py-3 flex items-center justify-between gap-4">
                  <button onClick={() => toggleStatus(task)} className="flex items-start gap-3 text-left min-w-0 flex-1">
                    {done ? <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" /> : <Circle className="w-5 h-5 text-slate-300 shrink-0 mt-0.5" />}
                    <div className="min-w-0">
                      <p className={`text-sm font-medium truncate ${done ? 'line-through text-slate-400' : 'text-slate-900'}`}>{task.title}</p>
                      <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                        {task.subject} · {task.dueDate} {task.startTime ? `at ${task.startTime}` : ''} · {task.durationMinutes} min · {task.priority} priority
                      </p>
                    </div>
                  </button>
                  <button aria-label="Delete task" onClick={() => removeTask(task.id)} className="p-1.5 text-slate-400 hover:text-red-600">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
