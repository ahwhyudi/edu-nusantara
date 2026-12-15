import type {
  AdminRole,
  AdminUser,
  AppSettings,
  AudioAsset,
  AudioSlot,
  CharacterDialog,
  CodingGameConfig,
  ConversionEngine,
  DialogCue,
  GameResult,
  LeaderboardEntry,
  LiveSession,
  Participant,
  ParticipantQuizProgress,
  ParticipantSession,
  PresentationDeck,
  PresentationSlide,
  QuizAnswer,
  QuizDurationMode,
  QuizQuestion,
  QuizQuestionKey,
  QuizSet,
  TrainingEvent,
} from '../shared/types';
import {
  computeReorderedSlides,
  getNextSlideOrderIndex,
} from '../shared/presentationHelpers';
import type { ParsedParticipantRow } from '../shared/participantParser';
import type { CommandBlock } from '../shared/codingGameEngine';
import { apiFetch, getCachedBootSettings, getLaravelBootUser, type User } from './firebase';

export function makeSafeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  appName: 'NusantaraEdu Live',
  tagline: 'Platform Pelatihan Guru Interaktif & Gamifikasi Real-Time',
  logoUrl: '',
  primaryColor: '#6D28D9',
  hostAName: 'Kak Raka',
  hostBName: 'Bu Nadia',
  defaultMusicVolume: 0.25,
  defaultSfxVolume: 0.65,
  defaultTtsRate: 1.0,
};

export const DEFAULT_DIALOGS: Array<{ cue: DialogCue; hostALine: string; hostBLine: string }> = [
  {
    cue: 'opening',
    hostALine: 'Halo, Bapak dan Ibu Guru! Selamat datang di kegiatan pelatihan hari ini.',
    hostBLine: 'Sudah siap belajar, bermain, dan mengumpulkan poin?',
  },
  {
    cue: 'before_quiz',
    hostALine: 'Perhatikan pertanyaannya dengan baik. Jawab dengan benar dan jangan lupa perhatikan waktu!',
    hostBLine: 'Semakin cepat dan tepat, semakin besar peluang mendapatkan poin tambahan!',
  },
  {
    cue: 'correct_answer',
    hostALine: 'Luar biasa! Jawaban Anda benar!',
    hostBLine: 'Pertahankan! Poin Anda terus bertambah!',
  },
  {
    cue: 'wrong_answer',
    hostALine: 'Belum tepat. Jangan menyerah, masih ada kesempatan berikutnya!',
    hostBLine: 'Mari simak pembahasan singkat agar makin paham!',
  },
  {
    cue: 'coding_game',
    hostALine: 'Waktunya tantangan Coding Game! Susun blok perintah untuk memandu robot menuju tujuan.',
    hostBLine: 'Gunakan blok seefisien mungkin untuk meraih tiga bintang dan poin maksimal!',
  },
  {
    cue: 'leaderboard',
    hostALine: 'Berikut adalah peringkat sementara peserta!',
    hostBLine: 'Persaingan semakin seru. Siapa yang akan menjadi juara?',
  },
  {
    cue: 'closing',
    hostALine: 'Terima kasih atas partisipasi aktif Bapak dan Ibu Guru hebat hari ini!',
    hostBLine: 'Sampai jumpa pada sesi pelatihan inspiratif berikutnya!',
  },
];

export const DEFAULT_AUDIO_SLOTS: Array<{ slot: AudioSlot; title: string }> = [
  { slot: 'opening', title: 'Musik Pembukaan Semangat' },
  { slot: 'presentation', title: 'Musik Latar Presentasi Tenang' },
  { slot: 'quiz', title: 'Musik Kompetisi Kuis' },
  { slot: 'countdown', title: 'Efek Hitung Mundur' },
  { slot: 'correct', title: 'Efek Jawaban Benar' },
  { slot: 'wrong', title: 'Efek Jawaban Kurang Tepat' },
  { slot: 'game', title: 'Musik Tantangan Coding Game' },
  { slot: 'victory', title: 'Efek Kemenangan' },
  { slot: 'leaderboard', title: 'Musik Pengumuman Peringkat' },
  { slot: 'closing', title: 'Musik Penutupan Hangat' },
];

