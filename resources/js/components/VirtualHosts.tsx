import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, RotateCcw } from 'lucide-react';
import type { HostExpression, HostSpeaker } from '../shared/types';
import { ttsEngine } from '../lib/ttsEngine';
import { audioEngine } from '../lib/audioEngine';

interface AvatarProps {
  variant: HostSpeaker;
  name: string;
  expression: HostExpression;
  isSpeaking: boolean;
  mouthOpen: number; // 0 = closed, 1 = small, 2 = wide
  compact?: boolean;
}

function HostSvgCharacter({
  variant,
  name,
  expression,
  isSpeaking,
  mouthOpen,
  compact = false,
}: AvatarProps) {
  const isHostA = variant === 'A';
  const sizeClass = compact ? 'w-16 h-16' : 'w-24 h-24 sm:w-28 sm:h-28';
  const motionClass =
    expression === 'celebrating'
      ? 'animate-host-celebrate'
      : 'animate-host-idle';

  const eyeY = expression === 'happy' || expression === 'celebrating' ? 43 : 44;
  const browOffset =
    expression === 'surprised'
      ? -3
      : expression === 'thinking'
      ? -2
      : expression === 'encouraging'
      ? -1
      : 0;

  const renderMouth = () => {
    if (isSpeaking && mouthOpen > 0) {
      return mouthOpen === 2 ? (
        <ellipse cx="50" cy="60" rx="5.5" ry="4.5" fill="#7F1D1D" />
      ) : (
        <ellipse cx="50" cy="60" rx="4" ry="2.5" fill="#7F1D1D" />
      );
    }
    if (expression === 'happy' || expression === 'celebrating') {
      return (
        <path
          d="M 43 58 Q 50 65 57 58"
          fill="none"
          stroke="#7F1D1D"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      );
    }
    if (expression === 'surprised') {
      return <circle cx="50" cy="60" r="3.2" fill="#7F1D1D" />;
    }
    if (expression === 'thinking') {
      return (
        <path
          d="M 45 60 Q 50 58 55 60"
          fill="none"
          stroke="#7F1D1D"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      );
    }
    return (
      <path
        d="M 44 59 Q 50 63 56 59"
        fill="none"
        stroke="#7F1D1D"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    );
  };

  return (
    <div className="flex flex-col items-center shrink-0">
      <div className={`${sizeClass} ${motionClass} relative`}>
        <svg
          viewBox="0 0 100 100"
          role="img"
          aria-label={`Karakter Virtual ${name}`}
          className="w-full h-full drop-shadow-sm"
        >
          {/* Backdrop Aura */}
          <circle
            cx="50"
            cy="50"
            r="46"
            fill={isHostA ? '#EDE9FE' : '#DBEAFE'}
            stroke={isHostA ? '#7C3AED' : '#2563EB'}
            strokeWidth="2"
          />

          {/* Shoulders / Suit */}
          <path
            d="M 20 92 C 22 72 34 68 50 68 C 66 68 78 72 80 92 Z"
            fill={isHostA ? '#5B21B6' : '#1D4ED8'}
          />
          {/* Inner Shirt / Collar */}
          <path d="M 41 68 L 50 82 L 59 68 Z" fill="#FFFFFF" />
          {/* Tie or Gold Pin */}
          {isHostA ? (
            <path d="M 48.5 72 L 50 84 L 51.5 72 Z" fill="#EAB308" />
          ) : (
            <circle cx="62" cy="79" r="3" fill="#EAB308" />
          )}

          {/* Neck */}
          <rect x="44" y="60" width="12" height="10" rx="4" fill="#F1C29B" />

          {/* Hijab / Hair Back for Host B */}
          {!isHostA && (
            <path
              d="M 25 46 C 24 22 36 16 50 16 C 64 16 76 22 75 46 C 75 62 68 72 62 72 L 38 72 C 32 72 25 62 25 46 Z"
              fill="#1E3A8A"
            />
          )}

          {/* Ears for Host A */}
          {isHostA && (
            <>
              <circle cx="29" cy="47" r="4" fill="#E6B089" />
              <circle cx="71" cy="47" r="4" fill="#E6B089" />
            </>
          )}

          {/* Face */}
          <ellipse cx="50" cy="46" rx="20" ry="22" fill="#F5CBA7" />

          {/* Hair for Host A */}
          {isHostA && (
            <path
              d="M 29 42 C 29 22 40 16 52 17 C 64 18 71 25 71 42 C 67 32 58 29 46 30 C 37 31 32 36 29 42 Z"
              fill="#1E293B"
            />
          )}

          {/* Inner Hijab Frame for Host B */}
          {!isHostA && (
            <path
              d="M 31 44 C 31 27 40 22 50 22 C 60 22 69 27 69 44 C 66 34 59 30 50 30 C 41 30 34 34 31 44 Z"
              fill="#3B82F6"
            />
          )}

          {/* Eyebrows */}
          <path
            d={`M 37 ${38 + browOffset} Q 41 ${36 + browOffset} 45 ${38 + browOffset}`}
            fill="none"
            stroke="#1E293B"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d={`M 55 ${38 + browOffset} Q 59 ${36 + browOffset} 63 ${38 + browOffset}`}
            fill="none"
            stroke="#1E293B"
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Eyes */}
          {expression === 'happy' || expression === 'celebrating' ? (
            <>
              <path
                d="M 38 45 Q 41.5 41 45 45"
                fill="none"
                stroke="#0F172A"
                strokeWidth="2.3"
                strokeLinecap="round"
              />
              <path
                d="M 55 45 Q 58.5 41 62 45"
                fill="none"
                stroke="#0F172A"
                strokeWidth="2.3"
                strokeLinecap="round"
              />
            </>
          ) : (
            <>
              <circle cx="41.5" cy={eyeY} r="3" fill="#0F172A" />
              <circle cx="42.5" cy={eyeY - 1} r="1" fill="#FFFFFF" />
              <circle cx="58.5" cy={eyeY} r="3" fill="#0F172A" />
              <circle cx="59.5" cy={eyeY - 1} r="1" fill="#FFFFFF" />
            </>
          )}

          {/* Glasses for Host A */}
          {isHostA && (
            <g stroke="#334155" strokeWidth="1.5" fill="none">
              <rect x="35.5" y="40.5" width="12" height="8" rx="2.5" />
              <rect x="52.5" y="40.5" width="12" height="8" rx="2.5" />
              <line x1="47.5" y1="44" x2="52.5" y2="44" />
            </g>
          )}

          {/* Subtle Cheek Blush */}
          <ellipse cx="36" cy="52" rx="3.5" ry="2" fill="#FDA4AF" opacity="0.55" />
          <ellipse cx="64" cy="52" rx="3.5" ry="2" fill="#FDA4AF" opacity="0.55" />

          {/* Mouth */}
          {renderMouth()}

          {/* Thinking / Encouraging / Celebrating Accent */}
          {expression === 'thinking' && (
            <g fill="#2563EB">
              <circle cx="81" cy="24" r="2.2" />
              <circle cx="86" cy="18" r="3" />
            </g>
          )}
          {expression === 'celebrating' && (
            <g fill="#EAB308">
              <polygon points="18,22 20,27 25,27 21,30 22,35 18,32 14,35 15,30 11,27 16,27" />
              <polygon points="82,20 83.5,24 88,24 84.5,26.5 85.5,30.5 82,28 78.5,30.5 79.5,26.5 76,24 80.5,24" />
            </g>
          )}
        </svg>
      </div>
      <span className="mt-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap">
        {name}
      </span>
    </div>
  );
}

