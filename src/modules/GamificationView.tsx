import { useEffect, useState } from 'react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { Award, Flame, Trophy } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { BADGE_DEFINITIONS } from '../lib/catalog';
import type { PublicProfile, UserProfile } from '../lib/types';

export function GamificationView({ profile }: { profile: UserProfile }) {
  const [leaderboard, setLeaderboard] = useState<PublicProfile[]>([]);
  const [counts, setCounts] = useState({ notes: 0, quizzes: 0, tasksDone: 0, posts: 0, coursesDone: 0 });

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const uid = profile.uid;
        const [lbSnap, nSnap, qSnap, tSnap, pSnap, eSnap] = await Promise.all([
          getDocs(query(collection(db, 'publicProfiles'), where('isPublic', '==', true), orderBy('points', 'desc'), limit(20))).catch(() =>
            getDocs(query(collection(db, 'publicProfiles'), where('isPublic', '==', true), limit(20)))
          ),
          getDocs(query(collection(db, 'studyNotes'), where('userId', '==', uid), limit(30))),
          getDocs(query(collection(db, 'quizAttempts'), where('userId', '==', uid), limit(30))),
          getDocs(query(collection(db, 'studyTasks'), where('userId', '==', uid), where('status', '==', 'completed'), limit(30))),
          getDocs(query(collection(db, 'communityPosts'), where('authorId', '==', uid), limit(20))),
          getDocs(query(collection(db, 'enrollments'), where('userId', '==', uid), where('status', '==', 'completed'), limit(20))),
        ]);
        if (!active) return;
        const rows = lbSnap.docs.map((d) => d.data() as PublicProfile).sort((a, b) => b.points - a.points);
        setLeaderboard(rows);
        setCounts({
          notes: nSnap.size,
          quizzes: qSnap.size,
          tasksDone: tSnap.size,
          posts: pSnap.size,
          coursesDone: eSnap.size,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'gamification');
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [profile.uid]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Achievements &amp; Leaderboard</h1>
        <p className="text-sm text-slate-600">Every badge, streak, and leaderboard rank reflects verified activity in your account.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center"><Trophy className="w-5 h-5" /></div>
          <div>
            <p className="text-xs text-slate-500">Total Points</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">{profile.points}</p>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center"><Flame className="w-5 h-5" /></div>
          <div>
            <p className="text-xs text-slate-500">Daily Streak</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">{profile.streak} days</p>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center"><Award className="w-5 h-5" /></div>
          <div>
            <p className="text-xs text-slate-500">Badges Earned</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">
              {BADGE_DEFINITIONS.filter((b) => b.check(profile, counts)).length}/{BADGE_DEFINITIONS.length}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Achievement Badges</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {BADGE_DEFINITIONS.map((badge) => {
              const earned = badge.check(profile, counts);
              return (
                <div
                  key={badge.id}
                  className={`rounded-lg border p-4 space-y-1 ${earned ? 'bg-violet-50 border-violet-200' : 'bg-slate-50 border-slate-200 opacity-75'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">{badge.title}</span>
                    <span className={`text-[11px] font-semibold ${earned ? 'text-violet-700' : 'text-slate-500'}`}>
                      {earned ? 'Earned' : 'Locked'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{badge.description}</p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Community Leaderboard</h2>
          {leaderboard.length === 0 ? (
            <p className="text-sm text-slate-500">No public learner profiles ranked yet.</p>
          ) : (
            <ol className="divide-y divide-slate-100">
              {leaderboard.map((row, idx) => (
                <li key={row.uid} className={`py-2.5 flex items-center justify-between gap-3 ${row.uid === profile.uid ? 'font-semibold text-blue-700' : 'text-slate-800'}`}>
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 text-xs font-mono text-slate-400 tabular-nums">#{idx + 1}</span>
                    <div className="min-w-0">
                      <p className="text-sm truncate">{row.displayName}{row.uid === profile.uid ? ' (You)' : ''}</p>
                      <p className="text-[11px] font-normal text-slate-500 capitalize">{row.educationLevel} · {row.streak}d streak</p>
                    </div>
                  </div>
                  <span className="text-sm font-mono tabular-nums">{row.points} pts</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
