import { useState } from 'react';
import { GraduationCap, BookOpen, Code2, FlaskConical, Compass, ArrowRight, ShieldCheck, ExternalLink } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';
import { HERO_IMAGE } from '../lib/catalog';

export function AuthGate({ onSuccess }: { onSuccess?: () => void }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showNewTabHint, setShowNewTabHint] = useState(false);

  async function handleGoogleSignIn() {
    setLoading(true);
    setError('');
    setShowNewTabHint(false);
    try {
      await signInWithGoogle();
      onSuccess?.();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : '';
      if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
        setError('Sign-in window was closed before completing.');
      } else if (code === 'auth/cancelled-popup-request') {
        setError('Another sign-in window is already open. Please complete it or try again.');
      } else if (code === 'auth/popup-blocked') {
        setError('Popup was blocked by your browser. Please allow popups for this site and try again.');
        setShowNewTabHint(true);
      } else if (code === 'auth/network-request-failed' || msg.includes('network-request-failed')) {
        setError('Network connection to the sign-in service was blocked or timed out. Check ad/tracker blockers or open the app in a new tab to sign in.');
        setShowNewTabHint(true);
      } else if (code === 'auth/unauthorized-domain') {
        setError('This preview domain is not yet authorized for sign-in in Firebase Authentication settings.');
      } else {
        setError('Unable to sign in right now. Please allow popups and try again.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* Top Bar Contract: 3 zones */}
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-violet-600 flex items-center justify-center text-white">
              <GraduationCap className="w-4 h-4" />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900">EduSmart AI</span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#modules" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Modules</a>
            <a href="#labs" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Virtual Labs</a>
            <a href="#analytics" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Analytics</a>
            <a href="#security" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Privacy</a>
          </nav>

          <button
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </div>
      </header>

      {/* Main Split Hero */}
      <main className="flex-1">
        <section className="max-w-7xl mx-auto px-6 py-12 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <p className="text-xs font-semibold text-violet-700 tracking-wide">
                Unified learning platform for students &amp; educators
              </p>
              <h1 className="text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-[1.1]">
                One intelligent workspace for every stage of learning.
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                Combine step-by-step AI tutoring, real PDF study notes, timed exam preparation, multi-language coding practice, interactive STEM labs, study planning, and collaborative groups in a single connected account.
              </p>

              <div className="space-y-3 pt-2">
                <button
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  <span>{loading ? 'Connecting account...' : 'Continue with Google'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                {error && (
                  <div className="space-y-2" role="alert">
                    <p className="text-sm text-red-600 font-medium">{error}</p>
                    {showNewTabHint && (
                      <a
                        href={typeof window !== 'undefined' ? window.location.href : '/'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline"
                      >
                        Open EduSmart AI in a new tab
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                )}
                <p className="text-xs text-slate-500">
                  Protected by Firebase Authentication. Personal notes, scores, and tasks stay tied to your account.
                </p>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-72 lg:h-full min-h-[340px] rounded-xl overflow-hidden border border-slate-200 bg-gradient-to-br from-blue-50 to-violet-50">
                <img
                  src={HERO_IMAGE}
                  alt="Modern university library and collaborative innovation commons"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent" />
                <div className="absolute bottom-0 inset-x-0 p-6 text-white">
                  <p className="text-xs font-medium text-blue-200">School · College · Engineering · Educators</p>
                  <p className="text-lg font-semibold mt-1">Adaptive tools built around your actual progress</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Core Modules Row */}
        <section id="modules" className="border-t border-slate-200 bg-white">
          <div className="max-w-7xl mx-auto px-6 py-14">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
              <div className="space-y-2.5">
                <BookOpen className="w-5 h-5 text-blue-600" />
                <h2 className="text-base font-semibold text-slate-900">AI Tutor &amp; Smart Notes</h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Multilingual explanations, step-by-step reasoning, and grounded study guides extracted from your real PDF documents.
                </p>
              </div>
              <div id="labs" className="space-y-2.5">
                <FlaskConical className="w-5 h-5 text-violet-600" />
                <h2 className="text-base font-semibold text-slate-900">Exams &amp; Virtual Labs</h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Timed mock tests with instant explanations alongside interactive physics, chemistry, math, and electronics simulations.
                </p>
              </div>
              <div id="analytics" className="space-y-2.5">
                <Code2 className="w-5 h-5 text-blue-600" />
                <h2 className="text-base font-semibold text-slate-900">Coding Academy</h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Monaco-powered workspace across C, C++, Java, Python, JavaScript, HTML, CSS, and SQL with mentor code reviews.
                </p>
              </div>
              <div id="security" className="space-y-2.5">
                <Compass className="w-5 h-5 text-violet-600" />
                <h2 className="text-base font-semibold text-slate-900">Planner, Career &amp; Community</h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Organize weekly schedules, build learning roadmaps, collaborate in moderated study groups, and track analytics.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-[#F8FAFC]">
        <div className="max-w-7xl mx-auto px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>EduSmart AI — Unified Education Platform</span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
            Server-side AI requests &amp; role-based access control
          </span>
        </div>
      </footer>
    </div>
  );
}
