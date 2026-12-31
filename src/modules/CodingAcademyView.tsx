import { useEffect, useState } from 'react';
import Editor from '@monaco-editor/react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { CheckCircle2, Code2, Eye, Loader2, Save, ShieldCheck } from 'lucide-react';
import { apiFetch, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { CODING_LANGUAGES } from '../lib/catalog';
import { recordLearningActivity } from '../lib/activity';
import { MarkdownView } from '../components/MarkdownView';
import type { CodingLang, CodingProgress, UserProfile } from '../lib/types';

export function CodingAcademyView({ profile }: { profile: UserProfile }) {
  const [activeLang, setActiveLang] = useState<CodingLang>('python');
  const spec = CODING_LANGUAGES.find((l) => l.id === activeLang) || CODING_LANGUAGES[0];

  const [code, setCode] = useState(spec.starterCode);
  const [completedChallenges, setCompletedChallenges] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'tutorials' | 'challenges' | 'assistant' | 'preview'>('tutorials');
  const [assistTask, setAssistTask] = useState<'explain' | 'review' | 'optimize' | 'debug'>('explain');
  const [assistFeedback, setAssistFeedback] = useState('');
  const [assisting, setAssisting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      const currentSpec = CODING_LANGUAGES.find((l) => l.id === activeLang) || CODING_LANGUAGES[0];
      setNotice('');
      setError('');
      setAssistFeedback('');
      try {
        const ref = doc(db, 'codingProgress', `${profile.uid}_${activeLang}`);
        const snap = await getDoc(ref);
        if (!active) return;
        if (snap.exists()) {
          const data = snap.data() as CodingProgress;
          setCode(data.savedCode || currentSpec.starterCode);
          setCompletedChallenges(data.completedChallenges || []);
        } else {
          setCode(currentSpec.starterCode);
          setCompletedChallenges([]);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `codingProgress/${profile.uid}_${activeLang}`);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [profile.uid, activeLang]);

  async function saveWorkspace(nextCompleted = completedChallenges, lastTopic = spec.label) {
    setSaving(true);
    setError('');
    try {
      const id = `${profile.uid}_${activeLang}`;
      const ref = doc(db, 'codingProgress', id);
      const snap = await getDoc(ref);
      const payload = {
        userId: profile.uid,
        language: activeLang,
        savedCode: code.slice(0, 15000),
        completedChallenges: nextCompleted.slice(0, 50),
        quizzesPassed: snap.exists() ? (snap.data() as CodingProgress).quizzesPassed || 0 : 0,
        lastTopic: lastTopic.slice(0, 120),
        updatedAt: serverTimestamp(),
      };
      if (snap.exists()) {
        await setDoc(ref, { ...payload, createdAt: snap.data().createdAt });
      } else {
        await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
      }
      setNotice('Workspace saved to your account.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `codingProgress/${profile.uid}_${activeLang}`);
    } finally {
      setSaving(false);
    }
  }

  async function toggleChallenge(challengeId: string, challengeTitle: string) {
    const exists = completedChallenges.includes(challengeId);
    const next = exists ? completedChallenges.filter((c) => c !== challengeId) : [...completedChallenges, challengeId];
    setCompletedChallenges(next);
    await saveWorkspace(next, challengeTitle);
    if (!exists) {
      await recordLearningActivity({
        uid: profile.uid,
        module: 'Coding Academy',
        action: `Completed ${spec.label} challenge: ${challengeTitle}`,
        subject: 'Computer Science',
        durationMinutes: 15,
        pointsEarned: 20,
        incrementLessons: 1,
      });
      setNotice(`Marked "${challengeTitle}" complete (+20 pts).`);
    }
  }

  async function runCodeAssist() {
    if (!code.trim() || assisting) return;
    setAssisting(true);
    setError('');
    setActiveTab('assistant');
    try {
      const res = await apiFetch<{ feedback: string }>('/api/ai/code-assist', {
        method: 'POST',
        body: JSON.stringify({
          language: activeLang,
          code: code.slice(0, 15000),
          task: assistTask,
        }),
      });
      setAssistFeedback(res.feedback);
      await recordLearningActivity({
        uid: profile.uid,
        module: 'Coding Academy',
        action: `AI ${assistTask} on ${spec.label} code`,
        subject: 'Computer Science',
        durationMinutes: 5,
        pointsEarned: 5,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Code assistant request failed.');
    } finally {
      setAssisting(false);
    }
  }

  const canPreviewMarkup = activeLang === 'html' || activeLang === 'css';
  const previewSrcDoc =
    activeLang === 'html'
      ? code
      : `<!doctype html><html><head><style>${code}</style></head><body><div class="card-grid"><div class="card"><h3>Preview Card 1</h3><p>Live isolated CSS rendering.</p></div><div class="card"><h3>Preview Card 2</h3><p>No scripts run in sandbox.</p></div></div></body></html>`;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Coding Academy</h1>
          <p className="text-sm text-slate-600">
            Practice across 8 languages with Monaco Editor, structured tutorials, challenges, and AI mentor feedback.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          Safe analysis mode (no server-side code execution)
        </div>
      </div>

      {/* Language selector bar */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
        {CODING_LANGUAGES.map((lang) => (
          <button
            key={lang.id}
            onClick={() => setActiveLang(lang.id)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
              activeLang === lang.id ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {lang.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Editor pane */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <Code2 className="w-4 h-4 text-blue-600" />
              <span>{spec.label} Workspace</span>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={assistTask}
                onChange={(e) => setAssistTask(e.target.value as typeof assistTask)}
                className="h-8 px-2 rounded-md border border-slate-200 bg-white text-xs text-slate-800"
              >
                <option value="explain">Explain code</option>
                <option value="review">Code review</option>
                <option value="optimize">Optimize</option>
                <option value="debug">Find bugs</option>
              </select>
              <button
                onClick={runCodeAssist}
                disabled={assisting}
                className="h-8 px-3 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
              >
                {assisting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                Analyze
              </button>
              <button
                onClick={() => saveWorkspace()}
                disabled={saving}
                className="h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                Save
              </button>
            </div>
          </div>

          <div className="h-[420px] w-full">
            <Editor
              height="100%"
              language={spec.monacoLang}
              value={code}
              onChange={(val) => setCode(val || '')}
              theme="vs-light"
              options={{
                minimap: { enabled: false },
                fontSize: 13,
                fontFamily: 'IBM Plex Mono, monospace',
                scrollBeyondLastLine: false,
                padding: { top: 14 },
              }}
            />
          </div>
          {(notice || error) && (
            <div className={`px-4 py-2 text-xs border-t ${error ? 'bg-red-50 border-red-200 text-red-700' : 'bg-emerald-50 border-emerald-200 text-emerald-700'}`}>
              {error || notice}
            </div>
          )}
        </section>

        {/* Right learning panel */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col h-[500px]">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-4 overflow-x-auto">
            <button onClick={() => setActiveTab('tutorials')} className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-md whitespace-nowrap ${activeTab === 'tutorials' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
              Tutorials
            </button>
            <button onClick={() => setActiveTab('challenges')} className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-md whitespace-nowrap ${activeTab === 'challenges' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
              Challenges
            </button>
            <button onClick={() => setActiveTab('assistant')} className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-md whitespace-nowrap ${activeTab === 'assistant' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
              AI Mentor
            </button>
            {canPreviewMarkup && (
              <button onClick={() => setActiveTab('preview')} className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-md whitespace-nowrap inline-flex items-center justify-center gap-1 ${activeTab === 'preview' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
                <Eye className="w-3 h-3" /> Preview
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto pr-1 space-y-4">
            {activeTab === 'tutorials' && (
              spec.tutorials.map((t, idx) => (
                <article key={idx} className="border-b border-slate-100 pb-4 last:border-b-0 space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">{t.title}</h3>
                    <span className="text-[11px] font-medium text-slate-500 shrink-0">{t.level}</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{t.summary}</p>
                  <pre className="bg-slate-900 text-slate-100 rounded-lg p-3 text-xs font-mono overflow-x-auto">
                    <code>{t.snippet}</code>
                  </pre>
                  <button
                    onClick={() => setCode(t.snippet)}
                    className="text-xs font-medium text-blue-600 hover:underline"
                  >
                    Load snippet into editor
                  </button>
                </article>
              ))
            )}

            {activeTab === 'challenges' && (
              spec.challenges.map((ch) => {
                const done = completedChallenges.includes(ch.id);
                return (
                  <article key={ch.id} className="border border-slate-200 rounded-lg p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">{ch.title}</h3>
                        <p className="text-[11px] text-slate-500">{ch.difficulty}</p>
                      </div>
                      <button
                        onClick={() => toggleChallenge(ch.id, ch.title)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium ${
                          done ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-blue-700'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {done ? 'Done' : 'Mark Done'}
                      </button>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{ch.prompt}</p>
                    <button
                      onClick={() => setCode(ch.sample)}
                      className="text-xs font-medium text-violet-700 hover:underline"
                    >
                      Load reference solution
                    </button>
                  </article>
                );
              })
            )}

            {activeTab === 'assistant' && (
              assisting ? (
                <div className="flex items-center gap-2 text-sm text-slate-500 py-8 justify-center">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                  Analyzing your {spec.label} code...
                </div>
              ) : assistFeedback ? (
                <MarkdownView content={assistFeedback} />
              ) : (
                <p className="text-xs text-slate-500 leading-relaxed">
                  Click <strong>Analyze</strong> above the editor to get a line-by-line explanation, complexity review, optimization tips, or bug diagnosis without running untrusted code on a server.
                </p>
              )
            )}

            {activeTab === 'preview' && canPreviewMarkup && (
              <div className="space-y-2 h-full flex flex-col">
                <p className="text-xs text-slate-500">Sandboxed browser-only static HTML/CSS preview (scripts disabled).</p>
                <iframe
                  title="Static markup preview"
                  sandbox=""
                  srcDoc={previewSrcDoc}
                  className="flex-1 w-full border border-slate-200 rounded-lg bg-white min-h-[280px]"
                />
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
