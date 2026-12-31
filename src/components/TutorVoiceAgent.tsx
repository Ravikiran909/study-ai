import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Headphones,
  Loader2,
  Mic,
  MicOff,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/firebase';

export type TutorVoiceName = 'Zephyr' | 'Kore' | 'Puck' | 'Charon' | 'Fenrir';

export const TUTOR_VOICES: { id: TutorVoiceName; label: string; style: string }[] = [
  { id: 'Zephyr', label: 'Zephyr', style: 'Warm & encouraging' },
  { id: 'Kore', label: 'Kore', style: 'Clear & articulate' },
  { id: 'Puck', label: 'Puck', style: 'Friendly & upbeat' },
  { id: 'Charon', label: 'Charon', style: 'Calm & measured' },
  { id: 'Fenrir', label: 'Fenrir', style: 'Deep & steady' },
];

type AgentPhase = 'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking';

interface TutorVoiceAgentProps {
  open: boolean;
  onClose: () => void;
  subject: string;
  language: string;
  voice: TutorVoiceName;
  onVoiceChange: (v: TutorVoiceName) => void;
  onSendVoiceMessage: (transcript: string) => Promise<{ reply: string; modelName?: string } | null>;
}

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/wav',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function TutorVoiceAgent({
  open,
  onClose,
  subject,
  language,
  voice,
  onVoiceChange,
  onSendVoiceMessage,
}: TutorVoiceAgentProps) {
  const [phase, setPhase] = useState<AgentPhase>('idle');
  const [autoTurn, setAutoTurn] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [lastTranscript, setLastTranscript] = useState<string>('');
  const [lastReply, setLastReply] = useState<string>('');
  const [lastModel, setLastModel] = useState<string>('');
  const [recordSeconds, setRecordSeconds] = useState<number>(0);
  const [levels, setLevels] = useState<number[]>(() => new Array(12).fill(0.12));

  const openRef = useRef(open);
  openRef.current = open;
  const autoTurnRef = useRef(autoTurn);
  autoTurnRef.current = autoTurn;
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  const languageRef = useRef(language);
  languageRef.current = language;
  const onSendRef = useRef(onSendVoiceMessage);
  onSendRef.current = onSendVoiceMessage;

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const discardRecordingRef = useRef<boolean>(false);
  const nextListenTimeoutRef = useRef<number | null>(null);

  const stopVisualizationAndTimer = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setLevels(new Array(12).fill(0.12));
  }, []);

  const releaseStream = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const stopAudioPlayback = useCallback(() => {
    if (audioElRef.current) {
      audioElRef.current.onended = null;
      audioElRef.current.onerror = null;
      audioElRef.current.pause();
      audioElRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  }, []);

  const hardStopAll = useCallback(() => {
    if (nextListenTimeoutRef.current !== null) {
      window.clearTimeout(nextListenTimeoutRef.current);
      nextListenTimeoutRef.current = null;
    }
    discardRecordingRef.current = true;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
    recorderRef.current = null;
    stopVisualizationAndTimer();
    releaseStream();
    stopAudioPlayback();
    setPhase('idle');
    setRecordSeconds(0);
  }, [releaseStream, stopAudioPlayback, stopVisualizationAndTimer]);

  // Forward ref so startListening and processRecording can call each other safely
  const startListeningRef = useRef<() => Promise<void>>(async () => {});

  const speakText = useCallback(
    async (text: string) => {
      if (!openRef.current) return;
      stopAudioPlayback();
      setPhase('speaking');
      try {
        const res = await apiFetch<{ audioBase64: string; mimeType: string }>('/api/ai/tts', {
          method: 'POST',
          body: JSON.stringify({
            text: text.slice(0, 3500),
            voice: voiceRef.current,
            language: languageRef.current,
          }),
        });
        if (!openRef.current) return;
        const url = base64ToBlobUrl(res.audioBase64, res.mimeType || 'audio/wav');
        audioUrlRef.current = url;
        const audio = new Audio(url);
        audioElRef.current = audio;

        audio.onended = () => {
          stopAudioPlayback();
          if (!openRef.current) return;
          setPhase('idle');
          if (autoTurnRef.current) {
            nextListenTimeoutRef.current = window.setTimeout(() => {
              if (openRef.current && autoTurnRef.current) {
                void startListeningRef.current();
              }
            }, 550);
          }
        };

        audio.onerror = () => {
          stopAudioPlayback();
          setError('Could not play generated voice audio in this browser.');
          setPhase('idle');
        };

        await audio.play();
      } catch (err) {
        if (!openRef.current) return;
        setError(err instanceof Error ? err.message : 'Voice playback failed.');
        setPhase('idle');
      }
    },
    [stopAudioPlayback]
  );

  const processRecordedBlob = useCallback(
    async (blob: Blob, mimeType: string) => {
      if (!openRef.current) return;
      if (blob.size < 400) {
        setError('Recording was too short. Tap the mic and speak your question clearly.');
        setPhase('idle');
        return;
      }

      setPhase('transcribing');
      setError('');

      try {
        const ext = mimeType.includes('mp4')
          ? 'm4a'
          : mimeType.includes('ogg')
            ? 'ogg'
            : mimeType.includes('wav')
              ? 'wav'
              : 'webm';
        const formData = new FormData();
        formData.append('audio', blob, `question.${ext}`);

        const stt = await apiFetch<{ transcript: string }>('/api/ai/transcribe', {
          method: 'POST',
          body: formData,
        });

        if (!openRef.current) return;
        const transcript = (stt.transcript || '').trim();
        if (!transcript) {
          setError('No clear speech was detected. Please try again.');
          setPhase('idle');
          return;
        }

        setLastTranscript(transcript);
        setPhase('thinking');

        const result = await onSendRef.current(transcript);
        if (!openRef.current) return;
        if (!result || !result.reply) {
          setError('Could not get a tutor response. Please try again.');
          setPhase('idle');
          return;
        }

        setLastReply(result.reply);
        setLastModel(result.modelName || 'AI Tutor');
        await speakText(result.reply);
      } catch (err) {
        if (!openRef.current) return;
        setError(err instanceof Error ? err.message : 'Voice tutoring request failed.');
        setPhase('idle');
      }
    },
    [speakText]
  );

  const startListening = useCallback(async () => {
    if (!openRef.current) return;
    if (nextListenTimeoutRef.current !== null) {
      window.clearTimeout(nextListenTimeoutRef.current);
      nextListenTimeoutRef.current = null;
    }
    setError('');
    stopAudioPlayback();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone recording is not supported in this browser.');
      setPhase('idle');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!openRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mediaStreamRef.current = stream;

      const mimeType = pickSupportedAudioMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      discardRecordingRef.current = false;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const finalChunks = chunksRef.current.slice();
        chunksRef.current = [];
        stopVisualizationAndTimer();
        releaseStream();
        recorderRef.current = null;

        if (discardRecordingRef.current) {
          discardRecordingRef.current = false;
          return;
        }
        const blob = new Blob(finalChunks, { type: finalMime });
        void processRecordedBlob(blob, finalMime);
      };

      recorder.start(250);
      setPhase('listening');
      setRecordSeconds(0);
      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt) / 1000);
        setRecordSeconds(elapsed);
        if (elapsed >= 60 && recorderRef.current && recorderRef.current.state === 'recording') {
          recorderRef.current.stop();
        }
      }, 250);

      // Live Web Audio API level analyzer + gentle silence auto-stop when autoTurn is enabled
      const AudioContextCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextCtor) {
        const ctx = new AudioContextCtor();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.72;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        let heardSpeech = false;
        let lastLoudAt = Date.now();

        const tick = () => {
          if (!recorderRef.current || recorderRef.current.state !== 'recording') return;
          analyser.getByteFrequencyData(data);

          let sum = 0;
          const barCount = 12;
          const step = Math.max(1, Math.floor(data.length / barCount));
          const nextBars: number[] = [];
          for (let i = 0; i < barCount; i++) {
            const val = data[Math.min(data.length - 1, i * step)] / 255;
            sum += val;
            nextBars.push(Math.max(0.12, Math.min(1, val * 1.4)));
          }
          setLevels(nextBars);

          const avg = sum / barCount;
          if (avg > 0.14) {
            heardSpeech = true;
            lastLoudAt = Date.now();
          } else if (
            autoTurnRef.current &&
            heardSpeech &&
            Date.now() - startedAt > 1600 &&
            Date.now() - lastLoudAt > 1850
          ) {
            recorderRef.current.stop();
            return;
          }

          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('permission')) {
        setError('Microphone permission was denied. Allow microphone access in your browser settings to use the Voice Agent.');
      } else {
        setError('Could not access your microphone. Check that a mic is connected and available.');
      }
      releaseStream();
      setPhase('idle');
    }
  }, [processRecordedBlob, releaseStream, stopAudioPlayback, stopVisualizationAndTimer]);

  startListeningRef.current = startListening;

  const stopListeningAndSend = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
  }, []);

  const handlePrimaryClick = () => {
    if (phase === 'idle') {
      void startListening();
    } else if (phase === 'listening') {
      stopListeningAndSend();
    } else if (phase === 'speaking') {
      stopAudioPlayback();
      setPhase('idle');
    }
  };

  useEffect(() => {
    if (!open) {
      hardStopAll();
    }
  }, [open, hardStopAll]);

  useEffect(() => {
    return () => {
      hardStopAll();
    };
  }, [hardStopAll]);

  if (!open) return null;

  const phaseTitle =
    phase === 'listening'
      ? `Listening... ${formatSeconds(recordSeconds)}`
      : phase === 'transcribing'
        ? 'Transcribing your question...'
        : phase === 'thinking'
          ? `Thinking (${subject})...`
          : phase === 'speaking'
            ? `${voice} is speaking...`
            : 'Ready for your question';

  const phaseHint =
    phase === 'listening'
      ? autoTurn
        ? 'Speak naturally — pauses send automatically, or tap Stop.'
        : 'Tap Stop when you finish speaking.'
      : phase === 'speaking'
        ? 'Tap Interrupt to stop speaking or ask a follow-up.'
        : phase === 'idle'
          ? 'Tap the microphone to start talking with your AI Tutor.'
          : 'Working on your spoken answer...';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="AI Tutor Voice Agent"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white flex items-center justify-center shrink-0">
              <Headphones className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                AI Tutor Voice Agent
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {subject} · {language}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              hardStopAll();
              onClose();
            }}
            aria-label="Close voice agent"
            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Center Voice Stage */}
        <div className="px-6 py-7 flex flex-col items-center text-center gap-5">
          {/* Interactive Mic Orb */}
          <button
            type="button"
            onClick={handlePrimaryClick}
            disabled={phase === 'transcribing' || phase === 'thinking'}
            aria-label={
              phase === 'listening'
                ? 'Stop recording and send'
                : phase === 'speaking'
                  ? 'Stop tutor audio'
                  : 'Start speaking'
            }
            className={`relative w-24 h-24 rounded-full flex items-center justify-center text-white shadow-lg transition-all focus:outline-none focus:ring-4 focus:ring-blue-500/30 disabled:cursor-wait ${
              phase === 'listening'
                ? 'bg-gradient-to-br from-rose-500 to-orange-500 scale-105'
                : phase === 'speaking'
                  ? 'bg-gradient-to-br from-violet-600 to-blue-600 scale-105'
                  : phase === 'thinking' || phase === 'transcribing'
                    ? 'bg-gradient-to-br from-slate-600 to-slate-700'
                    : 'bg-gradient-to-br from-blue-600 to-violet-600 hover:scale-105'
            }`}
          >
            {(phase === 'listening' || phase === 'speaking') && (
              <span
                className={`absolute inset-0 rounded-full animate-ping opacity-25 ${
                  phase === 'listening' ? 'bg-rose-400' : 'bg-violet-400'
                }`}
              />
            )}
            {phase === 'listening' ? (
              <Square className="w-8 h-8 fill-current relative z-10" />
            ) : phase === 'transcribing' || phase === 'thinking' ? (
              <Loader2 className="w-9 h-9 animate-spin relative z-10" />
            ) : phase === 'speaking' ? (
              <Volume2 className="w-9 h-9 relative z-10" />
            ) : (
              <Mic className="w-9 h-9 relative z-10" />
            )}
          </button>

          {/* Real Audio Level Bars */}
          <div className="h-8 flex items-center justify-center gap-1" aria-hidden="true">
            {levels.map((lvl, idx) => {
              const barHeight =
                phase === 'listening'
                  ? Math.round(6 + lvl * 24)
                  : phase === 'speaking'
                    ? 10 + ((idx * 7) % 14)
                    : 5;
              return (
                <span
                  key={idx}
                  className={`w-1 rounded-full transition-all duration-100 ${
                    phase === 'listening'
                      ? 'bg-rose-500'
                      : phase === 'speaking'
                        ? 'bg-violet-500 animate-pulse'
                        : 'bg-slate-200 dark:bg-slate-700'
                  }`}
                  style={{ height: `${barHeight}px` }}
                />
              );
            })}
          </div>

          <div className="space-y-1">
            <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {phaseTitle}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
              {phaseHint}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="w-full px-3.5 py-2.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 text-left flex items-start justify-between gap-2"
            >
              <span>{error}</span>
              <button type="button" onClick={() => setError('')} aria-label="Dismiss error" className="shrink-0">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Last Exchange Transcript */}
          {(lastTranscript || lastReply) && (
            <div className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 p-3.5 text-left space-y-2.5 max-h-40 overflow-y-auto">
              {lastTranscript && (
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                    You said
                  </p>
                  <p className="text-xs text-slate-800 dark:text-slate-200 mt-0.5 leading-relaxed">
                    {lastTranscript}
                  </p>
                </div>
              )}
              {lastReply && (
                <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/80">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-400">
                    {lastModel || 'AI Tutor'}
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed line-clamp-4">
                    {lastReply.replace(/[#*`]/g, '')}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-medium">Voice</span>
            <select
              value={voice}
              onChange={(e) => onVoiceChange(e.target.value as TutorVoiceName)}
              className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            >
              {TUTOR_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label} — {v.style}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoTurn((v) => !v)}
              className={`h-8 px-2.5 rounded-lg text-[11px] font-medium border transition-colors ${
                autoTurn
                  ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
              }`}
            >
              Hands-free: {autoTurn ? 'On' : 'Off'}
            </button>

            {phase === 'speaking' ? (
              <button
                type="button"
                onClick={() => {
                  stopAudioPlayback();
                  setPhase('idle');
                }}
                className="h-8 px-3 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium inline-flex items-center gap-1.5"
              >
                <VolumeX className="w-3.5 h-3.5" />
                Interrupt
              </button>
            ) : phase === 'listening' ? (
              <button
                type="button"
                onClick={() => {
                  discardRecordingRef.current = true;
                  stopListeningAndSend();
                  stopVisualizationAndTimer();
                  releaseStream();
                  setPhase('idle');
                }}
                className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
              >
                <MicOff className="w-3.5 h-3.5" />
                Cancel
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
