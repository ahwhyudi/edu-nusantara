export type EventStatus = 'draft' | 'active' | 'paused' | 'finished';
export type SessionMode = 'waiting' | 'presentation' | 'quiz' | 'game' | 'leaderboard' | 'closing';
export type SessionStatus = 'idle' | 'live' | 'paused' | 'ended';
export type QuizState = 'idle' | 'countdown' | 'open' | 'paused' | 'closed';
export type QuizDurationMode = 'per_question' | 'per_session';
export type GameState = 'idle' | 'open' | 'closed';
export type SpeedFormula = 'linear' | 'tiered' | 'exponential';
export type QuestionType = 'multiple_choice' | 'true_false' | 'short_answer';

export type SlideTemplate =
  | 'cover'
  | 'intro'
  | 'main'
  | 'image_explain'
  | 'video'
  | 'discussion'
  | 'reflection'
  | 'conclusion';

export type SlideRenderMode = 'template' | 'image_slide';
export type ConversionEngine = 'pdfjs' | 'libreoffice' | 'xml_svg_fallback';

export type HostSpeaker = 'A' | 'B';
export type HostExpression =
  | 'idle'
  | 'talking'
  | 'happy'
  | 'surprised'
  | 'thinking'
  | 'celebrating'
  | 'encouraging';

export type AudioSlot =
  | 'opening'
  | 'presentation'
  | 'quiz'
  | 'countdown'
  | 'correct'
  | 'wrong'
  | 'game'
  | 'victory'
  | 'leaderboard'
  | 'closing';

export type DialogCue =
  | 'opening'
  | 'before_quiz'
  | 'correct_answer'
  | 'wrong_answer'
  | 'coding_game'
  | 'leaderboard'
  | 'closing';

export const SCHEMA_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  accessCodePattern: /^[A-Z0-9]+$/,
  hexColorPattern: /^#[0-9a-fA-F]{6}$/,
  appNameMax: 80,
  taglineMax: 160,
  eventTitleMax: 140,
  eventDescMax: 1000,
  accessCodeMin: 4,
  accessCodeMax: 16,
  participantNameMax: 120,
  institutionMax: 140,
  cityMax: 80,
  provinceMax: 80,
  groupMax: 60,
  slideTitleMax: 160,
  slideBodyMax: 4000,
  moduleTitleMax: 120,
  attachmentLabelMax: 120,
  deckTitleMax: 160,
  fileNameMax: 200,
  storagePathMax: 400,
  questionPromptMax: 600,
  answerMax: 300,
  explanationMax: 1000,
  dialogMax: 400,
} as const;

export type AdminRole = 'super_admin' | 'admin' | 'presenter';

export interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  createdAt?: unknown;
}

export interface AppSettings {
  appName: string;
  tagline: string;
  logoUrl?: string;
  primaryColor: string;
  hostAName: string;
  hostBName: string;
  defaultMusicVolume?: number;
  defaultSfxVolume?: number;
  defaultTtsRate?: number;
  updatedAt?: unknown;
}