// ---------------------------------------------------------------------------
// Shared Event Polling Hub (batches all subscribe* calls into 1 HTTP request)
// ---------------------------------------------------------------------------
interface RoomCachePayload {
  unchanged?: boolean;
  version?: number;
  participants?: Participant[];
  session?: LiveSession | null;
  slides?: PresentationSlide[];
  decks?: PresentationDeck[];
  quizzes?: QuizSet[];
  questions?: QuizQuestion[];
  questionKeys?: Record<string, QuizQuestionKey>;
  quizAnswers?: QuizAnswer[];
  gameConfig?: CodingGameConfig | null;
  gameResults?: GameResult[];
  myGameResults?: GameResult[];
  myQuizAnswers?: QuizAnswer[];
  myQuizProgress?: ParticipantQuizProgress | null;
  leaderboard?: LeaderboardEntry[];
  dialogs?: CharacterDialog[];
  audioAssets?: AudioAsset[];
}

interface EventHub {
  timer: ReturnType<typeof setInterval> | null;
  listeners: Set<(data: RoomCachePayload) => void>;
  lastData: RoomCachePayload | null;
  version: number | null;
  participantId: string | null;
  inFlight: boolean;
  pendingRefresh: boolean;
}

const eventHubs = new Map<string, EventHub>();
const adminEventListeners = new Set<(events: TrainingEvent[]) => void>();
const appSettingsListeners = new Set<(settings: AppSettings) => void>();
let lastAdminEventsVersion: number | null = null;
let lastAdminEventsList: TrainingEvent[] | null = null;
let visibilityBound = false;
let backgroundPollingPauseDepth = 0;

export function setBackgroundPollingPaused(paused: boolean): void {
  if (paused) {
    backgroundPollingPauseDepth += 1;
  } else {
    backgroundPollingPauseDepth = Math.max(0, backgroundPollingPauseDepth - 1);
  }
}

function ensureVisibilityListener() {
  if (visibilityBound || typeof document === 'undefined') return;
  visibilityBound = true;
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && backgroundPollingPauseDepth === 0) {
      refreshAllActiveHubs(false);
    }
  });
}

async function fetchHubData(eventId: string, force = false) {
  const hub = eventHubs.get(eventId);
  if (!hub || hub.listeners.size === 0) return;
  if (hub.inFlight) {
    if (force) hub.pendingRefresh = true;
    return;
  }
  if (!force && backgroundPollingPauseDepth > 0) return;
  if (!force && typeof document !== 'undefined' && document.hidden) return;
  hub.inFlight = true;
  hub.pendingRefresh = false;
  try {
    const isAdmin = Boolean(getLaravelBootUser());
    const sinceParam =
      !force && hub.version !== null ? `sinceVersion=${hub.version}` : '';
    let data: RoomCachePayload;
    if (isAdmin && !hub.participantId) {
      const qs = sinceParam ? `?${sinceParam}` : '';
      data = await apiFetch<RoomCachePayload>(`/app-api/admin/events/${eventId}/bundle${qs}`);
    } else {
      const parts: string[] = [];
      if (hub.participantId) {
        parts.push(`participant_id=${encodeURIComponent(hub.participantId)}`);
      }
      if (sinceParam) parts.push(sinceParam);
      const qs = parts.length > 0 ? `?${parts.join('&')}` : '';
      data = await apiFetch<RoomCachePayload>(`/app-api/events/${eventId}/room-state${qs}`);
    }
    if (typeof data.version === 'number') {
      hub.version = data.version;
    }
    if (data.unchanged) {
      return;
    }
    hub.lastData = data;
    hub.listeners.forEach((fn) => {
      try {
        fn(data);
      } catch {
        // ignore listener error
      }
    });
  } catch {
    // ignore transient polling error
  } finally {
    hub.inFlight = false;
    if (hub.pendingRefresh) {
      hub.pendingRefresh = false;
      void fetchHubData(eventId, true);
    }
  }
}

function patchHubCache(eventId: string, updater: (prev: RoomCachePayload) => RoomCachePayload) {
  const hub = eventHubs.get(eventId);
  if (!hub || !hub.lastData) return;
  const nextData = updater(hub.lastData);
  hub.lastData = nextData;
  hub.listeners.forEach((fn) => {
    try {
      fn(nextData);
    } catch {
      // ignore listener error
    }
  });
}

function refreshEventHub(eventId: string) {
  const hub = eventHubs.get(eventId);
  if (hub) hub.version = null;
  void fetchHubData(eventId, true);
}

function refreshAllActiveHubs(force = true) {
  eventHubs.forEach((hub, eventId) => {
    if (force) hub.version = null;
    void fetchHubData(eventId, force);
  });
}

