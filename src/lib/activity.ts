import {
  addDoc,
  collection,
  doc,
  getDoc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, BOOTSTRAPPED_ADMIN_EMAIL } from './firebase';
import type { User } from 'firebase/auth';
import type { UserProfile } from './types';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function yesterdayIso(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const userRef = doc(db, 'users', user.uid);
  const publicRef = doc(db, 'publicProfiles', user.uid);
  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
    const isTransient = msg.includes('offline') || msg.includes('unavailable') || msg.includes('timeout');
    if (!isTransient) {
      handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 900));
    try {
      snap = await getDoc(userRef);
    } catch (retryErr) {
      handleFirestoreError(retryErr, OperationType.GET, `users/${user.uid}`);
    }
  }

  const isBootAdmin =
    Boolean(user.emailVerified) && user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  if (!snap.exists()) {
    const newProfile: UserProfile = {
      uid: user.uid,
      email: (user.email || '').slice(0, 200),
      displayName: (user.displayName || user.email?.split('@')[0] || 'Student').slice(0, 100),
      photoUrl: (user.photoURL || '').slice(0, 500),
      role: isBootAdmin ? 'admin' : 'student',
      educationLevel: isBootAdmin ? 'educator' : 'college',
      dailyGoalMinutes: 60,
      subjects: ['Mathematics', 'Computer Science'],
      interests: ['AI & Data Science', 'Software Engineering'],
      bio: '',
      points: 0,
      streak: 1,
      lastActiveDate: todayIso(),
      completedLessons: 0,
      badges: [],
    };
    try {
      await setDoc(userRef, {
        ...newProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(publicRef, {
        uid: newProfile.uid,
        displayName: newProfile.displayName,
        educationLevel: newProfile.educationLevel,
        role: newProfile.role,
        points: 0,
        streak: 1,
        completedLessons: 0,
        badgeCount: 0,
        isPublic: true,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    }
    return newProfile;
  }

  const data = snap.data() as UserProfile;
  // Sync streak on new day
  const today = todayIso();
  if (data.lastActiveDate !== today) {
    const nextStreak = data.lastActiveDate === yesterdayIso() ? (data.streak || 0) + 1 : Math.max(1, data.streak || 1);
    try {
      await updateDoc(userRef, {
        lastActiveDate: today,
        streak: nextStreak,
        updatedAt: serverTimestamp(),
      });
      await setDoc(
        publicRef,
        {
          uid: data.uid,
          displayName: data.displayName,
          educationLevel: data.educationLevel,
          role: data.role,
          points: data.points || 0,
          streak: nextStreak,
          completedLessons: data.completedLessons || 0,
          badgeCount: (data.badges || []).length,
          isPublic: true,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      data.lastActiveDate = today;
      data.streak = nextStreak;
    } catch (err) {
      console.error('Streak sync skipped:', err);
    }
  }
  return data;
}

export async function recordLearningActivity(params: {
  uid: string;
  module: string;
  action: string;
  subject: string;
  durationMinutes: number;
  pointsEarned: number;
  scorePercent?: number;
  incrementLessons?: number;
}): Promise<void> {
  const { uid, module, action, subject, durationMinutes, pointsEarned, scorePercent, incrementLessons } = params;
  const payload: Record<string, unknown> = {
    userId: uid,
    module: module.slice(0, 60),
    action: action.slice(0, 160),
    subject: subject.slice(0, 80),
    durationMinutes: Math.max(0, Math.min(600, Math.round(durationMinutes))),
    pointsEarned: Math.max(0, Math.min(500, Math.round(pointsEarned))),
    createdAt: serverTimestamp(),
  };
  if (typeof scorePercent === 'number' && !Number.isNaN(scorePercent)) {
    payload.scorePercent = Math.max(0, Math.min(100, Math.round(scorePercent)));
  }
  try {
    await addDoc(collection(db, 'learningActivity'), payload);
    const userUpdates: Record<string, unknown> = {
      points: increment(Math.max(0, Math.round(pointsEarned))),
      lastActiveDate: todayIso(),
      updatedAt: serverTimestamp(),
    };
    const publicUpdates: Record<string, unknown> = {
      points: increment(Math.max(0, Math.round(pointsEarned))),
      updatedAt: serverTimestamp(),
    };
    if (incrementLessons && incrementLessons > 0) {
      userUpdates.completedLessons = increment(incrementLessons);
      publicUpdates.completedLessons = increment(incrementLessons);
    }
    await updateDoc(doc(db, 'users', uid), userUpdates);
    await updateDoc(doc(db, 'publicProfiles', uid), publicUpdates);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'learningActivity');
  }
}
