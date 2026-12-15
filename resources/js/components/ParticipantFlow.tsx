import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  LogOut,
  Music,
  Search,
  Sparkles,
  Users,
  VolumeX,
  Wifi,
  WifiOff,
  Clock,
  Award,
  HelpCircle,
  PauseCircle,
} from 'lucide-react';
import type {
  AppSettings,
  AudioAsset,
  AudioSlot,
  CharacterDialog,
  CodingGameConfig,
  GameResult,
  LeaderboardEntry,
  LiveSession,
  Participant,
  ParticipantQuizProgress,
  PresentationSlide,
  QuizAnswer,
  QuizQuestion,
  QuizSet,
  SessionMode,
  TrainingEvent,
} from '../shared/types';
import {
  bindParticipantSession,
  clearParticipantSession,
  enterParticipantQuiz,
  lookupEventWithParticipantsByAccessCode,
  restoreParticipantSession,
  setParticipantPresence,
  subscribeAudioAssets,
  subscribeCharacterDialogs,
  subscribeCodingGameConfig,
  subscribeLeaderboard,
  subscribeParticipantGameResults,
  subscribeParticipantQuizAnswers,
  subscribeParticipantQuizProgress,
  subscribeParticipants,
  subscribeQuestions,
  subscribeQuizzes,
  subscribeSession,
  subscribeSlides,
  verifyParticipantPin,
} from '../lib/firestoreService';
import {
  classifyParticipantLookupError,
  formatParticipantActionError,
} from '../shared/participantLookupError';
import { resolveActiveSlide } from '../shared/presentationHelpers';
import {
  DEMO_AUDIO_ASSETS,
  DEMO_DIALOGS,
  DEMO_EVENT,
  DEMO_EVENT_CODE,
  DEMO_LEADERBOARD,
  DEMO_PARTICIPANTS,
  DEMO_QUESTIONS,
  DEMO_QUIZ_SET,
  DEMO_SESSION,
  DEMO_SLIDES,
} from '../lib/demoSandbox';
import { VirtualHostsStage } from './VirtualHosts';
import { PresentationStage } from './PresentationStage';
import { QuizArena } from './QuizArena';
import { CodingGameView } from './CodingGameView';
import { LeaderboardView } from './LeaderboardView';
import { audioEngine } from '../lib/audioEngine';
import { useFeedback } from './ui/FeedbackProvider';

interface ParticipantFlowProps {
  appSettings: AppSettings;
  onBackToPortal: () => void;
  initialAccessCode?: string;
}

const STORAGE_KEY = 'nel_participant_session_v1';
const PREVIEW_STATE_KEY = 'nel_participant_preview_v1';