async function refreshAdminEventsList(force = false) {
  if (adminEventListeners.size === 0) return;
  if (!force && backgroundPollingPauseDepth > 0) return;
  if (!force && typeof document !== 'undefined' && document.hidden) return;
  try {
    const qs =
      !force && lastAdminEventsVersion !== null
        ? `?sinceVersion=${lastAdminEventsVersion}`
        : '';
    const res = await apiFetch<{
      unchanged?: boolean;
      version?: number;
      events?: TrainingEvent[];
    }>(`/app-api/admin/events${qs}`);
    if (typeof res.version === 'number') {
      lastAdminEventsVersion = res.version;
    }
    if (res.unchanged || !res.events) return;
    lastAdminEventsList = res.events;
    adminEventListeners.forEach((cb) => cb(res.events!));
  } catch {
    // ignore
  }
}

function subscribeHub(
  eventId: string,
  participantId: string | null,
  cb: (data: RoomCachePayload) => void
): () => void {
  ensureVisibilityListener();
  let hub = eventHubs.get(eventId);
  if (!hub) {
    hub = {
      timer: null,
      listeners: new Set(),
      lastData: null,
      version: null,
      participantId,
      inFlight: false,
      pendingRefresh: false,
    };
    eventHubs.set(eventId, hub);
  }
  if (participantId && hub.participantId !== participantId) {
    hub.participantId = participantId;
    hub.version = null;
  }
  hub.listeners.add(cb);

  if (hub.lastData) {
    cb(hub.lastData);
  }
  if (!hub.timer) {
    void fetchHubData(eventId, true);
    hub.timer = setInterval(() => void fetchHubData(eventId, false), 2000);
  }

  return () => {
    const current = eventHubs.get(eventId);
    if (!current) return;
    current.listeners.delete(cb);
    if (current.listeners.size === 0) {
      if (current.timer) clearInterval(current.timer);
      eventHubs.delete(eventId);
    }
  };
}

// ---------------------------------------------------------------------------
// App Settings
// ---------------------------------------------------------------------------
export function subscribeAppSettings(cb: (settings: AppSettings) => void): () => void {
  appSettingsListeners.add(cb);
  const cached = getCachedBootSettings() as Partial<AppSettings> | null;
  if (cached) {
    cb({ ...DEFAULT_APP_SETTINGS, ...cached });
  } else {
    apiFetch<{ settings: AppSettings }>('/app-api/settings')
      .then((res) => cb({ ...DEFAULT_APP_SETTINGS, ...res.settings }))
      .catch(() => cb(DEFAULT_APP_SETTINGS));
  }

  return () => {
    appSettingsListeners.delete(cb);
  };
}

export async function saveAppSettings(settings: AppSettings): Promise<void> {
  const res = await apiFetch<{ settings: AppSettings }>('/app-api/settings', {
    method: 'POST',
    body: JSON.stringify(settings),
  });
  appSettingsListeners.forEach((cb) => cb({ ...DEFAULT_APP_SETTINGS, ...res.settings }));
}

// ---------------------------------------------------------------------------
// Admin Authentication & Role Management
// ---------------------------------------------------------------------------
export interface AdminSessionStatus {
  authorized: boolean;
  role: AdminRole | null;
  adminUser: AdminUser | null;
  isBootstrappedSuperAdmin: boolean;
}

export async function bootstrapAdminSession(user: User): Promise<AdminSessionStatus> {
  if (!user || user.isAnonymous) {
    return {
      authorized: false,
      role: null,
      adminUser: null,
      isBootstrappedSuperAdmin: false,
    };
  }
  return {
    authorized: true,
    role: user.role,
    adminUser: {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
    },
    isBootstrappedSuperAdmin: user.role === 'super_admin',
  };
}

export function subscribeAdmins(cb: (admins: AdminUser[]) => void): () => void {
  let cancelled = false;
  const load = () => {
    apiFetch<{ admins: AdminUser[] }>('/app-api/admin/admins')
      .then((res) => {
        if (!cancelled) cb(res.admins);
      })
      .catch(() => {});
  };
  load();
  const handle = setInterval(load, 8000);
  return () => {
    cancelled = true;
    clearInterval(handle);
  };
}

