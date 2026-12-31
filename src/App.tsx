import { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Code2,
  Compass,
  FileText,
  FlaskConical,
  GraduationCap,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Search,
  Settings,
  Shield,
  Sun,
  Trophy,
  Users,
  Video,
  X,
} from 'lucide-react';
import { auth, db } from './lib/firebase';
import { ensureUserProfile } from './lib/activity';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { EducationOnboardingModal } from './components/EducationOnboardingModal';
import { DashboardView } from './modules/DashboardView';
import { TutorView } from './modules/TutorView';
import { SmartNotesView } from './modules/SmartNotesView';
import { ExamsView } from './modules/ExamsView';
import { CodingAcademyView } from './modules/CodingAcademyView';
import { PlannerView } from './modules/PlannerView';
import { CareerView } from './modules/CareerView';
import { CommunityView } from './modules/CommunityView';
import { ClassroomView } from './modules/ClassroomView';
import { VirtualLabsView } from './modules/VirtualLabsView';
import { LanguageView } from './modules/LanguageView';
import { AnalyticsView } from './modules/AnalyticsView';
import { GamificationView } from './modules/GamificationView';
import { ProfileView } from './modules/ProfileView';
import { AdminView } from './modules/AdminView';
import type { ModuleId, UserProfile } from './lib/types';

interface NavItem {
  id: ModuleId;
  label: string;
  icon: typeof LayoutDashboard;
  group: string;
  educatorOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'Workspace' },
  { id: 'tutor', label: 'AI Tutor', icon: MessageSquare, group: 'AI Learning' },
  { id: 'notes', label: 'Smart Notes', icon: FileText, group: 'AI Learning' },
  { id: 'exams', label: 'Exam Preparation', icon: BookOpen, group: 'AI Learning' },
  { id: 'coding', label: 'Coding Academy', icon: Code2, group: 'Practice' },
  { id: 'labs', label: 'Virtual Labs', icon: FlaskConical, group: 'Practice' },
  { id: 'language', label: 'Language Lab', icon: Languages, group: 'Practice' },
  { id: 'classroom', label: 'Virtual Classroom', icon: Video, group: 'Growth' },
  { id: 'planner', label: 'Study Planner', icon: CalendarDays, group: 'Growth' },
  { id: 'career', label: 'Career Guidance', icon: Compass, group: 'Growth' },
  { id: 'community', label: 'Student Community', icon: Users, group: 'Community' },
  { id: 'analytics', label: 'My Progress', icon: BarChart3, group: 'Insights' },
  { id: 'gamification', label: 'Achievements', icon: Trophy, group: 'Insights' },
  { id: 'profile', label: 'Profile', icon: Settings, group: 'Account' },
  { id: 'admin', label: 'Teacher / Admin', icon: Shield, group: 'Account', educatorOnly: true },
];