interface VirtualHostsStageProps {
  hostAName: string;
  hostBName: string;
  speaker: 'A' | 'B' | 'both';
  expression: HostExpression;
  dialogText: string;
  secondaryDialogText?: string;
  ttsRate?: number;
  autoSpeak?: boolean;
  compact?: boolean;
}

export function VirtualHostsStage({
  hostAName,
  hostBName,
  speaker,
  expression,
  dialogText,
  secondaryDialogText,
  ttsRate = 1.0,
  autoSpeak = true,
  compact = false,
}: VirtualHostsStageProps) {
  const [muted, setMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [activeSpeaker, setActiveSpeaker] = useState<HostSpeaker>(speaker === 'B' ? 'B' : 'A');
  const [mouthFrame, setMouthFrame] = useState(0);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  const playbackSeqRef = useRef(0);
  const latestRef = useRef({
    muted,
    ttsRate,
    speaker,
    dialogText,
    secondaryDialogText,
  });
  latestRef.current = {
    muted,
    ttsRate,
    speaker,
    dialogText,
    secondaryDialogText,
  };

  const speakCurrent = useCallback((textToSpeak: string, targetSpeaker: HostSpeaker) => {
    const current = latestRef.current;
    if (current.muted || !textToSpeak.trim()) return;

    const seq = ++playbackSeqRef.current;
    setActiveSpeaker(targetSpeaker);
    audioEngine.duckForSpeech(true);

    const handleBlocked = () => {
      if (playbackSeqRef.current !== seq) return;
      setIsSpeaking(false);
      setMouthFrame(0);
      audioEngine.duckForSpeech(false);
      setAutoplayBlocked(true);
    };

    ttsEngine.speak(
      textToSpeak,
      targetSpeaker,
      { enabled: !current.muted, rate: current.ttsRate, volume: 0.9 },
      {
        onStart: () => {
          if (playbackSeqRef.current !== seq) return;
          setAutoplayBlocked(false);
          setIsSpeaking(true);
        },
        onBoundary: () => {
          if (playbackSeqRef.current !== seq) return;
          setMouthFrame((prev) => (prev === 1 ? 2 : 1));
        },
        onBlocked: handleBlocked,
        onEnd: () => {
          if (playbackSeqRef.current !== seq) return;
          setIsSpeaking(false);
          setMouthFrame(0);
          const fresh = latestRef.current;
          if (
            !fresh.muted &&
            fresh.secondaryDialogText?.trim() &&
            targetSpeaker === 'A' &&
            fresh.speaker === 'both'
          ) {
            setActiveSpeaker('B');
            ttsEngine.speak(
              fresh.secondaryDialogText,
              'B',
              { enabled: !fresh.muted, rate: fresh.ttsRate, volume: 0.9 },
              {
                onStart: () => {
                  if (playbackSeqRef.current !== seq) return;
                  setAutoplayBlocked(false);
                  setIsSpeaking(true);
                },
                onBoundary: () => {
                  if (playbackSeqRef.current !== seq) return;
                  setMouthFrame((prev) => (prev === 1 ? 2 : 1));
                },
                onBlocked: handleBlocked,
                onEnd: () => {
                  if (playbackSeqRef.current !== seq) return;
                  setIsSpeaking(false);
                  setMouthFrame(0);
                  audioEngine.duckForSpeech(false);
                },
              }
            );
          } else {
            audioEngine.duckForSpeech(false);
          }
        },
      }
    );
  }, []);

  useEffect(() => {
    if (!autoSpeak || muted || !dialogText.trim()) {
      playbackSeqRef.current += 1;
      ttsEngine.stop();
      setIsSpeaking(false);
      setMouthFrame(0);
      setAutoplayBlocked(false);
      audioEngine.duckForSpeech(false);
      return;
    }

    const timer = window.setTimeout(() => {
      speakCurrent(dialogText, speaker === 'B' ? 'B' : 'A');
    }, 60);

    return () => {
      window.clearTimeout(timer);
      playbackSeqRef.current += 1;
      ttsEngine.stop();
      audioEngine.duckForSpeech(false);
    };
  }, [dialogText, secondaryDialogText, autoSpeak, speaker, muted, speakCurrent]);

  // If browser autoplay policy blocked speech before any user gesture,
  // automatically unlock and speak on the very first click/tap/keypress anywhere.
  useEffect(() => {
    if (!autoplayBlocked || muted || !dialogText.trim()) return;

    const resumeOnGesture = () => {
      setAutoplayBlocked(false);
      const fresh = latestRef.current;
      if (!fresh.muted && fresh.dialogText.trim()) {
        speakCurrent(fresh.dialogText, fresh.speaker === 'B' ? 'B' : 'A');
      }
    };

    window.addEventListener('pointerdown', resumeOnGesture, { once: true, capture: true });
    window.addEventListener('keydown', resumeOnGesture, { once: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', resumeOnGesture, { capture: true });
      window.removeEventListener('keydown', resumeOnGesture, { capture: true });
    };
  }, [autoplayBlocked, muted, dialogText, speakCurrent]);

  const toggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    if (nextMuted) {
      playbackSeqRef.current += 1;
      ttsEngine.stop();
      setIsSpeaking(false);
      setMouthFrame(0);
      setAutoplayBlocked(false);
      audioEngine.duckForSpeech(false);
    }
  };

  const speakerLabel =
    speaker === 'B' ? hostBName : speaker === 'both' ? `${hostAName} & ${hostBName}` : hostAName;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row items-center gap-4 md:gap-6 overflow-hidden">
      <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 shrink-0">
        <HostSvgCharacter
          variant="A"
          name={hostAName}
          expression={speaker === 'B' ? 'idle' : expression}
          isSpeaking={isSpeaking && activeSpeaker === 'A'}
          mouthOpen={isSpeaking && activeSpeaker === 'A' ? mouthFrame : 0}
          compact={compact}
        />
        <HostSvgCharacter
          variant="B"
          name={hostBName}
          expression={speaker === 'A' ? 'idle' : expression}
          isSpeaking={isSpeaking && activeSpeaker === 'B'}
          mouthOpen={isSpeaking && activeSpeaker === 'B' ? mouthFrame : 0}
          compact={compact}
        />
      </div>

      <div className="flex-1 min-w-0 w-full">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="text-xs font-semibold text-violet-700 truncate min-w-0">
            {speakerLabel}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => speakCurrent(dialogText, speaker === 'B' ? 'B' : 'A')}
              disabled={muted}
              aria-label="Ulangi dialog suara"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Ulangi
            </button>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Aktifkan suara pemandu' : 'Bisukan suara pemandu'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap ${
                muted
                  ? 'border-slate-200 bg-slate-100 text-slate-600'
                  : 'border-violet-200 bg-violet-50 text-violet-700'
              }`}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              {muted ? 'Suara Mati' : 'Suara Aktif'}
            </button>
          </div>
        </div>

        <p className="text-sm sm:text-base text-slate-800 leading-relaxed font-medium break-words">
          “{dialogText}”
        </p>
        {secondaryDialogText && (
          <p className="text-sm text-blue-800 mt-1.5 leading-relaxed break-words">
            {hostBName}: “{secondaryDialogText}”
          </p>
        )}
        {autoplayBlocked && !muted && (
          <button
            type="button"
            onClick={() => speakCurrent(dialogText, speaker === 'B' ? 'B' : 'A')}
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-violet-700 hover:text-violet-900"
          >
            <Volume2 className="w-3.5 h-3.5" />
            Browser menunda suara otomatis — ketuk di mana saja untuk langsung memutar suara pemandu.
          </button>
        )}
      </div>
    </div>
  );
}