export async function upsertAdminAccount(input: {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  password?: string;
}): Promise<void> {
  await apiFetch('/app-api/admin/admins', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function removeAdminAccount(uid: string): Promise<void> {
  await apiFetch(`/app-api/admin/admins/${encodeURIComponent(uid)}`, {
    method: 'DELETE',
  });
}

// ---------------------------------------------------------------------------
// Events & Participant Session Lookup
// ---------------------------------------------------------------------------
export function subscribeAdminEvents(cb: (events: TrainingEvent[]) => void): () => void {
  adminEventListeners.add(cb);
  if (lastAdminEventsList) {
    cb(lastAdminEventsList);
  }
  void refreshAdminEventsList(true);
  const timer = setInterval(() => void refreshAdminEventsList(false), 10000);
  return () => {
    adminEventListeners.delete(cb);
    clearInterval(timer);
  };
}

export async function lookupEventWithParticipantsByAccessCode(rawCode: string): Promise<{
  event: TrainingEvent | null;
  participants: Participant[];
}> {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { event: null, participants: [] };
  const res = await apiFetch<{ event: TrainingEvent | null; participants?: Participant[] }>(
    `/app-api/events/lookup?code=${encodeURIComponent(code)}`
  );
  return {
    event: res.event,
    participants: res.participants ?? [],
  };
}

export async function lookupEventByAccessCode(rawCode: string): Promise<TrainingEvent | null> {
  const res = await lookupEventWithParticipantsByAccessCode(rawCode);
  return res.event;
}

export async function bindParticipantSession(eventId: string, participantId: string): Promise<void> {
  await apiFetch('/app-api/participant/session/bind', {
    method: 'POST',
    body: JSON.stringify({ eventId, participantId }),
  });
}

export async function restoreParticipantSession(): Promise<{
  event: TrainingEvent;
  participant: Participant;
  session: ParticipantSession;
} | null> {
  try {
    const res = await apiFetch<{
      restored: {
        event: TrainingEvent;
        participant: Participant;
        session: ParticipantSession;
      } | null;
    }>('/app-api/participant/session/restore');
    return res.restored;
  } catch {
    return null;
  }
}

export async function clearParticipantSession(): Promise<void> {
  await apiFetch('/app-api/participant/session/clear', { method: 'POST' }).catch(() => {});
}

export async function createEvent(input: {
  title: string;
  description: string;
  eventDate: string;
  accessCode: string;
  status?: TrainingEvent['status'];
  requirePin: boolean;
  ownerUid: string;
}): Promise<string> {
  const res = await apiFetch<{ id: string }>('/app-api/admin/events', {
    method: 'POST',
    body: JSON.stringify({ status: 'active', ...input }),
  });
  await refreshAdminEventsList(true);
  return res.id;
}

export async function updateEvent(
  event: TrainingEvent,
  patch: Partial<Pick<TrainingEvent, 'title' | 'description' | 'eventDate' | 'status' | 'requirePin'>>
): Promise<void> {
  await apiFetch(`/app-api/admin/events/${event.id}`, {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
  await refreshAdminEventsList(true);
}

export async function duplicateEvent(source: TrainingEvent, _ownerUid: string): Promise<string> {
  const res = await apiFetch<{ id: string }>(`/app-api/admin/events/${source.id}/duplicate`, {
    method: 'POST',
  });
  await refreshAdminEventsList(true);
  return res.id;
}

export async function deleteEvent(event: TrainingEvent): Promise<void> {
  await apiFetch(`/app-api/admin/events/${event.id}`, {
    method: 'DELETE',
  });
  await refreshAdminEventsList(true);
}

export async function ensureEventCodeIndexes(_events: TrainingEvent[]): Promise<void> {
  // Handled directly via SQL unique index on training_events.access_code
}

// ---------------------------------------------------------------------------
// Participants
// ---------------------------------------------------------------------------
export function subscribeParticipants(eventId: string, cb: (list: Participant[]) => void): () => void {
  return subscribeHub(eventId, null, (d) => {
    if (d.participants) cb(d.participants);
  });
}

export async function verifyParticipantPin(
  _eventId: string,
  participantId: string,
  pin: string
): Promise<boolean> {
  const res = await apiFetch<{ valid: boolean }>('/app-api/participant/verify-pin', {
    method: 'POST',
    body: JSON.stringify({ participantId, pin }),
  });
  return res.valid;
}

export async function addOrImportParticipants(
  eventId: string,
  rows: ParsedParticipantRow[]
): Promise<number> {
  const res = await apiFetch<{ imported: number }>(`/app-api/admin/events/${eventId}/participants/batch`, {
    method: 'POST',
    body: JSON.stringify({ rows }),
  });
  refreshEventHub(eventId);
  await refreshAdminEventsList(true);
  return res.imported;
}

export async function updateParticipantRecord(
  participant: Participant,
  updates: Partial<Pick<Participant, 'fullName' | 'institution' | 'city' | 'province' | 'groupName' | 'participantCode'>>
): Promise<void> {
  await apiFetch(`/app-api/admin/participants/${participant.id}`, {
    method: 'PUT',
    body: JSON.stringify(updates),
  });
  refreshEventHub(participant.eventId);
}

export async function setParticipantPresence(participantId: string, isOnline: boolean): Promise<void> {
  await apiFetch('/app-api/participant/presence', {
    method: 'POST',
    body: JSON.stringify({ participantId, isOnline }),
  }).catch(() => {});
}

export async function deleteParticipantRecord(eventId: string, participantId: string): Promise<void> {
  await apiFetch(`/app-api/admin/participants/${participantId}`, {
    method: 'DELETE',
  });
  refreshEventHub(eventId);
  await refreshAdminEventsList(true);
}

// ---------------------------------------------------------------------------
// Live Session
// ---------------------------------------------------------------------------
export function subscribeSession(eventId: string, cb: (session: LiveSession | null) => void): () => void {
  return subscribeHub(eventId, null, (d) => {
    cb(d.session ?? null);
  });
}

export async function updateLiveSession(eventId: string, patch: Partial<LiveSession>): Promise<void> {
  const res = await apiFetch<{ ok?: boolean; session?: LiveSession }>(
    `/app-api/admin/events/${eventId}/live-session`,
    {
      method: 'POST',
      body: JSON.stringify(patch),
    }
  );
  if (res?.session) {
    patchHubCache(eventId, (prev) => ({ ...prev, session: res.session }));
  }
  refreshEventHub(eventId);
}

// ---------------------------------------------------------------------------
// Presentation Slides & Decks
// ---------------------------------------------------------------------------
export function subscribeSlides(eventId: string, cb: (slides: PresentationSlide[]) => void): () => void {
  return subscribeHub(eventId, null, (d) => {
    if (d.slides) cb(d.slides);
  });
}

export async function saveSlide(
  slide: Omit<PresentationSlide, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const res = await apiFetch<{ id: string }>(`/app-api/admin/events/${slide.eventId}/slides`, {
    method: 'POST',
    body: JSON.stringify({ ...slide, id: existingId }),
  });
  refreshEventHub(slide.eventId);
  return res.id;
}

export function subscribePresentationDecks(
  eventId: string,
  cb: (decks: PresentationDeck[]) => void
): () => void {
  return subscribeHub(eventId, null, (d) => {
    if (d.decks) cb(d.decks);
  });
}

export async function createPresentationDeckWithSlides(params: {
  deckId: string;
  eventId: string;
  title: string;
  fileName: string;
  fileType: 'pdf' | 'pptx';
  fileSizeBytes: number;
  originalFileUrl: string;
  storagePath: string;
  conversionEngine: ConversionEngine;
  uploadedByUid: string;
  startingOrderIndex: number;
  pages: Array<{
    pageNumber: number;
    title: string;
    bodyText: string;
    bgColor: string;
    aspectRatio: number;
    imageUrl: string;
    thumbnailUrl: string;
  }>;
  publishLiveNow: boolean;
  replaceExistingSlides?: boolean;
  replaceSlideIds?: string[];
  replaceDecks?: PresentationDeck[];
}): Promise<{ deckId: string; firstSlideId: string | null }> {
  const res = await apiFetch<{ deckId: string; firstSlideId: string | null }>(
    `/app-api/admin/events/${params.eventId}/decks`,
    {
      method: 'POST',
      body: JSON.stringify({
        deckTitle: params.title,
        fileName: params.fileName,
        fileType: params.fileType,
        fileSizeBytes: params.fileSizeBytes,
        originalFileUrl: params.originalFileUrl,
        storagePath: params.storagePath,
        conversionEngine: params.conversionEngine,
        pages: params.pages,
        publishLiveNow: params.publishLiveNow,
        replaceExisting: Boolean(params.replaceExistingSlides),
      }),
    }
  );
  refreshEventHub(params.eventId);
  return res;
}

export async function createTemplateSlidesFromPresentation(params: {
  eventId: string;
  title: string;
  startingOrderIndex: number;
  pages: Array<{
    pageNumber: number;
    title: string;
    bodyText: string;
    bgColor: string;
    aspectRatio: number;
  }>;
  publishLiveNow: boolean;
  replaceExistingSlides?: boolean;
  replaceSlideIds?: string[];
  replaceDecks?: PresentationDeck[];
}): Promise<{ slideCount: number; firstSlideId: string | null }> {
  const res = await apiFetch<{ deckId: string; firstSlideId: string | null }>(
    `/app-api/admin/events/${params.eventId}/decks`,
    {
      method: 'POST',
      body: JSON.stringify({
        deckTitle: params.title,
        fileName: `${params.title}.pptx`,
        fileType: 'pptx',
        fileSizeBytes: 1,
        originalFileUrl: '#template',
        storagePath: `presentations/${params.eventId}/template`,
        conversionEngine: 'xml_svg_fallback',
        pages: params.pages.map((p) => ({ ...p, renderAsTemplate: true })),
        publishLiveNow: params.publishLiveNow,
        replaceExisting: Boolean(params.replaceExistingSlides),
      }),
    }
  );
  refreshEventHub(params.eventId);
  return { slideCount: params.pages.length, firstSlideId: res.firstSlideId };
}

export async function deletePresentationDeck(
  deck: PresentationDeck,
  _eventSlides: PresentationSlide[],
  _deleteLinkedSlides = true
): Promise<void> {
  await apiFetch(`/app-api/admin/decks/${deck.id}`, {
    method: 'DELETE',
  });
  refreshEventHub(deck.eventId);
}

export async function deleteSlide(slideId: string): Promise<void> {
  await apiFetch(`/app-api/admin/slides/${slideId}`, {
    method: 'DELETE',
  });
  refreshAllActiveHubs();
}

export async function swapSlideOrder(a: PresentationSlide, b: PresentationSlide): Promise<void> {
  await apiFetch(`/app-api/admin/events/${a.eventId}/slides/reorder`, {
    method: 'POST',
    body: JSON.stringify({ orderedIds: [b.id, a.id] }),
  });
  refreshEventHub(a.eventId);
}

export async function reorderSlideNormalized(
  slides: PresentationSlide[],
  slideId: string,
  direction: 'up' | 'down'
): Promise<void> {
  const reordered = computeReorderedSlides(slides, slideId, direction);
  const eventId = slides[0]?.eventId;
  if (!reordered || reordered.length === 0 || !eventId) return;
  await apiFetch(`/app-api/admin/events/${eventId}/slides/reorder`, {
    method: 'POST',
    body: JSON.stringify({ orderedIds: reordered.map((s) => s.id) }),
  });
  refreshEventHub(eventId);
}

export async function pushSlideLive(
  eventId: string,
  slide: PresentationSlide,
  index: number
): Promise<void> {
  await updateLiveSession(eventId, {
    mode: 'presentation',
    sessionStatus: 'live',
    activeSlideId: slide.id,
    activeSlideIndex: index,
    musicTrack: 'presentation',
    ...(slide.hostDialog ? { hostDialogText: slide.hostDialog, hostSpeaker: slide.hostSpeaker ?? 'A' } : {}),
  });
}

export async function addStarterPresentationDeck(
  eventId: string,
  _existingSlides: PresentationSlide[]
): Promise<number> {
  await apiFetch(`/app-api/admin/events/${eventId}/decks/starter`, {
    method: 'POST',
  });
  refreshEventHub(eventId);
  return 3;
}

// ---------------------------------------------------------------------------
// Quizzes & Questions
// ---------------------------------------------------------------------------
export function subscribeQuizzes(eventId: string, cb: (list: QuizSet[]) => void): () => void {
  return subscribeHub(eventId, null, (d) => {
    if (d.quizzes) cb(d.quizzes);
  });
}

export function subscribeQuestions(eventId: string, cb: (list: QuizQuestion[]) => void): () => void {
  return subscribeHub(eventId, null, (d) => {
    if (d.questions) cb(d.questions);
  });
}

function resolveEventIdFromHubs(questionId: string, explicitEventId?: string): string | undefined {
  if (explicitEventId) return explicitEventId;
  for (const [eid, hub] of eventHubs.entries()) {
    if ((hub.lastData?.questions || []).some((q) => q.id === questionId)) {
      return eid;
    }
  }
  return eventHubs.keys().next().value;
}

export function subscribeSingleQuestion(
  questionId: string,
  cb: (question: QuizQuestion | null) => void,
  eventId?: string
): () => void {
  const resolvedId = resolveEventIdFromHubs(questionId, eventId);
  if (!resolvedId) {
    cb(null);
    return () => {};
  }
  return subscribeHub(resolvedId, null, (d) => {
    const found = (d.questions || []).find((q) => q.id === questionId) ?? null;
    cb(found);
  });
}

export function subscribeAdminQuestionKeys(
  eventId: string,
  cb: (keys: Record<string, QuizQuestionKey>) => void
): () => void {
  return subscribeHub(eventId, null, (d) => {
    if (d.questionKeys) cb(d.questionKeys);
  });
}

export async function createQuizSet(input: Omit<QuizSet, 'id' | 'createdAt'>): Promise<string> {
  const res = await apiFetch<{ id: string }>(`/app-api/admin/events/${input.eventId}/quizzes`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
  refreshEventHub(input.eventId);
  return res.id;
}

export async function updateQuizSet(
  quizId: string,
  eventId: string,
  patch: Partial<Pick<QuizSet, 'title' | 'speedFormula' | 'durationMode' | 'sessionDurationSeconds'>>
): Promise<void> {
  const res = await apiFetch<{ ok?: boolean; quiz?: QuizSet }>(`/app-api/admin/quizzes/${quizId}`, {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
  if (res?.quiz) {
    patchHubCache(eventId, (prev) => ({
      ...prev,
      quizzes: (prev.quizzes || []).map((q) => (q.id === quizId ? res.quiz! : q)),
    }));
  }
  refreshEventHub(eventId);
}

export async function saveQuizQuestion(
  question: Omit<QuizQuestion, 'id' | 'createdAt'>,
  correctAnswer: string,
  explanation: string,
  existingQuestionId?: string
): Promise<string> {
  const res = await apiFetch<{ id: string }>(`/app-api/admin/events/${question.eventId}/questions`, {
    method: 'POST',
    body: JSON.stringify({
      ...question,
      id: existingQuestionId,
      correctAnswer,
      explanation,
    }),
  });
  refreshEventHub(question.eventId);
  return res.id;
}

export async function deleteQuizQuestion(questionId: string): Promise<void> {
  await apiFetch(`/app-api/admin/questions/${questionId}`, {
    method: 'DELETE',
  });
  refreshAllActiveHubs();
}

export function subscribeQuestionAnswers(eventId: string, cb: (answers: QuizAnswer[]) => void): () => void {
  return subscribeHub(eventId, null, (d) => {
    if (d.quizAnswers) cb(d.quizAnswers);
  });
}

export function subscribeParticipantQuestionAnswer(
  questionId: string,
  participantId: string,
  cb: (answer: QuizAnswer | null) => void,
  eventId?: string
): () => void {
  const resolvedId = resolveEventIdFromHubs(questionId, eventId);
  if (!resolvedId) {
    cb(null);
    return () => {};
  }
  return subscribeHub(resolvedId, participantId, (d) => {
    const list = d.myQuizAnswers || d.quizAnswers || [];
    const found = list.find((a) => a.questionId === questionId && a.participantId === participantId) ?? null;
    cb(found);
  });
}

export function subscribeParticipantQuizAnswers(
  eventId: string,
  participantId: string,
  cb: (answers: QuizAnswer[]) => void
): () => void {
  return subscribeHub(eventId, participantId, (d) => {
    if (d.myQuizAnswers) {
      cb(d.myQuizAnswers);
    } else if (d.quizAnswers) {
      cb(d.quizAnswers.filter((a) => a.participantId === participantId));
    }
  });
}

export function subscribeParticipantQuizProgress(
  eventId: string,
  participantId: string,
  cb: (progress: ParticipantQuizProgress | null) => void
): () => void {
  return subscribeHub(eventId, participantId, (d) => {
    if ('myQuizProgress' in d) {
      cb(d.myQuizProgress ?? null);
    }
  });
}

export async function enterParticipantQuiz(params: {
  eventId: string;
  quizId: string;
  participantId: string;
  questionId?: string;
}): Promise<{ progress: ParticipantQuizProgress; serverNowMs: number }> {
  const res = await apiFetch<{
    ok: boolean;
    progress: ParticipantQuizProgress;
    serverNowMs: number;
  }>('/app-api/participant/quiz/enter', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  refreshEventHub(params.eventId);
  return { progress: res.progress, serverNowMs: res.serverNowMs };
}

export interface ServerQuizSubmitResult {
  answerId: string;
  isCorrect: boolean;
  basePoints: number;
  speedBonus: number;
  totalPoints: number;
  responseMs: number;
  alreadyAnswered: boolean;
  correctAnswer?: string;
  explanation: string;
}

export async function submitQuizAnswerServer(params: {
  eventId: string;
  quizId: string;
  questionId: string;
  participantId: string;
  participantName: string;
  participantInstitution?: string;
  answer: string;
  challengeToken?: string;
}): Promise<ServerQuizSubmitResult> {
  const res = await apiFetch<ServerQuizSubmitResult>('/app-api/participant/quiz/submit', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  refreshEventHub(params.eventId);
  return res;
}

// ---------------------------------------------------------------------------
// Coding Game
// ---------------------------------------------------------------------------
export function subscribeCodingGameConfig(
  eventId: string,
  cb: (cfg: CodingGameConfig | null) => void
): () => void {
  return subscribeHub(eventId, null, (d) => {
    cb(d.gameConfig ?? null);
  });
}

export async function saveCodingGameConfig(
  cfg: Omit<CodingGameConfig, 'id' | 'updatedAt'>
): Promise<void> {
  await apiFetch(`/app-api/admin/events/${cfg.eventId}/coding-game`, {
    method: 'POST',
    body: JSON.stringify(cfg),
  });
  refreshEventHub(cfg.eventId);
}

export function subscribeGameResults(eventId: string, cb: (results: GameResult[]) => void): () => void {
  return subscribeHub(eventId, null, (d) => {
    if (d.gameResults) cb(d.gameResults);
  });
}

export function subscribeParticipantGameResults(
  eventId: string,
  participantId: string,
  cb: (results: GameResult[]) => void
): () => void {
  return subscribeHub(eventId, participantId, (d) => {
    if (d.myGameResults) cb(d.myGameResults);
  });
}

export interface ServerGameSubmitResult {
  resultId: string;
  pointsAwarded: number;
  stars: number;
  blocksUsed: number;
  stepsExecuted: number;
  alreadyCompleted: boolean;
}

export async function submitGameResultServer(params: {
  eventId: string;
  levelId: string;
  participantId: string;
  participantName: string;
  participantInstitution?: string;
  blocks: CommandBlock[];
  elapsedMs: number;
  baseLevelPoints?: number;
  efficiencyBonus?: number;
}): Promise<ServerGameSubmitResult> {
  const res = await apiFetch<ServerGameSubmitResult>('/app-api/participant/game/submit', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  refreshEventHub(params.eventId);
  return res;
}

// ---------------------------------------------------------------------------
// Leaderboard
// ---------------------------------------------------------------------------
export function subscribeLeaderboard(
  eventId: string,
  cb: (entries: LeaderboardEntry[]) => void,
  limitCount = 250
): () => void {
  return subscribeHub(eventId, null, (d) => {
    if (d.leaderboard) cb(d.leaderboard.slice(0, limitCount));
  });
}

export async function resetEventLeaderboard(eventId: string): Promise<void> {
  await apiFetch(`/app-api/admin/events/${eventId}/leaderboard/reset`, {
    method: 'POST',
  });
  refreshEventHub(eventId);
}

export async function restartEventQuiz(
  eventId: string,
  params?: {
    quizId?: string;
    syncImmediate?: boolean;
    durationMode?: QuizDurationMode;
    sessionDurationSeconds?: number;
  }
): Promise<LiveSession | null> {
  const res = await apiFetch<{ ok?: boolean; session?: LiveSession }>(
    `/app-api/admin/events/${eventId}/quiz/restart`,
    {
      method: 'POST',
      body: JSON.stringify(params ?? {}),
    }
  );
  const targetQuizId = params?.quizId || res?.session?.activeQuizId || '';
  patchHubCache(eventId, (prev) => {
    const keepAnswer = (ans: QuizAnswer) =>
      Boolean(targetQuizId) && ans.quizId !== targetQuizId;
    return {
      ...prev,
      ...(res?.session ? { session: res.session } : {}),
      ...(prev.quizAnswers ? { quizAnswers: prev.quizAnswers.filter(keepAnswer) } : {}),
      ...(prev.myQuizAnswers ? { myQuizAnswers: prev.myQuizAnswers.filter(keepAnswer) } : {}),
      myQuizProgress: null,
    };
  });
  refreshEventHub(eventId);
  return res?.session ?? null;
}

// ---------------------------------------------------------------------------
// Character Dialogs & Audio Assets
// ---------------------------------------------------------------------------
export function subscribeCharacterDialogs(
  eventId: string,
  cb: (dialogs: CharacterDialog[]) => void
): () => void {
  return subscribeHub(eventId, null, (d) => {
    if (d.dialogs) cb(d.dialogs);
  });
}

export async function saveCharacterDialog(
  eventId: string,
  cue: DialogCue,
  hostALine: string,
  hostBLine: string
): Promise<void> {
  await apiFetch(`/app-api/admin/events/${eventId}/dialogs`, {
    method: 'POST',
    body: JSON.stringify({ cue, hostALine, hostBLine }),
  });
  refreshEventHub(eventId);
}

export function subscribeAudioAssets(eventId: string, cb: (assets: AudioAsset[]) => void): () => void {
  return subscribeHub(eventId, null, (d) => {
    if (d.audioAssets) cb(d.audioAssets);
  });
}

export async function saveAudioAsset(asset: Omit<AudioAsset, 'id' | 'updatedAt'>): Promise<void> {
  await apiFetch(`/app-api/admin/events/${asset.eventId}/audio`, {
    method: 'POST',
    body: JSON.stringify(asset),
  });
  refreshEventHub(asset.eventId);
}

export async function seedSampleEventToFirestore(_ownerUid: string): Promise<string> {
  const res = await apiFetch<{ id: string }>('/app-api/admin/events/seed-sample', {
    method: 'POST',
  });
  await refreshAdminEventsList(true);
  return res.id;
}

export { getNextSlideOrderIndex };
