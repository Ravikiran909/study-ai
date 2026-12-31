import { useEffect, useState } from 'react';
import { Play, Pause, RotateCcw, StepForward } from 'lucide-react';
import { recordLearningActivity } from '../lib/activity';
import type { UserProfile } from '../lib/types';

type LabId = 'physics' | 'chemistry' | 'math' | 'electronics' | 'sorting';

export function VirtualLabsView({ profile }: { profile: UserProfile }) {
  const [lab, setLab] = useState<LabId>('physics');

  // Physics: Projectile Motion
  const [velocity, setVelocity] = useState(28);
  const [angle, setAngle] = useState(45);
  const [gravity, setGravity] = useState(9.81);

  // Chemistry: Acid-Base Titration
  const [baseVol, setBaseVol] = useState(25);
  const [acidMolarity, setAcidMolarity] = useState(0.1);

  // Math: Sinusoidal Function Visualizer
  const [amp, setAmp] = useState(1.5);
  const [freq, setFreq] = useState(1.5);
  const [phase, setPhase] = useState(0);

  // Electronics: Ohm's Law DC Circuit
  const [voltage, setVoltage] = useState(12);
  const [res1, setRes1] = useState(100);
  const [res2, setRes2] = useState(200);
  const [circuitMode, setCircuitMode] = useState<'series' | 'parallel'>('series');

  // Programming Demo: Sorting Visualizer
  const initialArray = [42, 18, 65, 29, 77, 12, 54, 33];
  const [arr, setArr] = useState<number[]>(initialArray);
  const [sortIdx, setSortIdx] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing || lab !== 'sorting') return;
    const t = setInterval(() => {
      setArr((prev) => {
        const next = [...prev];
        let swapped = false;
        for (let i = 0; i < next.length - 1; i++) {
          if (next[i] > next[i + 1]) {
            [next[i], next[i + 1]] = [next[i + 1], next[i]];
            setSortIdx(i + 1);
            swapped = true;
            break;
          }
        }
        if (!swapped) setPlaying(false);
        return next;
      });
    }, 350);
    return () => clearInterval(t);
  }, [playing, lab]);

  function stepSort() {
    setArr((prev) => {
      const next = [...prev];
      for (let i = 0; i < next.length - 1; i++) {
        if (next[i] > next[i + 1]) {
          [next[i], next[i + 1]] = [next[i + 1], next[i]];
          setSortIdx(i + 1);
          break;
        }
      }
      return next;
    });
  }

  async function logLabSession(label: string, subject: string) {
    await recordLearningActivity({
      uid: profile.uid,
      module: 'Virtual Labs',
      action: `Explored ${label} simulation`,
      subject,
      durationMinutes: 10,
      pointsEarned: 10,
    });
  }

  // Physics calculations
  const rad = (angle * Math.PI) / 180;
  const vx = velocity * Math.cos(rad);
  const vy = velocity * Math.sin(rad);
  const flightTime = (2 * vy) / gravity;
  const maxHeight = (vy * vy) / (2 * gravity);
  const range = vx * flightTime;
  const physPoints: string[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = (flightTime * i) / 40;
    const x = vx * t;
    const y = vy * t - 0.5 * gravity * t * t;
    const sx = 40 + (x / Math.max(100, range * 1.1)) * 520;
    const sy = 260 - (Math.max(0, y) / Math.max(40, maxHeight * 1.25)) * 220;
    physPoints.push(`${sx.toFixed(1)},${sy.toFixed(1)}`);
  }

  // Chemistry pH calculation (25 mL strong acid titrated with 0.1 M NaOH)
  const calcPh = (volBaseMl: number) => {
    const acidVolL = 0.025;
    const baseVolL = volBaseMl / 1000;
    const molesAcid = acidMolarity * acidVolL;
    const molesBase = 0.1 * baseVolL;
    const totalVol = acidVolL + baseVolL;
    if (Math.abs(molesAcid - molesBase) < 1e-6) return 7;
    if (molesAcid > molesBase) {
      const h = (molesAcid - molesBase) / totalVol;
      return Math.max(0, -Math.log10(h));
    }
    const oh = (molesBase - molesAcid) / totalVol;
    return Math.min(14, 14 + Math.log10(oh));
  };
  const currentPh = calcPh(baseVol);
  const phCurvePoints = Array.from({ length: 51 }, (_, i) => {
    const v = i;
    const pH = calcPh(v);
    const sx = 45 + (v / 50) * 510;
    const sy = 260 - (pH / 14) * 220;
    return `${sx.toFixed(1)},${sy.toFixed(1)}`;
  }).join(' ');
  const phState = currentPh < 6.5 ? 'Acidic' : currentPh > 7.5 ? 'Basic' : 'Neutral / Near Equivalence';

  // Math wave points
  const mathPoints = Array.from({ length: 81 }, (_, i) => {
    const x = -2 * Math.PI + (4 * Math.PI * i) / 80;
    const y = amp * Math.sin(freq * x + phase);
    const sx = 40 + (i / 80) * 520;
    const sy = 150 - (y / 3.2) * 110;
    return `${sx.toFixed(1)},${sy.toFixed(1)}`;
  }).join(' ');

  // Electronics calculations
  const totalR = circuitMode === 'series' ? res1 + res2 : (res1 * res2) / Math.max(1, res1 + res2);
  const currentAmps = voltage / Math.max(1, totalR);
  const powerWatts = voltage * currentAmps;

  const tabs: { id: LabId; label: string }[] = [
    { id: 'physics', label: 'Physics: Projectile' },
    { id: 'chemistry', label: 'Chemistry: Titration' },
    { id: 'math', label: 'Math: Waves' },
    { id: 'electronics', label: 'Electronics: Circuits' },
    { id: 'sorting', label: 'CS: Sorting' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Virtual Labs</h1>
        <p className="text-sm text-slate-600">
          Interactive browser-based STEM simulations with real mathematical models and live parameter controls.
        </p>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setLab(t.id);
              setPlaying(false);
            }}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
              lab === t.id ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Two-zone sandbox layout (65% Stage / 35% Controls) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          {lab === 'physics' && (
            <>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Projectile Kinematics Trajectory</h2>
                <p className="text-xs text-slate-500 mt-0.5 font-mono">y(t) = v₀·sin(θ)·t − ½gt²</p>
              </div>
              <svg viewBox="0 0 600 300" className="w-full h-72 mt-4">
                <line x1="40" y1="260" x2="570" y2="260" stroke="#94a3b8" strokeWidth="1.5" />
                <line x1="40" y1="30" x2="40" y2="260" stroke="#94a3b8" strokeWidth="1.5" />
                <polyline fill="none" stroke="#2563eb" strokeWidth="3" points={physPoints.join(' ')} />
                <text x="565" y="278" fontSize="11" fill="#64748b" textAnchor="end">Distance (m)</text>
                <text x="48" y="42" fontSize="11" fill="#64748b">Height (m)</text>
              </svg>
              <div className="grid grid-cols-3 gap-4 border-t border-slate-100 pt-4 text-sm">
                <div><p className="text-xs text-slate-500">Range</p><p className="font-bold text-slate-900 tabular-nums">{range.toFixed(1)} m</p></div>
                <div><p className="text-xs text-slate-500">Max Height</p><p className="font-bold text-slate-900 tabular-nums">{maxHeight.toFixed(1)} m</p></div>
                <div><p className="text-xs text-slate-500">Flight Time</p><p className="font-bold text-slate-900 tabular-nums">{flightTime.toFixed(2)} s</p></div>
              </div>
            </>
          )}

          {lab === 'chemistry' && (
            <>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Strong Acid – Strong Base Titration Curve</h2>
                <p className="text-xs text-slate-500 mt-0.5 font-mono">25 mL HCl titrated with 0.1 M NaOH</p>
              </div>
              <svg viewBox="0 0 600 300" className="w-full h-72 mt-4">
                <line x1="45" y1="260" x2="565" y2="260" stroke="#94a3b8" strokeWidth="1.5" />
                <line x1="45" y1="30" x2="45" y2="260" stroke="#94a3b8" strokeWidth="1.5" />
                <line x1="45" y1={260 - (7 / 14) * 220} x2="565" y2={260 - (7 / 14) * 220} stroke="#cbd5e1" strokeDasharray="4 4" />
                <polyline fill="none" stroke="#6d28d9" strokeWidth="3" points={phCurvePoints} />
                <circle cx={45 + (baseVol / 50) * 510} cy={260 - (currentPh / 14) * 220} r="6" fill={currentPh < 6.5 ? '#dc2626' : currentPh > 7.5 ? '#2563eb' : '#059669'} />
                <text x="560" y="278" fontSize="11" fill="#64748b" textAnchor="end">NaOH Added (mL)</text>
                <text x="52" y="42" fontSize="11" fill="#64748b">pH (0–14)</text>
              </svg>
              <div className="grid grid-cols-3 gap-4 border-t border-slate-100 pt-4 text-sm">
                <div><p className="text-xs text-slate-500">Current pH</p><p className="font-bold text-slate-900 tabular-nums">{currentPh.toFixed(2)}</p></div>
                <div><p className="text-xs text-slate-500">Solution State</p><p className="font-bold text-slate-900">{phState}</p></div>
                <div><p className="text-xs text-slate-500">NaOH Volume</p><p className="font-bold text-slate-900 tabular-nums">{baseVol} mL</p></div>
              </div>
            </>
          )}

          {lab === 'math' && (
            <>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Trigonometric Wave Visualizer</h2>
                <p className="text-xs text-slate-500 mt-0.5 font-mono">
                  f(x) = {amp.toFixed(1)} · sin({freq.toFixed(1)}x + {phase.toFixed(1)})
                </p>
              </div>
              <svg viewBox="0 0 600 300" className="w-full h-72 mt-4">
                <line x1="40" y1="150" x2="565" y2="150" stroke="#94a3b8" strokeWidth="1.5" />
                <line x1="300" y1="25" x2="300" y2="275" stroke="#94a3b8" strokeWidth="1.5" />
                <polyline fill="none" stroke="#2563eb" strokeWidth="3" points={mathPoints} />
              </svg>
              <div className="grid grid-cols-3 gap-4 border-t border-slate-100 pt-4 text-sm">
                <div><p className="text-xs text-slate-500">Amplitude</p><p className="font-bold text-slate-900 tabular-nums">{amp.toFixed(1)}</p></div>
                <div><p className="text-xs text-slate-500">Period</p><p className="font-bold text-slate-900 tabular-nums">{((2 * Math.PI) / Math.max(0.1, freq)).toFixed(2)} rad</p></div>
                <div><p className="text-xs text-slate-500">Phase Shift</p><p className="font-bold text-slate-900 tabular-nums">{phase.toFixed(1)} rad</p></div>
              </div>
            </>
          )}

          {lab === 'electronics' && (
            <>
              <div>
                <h2 className="text-base font-semibold text-slate-900">DC Circuit &amp; Ohm&apos;s Law Simulator</h2>
                <p className="text-xs text-slate-500 mt-0.5 font-mono">V = I × R_eq ({circuitMode})</p>
              </div>
              <svg viewBox="0 0 600 260" className="w-full h-64 mt-4">
                <rect x="90" y="55" width="420" height="150" rx="10" fill="none" stroke="#334155" strokeWidth="2.5" />
                {/* Battery */}
                <rect x="74" y="108" width="32" height="44" fill="#ffffff" />
                <line x1="72" y1="120" x2="108" y2="120" stroke="#2563eb" strokeWidth="4" />
                <line x1="80" y1="138" x2="100" y2="138" stroke="#0f172a" strokeWidth="2.5" />
                <text x="58" y="135" fontSize="12" fontWeight="600" fill="#2563eb" textAnchor="end">{voltage}V</text>
                {/* Resistors */}
                {circuitMode === 'series' ? (
                  <>
                    <rect x="195" y="38" width="90" height="34" rx="6" fill="#eff6ff" stroke="#2563eb" strokeWidth="2" />
                    <text x="240" y="60" fontSize="12" fontWeight="600" fill="#1e3a8a" textAnchor="middle">R1: {res1} Ω</text>
                    <rect x="335" y="38" width="90" height="34" rx="6" fill="#f5f3ff" stroke="#6d28d9" strokeWidth="2" />
                    <text x="380" y="60" fontSize="12" fontWeight="600" fill="#4c1d95" textAnchor="middle">R2: {res2} Ω</text>
                  </>
                ) : (
                  <>
                    <line x1="250" y1="55" x2="250" y2="205" stroke="#334155" strokeWidth="2" />
                    <rect x="205" y="110" width="90" height="34" rx="6" fill="#eff6ff" stroke="#2563eb" strokeWidth="2" />
                    <text x="250" y="131" fontSize="12" fontWeight="600" fill="#1e3a8a" textAnchor="middle">R1: {res1} Ω</text>
                    <line x1="380" y1="55" x2="380" y2="205" stroke="#334155" strokeWidth="2" />
                    <rect x="335" y="110" width="90" height="34" rx="6" fill="#f5f3ff" stroke="#6d28d9" strokeWidth="2" />
                    <text x="380" y="131" fontSize="12" fontWeight="600" fill="#4c1d95" textAnchor="middle">R2: {res2} Ω</text>
                  </>
                )}
              </svg>
              <div className="grid grid-cols-3 gap-4 border-t border-slate-100 pt-4 text-sm">
                <div><p className="text-xs text-slate-500">Equivalent R</p><p className="font-bold text-slate-900 tabular-nums">{totalR.toFixed(1)} Ω</p></div>
                <div><p className="text-xs text-slate-500">Current (I)</p><p className="font-bold text-slate-900 tabular-nums">{(currentAmps * 1000).toFixed(1)} mA</p></div>
                <div><p className="text-xs text-slate-500">Power (P)</p><p className="font-bold text-slate-900 tabular-nums">{powerWatts.toFixed(2)} W</p></div>
              </div>
            </>
          )}

          {lab === 'sorting' && (
            <>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Bubble Sort Step Visualizer</h2>
                <p className="text-xs text-slate-500 mt-0.5 font-mono">Time Complexity: O(n²) · Space: O(1)</p>
              </div>
              <div className="h-64 flex items-end justify-center gap-3 px-6 pt-8 pb-4">
                {arr.map((val, idx) => (
                  <div key={idx} className="flex-1 flex flex-col items-center gap-2 max-w-[48px]">
                    <span className="text-xs font-mono text-slate-700 tabular-nums">{val}</span>
                    <div
                      className={`w-full rounded-t-md transition-all duration-200 ${idx === sortIdx ? 'bg-violet-600' : 'bg-blue-600'}`}
                      style={{ height: `${Math.round((val / 80) * 180)}px` }}
                    />
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-center gap-2 border-t border-slate-100 pt-4">
                <button
                  onClick={() => setPlaying((p) => !p)}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {playing ? 'Pause' : 'Play'}
                </button>
                <button
                  onClick={stepSort}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <StepForward className="w-3.5 h-3.5" /> Step
                </button>
                <button
                  onClick={() => {
                    setPlaying(false);
                    setArr(initialArray);
                    setSortIdx(0);
                  }}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                </button>
              </div>
            </>
          )}
        </section>

        {/* Controls Deck */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <h3 className="text-sm font-semibold text-slate-900">Parameters &amp; Guide</h3>

          {lab === 'physics' && (
            <div className="space-y-4">
              <label className="block space-y-1">
                <div className="flex justify-between text-xs text-slate-600"><span>Initial Velocity</span><span className="font-mono tabular-nums">{velocity} m/s</span></div>
                <input type="range" min={10} max={50} value={velocity} onChange={(e) => setVelocity(Number(e.target.value))} className="w-full accent-blue-600" />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-xs text-slate-600"><span>Launch Angle</span><span className="font-mono tabular-nums">{angle}°</span></div>
                <input type="range" min={15} max={80} value={angle} onChange={(e) => setAngle(Number(e.target.value))} className="w-full accent-blue-600" />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-xs text-slate-600"><span>Gravity (g)</span><span className="font-mono tabular-nums">{gravity.toFixed(2)} m/s²</span></div>
                <input type="range" min={1.6} max={15} step={0.1} value={gravity} onChange={(e) => setGravity(Number(e.target.value))} className="w-full accent-blue-600" />
              </label>
              <p className="text-xs text-slate-500 leading-relaxed">
                Notice how a 45° launch angle maximizes horizontal range on level ground, regardless of surface gravity.
              </p>
            </div>
          )}

          {lab === 'chemistry' && (
            <div className="space-y-4">
              <label className="block space-y-1">
                <div className="flex justify-between text-xs text-slate-600"><span>NaOH Volume Added</span><span className="font-mono tabular-nums">{baseVol} mL</span></div>
                <input type="range" min={0} max={50} value={baseVol} onChange={(e) => setBaseVol(Number(e.target.value))} className="w-full accent-violet-600" />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-xs text-slate-600"><span>Acid Concentration</span><span className="font-mono tabular-nums">{acidMolarity.toFixed(2)} M</span></div>
                <input type="range" min={0.05} max={0.15} step={0.01} value={acidMolarity} onChange={(e) => setAcidMolarity(Number(e.target.value))} className="w-full accent-violet-600" />
              </label>
              <p className="text-xs text-slate-500 leading-relaxed">
                Near the equivalence point, pH changes dramatically with even a fraction of a milliliter of added base.
              </p>
            </div>
          )}

          {lab === 'math' && (
            <div className="space-y-4">
              <label className="block space-y-1">
                <div className="flex justify-between text-xs text-slate-600"><span>Amplitude (a)</span><span className="font-mono tabular-nums">{amp.toFixed(1)}</span></div>
                <input type="range" min={0.3} max={2.8} step={0.1} value={amp} onChange={(e) => setAmp(Number(e.target.value))} className="w-full accent-blue-600" />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-xs text-slate-600"><span>Frequency (b)</span><span className="font-mono tabular-nums">{freq.toFixed(1)}</span></div>
                <input type="range" min={0.5} max={4} step={0.1} value={freq} onChange={(e) => setFreq(Number(e.target.value))} className="w-full accent-blue-600" />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-xs text-slate-600"><span>Phase Shift (c)</span><span className="font-mono tabular-nums">{phase.toFixed(1)} rad</span></div>
                <input type="range" min={-3.1} max={3.1} step={0.1} value={phase} onChange={(e) => setPhase(Number(e.target.value))} className="w-full accent-blue-600" />
              </label>
            </div>
          )}

          {lab === 'electronics' && (
            <div className="space-y-4">
              <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
                <button onClick={() => setCircuitMode('series')} className={`flex-1 py-1.5 text-xs font-medium rounded-md ${circuitMode === 'series' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}>Series</button>
                <button onClick={() => setCircuitMode('parallel')} className={`flex-1 py-1.5 text-xs font-medium rounded-md ${circuitMode === 'parallel' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}>Parallel</button>
              </div>
              <label className="block space-y-1">
                <div className="flex justify-between text-xs text-slate-600"><span>Voltage Source</span><span className="font-mono tabular-nums">{voltage} V</span></div>
                <input type="range" min={3} max={24} value={voltage} onChange={(e) => setVoltage(Number(e.target.value))} className="w-full accent-blue-600" />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-xs text-slate-600"><span>Resistor R1</span><span className="font-mono tabular-nums">{res1} Ω</span></div>
                <input type="range" min={50} max={500} step={10} value={res1} onChange={(e) => setRes1(Number(e.target.value))} className="w-full accent-blue-600" />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-xs text-slate-600"><span>Resistor R2</span><span className="font-mono tabular-nums">{res2} Ω</span></div>
                <input type="range" min={50} max={500} step={10} value={res2} onChange={(e) => setRes2(Number(e.target.value))} className="w-full accent-blue-600" />
              </label>
            </div>
          )}

          {lab === 'sorting' && (
            <p className="text-xs text-slate-600 leading-relaxed">
              Bubble sort repeatedly compares adjacent elements and swaps out-of-order pairs. Use <strong>Step</strong> to trace each swap manually or <strong>Play</strong> to watch the array converge.
            </p>
          )}

          <button
            onClick={() => logLabSession(lab, lab === 'physics' ? 'Physics' : lab === 'chemistry' ? 'Chemistry' : lab === 'math' ? 'Mathematics' : lab === 'electronics' ? 'Electronics Engineering' : 'Computer Science')}
            className="w-full h-9 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition-colors"
          >
            Log Lab Session (+10 pts)
          </button>
        </aside>
      </div>
    </div>
  );
}