export function ParticipantFlow({
  appSettings,
  onBackToPortal,
  initialAccessCode = '',
}: ParticipantFlowProps) {
  const { notifySuccess, notifyError, notifyInfo, confirm } = useFeedback();
  const [step, setStep] = useState<'code' | 'select' | 'pin' | 'room'>('code');
  const [restoringSession, setRestoringSession] = useState<boolean>(() => !initialAccessCode);
  const [codeInput, setCodeInput] = useState(initialAccessCode);
  const [lookupError, setLookupError] = useState('');
  const [loading, setLoading] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Event & Participant State
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [activeEvent, setActiveEvent] = useState<TrainingEvent | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [selectedParticipant, setSelectedParticipant] = useState<Participant | null>(null);
  const [selectError, setSelectError] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  // Live Room State
  const [session, setSession] = useState<LiveSession | null>(null);
  const [slides, setSlides] = useState<PresentationSlide[]>([]);
  const [quizzes, setQuizzes] = useState<QuizSet[]>([]);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<QuizAnswer[]>([]);
  const [myQuizProgress, setMyQuizProgress] = useState<ParticipantQuizProgress | null>(null);
  const [participantQuestionIdx, setParticipantQuestionIdx] = useState(0);
  const [quizCompletedView, setQuizCompletedView] = useState(false);
  const [previewQuizProgress, setPreviewQuizProgress] = useState<ParticipantQuizProgress | null>(null);
  const quizEnterInFlightRef = useRef<string>('');
  const [gameConfig, setGameConfig] = useState<CodingGameConfig | null>(null);
  const [gameResults, setGameResults] = useState<GameResult[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [dialogs, setDialogs] = useState<CharacterDialog[]>([]);
  const [audioAssets, setAudioAssets] = useState<AudioAsset[]>([]);

  // Local audio toggle for participant
  const [localAudioOn, setLocalAudioOn] = useState(false);
  const [previewModeTab, setPreviewModeTab] = useState<SessionMode>(() => {
    try {
      const raw = window.sessionStorage.getItem(PREVIEW_STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { tab?: SessionMode };
        if (parsed.tab) return parsed.tab;
      }
    } catch {
      // Ignore storage errors
    }
    return 'presentation';
  });
  const [previewQuestionIdx, setPreviewQuestionIdx] = useState<number>(() => {
    try {
      const raw = window.sessionStorage.getItem(PREVIEW_STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { qIdx?: number };
        if (typeof parsed.qIdx === 'number') return parsed.qIdx;
      }
    } catch {
      // Ignore storage errors
    }
    return 0;
  });
  const [previewSlideIdx, setPreviewSlideIdx] = useState<number>(() => {
    try {
      const raw = window.sessionStorage.getItem(PREVIEW_STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { sIdx?: number };
        if (typeof parsed.sIdx === 'number') return parsed.sIdx;
      }
    } catch {
      // Ignore storage errors
    }
    return 0;
  });
  const [previewHostOverride, setPreviewHostOverride] = useState<{
    text: string;
    expression: LiveSession['hostExpression'];
  } | null>(null);

  useEffect(() => {
    if (!isPreviewMode) return;
    try {
      window.sessionStorage.setItem(
        PREVIEW_STATE_KEY,
        JSON.stringify({
          tab: previewModeTab,
          qIdx: previewQuestionIdx,
          sIdx: previewSlideIdx,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, [isPreviewMode, previewModeTab, previewQuestionIdx, previewSlideIdx]);

  // Network connectivity monitor
  useEffect(() => {
    const up = () => setIsOnline(true);
    const down = () => setIsOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  // Attempt session recovery on mount or handle initial code
  useEffect(() => {
    if (initialAccessCode) {
      setRestoringSession(false);
      handleLookupCode(initialAccessCode);
      return;
    }
    let cancelled = false;
    let savedParsed: {
      accessCode?: string;
      participantId?: string;
      isPreview?: boolean;
      step?: string;
    } | null = null;
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        savedParsed = JSON.parse(saved) as {
          accessCode?: string;
          participantId?: string;
          isPreview?: boolean;
          step?: string;
        };
        if (savedParsed.isPreview && savedParsed.accessCode === DEMO_EVENT_CODE) {
          if (savedParsed.participantId) {
            const part = DEMO_PARTICIPANTS.find((p) => p.id === savedParsed?.participantId);
            if (part) {
              enterPreviewRoom(part);
              setRestoringSession(false);
              return;
            }
          } else if (savedParsed.step === 'select') {
            setIsPreviewMode(true);
            setActiveEvent(DEMO_EVENT);
            setParticipants(DEMO_PARTICIPANTS);
            setStep('select');
            setRestoringSession(false);
            return;
          }
        }
      }
    } catch {
      // ignore storage failure
    }

    restoreParticipantSession()
      .then(async (restored) => {
        if (cancelled) return;
        if (restored) {
          setIsPreviewMode(false);
          setActiveEvent(restored.event);
          setSelectedParticipant(restored.participant);
          setStep('room');
          setParticipantPresence(restored.participant.id, true).catch(() => {});
          return;
        }
        if (savedParsed?.accessCode && savedParsed.step === 'select') {
          await handleLookupCode(savedParsed.accessCode);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setRestoringSession(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const enterPreviewRoom = (participant: Participant) => {
    setIsPreviewMode(true);
    setActiveEvent(DEMO_EVENT);
    setParticipants(DEMO_PARTICIPANTS);
    setSelectedParticipant(participant);
    setSession(DEMO_SESSION);
    setSlides(DEMO_SLIDES);
    setQuizzes([DEMO_QUIZ_SET]);
    setQuestions(DEMO_QUESTIONS);
    setLeaderboard(DEMO_LEADERBOARD);
    setDialogs(DEMO_DIALOGS);
    setAudioAssets(DEMO_AUDIO_ASSETS);
    const now = Date.now();
    setPreviewQuizProgress({
      eventId: DEMO_EVENT.id,
      quizId: DEMO_QUIZ_SET.id,
      participantId: participant.id,
      sessionStartedAtMs: now,
      questionStartedAtMs: { [DEMO_QUESTIONS[0].id]: now },
    });
    setStep('room');
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ accessCode: DEMO_EVENT_CODE, participantId: participant.id, isPreview: true })
    );
  };

  const handleLookupCode = async (rawCode: string) => {
    const clean = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    setLookupError('');
    if (clean.length < 4) {
      setLookupError('Masukkan kode kegiatan minimal 4 karakter.');
      return;
    }

    if (clean === DEMO_EVENT_CODE) {
      setIsPreviewMode(true);
      setActiveEvent(DEMO_EVENT);
      setParticipants(DEMO_PARTICIPANTS);
      setStep('select');
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ accessCode: DEMO_EVENT_CODE, isPreview: true, step: 'select' })
      );
      return;
    }

    setLoading(true);
    try {
      const { event: evt, participants: evtParticipants } =
        await lookupEventWithParticipantsByAccessCode(clean);
      if (!evt) {
        setLookupError('Kode kegiatan tidak ditemukan atau belum aktif.');
        return;
      }
      if (evt.status === 'draft') {
        setLookupError('Kegiatan ini masih berstatus draf dan belum dibuka oleh admin.');
        return;
      }
      setIsPreviewMode(false);
      setActiveEvent(evt);
      setParticipants(evtParticipants);
      setSelectError('');
      setStep('select');
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ accessCode: evt.accessCode, isPreview: false, step: 'select' })
      );
    } catch (err) {
      setLookupError(classifyParticipantLookupError(err, isOnline));
    } finally {
      setLoading(false);
    }
  };

  // Subscribe to live event data when bound in room (or fallback participant fetch if missing)
  useEffect(() => {
    if (!activeEvent || isPreviewMode) return;

    const unsubs: Array<() => void> = [];
    if ((step === 'select' || step === 'pin') && participants.length === 0) {
      unsubs.push(subscribeParticipants(activeEvent.id, setParticipants));
    }

    if (step === 'room' && selectedParticipant) {
      unsubs.push(subscribeSession(activeEvent.id, setSession));
      unsubs.push(subscribeSlides(activeEvent.id, setSlides));
      unsubs.push(subscribeQuizzes(activeEvent.id, setQuizzes));
      unsubs.push(subscribeQuestions(activeEvent.id, setQuestions));
      unsubs.push(
        subscribeParticipantQuizAnswers(activeEvent.id, selectedParticipant.id, setQuizAnswers)
      );
      unsubs.push(
        subscribeParticipantQuizProgress(activeEvent.id, selectedParticipant.id, setMyQuizProgress)
      );
      unsubs.push(subscribeCodingGameConfig(activeEvent.id, setGameConfig));
      unsubs.push(
        subscribeParticipantGameResults(activeEvent.id, selectedParticipant.id, setGameResults)
      );
      unsubs.push(subscribeLeaderboard(activeEvent.id, setLeaderboard));
      unsubs.push(subscribeCharacterDialogs(activeEvent.id, setDialogs));
      unsubs.push(subscribeAudioAssets(activeEvent.id, setAudioAssets));
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [activeEvent?.id, isPreviewMode, step, selectedParticipant?.id, participants.length]);

  const activeQuizId = useMemo(
    () => session?.activeQuizId || quizzes[0]?.id || questions[0]?.quizId || '',
    [session?.activeQuizId, quizzes, questions]
  );

  const activeQuiz = useMemo(
    () => quizzes.find((qz) => qz.id === activeQuizId) ?? null,
    [quizzes, activeQuizId]
  );

  const activeQuizQuestions = useMemo(
    () =>
      questions
        .filter((q) => !activeQuizId || q.quizId === activeQuizId)
        .sort((a, b) => a.orderIndex - b.orderIndex),
    [questions, activeQuizId]
  );

  // Reset question index, summary view & progress when active quiz changes or admin restarts the quiz
  const quizRunKey = activeQuizId
    ? `${activeQuizId}:${session?.quizChallengeToken ?? ''}`
    : '';
  const prevQuizRunKeyRef = useRef<string>('');
  useEffect(() => {
    const prev = prevQuizRunKeyRef.current;
    prevQuizRunKeyRef.current = quizRunKey;
    setParticipantQuestionIdx(0);
    setQuizCompletedView(false);
    quizEnterInFlightRef.current = '';
    if (prev && prev !== quizRunKey) {
      setMyQuizProgress(null);
    }
  }, [quizRunKey]);

  // Clamp participantQuestionIdx within available questions
  useEffect(() => {
    if (activeQuizQuestions.length > 0 && participantQuestionIdx >= activeQuizQuestions.length) {
      setParticipantQuestionIdx(Math.max(0, activeQuizQuestions.length - 1));
    }
  }, [activeQuizQuestions.length, participantQuestionIdx]);

  // Automatically record participant quiz entry / current question start time on server when quiz is open
  useEffect(() => {
    if (
      isPreviewMode ||
      step !== 'room' ||
      !activeEvent ||
      !selectedParticipant ||
      session?.mode !== 'quiz' ||
      session?.quizState !== 'open' ||
      !activeQuizId ||
      quizCompletedView
    ) {
      return;
    }

    const currentQ = activeQuizQuestions[participantQuestionIdx];
    if (!currentQ) return;

    const alreadyHasStart = Boolean(myQuizProgress?.questionStartedAtMs?.[currentQ.id]);
    if (alreadyHasStart) return;

    const key = `${activeQuizId}:${currentQ.id}:${session?.quizStartedAtMs || 0}`;
    if (quizEnterInFlightRef.current === key) return;
    quizEnterInFlightRef.current = key;

    enterParticipantQuiz({
      eventId: activeEvent.id,
      quizId: activeQuizId,
      participantId: selectedParticipant.id,
      questionId: currentQ.id,
    })
      .then((res) => {
        setMyQuizProgress(res.progress);
      })
      .catch(() => {})
      .finally(() => {
        if (quizEnterInFlightRef.current === key) {
          quizEnterInFlightRef.current = '';
        }
      });
  }, [
    isPreviewMode,
    step,
    activeEvent?.id,
    selectedParticipant?.id,
    session?.mode,
    session?.quizState,
    session?.quizStartedAtMs,
    activeQuizId,
    activeQuizQuestions,
    participantQuestionIdx,
    myQuizProgress,
    quizCompletedView,
  ]);

  // Adaptive music sync
  const currentMode: SessionMode = isPreviewMode
    ? previewModeTab
    : session?.mode ?? 'waiting';

  useEffect(() => {
    if (step !== 'room') {
      audioEngine.stopMusic();
      return;
    }

    const musicEnabled = localAudioOn && (session?.musicEnabled ?? true);
    audioEngine.setMusicEnabled(musicEnabled);
    audioEngine.setSfxEnabled(session?.sfxEnabled ?? true);

    if (!musicEnabled) {
      audioEngine.stopMusic();
      return;
    }

    const modeToSlot: Record<SessionMode, AudioSlot> = {
      waiting: 'opening',
      presentation: 'presentation',
      quiz: 'quiz',
      game: 'game',
      leaderboard: 'leaderboard',
      closing: 'closing',
    };
    const targetSlot = (session?.musicTrack as AudioSlot) || modeToSlot[currentMode];
    const asset = audioAssets.find((a) => a.slot === targetSlot);
    if (asset && !asset.enabled) {
      audioEngine.stopMusic();
      return;
    }

    const slotVolume = asset?.volume ?? appSettings.defaultMusicVolume ?? 0.25;
    const sfxVolume = appSettings.defaultSfxVolume ?? 0.65;
    audioEngine.setVolumes(slotVolume, sfxVolume);

    const customUrl =
      asset && (asset.sourceType === 'url' || asset.sourceType === 'upload')
        ? asset.audioUrl
        : undefined;
    audioEngine.playBackgroundTrack(targetSlot, customUrl);

    const unlockOnGesture = () => audioEngine.resumeIfNeeded();
    window.addEventListener('pointerdown', unlockOnGesture, { once: true });
    window.addEventListener('keydown', unlockOnGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnGesture);
      window.removeEventListener('keydown', unlockOnGesture);
    };
  }, [
    step,
    localAudioOn,
    currentMode,
    session?.musicEnabled,
    session?.sfxEnabled,
    session?.musicTrack,
    audioAssets,
    appSettings.defaultMusicVolume,
    appSettings.defaultSfxVolume,
  ]);

  useEffect(() => {
    return () => {
      audioEngine.stopMusic();
    };
  }, []);

  const filteredParticipants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return participants;
    return participants.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        p.institution.toLowerCase().includes(q) ||
        (p.city && p.city.toLowerCase().includes(q)) ||
        (p.groupName && p.groupName.toLowerCase().includes(q))
    );
  }, [participants, searchQuery]);

  const pageSize = 24;
  const totalPages = Math.max(1, Math.ceil(filteredParticipants.length / pageSize));
  const pagedParticipants = filteredParticipants.slice((page - 1) * pageSize, page * pageSize);

  const myQuizSummary = useMemo(() => {
    const participantId = selectedParticipant?.id ?? '';
    const qList = isPreviewMode ? questions : activeQuizQuestions;
    const qIds = new Set(qList.map((q) => q.id));
    const myAns = participantId
      ? quizAnswers.filter(
          (a) => a.participantId === participantId && qIds.has(a.questionId)
        )
      : [];
    const totalPoints = myAns.reduce((sum, a) => sum + a.totalPoints, 0);
    const correctCount = myAns.filter((a) => a.isCorrect).length;
    return {
      totalQuestions: qList.length,
      answeredCount: myAns.length,
      correctCount,
      totalPoints,
      answersByQuestion: new Map(myAns.map((a) => [a.questionId, a])),
      questions: qList,
    };
  }, [isPreviewMode, questions, activeQuizQuestions, quizAnswers, selectedParticipant?.id]);

  const handleSelectParticipant = async (participant: Participant) => {
    setSelectedParticipant(participant);
    setSelectError('');
    setPinInput('');
    setPinError('');

    if (!isPreviewMode && (activeEvent?.requirePin || participant.hasPin)) {
      setStep('pin');
      return;
    }

    if (isPreviewMode) {
      enterPreviewRoom(participant);
    } else if (activeEvent) {
      setLoading(true);
      try {
        await bindParticipantSession(activeEvent.id, participant.id);
        await setParticipantPresence(participant.id, true).catch(() => {});
        sessionStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            accessCode: activeEvent.accessCode,
            participantId: participant.id,
            isPreview: false,
          })
        );
        setStep('room');
        notifySuccess(
          'Berhasil Masuk Ruang Kegiatan',
          `Selamat mengikuti "${activeEvent.title}", ${participant.fullName}!`
        );
      } catch (err) {
        const msg = formatParticipantActionError(
          err,
          'Gagal mengikat sesi peserta. Silakan masukkan kode kegiatan ulang.'
        );
        setSelectError(msg);
        notifyError('Gagal Masuk Kegiatan', msg);
      } finally {
        setLoading(false);
      }
    }
  };

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedParticipant || !activeEvent) return;
    setPinError('');
    setLoading(true);
    try {
      const valid = await verifyParticipantPin(activeEvent.id, selectedParticipant.id, pinInput);
      if (!valid) {
        const msg = 'PIN peserta tidak sesuai. Periksa kembali PIN Anda.';
        setPinError(msg);
        notifyError('PIN Salah', msg);
        return;
      }
      await setParticipantPresence(selectedParticipant.id, true).catch(() => {});
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          accessCode: activeEvent.accessCode,
          participantId: selectedParticipant.id,
          isPreview: false,
        })
      );
      setStep('room');
      notifySuccess(
        'PIN Terverifikasi',
        `Selamat datang di "${activeEvent.title}", ${selectedParticipant.fullName}!`
      );
    } catch (err) {
      const msg = formatParticipantActionError(err, 'Gagal memverifikasi PIN. Coba lagi.');
      setPinError(msg);
      notifyError('Verifikasi PIN Gagal', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleLeaveRoom = async () => {
    const ok = await confirm({
      tone: 'warning',
      title: 'Keluar dari Ruang Kegiatan?',
      message: 'Anda akan keluar dari sesi live saat ini dan perlu memilih nama lagi jika ingin masuk kembali.',
      confirmLabel: 'Ya, Keluar',
      cancelLabel: 'Tetap di Ruang',
    });
    if (!ok) return;
    audioEngine.stopMusic();
    if (!isPreviewMode) {
      if (selectedParticipant) {
        await setParticipantPresence(selectedParticipant.id, false).catch(() => {});
      }
      await clearParticipantSession().catch(() => {});
    }
    sessionStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(PREVIEW_STATE_KEY);
    setStep('code');
    setSelectedParticipant(null);
    setActiveEvent(null);
    setQuestions([]);
    setQuizAnswers([]);
    setGameResults([]);
    notifyInfo('Keluar dari Ruang', 'Anda telah keluar dari ruang kegiatan.');
  };

  if (restoringSession) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-sm text-slate-600">
        Memulihkan sesi peserta...
      </div>
    );
  }

  // --- Step 1: Enter Event Code ---
  if (step === 'code') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col overflow-x-hidden">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 sm:py-4 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToPortal}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali ke Beranda
          </button>
          <div className="text-sm font-bold text-slate-900 truncate max-w-[200px] sm:max-w-xs">{appSettings.appName}</div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 shadow-sm">
            <h1 className="text-2xl font-bold text-slate-900">Masuk Ruang Kegiatan</h1>
            <p className="text-sm text-slate-600 mt-1.5">
              Masukkan kode kegiatan yang diberikan oleh panitia atau pemateri.
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleLookupCode(codeInput);
              }}
              className="mt-6 space-y-4"
            >
              <div>
                <label
                  htmlFor="event-access-code"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Kode Kegiatan
                </label>
                <input
                  id="event-access-code"
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  placeholder="Contoh: GTK2026"
                  maxLength={16}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 font-mono-nums text-lg tracking-wider uppercase focus:outline-none focus:ring-2 focus:ring-violet-600"
                />
              </div>

              {lookupError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
                  {lookupError}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-violet-700 text-white text-sm font-semibold hover:bg-violet-800 disabled:opacity-50 transition-colors"
              >
                {loading ? 'Memeriksa Kode...' : 'Lanjutkan'}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-200">
              <p className="text-xs text-slate-500 mb-2.5">
                Ingin mencoba simulasi tanpa kode kegiatan panitia?
              </p>
              <button
                type="button"
                onClick={() => {
                  setCodeInput(DEMO_EVENT_CODE);
                  handleLookupCode(DEMO_EVENT_CODE);
                }}
                className="w-full py-2.5 px-4 rounded-xl border border-blue-200 bg-blue-50 text-blue-800 text-xs font-semibold hover:bg-blue-100 transition-colors"
              >
                Buka Simulasi Pratinjau ({DEMO_EVENT_CODE})
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // --- Step 2: Select Participant Name ---
  if (step === 'select' && activeEvent) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col overflow-x-hidden">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 sm:py-4 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              if (!isPreviewMode) {
                clearParticipantSession().catch(() => {});
              }
              sessionStorage.removeItem(STORAGE_KEY);
              sessionStorage.removeItem(PREVIEW_STATE_KEY);
              setActiveEvent(null);
              setSelectError('');
              setStep('code');
            }}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" />
            Ganti Kode
          </button>
          <div className="text-xs font-mono-nums font-semibold text-violet-700">
            Kode: {activeEvent.accessCode}
          </div>
        </header>

        <main className="max-w-4xl w-full mx-auto p-4 sm:p-6 flex-1">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
              <div className="min-w-0">
                {isPreviewMode && (
                  <div className="text-xs font-semibold text-blue-700 mb-1">
                    Mode Pratinjau Lokal (Bukan Data Produksi)
                  </div>
                )}
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 break-words">
                  {activeEvent.title}
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Pilih nama Anda dari daftar peserta terdaftar ({participants.length} peserta).
                </p>
              </div>
            </div>

            {selectError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
                {selectError}
              </div>
            )}

            <div className="mt-5 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <label htmlFor="participant-search" className="sr-only">
                Cari nama atau instansi peserta
              </label>
              <input
                id="participant-search"
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari nama lengkap, instansi, atau kabupaten/kota..."
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-violet-600"
              />
            </div>

            {pagedParticipants.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                <Users className="w-8 h-8 mx-auto mb-2 text-slate-400" />
                Tidak ada nama peserta yang cocok dengan pencarian Anda.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5">
                {pagedParticipants.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectParticipant(p)}
                    className="text-left p-4 rounded-xl border border-slate-200 hover:border-violet-500 hover:bg-violet-50/40 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">
                        {p.fullName}
                      </div>
                      <div className="text-xs text-slate-600 truncate mt-0.5">
                        {p.institution}
                        {p.city ? ` · ${p.city}` : ''}
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-violet-700 shrink-0">
                      Pilih
                    </span>
                  </button>
                ))}
              </div>
            )}

            {totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-3 mt-6 pt-4 border-t border-slate-100 text-xs text-slate-600">
                <span>
                  Halaman {page} dari {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40"
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40"
                  >
                    Berikutnya
                  </button>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  // --- Step 3: PIN Verification ---
  if (step === 'pin' && selectedParticipant) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6 overflow-x-hidden">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 shadow-sm">
          <div className="w-11 h-11 rounded-xl bg-violet-50 text-violet-700 flex items-center justify-center mb-4">
            <KeyRound className="w-5 h-5" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Verifikasi PIN Peserta</h1>
          <p className="text-sm text-slate-600 mt-1 break-words">
            Masukkan PIN untuk <span className="font-semibold text-slate-900">{selectedParticipant.fullName}</span> ({selectedParticipant.institution}).
          </p>

          <form onSubmit={handleVerifyPin} className="mt-5 space-y-4">
            <div>
              <label htmlFor="participant-pin" className="block text-xs font-semibold text-slate-700 mb-1.5">
                PIN Peserta
              </label>
              <input
                id="participant-pin"
                type="password"
                inputMode="numeric"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Masukkan 4–12 digit PIN"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 font-mono-nums text-lg tracking-widest focus:outline-none focus:ring-2 focus:ring-violet-600"
              />
            </div>

            {pinError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
                {pinError}
              </div>
            )}

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-3">
              <button
                type="button"
                onClick={() => setStep('select')}
                className="px-4 py-3 rounded-xl border border-slate-200 text-sm font-medium text-slate-700"
              >
                Kembali
              </button>
              <button
                type="submit"
                disabled={loading || !pinInput.trim()}
                className="flex-1 min-w-[160px] py-3 rounded-xl bg-violet-700 text-white text-sm font-semibold hover:bg-violet-800 disabled:opacity-50"
              >
                {loading ? 'Memverifikasi...' : 'Masuk Ruang Kegiatan'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // --- Step 4: Live Participant Room ---
  if (!activeEvent || !selectedParticipant) return null;

  const { slide: activeSlide, index: activeSlideIndex } = isPreviewMode
    ? resolveActiveSlide(slides, undefined, previewSlideIdx)
    : resolveActiveSlide(slides, session?.activeSlideId, session?.activeSlideIndex);

  const effectiveQuestionIdx = isPreviewMode ? previewQuestionIdx : participantQuestionIdx;
  const activeQuestion =
    isPreviewMode
      ? questions[effectiveQuestionIdx] ?? questions[0] ?? null
      : activeQuizQuestions[effectiveQuestionIdx] ?? null;

  const myAnswer = activeQuestion
    ? quizAnswers.find(
        (a) => a.questionId === activeQuestion.id && a.participantId === selectedParticipant.id
      ) ?? null
    : null;

  const myLbEntry = leaderboard.find((l) => l.participantId === selectedParticipant.id);
  const openingDialog = dialogs.find((d) => d.cue === 'opening');
  const quizDialog = dialogs.find((d) => d.cue === 'before_quiz');
  const gameDialog = dialogs.find((d) => d.cue === 'coding_game');
  const lbDialog = dialogs.find((d) => d.cue === 'leaderboard');
  const closingDialog = dialogs.find((d) => d.cue === 'closing');

  let hostDialogPrimary =
    previewHostOverride?.text ||
    session?.hostDialogText ||
    openingDialog?.hostALine ||
    'Selamat datang di ruang pelatihan interaktif!';
  let hostDialogSecondary = previewHostOverride ? undefined : openingDialog?.hostBLine;
  let hostExpr = previewHostOverride?.expression || session?.hostExpression || 'idle';

  if (!previewHostOverride) {
    if (currentMode === 'presentation' && activeSlide?.hostDialog) {
      hostDialogPrimary = activeSlide.hostDialog;
      hostDialogSecondary = undefined;
      hostExpr = 'talking';
    } else if (currentMode === 'quiz' && quizDialog) {
      hostDialogPrimary = quizDialog.hostALine;
      hostDialogSecondary = quizDialog.hostBLine;
      hostExpr = 'encouraging';
    } else if (currentMode === 'game' && gameDialog) {
      hostDialogPrimary = gameDialog.hostALine;
      hostDialogSecondary = gameDialog.hostBLine;
      hostExpr = 'thinking';
    } else if (currentMode === 'leaderboard' && lbDialog) {
      hostDialogPrimary = lbDialog.hostALine;
      hostDialogSecondary = lbDialog.hostBLine;
      hostExpr = 'celebrating';
    } else if (currentMode === 'closing' && closingDialog) {
      hostDialogPrimary = closingDialog.hostALine;
      hostDialogSecondary = closingDialog.hostBLine;
      hostExpr = 'happy';
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col overflow-x-clip">
      {/* Clean Participant Top Bar */}
      <header className="bg-white border-b border-slate-200 px-3 sm:px-6 py-3 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-4">
          <div className="min-w-0 flex-1">
            <div className="text-sm sm:text-base font-bold text-slate-900 truncate">
              {selectedParticipant.fullName}
            </div>
            <div className="text-xs text-slate-500 flex items-center gap-1.5 sm:gap-2 truncate">
              <span className="truncate">{selectedParticipant.institution}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 shrink-0">
                {isOnline ? (
                  <>
                    <Wifi className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700 font-medium">Terhubung</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-rose-600" />
                    <span className="text-rose-700 font-medium">Terputus</span>
                  </>
                )}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <div className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900 font-mono-nums flex items-center gap-1 sm:gap-1.5 whitespace-nowrap">
              <Award className="w-4 h-4 text-amber-600 shrink-0" />
              {myLbEntry?.totalPoints ?? 0} Poin
            </div>

            <button
              type="button"
              onClick={() => setLocalAudioOn((v) => !v)}
              aria-label={localAudioOn ? 'Matikan musik latar' : 'Aktifkan musik latar'}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap ${
                localAudioOn
                  ? 'border-violet-200 bg-violet-50 text-violet-700'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              {localAudioOn ? <Music className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{localAudioOn ? 'Musik Aktif' : 'Musik Mati'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleLeaveRoom()}
              aria-label="Keluar dari kegiatan"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:text-rose-700 hover:border-rose-200 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto p-4 sm:p-6 space-y-5 flex-1">
        {/* Preview Mode Interactive Switcher (Clearly marked as simulation) */}
        {isPreviewMode && (
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-blue-900 font-medium">
              Mode Simulasi Pratinjau (<span className="font-mono-nums">{DEMO_EVENT_CODE}</span>) · Pilih aktivitas untuk mencoba seluruh fitur:
            </div>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-white rounded-lg border border-blue-200">
              {(
                [
                  { id: 'presentation', label: 'Presentasi' },
                  { id: 'quiz', label: 'Kuis Interaktif' },
                  { id: 'game', label: 'Coding Game' },
                  { id: 'leaderboard', label: 'Leaderboard' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setPreviewHostOverride(null);
                    setPreviewModeTab(tab.id);
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    previewModeTab === tab.id
                      ? 'bg-violet-700 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Virtual Hosts Companion */}
        <VirtualHostsStage
          hostAName={appSettings.hostAName}
          hostBName={appSettings.hostBName}
          speaker={session?.hostSpeaker ?? 'both'}
          expression={hostExpr}
          dialogText={hostDialogPrimary}
          secondaryDialogText={hostDialogSecondary}
          ttsRate={appSettings.defaultTtsRate ?? 1.0}
          compact
        />

        {/* Paused Banner */}
        {!isPreviewMode && session?.sessionStatus === 'paused' && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900 font-medium">
            Kegiatan sedang dijeda sementara oleh pemateri. Mohon tunggu hingga sesi dilanjutkan.
          </div>
        )}

        {/* Dynamic Activity Stage */}
        {currentMode === 'waiting' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 sm:p-14 text-center">
            <Clock className="w-10 h-10 text-violet-600 mx-auto mb-3" />
            <h1 className="text-2xl font-bold text-slate-900">
              Menunggu Pemateri Memulai Sesi
            </h1>
            <p className="text-sm text-slate-600 max-w-md mx-auto mt-2">
              Anda sudah terhubung ke kegiatan <span className="font-semibold text-slate-900">{activeEvent.title}</span>. Layar Anda akan berpindah otomatis mengikuti arahan pemateri.
            </p>
          </div>
        )}

        {currentMode === 'presentation' && (
          <div className="space-y-3">
            <PresentationStage
              slide={activeSlide}
              slideIndex={activeSlideIndex}
              totalSlides={slides.length}
              isLiveSynced={!isPreviewMode}
              canPrev={isPreviewMode && previewSlideIdx > 0}
              canNext={isPreviewMode && previewSlideIdx < slides.length - 1}
              onPrevSlide={
                isPreviewMode
                  ? () => setPreviewSlideIdx((i) => Math.max(0, i - 1))
                  : undefined
              }
              onNextSlide={
                isPreviewMode
                  ? () => setPreviewSlideIdx((i) => Math.min(slides.length - 1, i + 1))
                  : undefined
              }
            />
            {isPreviewMode && slides.length > 1 && (
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={previewSlideIdx <= 0}
                  onClick={() => setPreviewSlideIdx((i) => Math.max(0, i - 1))}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 disabled:opacity-40"
                >
                  Slide Sebelumnya
                </button>
                <button
                  type="button"
                  disabled={previewSlideIdx >= slides.length - 1}
                  onClick={() => setPreviewSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
                  className="px-3.5 py-2 rounded-lg bg-violet-700 text-white text-xs font-semibold disabled:opacity-40"
                >
                  Slide Berikutnya
                </button>
              </div>
            )}
          </div>
        )}

        {currentMode === 'quiz' && (
          <div className="space-y-3">
            {isPreviewMode && questions.length > 1 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-4 py-2.5">
                <span className="text-xs font-semibold text-slate-600">
                  Pilih Soal Simulasi ({previewQuestionIdx + 1}/{questions.length})
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {questions.map((q, idx) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setQuizCompletedView(false);
                        setPreviewQuestionIdx(idx);
                        setPreviewQuizProgress((prev) =>
                          prev
                            ? {
                                ...prev,
                                questionStartedAtMs: {
                                  ...prev.questionStartedAtMs,
                                  [q.id]: prev.questionStartedAtMs[q.id] ?? Date.now(),
                                },
                              }
                            : prev
                        );
                      }}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                        idx === previewQuestionIdx && !quizCompletedView
                          ? 'bg-violet-700 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      Soal {idx + 1}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {!isPreviewMode && session?.quizState === 'idle' ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
                <HelpCircle className="w-10 h-10 text-violet-600 mx-auto mb-3" />
                <h2 className="text-lg font-bold text-slate-900">Menunggu Kuis Dimulai</h2>
                <p className="text-sm text-slate-600 mt-1">
                  Pemateri akan segera membuka sesi kuis{activeQuiz ? ` "${activeQuiz.title}"` : ''}.
                </p>
              </div>
            ) : !isPreviewMode && session?.quizState === 'paused' ? (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-10 text-center space-y-2">
                <PauseCircle className="w-10 h-10 text-amber-600 mx-auto" />
                <h2 className="text-lg font-bold text-amber-950">
                  Kuis Dihentikan Sementara
                </h2>
                <p className="text-sm text-amber-900 max-w-md mx-auto">
                  Pemateri sedang menjeda sesi kuis. Mohon tunggu sebentar hingga kuis dilanjutkan kembali.
                </p>
              </div>
            ) : (!isPreviewMode && session?.quizState === 'closed') || quizCompletedView ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
                  <div>
                    <div className="text-xs font-semibold text-violet-700">
                      {!isPreviewMode && session?.quizState === 'closed'
                        ? 'Kuis Ditutup oleh Pemateri'
                        : 'Seluruh Soal Selesai Dikerjakan'}
                    </div>
                    <h2 className="text-xl font-bold text-slate-900 mt-0.5">
                      Ringkasan Hasil Kuis Anda
                    </h2>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="px-4 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                      <div className="text-[11px] font-semibold text-emerald-700">Benar</div>
                      <div className="text-lg font-extrabold font-mono-nums text-emerald-900">
                        {myQuizSummary.correctCount}/{myQuizSummary.totalQuestions}
                      </div>
                    </div>
                    <div className="px-4 py-2 rounded-xl bg-violet-50 border border-violet-200 text-center">
                      <div className="text-[11px] font-semibold text-violet-700">Total Poin</div>
                      <div className="text-lg font-extrabold font-mono-nums text-violet-900">
                        +{myQuizSummary.totalPoints}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {myQuizSummary.questions.map((q, idx) => {
                    const ans = myQuizSummary.answersByQuestion.get(q.id);
                    return (
                      <div
                        key={q.id}
                        className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-500">
                            Soal {idx + 1}
                          </div>
                          <div className="text-sm font-bold text-slate-900 break-words">{q.prompt}</div>
                          {ans && (
                            <div className="text-xs text-slate-600 mt-1 break-words">
                              Jawaban Anda: <span className="font-semibold">{ans.answer}</span>
                              {ans.correctAnswer && !ans.isCorrect && (
                                <span className="text-emerald-700 font-semibold">
                                  {' '}· Kunci: {ans.correctAnswer}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="shrink-0 text-left sm:text-right">
                          {ans ? (
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold font-mono-nums ${
                                ans.isCorrect
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {ans.isCorrect ? `+${ans.totalPoints} poin` : 'Belum tepat'}
                            </span>
                          ) : (
                            <span className="inline-flex px-2.5 py-1 rounded-lg bg-slate-200 text-slate-600 text-xs font-semibold">
                              Belum dijawab
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {isPreviewMode && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setQuizCompletedView(false);
                        setPreviewQuestionIdx(0);
                      }}
                      className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Tinjau Ulang Soal Simulasi
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <QuizArena
                eventId={activeEvent.id}
                session={
                  isPreviewMode
                    ? { ...DEMO_SESSION, quizState: 'open', quizStartedAtMs: Date.now() }
                    : session!
                }
                question={activeQuestion}
                questionIndex={effectiveQuestionIdx}
                totalQuestions={
                  isPreviewMode ? questions.length : activeQuizQuestions.length
                }
                participant={selectedParticipant}
                existingAnswer={myAnswer}
                durationMode={
                  isPreviewMode
                    ? DEMO_QUIZ_SET.durationMode || 'per_question'
                    : session?.quizDurationMode || activeQuiz?.durationMode || 'per_question'
                }
                sessionDurationSeconds={
                  isPreviewMode
                    ? DEMO_QUIZ_SET.sessionDurationSeconds || 120
                    : session?.quizSessionDurationSeconds ||
                      activeQuiz?.sessionDurationSeconds ||
                      180
                }
                quizProgress={isPreviewMode ? previewQuizProgress : myQuizProgress}
                isFirstQuestion={effectiveQuestionIdx === 0}
                hasNextQuestion={
                  effectiveQuestionIdx <
                  (isPreviewMode ? questions.length : activeQuizQuestions.length) - 1
                }
                onNextQuestion={() => {
                  const list = isPreviewMode ? questions : activeQuizQuestions;
                  const nextIdx = effectiveQuestionIdx + 1;
                  const nextQ = list[nextIdx];
                  if (!nextQ) {
                    setQuizCompletedView(true);
                    return;
                  }
                  if (isPreviewMode) {
                    setPreviewQuestionIdx(nextIdx);
                    setPreviewQuizProgress((prev) =>
                      prev
                        ? {
                            ...prev,
                            questionStartedAtMs: {
                              ...prev.questionStartedAtMs,
                              [nextQ.id]: prev.questionStartedAtMs[nextQ.id] ?? Date.now(),
                            },
                          }
                        : prev
                    );
                  } else {
                    setParticipantQuestionIdx(nextIdx);
                    enterParticipantQuiz({
                      eventId: activeEvent.id,
                      quizId: activeQuizId,
                      participantId: selectedParticipant.id,
                      questionId: nextQ.id,
                    })
                      .then((res) => setMyQuizProgress(res.progress))
                      .catch(() => {});
                  }
                }}
                onFinishQuiz={() => setQuizCompletedView(true)}
                isPreviewMode={isPreviewMode}
                previewQuestionMeta={
                  isPreviewMode
                    ? DEMO_QUESTIONS.find((dq) => dq.id === activeQuestion?.id)
                    : undefined
                }
                onPreviewAnswerRecorded={(ans) => {
                  setQuizAnswers((prev) => [...prev, ans]);
                  setLeaderboard((prev) => {
                    const found = prev.find((l) => l.participantId === selectedParticipant.id);
                    if (found) {
                      return prev.map((l) =>
                        l.participantId === selectedParticipant.id
                          ? {
                              ...l,
                              quizPoints: l.quizPoints + ans.totalPoints,
                              speedBonusTotal: l.speedBonusTotal + ans.speedBonus,
                              totalPoints: l.totalPoints + ans.totalPoints,
                            }
                          : l
                      );
                    }
                    return [
                      ...prev,
                      {
                        id: `demo-lb-${selectedParticipant.id}`,
                        eventId: activeEvent.id,
                        participantId: selectedParticipant.id,
                        fullName: selectedParticipant.fullName,
                        institution: selectedParticipant.institution,
                        quizPoints: ans.totalPoints,
                        speedBonusTotal: ans.speedBonus,
                        gamePoints: 0,
                        totalPoints: ans.totalPoints,
                      },
                    ];
                  });
                }}
                onHostReaction={(isCorrect) => {
                  if (isPreviewMode) {
                    setPreviewHostOverride({
                      text: isCorrect
                        ? 'Luar biasa! Jawaban Anda benar dan poin kecepatan sudah ditambahkan!'
                        : 'Belum tepat. Jangan menyerah, masih ada kesempatan berikutnya!',
                      expression: isCorrect ? 'celebrating' : 'encouraging',
                    });
                  }
                }}
              />
            )}
          </div>
        )}

        {currentMode === 'game' && (
          <CodingGameView
            eventId={activeEvent.id}
            participant={selectedParticipant}
            gameConfig={gameConfig}
            completedResults={gameResults}
            activeLevelId={session?.activeGameLevelId}
            isPreviewMode={isPreviewMode}
            onPreviewResultRecorded={(res) => {
              setGameResults((prev) => [...prev, res]);
              setLeaderboard((prev) => {
                const found = prev.find((l) => l.participantId === selectedParticipant.id);
                if (found) {
                  return prev.map((l) =>
                    l.participantId === selectedParticipant.id
                      ? {
                          ...l,
                          gamePoints: l.gamePoints + res.pointsAwarded,
                          totalPoints: l.totalPoints + res.pointsAwarded,
                        }
                      : l
                  );
                }
                return [
                  ...prev,
                  {
                    id: `demo-lb-${selectedParticipant.id}`,
                    eventId: activeEvent.id,
                    participantId: selectedParticipant.id,
                    fullName: selectedParticipant.fullName,
                    institution: selectedParticipant.institution,
                    quizPoints: 0,
                    speedBonusTotal: 0,
                    gamePoints: res.pointsAwarded,
                    totalPoints: res.pointsAwarded,
                  },
                ];
              });
            }}
            onHostReaction={(won) => {
              if (isPreviewMode) {
                setPreviewHostOverride({
                  text: won
                    ? 'Hebat! Algoritma blok Anda berhasil memandu robot mencapai tujuan!'
                    : 'Coba periksa kembali urutan belokan atau rintangan di jalur robot.',
                  expression: won ? 'celebrating' : 'encouraging',
                });
              }
            }}
          />
        )}

        {(currentMode === 'leaderboard' || (!isPreviewMode && session?.leaderboardVisible && currentMode !== 'quiz' && currentMode !== 'game')) && (
          <LeaderboardView
            entries={leaderboard}
            mode={session?.leaderboardMode ?? 'interim'}
            hideScoresTemporarily={session?.hideScoresTemporarily}
            currentParticipantId={selectedParticipant.id}
            allowProjector={false}
          />
        )}

        {currentMode === 'closing' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4">
            <Sparkles className="w-10 h-10 text-violet-700 mx-auto" />
            <h1 className="text-2xl font-bold text-slate-900">
              Kegiatan Pelatihan Telah Selesai
            </h1>
            <p className="text-sm text-slate-600 max-w-lg mx-auto">
              Terima kasih telah berpartisipasi aktif dalam <span className="font-semibold">{activeEvent.title}</span>.
            </p>
            <div className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-violet-50 border border-violet-200 text-violet-900 font-bold font-mono-nums">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              Total Skor Akhir Anda: {myLbEntry?.totalPoints ?? 0} Poin
            </div>
            {session?.leaderboardVisible && (
              <div className="mt-6 text-left">
                <LeaderboardView
                  entries={leaderboard}
                  mode="final"
                  currentParticipantId={selectedParticipant.id}
                  allowProjector={false}
                />
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