export interface TrainingEvent {
  id: string;
  title: string;
  description: string;
  eventDate: string;
  accessCode: string;
  status: EventStatus;
  requirePin: boolean;
  ownerUid: string;
  participantCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Participant {
  id: string;
  eventId: string;
  participantCode: string;
  fullName: string;
  institution: string;
  city?: string;
  province?: string;
  groupName?: string;
  hasPin: boolean;
  isOnline: boolean;
  lastSeenAt?: unknown;
  createdAt?: unknown;
}

export type ParticipantSessionStatus = 'selecting' | 'bound';

export interface ParticipantSession {
  uid: string;
  eventId: string;
  accessCode: string;
  participantId: string;
  status: ParticipantSessionStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LiveSession {
  eventId: string;
  mode: SessionMode;
  sessionStatus: SessionStatus;
  activeSlideId?: string;
  activeSlideIndex?: number;
  activeQuizId?: string;
  activeQuestionId?: string;
  quizState: QuizState;
  quizStartedAtMs?: number;
  quizPausedAtMs?: number;
  quizChallengeToken?: string;
  quizSyncImmediate?: boolean;
  quizDurationMode?: QuizDurationMode;
  quizSessionDurationSeconds?: number;
  activeGameLevelId?: string;
  gameState?: GameState;
  leaderboardVisible: boolean;
  leaderboardMode: 'interim' | 'final';
  hideScoresTemporarily?: boolean;
  hostSpeaker?: 'A' | 'B' | 'both';
  hostExpression?: HostExpression;
  hostDialogText?: string;
  musicTrack?: string;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  updatedAt?: unknown;
}

export interface PresentationSlide {
  id: string;
  eventId: string;
  orderIndex: number;
  template: SlideTemplate;
  renderMode?: SlideRenderMode;
  title: string;
  subtitle?: string;
  bodyText: string;
  imageUrl?: string;
  thumbnailUrl?: string;
  videoUrl?: string;
  bgColor: string;
  textColor?: string;
  moduleTitle?: string;
  sourceDeckId?: string;
  pageNumber?: number;
  aspectRatio?: number;
  attachmentLabel?: string;
  attachmentUrl?: string;
  presenterNotes?: string;
  hostDialog?: string;
  hostSpeaker?: HostSpeaker;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PresentationDeck {
  id: string;
  eventId: string;
  title: string;
  fileName: string;
  fileType: 'pdf' | 'pptx';
  fileSizeBytes: number;
  originalFileUrl: string;
  storagePath: string;
  conversionEngine: ConversionEngine;
  pageCount: number;
  published: boolean;
  uploadedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface QuizSet {
  id: string;
  eventId: string;
  title: string;
  description?: string;
  speedFormula: SpeedFormula;
  durationMode?: QuizDurationMode;
  sessionDurationSeconds?: number;
  createdAt?: unknown;
}

export interface ParticipantQuizProgress {
  eventId: string;
  quizId: string;
  participantId: string;
  sessionStartedAtMs: number;
  questionStartedAtMs: Record<string, number>;
}

export interface QuizQuestion {
  id: string;
  eventId: string;
  quizId: string;
  orderIndex: number;
  type: QuestionType;
  prompt: string;
  options: string[];
  imageUrl?: string;
  durationSeconds: number;
  basePoints: number;
  maxSpeedBonus: number;
  speedFormula: SpeedFormula;
  createdAt?: unknown;
}

export interface QuizQuestionKey {
  eventId: string;
  questionId: string;
  correctAnswer: string;
  explanation: string;
  updatedAt?: unknown;
}

export interface QuizAnswer {
  id: string;
  eventId: string;
  quizId: string;
  questionId: string;
  participantId: string;
  participantName: string;
  answer: string;
  isCorrect: boolean;
  basePoints: number;
  speedBonus: number;
  totalPoints: number;
  responseMs: number;
  verificationSig: string;
  submittedAt?: unknown;
  correctAnswer?: string;
  explanation?: string;
}

export interface CodingGameConfig {
  id: string;
  eventId: string;
  enabledLevels: string[];
  baseLevelPoints: number;
  efficiencyBonus: number;
  updatedAt?: unknown;
}

export interface GameResult {
  id: string;
  eventId: string;
  levelId: string;
  participantId: string;
  participantName: string;
  blocksUsed: number;
  stepsExecuted: number;
  elapsedMs: number;
  stars: number;
  pointsAwarded: number;
  verificationSig: string;
  completedAt?: unknown;
}

export interface LeaderboardEntry {
  id: string;
  eventId: string;
  participantId: string;
  fullName: string;
  institution: string;
  quizPoints: number;
  speedBonusTotal: number;
  gamePoints: number;
  totalPoints: number;
  previousRank?: number;
  updatedAt?: unknown;
}

export interface AudioAsset {
  id: string;
  eventId: string;
  slot: AudioSlot;
  title: string;
  sourceType: 'synth' | 'url' | 'upload';
  audioUrl?: string;
  storagePath?: string;
  volume: number;
  enabled: boolean;
  updatedAt?: unknown;
}

export interface CharacterDialog {
  id: string;
  eventId: string;
  cue: DialogCue;
  hostALine: string;
  hostBLine?: string;
  updatedAt?: unknown;
}
