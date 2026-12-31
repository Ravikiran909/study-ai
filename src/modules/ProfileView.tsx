import { useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Save } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { DEFAULT_SUBJECTS } from '../lib/catalog';
import type { EducationLevel, UserProfile } from '../lib/types';

export function ProfileView({
  profile,
  onUpdated,
}: {
  profile: UserProfile;
  onUpdated: (next: UserProfile) => void;
}) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [educationLevel, setEducationLevel] = useState<EducationLevel>(profile.educationLevel);
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(profile.dailyGoalMinutes);
  const [subjects, setSubjects] = useState<string[]>(profile.subjects || []);
  const [interestsText, setInterestsText] = useState((profile.interests || []).join(', '));
  const [bio, setBio] = useState(profile.bio || '');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  function toggleSubject(s: string) {
    setSubjects((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s].slice(0, 12)));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSaving(true);
    setNotice('');
    const interests = interestsText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 15);
    const goal = Math.max(10, Math.min(720, Number(dailyGoalMinutes) || 60));
    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        displayName: displayName.trim().slice(0, 100),
        educationLevel,
        dailyGoalMinutes: goal,
        subjects: subjects.slice(0, 20),
        interests,
        bio: bio.trim().slice(0, 500),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'publicProfiles', profile.uid), {
        displayName: displayName.trim().slice(0, 100),
        educationLevel,
        updatedAt: serverTimestamp(),
      });
      onUpdated({
        ...profile,
        displayName: displayName.trim(),
        educationLevel,
        dailyGoalMinutes: goal,
        subjects,
        interests,
        bio: bio.trim(),
      });
      setNotice('Profile saved and applied across all modules.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Profile &amp; Learning Preferences</h1>
        <p className="text-sm text-slate-600">Personalize your education level, daily goal, subjects, and career interests.</p>
      </div>

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block text-xs font-medium text-slate-600 space-y-1">
            <span>Full Name</span>
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm text-slate-900" />
          </label>
          <label className="block text-xs font-medium text-slate-600 space-y-1">
            <span>Account Email</span>
            <input value={profile.email} disabled className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-500" />
          </label>
          <label className="block text-xs font-medium text-slate-600 space-y-1">
            <span>Education Level</span>
            <select value={educationLevel} onChange={(e) => setEducationLevel(e.target.value as EducationLevel)} className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900">
              <option value="school">School Student</option>
              <option value="college">College Student</option>
              <option value="engineering">Engineering Student</option>
              <option value="educator">Teacher / Educator</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-600 space-y-1">
            <span>Daily Study Goal (minutes)</span>
            <input type="number" min={10} max={720} value={dailyGoalMinutes} onChange={(e) => setDailyGoalMinutes(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm text-slate-900 tabular-nums" />
          </label>
        </div>

        <label className="block text-xs font-medium text-slate-600 space-y-1">
          <span>Career &amp; Academic Interests (comma separated)</span>
          <input value={interestsText} onChange={(e) => setInterestsText(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm text-slate-900" />
        </label>

        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-600">Focus Subjects</p>
          <div className="flex flex-wrap gap-2">
            {DEFAULT_SUBJECTS.map((s) => {
              const active = subjects.includes(s);
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => toggleSubject(s)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${active ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300'}`}
                >
                  {s}
                </button>
              );
            })}
          </div>
        </div>

        <label className="block text-xs font-medium text-slate-600 space-y-1">
          <span>Short Bio</span>
          <textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={3} maxLength={500} className="w-full p-3 rounded-lg border border-slate-200 text-sm text-slate-900" />
        </label>

        {notice && <p className="text-xs text-emerald-700 font-medium">{notice}</p>}

        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <span className="text-xs text-slate-500 capitalize">Account role: {profile.role}</span>
          <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium disabled:opacity-60">
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>
    </div>
  );
}