function EduSmartShell() {
  const [authReady, setAuthReady] = useState(false);
  const [hasAuthUser, setHasAuthUser] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [retryingProfile, setRetryingProfile] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const [forceOnboarding, setForceOnboarding] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('edusmart-theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('edusmart-theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  }, [darkMode]);

  useEffect(() => {
    let profileUnsub: (() => void) | null = null;
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (profileUnsub) {
        profileUnsub();
        profileUnsub = null;
      }
      if (!user) {
        setHasAuthUser(false);
        setProfile(null);
        setProfileError(null);
        setAuthReady(true);
        return;
      }
      setHasAuthUser(true);
      setProfileError(null);
      try {
        const p = await ensureUserProfile(user);
        setProfile(p);
        profileUnsub = onSnapshot(
          doc(db, 'users', user.uid),
          (snap) => {
            if (snap.exists()) {
              setProfile(snap.data() as UserProfile);
            }
          },
          (err) => {
            console.error('Profile sync error:', err);
          }
        );
      } catch (err) {
        console.error('Failed to load profile:', err);
        setProfileError(
          'Could not reach the EduSmart database right now. Your network, firewall, or preview frame may be blocking Firestore.'
        );
      } finally {
        setAuthReady(true);
      }
    });
    return () => {
      unsub();
      if (profileUnsub) profileUnsub();
    };
  }, []);

  async function retryLoadProfile() {
    const user = auth.currentUser;
    if (!user || retryingProfile) return;
    setRetryingProfile(true);
    setProfileError(null);
    try {
      const p = await ensureUserProfile(user);
      setProfile(p);
    } catch (err) {
      console.error('Retry failed:', err);
      setProfileError(
        'Still unable to connect to Firestore. Check your internet connection or open the app in a new browser tab.'
      );
    } finally {
      setRetryingProfile(false);
    }
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500 dark:text-slate-400">Loading EduSmart AI...</div>
      </div>
    );
  }

  if (!profile) {
    if (hasAuthUser && profileError) {
      const appUrl = typeof window !== 'undefined' ? window.location.href : '#';
      return (
        <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="space-y-1">
              <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">Connection interrupted</h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{profileError}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={retryLoadProfile}
                disabled={retryingProfile}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium disabled:opacity-50"
              >
                {retryingProfile ? 'Retrying...' : 'Retry connection'}
              </button>
              <a
                href={appUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium"
              >
                Open in new tab
              </a>
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="px-3 py-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 text-sm font-medium"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      );
    }
    return <AuthGate />;
  }

  const isEducator = profile.role === 'admin' || profile.role === 'teacher';
  const allowedNav = NAV_ITEMS.filter((item) => !item.educatorOnly || isEducator).map((item) =>
    item.id === 'admin' ? { ...item, label: profile.role === 'admin' ? 'Admin Console' : 'Teacher Console' } : item
  );
  const filteredNav = searchTerm.trim()
    ? allowedNav.filter((item) => item.label.toLowerCase().includes(searchTerm.trim().toLowerCase()))
    : allowedNav;

  function navigate(id: ModuleId) {
    setActiveModule(id);
    setMobileOpen(false);
  }

  const showOnboarding =
    forceOnboarding ||
    (profile.role === 'student' && !profile.onboardingComplete && !onboardingDismissed);

  async function handleSignOut() {
    await signOut(auth);
  }

  const currentLabel = allowedNav.find((n) => n.id === activeModule)?.label || 'Dashboard';

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex transition-colors duration-200">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-all duration-200 shrink-0 sticky top-0 h-screen ${
          collapsed ? 'w-[72px]' : 'w-60'
        }`}
      >
        <div className="h-16 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <button onClick={() => navigate('dashboard')} className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-violet-600 flex items-center justify-center text-white shrink-0">
              <GraduationCap className="w-4 h-4" />
            </div>
            {!collapsed && (
              <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate">
                EduSmart AI
              </span>
            )}
          </button>
          <button
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-0.5">
          {filteredNav.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.id;
            return (
              <button
                key={item.id}
                onClick={() => navigate(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800">
          <button
            onClick={handleSignOut}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100"
          >
            <LogOut className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-500" />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] bg-white dark:bg-slate-900 h-full flex flex-col border-r border-slate-200 dark:border-slate-800">
            <div className="h-16 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-violet-600 flex items-center justify-center text-white">
                  <GraduationCap className="w-4 h-4" />
                </div>
                <span className="text-base font-bold text-slate-900 dark:text-slate-100">EduSmart AI</span>
              </div>
              <button
                aria-label="Close navigation"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 text-slate-500 dark:text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-0.5">
              {allowedNav.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={handleSignOut}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <LogOut className="w-4 h-4" /> Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              aria-label="Open menu"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">
              EduSmart AI <span className="mx-1.5 text-slate-300 dark:text-slate-600">/</span>{' '}
              <span className="font-semibold text-slate-900 dark:text-slate-100">{currentLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="relative hidden sm:block">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter modules..."
                className="h-9 w-48 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-blue-500"
              />
            </div>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              title={darkMode ? 'Light mode' : 'Dark mode'}
              className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors shrink-0"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              onClick={() => navigate('profile')}
              className="flex items-center gap-2 pl-2 pr-3 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-600 to-violet-600 text-white text-xs font-semibold flex items-center justify-center">
                {profile.displayName.charAt(0).toUpperCase()}
              </div>
              <span className="hidden md:inline text-xs font-medium text-slate-800 dark:text-slate-200 max-w-[120px] truncate">
                {profile.displayName}
              </span>
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {activeModule === 'dashboard' && (
            <DashboardView
              profile={profile}
              onNavigate={navigate}
              onOpenOnboarding={() => setForceOnboarding(true)}
            />
          )}
          {activeModule === 'tutor' && <TutorView profile={profile} />}
          {activeModule === 'notes' && <SmartNotesView profile={profile} />}
          {activeModule === 'exams' && <ExamsView profile={profile} />}
          {activeModule === 'coding' && <CodingAcademyView profile={profile} />}
          {activeModule === 'planner' && <PlannerView profile={profile} />}
          {activeModule === 'career' && <CareerView profile={profile} />}
          {activeModule === 'community' && <CommunityView profile={profile} />}
          {activeModule === 'classroom' && <ClassroomView profile={profile} />}
          {activeModule === 'labs' && <VirtualLabsView profile={profile} />}
          {activeModule === 'language' && <LanguageView profile={profile} />}
          {activeModule === 'analytics' && <AnalyticsView profile={profile} />}
          {activeModule === 'gamification' && <GamificationView profile={profile} />}
          {activeModule === 'profile' && <ProfileView profile={profile} onUpdated={setProfile} />}
          {activeModule === 'admin' && <AdminView profile={profile} />}
        </main>
      </div>

      {showOnboarding && (
        <EducationOnboardingModal
          profile={profile}
          onCompleted={(next) => {
            setProfile(next);
            setForceOnboarding(false);
            setOnboardingDismissed(true);
          }}
          onDismiss={() => {
            setForceOnboarding(false);
            setOnboardingDismissed(true);
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <EduSmartShell />
    </ErrorBoundary>
  );
}
