import { useEffect, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, getDocs, limit, query, serverTimestamp, where } from 'firebase/firestore';
import { Loader2, Save, Trash2 } from 'lucide-react';
import { apiFetch, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { recordLearningActivity } from '../lib/activity';
import { MarkdownView } from '../components/MarkdownView';
import type { CareerAssessment, UserProfile } from '../lib/types';

export function CareerView({ profile }: { profile: UserProfile }) {
  const [targetRole, setTargetRole] = useState('Full-Stack Software Engineer');
  const [interestsText, setInterestsText] = useState((profile.interests || ['AI & Data Science', 'Web Engineering']).join(', '));
  const [skillsText, setSkillsText] = useState('HTML, CSS, Python basics');
  const [goalType, setGoalType] = useState<'roadmap' | 'skill_gap' | 'resume' | 'interview'>('roadmap');
  const [guidance, setGuidance] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saved, setSaved] = useState<CareerAssessment[]>([]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const snap = await getDocs(query(collection(db, 'careerAssessments'), where('userId', '==', profile.uid), limit(20)));
        if (active) setSaved(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CareerAssessment, 'id'>) })));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'careerAssessments');
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [profile.uid]);

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    const interests = interestsText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 15);
    const currentSkills = skillsText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 20);
    if (!targetRole.trim() || interests.length === 0) {
      setError('Please enter a target career path and at least one interest.');
      return;
    }
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const res = await apiFetch<{ guidance: string }>('/api/ai/career', {
        method: 'POST',
        body: JSON.stringify({
          educationLevel: profile.educationLevel,
          targetRole: targetRole.trim(),
          interests,
          currentSkills,
          goalType,
        }),
      });
      setGuidance(res.guidance);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Career guidance request failed.');
    } finally {
      setLoading(false);
    }
  }

  async function saveRoadmap() {
    if (!guidance.trim() || saving) return;
    setSaving(true);
    const interests = interestsText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 15);
    const currentSkills = skillsText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 20);
    try {
      const ref = await addDoc(collection(db, 'careerAssessments'), {
        userId: profile.uid,
        targetRole: targetRole.trim().slice(0, 140),
        educationLevel: profile.educationLevel,
        interests,
        currentSkills,
        roadmapMarkdown: guidance.slice(0, 16000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSaved((prev) => [{ id: ref.id, userId: profile.uid, targetRole: targetRole.trim(), educationLevel: profile.educationLevel, interests, currentSkills, roadmapMarkdown: guidance }, ...prev]);
      await recordLearningActivity({
        uid: profile.uid,
        module: 'Career Guidance',
        action: `Saved ${goalType} plan for ${targetRole.trim()}`,
        subject: 'Career Prep',
        durationMinutes: 10,
        pointsEarned: 15,
      });
      setNotice('Career roadmap saved (+15 pts).');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'careerAssessments');
    } finally {
      setSaving(false);
    }
  }

  async function deleteSaved(id: string) {
    try {
      await deleteDoc(doc(db, 'careerAssessments', id));
      setSaved((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `careerAssessments/${id}`);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Career Guidance AI</h1>
        <p className="text-sm text-slate-600">
          Explore learning roadmaps, analyze skill gaps, sharpen your resume, and practice interviews. Suggestions are educational and do not guarantee employment.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-5">
          <form onSubmit={generate} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <label className="block text-xs font-medium text-slate-600 space-y-1">
              <span>Target Role / Career Path</span>
              <input value={targetRole} onChange={(e) => setTargetRole(e.target.value)} required className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm text-slate-900" />
            </label>
            <label className="block text-xs font-medium text-slate-600 space-y-1">
              <span>Interests (comma separated)</span>
              <input value={interestsText} onChange={(e) => setInterestsText(e.target.value)} required className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm text-slate-900" />
            </label>
            <label className="block text-xs font-medium text-slate-600 space-y-1">
              <span>Current Skills (comma separated)</span>
              <textarea value={skillsText} onChange={(e) => setSkillsText(e.target.value)} rows={2} className="w-full p-2.5 rounded-lg border border-slate-200 text-sm text-slate-900" />
            </label>
            <label className="block text-xs font-medium text-slate-600 space-y-1">
              <span>Focus Area</span>
              <select value={goalType} onChange={(e) => setGoalType(e.target.value as typeof goalType)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900">
                <option value="roadmap">6-Month Learning Roadmap</option>
                <option value="skill_gap">Skill Gap Analysis</option>
                <option value="resume">Resume-Building Guide</option>
                <option value="interview">Interview Preparation</option>
              </select>
            </label>
            {error && <p className="text-xs text-red-600">{error}</p>}
            {notice && <p className="text-xs text-emerald-700">{notice}</p>}
            <button type="submit" disabled={loading} className="w-full h-10 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-60">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {loading ? 'Generating Guidance...' : 'Generate Plan'}
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Saved Roadmaps ({saved.length})</h2>
            {saved.length === 0 ? (
              <p className="text-xs text-slate-500">Save your assessments to revisit milestones later.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {saved.map((item) => (
                  <li key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                    <button onClick={() => { setTargetRole(item.targetRole); setGuidance(item.roadmapMarkdown); }} className="text-left min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 truncate hover:text-blue-600">{item.targetRole}</p>
                      <p className="text-xs text-slate-500 truncate">{item.interests.join(', ')}</p>
                    </button>
                    <button aria-label="Delete roadmap" onClick={() => deleteSaved(item.id)} className="p-1 text-slate-400 hover:text-red-600">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 min-h-[420px] flex flex-col">
          {!guidance ? (
            <div className="flex-1 flex items-center justify-center text-center text-sm text-slate-500 max-w-md mx-auto">
              Fill out your target role, interests, and current skills to build an educational roadmap, resume checklist, or interview guide.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h2 className="text-lg font-bold text-slate-900">{targetRole}</h2>
                <button onClick={saveRoadmap} disabled={saving} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium">
                  <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Plan'}
                </button>
              </div>
              <MarkdownView content={guidance} />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
