import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Layers,
  MonitorPlay,
  Play,
  Plus,
  Radio,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AdminRole,
  AppSettings,
  HostSpeaker,
  LiveSession,
  Participant,
  PresentationDeck,
  PresentationSlide,
  SlideRenderMode,
  SlideTemplate,
  TrainingEvent,
} from '../../shared/types';
import { canDeleteMaterials } from '../../shared/adminAuth';
import {
  addStarterPresentationDeck,
  deletePresentationDeck,
  deleteSlide,
  pushSlideLive,
  reorderSlideNormalized,
  saveSlide,
  updateLiveSession,
} from '../../lib/firestoreService';
import { useFeedback } from '../ui/FeedbackProvider';
import {
  formatFileSize,
  getNextSlideOrderIndex,
  groupSlidesByModule,
} from '../../shared/presentationHelpers';
import { uploadBlobToStorage } from '../../lib/storageService';
import { PresentationStage } from '../PresentationStage';
import { PresenterModeView } from './PresenterModeView';

const PresentationUploadModal = lazy(() =>
  import('./PresentationUploadModal').then((m) => ({ default: m.PresentationUploadModal }))
);

interface AdminPresentationsProps {
  event: TrainingEvent | null;
  slides: PresentationSlide[];
  decks?: PresentationDeck[];
  session: LiveSession | null;
  participants: Participant[];
  appSettings: AppSettings;
  ownerUid?: string;
  adminRole?: AdminRole | null;
  defaultViewMode?: 'editor' | 'presenter';
  onViewModeChange?: (mode: 'editor' | 'presenter') => void;
}

const TEMPLATES: Array<{ id: SlideTemplate; label: string }> = [
  { id: 'cover', label: 'Cover / Sampul' },
  { id: 'intro', label: 'Pengenalan Materi' },
  { id: 'main', label: 'Materi Utama' },
  { id: 'image_explain', label: 'Gambar & Penjelasan' },
  { id: 'video', label: 'Video Pembelajaran' },
  { id: 'discussion', label: 'Diskusi' },
  { id: 'reflection', label: 'Refleksi' },
  { id: 'conclusion', label: 'Kesimpulan' },
];

const PRESET_IMAGES = [
  { label: 'Panggung Pelatihan Modern', url: '/images/hero_training_stage_1796018505563.jpg' },
  { label: 'Kolaborasi Guru Digital', url: '/images/slide_digital_pedagogy_1796018506127.jpg' },
  { label: 'Logika Blok Komputasional', url: '/images/slide_coding_logic_1796018505629.jpg' },
];

export function AdminPresentations({
  event,
  slides,
  decks = [],
  session,
  participants,
  appSettings,
  ownerUid = '',
  adminRole = null,
  defaultViewMode = 'editor',
  onViewModeChange,
}: AdminPresentationsProps) {
  const canDelete = canDeleteMaterials(adminRole, event?.ownerUid, ownerUid);
  const [viewMode, setViewMode] = useState<'editor' | 'presenter'>(defaultViewMode);
  const updateViewMode = (nextMode: 'editor' | 'presenter') => {
    setViewMode(nextMode);
    onViewModeChange?.(nextMode);
  };
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [selectedSlideId, setSelectedSlideId] = useState<string | null>(null);
  const [moduleFilter, setModuleFilter] = useState<string>('ALL');
  const [newSlideTemplate, setNewSlideTemplate] = useState<SlideTemplate>('main');

  const [moduleTitle, setModuleTitle] = useState('');
  const [template, setTemplate] = useState<SlideTemplate>('main');
  const [renderMode, setRenderMode] = useState<SlideRenderMode>('template');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [attachmentLabel, setAttachmentLabel] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [bgColor, setBgColor] = useState('#FFFFFF');
  const [textColor, setTextColor] = useState('#0F172A');
  const [presenterNotes, setPresenterNotes] = useState('');
  const [hostDialog, setHostDialog] = useState('');
  const [hostSpeaker, setHostSpeaker] = useState<HostSpeaker>('A');

  const { notifySuccess, notifyError, notifyWarning, confirm } = useFeedback();
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [seedingDeck, setSeedingDeck] = useState(false);
  const [deletingDeckId, setDeletingDeckId] = useState<string | null>(null);

  useEffect(() => {
    setViewMode(defaultViewMode);
  }, [defaultViewMode]);

  const moduleGroups = useMemo(() => groupSlidesByModule(slides), [slides]);

  const visibleSlides = useMemo(() => {
    if (moduleFilter === 'ALL') return slides;
    return slides.filter(
      (s) => (s.moduleTitle?.trim() || 'Materi Umum') === moduleFilter
    );
  }, [slides, moduleFilter]);

  const selectedSlide =
    slides.find((s) => s.id === selectedSlideId) ?? visibleSlides[0] ?? slides[0] ?? null;

  useEffect(() => {
    if (!selectedSlide) return;
    setModuleTitle(selectedSlide.moduleTitle ?? '');
    setTemplate(selectedSlide.template);
    setRenderMode(selectedSlide.renderMode ?? 'template');
    setTitle(selectedSlide.title);
    setSubtitle(selectedSlide.subtitle ?? '');
    setBodyText(selectedSlide.bodyText);
    setImageUrl(selectedSlide.imageUrl ?? '');
    setThumbnailUrl(selectedSlide.thumbnailUrl ?? '');
    setVideoUrl(selectedSlide.videoUrl ?? '');
    setAttachmentLabel(selectedSlide.attachmentLabel ?? '');
    setAttachmentUrl(selectedSlide.attachmentUrl ?? '');
    setBgColor(selectedSlide.bgColor || '#FFFFFF');
    setTextColor(selectedSlide.textColor || '#0F172A');
    setPresenterNotes(selectedSlide.presenterNotes ?? '');
    setHostDialog(selectedSlide.hostDialog ?? '');
    setHostSpeaker(selectedSlide.hostSpeaker ?? 'A');
  }, [selectedSlide?.id]);

  if (!event) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-600">
        Pilih kegiatan terlebih dahulu untuk menyusun materi presentasi.
      </div>
    );
  }

  const handleNewSlide = async () => {
    const isDark = newSlideTemplate === 'cover' || newSlideTemplate === 'conclusion';
    const activeModule =
      moduleFilter !== 'ALL' && moduleFilter !== 'Materi Umum'
        ? moduleFilter
        : moduleTitle.trim() || 'Materi 1: Pengenalan';
    try {
      const newId = await saveSlide({
        eventId: event.id,
        orderIndex: getNextSlideOrderIndex(slides),
        moduleTitle: activeModule,
        template: newSlideTemplate,
        renderMode: 'template',
        title: `Slide Baru ${slides.length + 1}`,
        subtitle: 'Subjudul materi pembelajaran',
        bodyText: 'Tuliskan poin-poin utama materi yang ingin disampaikan kepada peserta.',
        bgColor: isDark ? '#1E1B4B' : '#FFFFFF',
        textColor: isDark ? '#FFFFFF' : '#0F172A',
        hostSpeaker: 'A',
      });
      setSelectedSlideId(newId);
      notifySuccess('Slide Baru Ditambahkan', 'Silakan sunting konten slide di panel editor.');
    } catch (err) {
      notifyError('Gagal Menambah Slide', err instanceof Error ? err.message : 'Coba lagi.');
    }
  };

  const handleSeedStarterDeck = async () => {
    setSeedingDeck(true);
    try {
      const added = await addStarterPresentationDeck(event.id, slides);
      setModuleFilter('ALL');
      notifySuccess(
        'Paket Materi Contoh Ditambahkan',
        `${added} slide materi contoh berhasil ditambahkan ke kegiatan.`
      );
    } catch (err) {
      notifyError(
        'Gagal Menambah Materi Contoh',
        err instanceof Error ? err.message : 'Tidak dapat menambahkan paket materi.'
      );
    } finally {
      setSeedingDeck(false);
    }
  };

  const handleDuplicate = async (slide: PresentationSlide) => {
    try {
      const newId = await saveSlide({
        eventId: event.id,
        orderIndex: getNextSlideOrderIndex(slides),
        moduleTitle: slide.moduleTitle,
        template: slide.template,
        renderMode: slide.renderMode,
        title: `${slide.title} (Salinan)`,
        subtitle: slide.subtitle,
        bodyText: slide.bodyText,
        imageUrl: slide.imageUrl,
        thumbnailUrl: slide.thumbnailUrl,
        videoUrl: slide.videoUrl,
        aspectRatio: slide.aspectRatio,
        attachmentLabel: slide.attachmentLabel,
        attachmentUrl: slide.attachmentUrl,
        bgColor: slide.bgColor,
        textColor: slide.textColor,
        presenterNotes: slide.presenterNotes,
        hostDialog: slide.hostDialog,
        hostSpeaker: slide.hostSpeaker,
      });
      setSelectedSlideId(newId);
      notifySuccess('Slide Diduplikasi', `Salinan slide "${slide.title}" berhasil dibuat.`);
    } catch (err) {
      notifyError('Gagal Menduplikasi Slide', err instanceof Error ? err.message : 'Coba lagi.');
    }
  };

  const handleUploadSlideImage = async (file: File) => {
    const isImageFile =
      file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/i.test(file.name);
    if (!isImageFile) {
      notifyWarning('Format Gambar Tidak Didukung', 'Pilih file gambar berformat PNG, JPG, WebP, atau SVG.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      notifyWarning('Ukuran Gambar Terlalu Besar', 'Ukuran gambar maksimal 10 MB.');
      return;
    }
    setUploadingImage(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 60);
      const uploaded = await uploadBlobToStorage(
        file,
        `presentations/${event.id}/custom_${Date.now()}_${safeName}`,
        file.type || 'image/png'
      );
      setImageUrl(uploaded.downloadUrl);
      setThumbnailUrl(uploaded.downloadUrl);
      notifySuccess(
        'Gambar Slide Terunggah',
        'Gambar berhasil diunggah. Klik Simpan Perubahan Slide untuk menerapkan.'
      );
    } catch (err) {
      notifyError(
        'Gagal Mengunggah Gambar',
        err instanceof Error ? err.message : 'Gagal mengunggah gambar slide.'
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const persistCurrentSlide = async (): Promise<PresentationSlide | null> => {
    if (!selectedSlide) return null;
    const updatedPayload: Omit<PresentationSlide, 'id' | 'createdAt' | 'updatedAt'> = {
      eventId: event.id,
      orderIndex: selectedSlide.orderIndex,
      moduleTitle: moduleTitle.trim() || undefined,
      template,
      renderMode,
      title: title || 'Tanpa Judul',
      subtitle,
      bodyText,
      imageUrl,
      thumbnailUrl: thumbnailUrl || undefined,
      videoUrl,
      sourceDeckId: selectedSlide.sourceDeckId,
      pageNumber: selectedSlide.pageNumber,
      aspectRatio: selectedSlide.aspectRatio,
      attachmentLabel,
      attachmentUrl,
      bgColor,
      textColor,
      presenterNotes,
      hostDialog,
      hostSpeaker,
    };
    await saveSlide(updatedPayload, selectedSlide.id);
    return {
      ...selectedSlide,
      ...updatedPayload,
    };
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlide) return;
    setSaving(true);
    try {
      await persistCurrentSlide();
      notifySuccess('Slide Disimpan', 'Perubahan konten slide berhasil disimpan ke database.');
    } catch (err) {
      notifyError('Gagal Menyimpan Slide', err instanceof Error ? err.message : 'Coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndPushLive = async () => {
    if (!selectedSlide) return;
    setSaving(true);
    try {
      const saved = await persistCurrentSlide();
      if (saved) {
        const idx = Math.max(0, slides.findIndex((s) => s.id === saved.id));
        await pushSlideLive(event.id, saved, idx);
        notifySuccess(
          'Slide Disimpan & Ditayangkan',
          `Slide "${saved.title}" kini aktif real-time di seluruh layar peserta.`
        );
      }
    } catch (err) {
      notifyError('Gagal Menayangkan Slide', err instanceof Error ? err.message : 'Coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  const handlePushDeckLive = async (deck: PresentationDeck) => {
    const firstSlideIdx = slides.findIndex((s) => s.sourceDeckId === deck.id);
    if (firstSlideIdx === -1) {
      notifyWarning('Slide Tidak Ditemukan', `Slide untuk materi "${deck.title}" tidak ditemukan.`);
      return;
    }
    try {
      const targetSlide = slides[firstSlideIdx];
      await pushSlideLive(event.id, targetSlide, firstSlideIdx);
      setSelectedSlideId(targetSlide.id);
      setModuleFilter('ALL');
      notifySuccess(
        'Materi Ditayangkan Live',
        `Materi "${deck.title}" mulai ditayangkan real-time ke seluruh peserta.`
      );
    } catch (err) {
      notifyError('Gagal Menayangkan Materi', err instanceof Error ? err.message : 'Coba lagi.');
    }
  };

  const handleDeleteDeck = async (deck: PresentationDeck) => {
    const ok = await confirm({
      tone: 'danger',
      title: 'Hapus File Materi Ini?',
      message: `File materi "${deck.title}" beserta seluruh slide turunannya akan dihapus permanen.`,
      confirmLabel: 'Ya, Hapus Materi',
      cancelLabel: 'Batal',
    });
    if (!ok) return;
    setDeletingDeckId(deck.id);
    try {
      await deletePresentationDeck(deck, slides, true);
      notifySuccess('Materi Dihapus', `Materi "${deck.title}" beserta slide turunannya telah dihapus.`);
    } catch (err) {
      notifyError('Gagal Menghapus Materi', err instanceof Error ? err.message : 'Coba lagi.');
    } finally {
      setDeletingDeckId(null);
    }
  };

  const handleDeleteSlide = async (slide: PresentationSlide) => {
    const ok = await confirm({
      tone: 'danger',
      title: 'Hapus Slide Ini?',
      message: `Slide "${slide.title}" akan dihapus dari daftar presentasi kegiatan ini.`,
      confirmLabel: 'Ya, Hapus Slide',
      cancelLabel: 'Batal',
    });
    if (!ok) return;
    try {
      await deleteSlide(slide.id);
      notifySuccess('Slide Dihapus', `Slide "${slide.title}" telah dihapus.`);
    } catch (err) {
      notifyError('Gagal Menghapus Slide', err instanceof Error ? err.message : 'Coba lagi.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Primary Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Materi Presentasi</h1>
          <p className="text-sm text-slate-600 mt-1">
            Unggah file PowerPoint (.PPTX) atau PDF (.PDF), atur urutan slide, dan tayangkan sinkron untuk{' '}
            <span className="font-semibold text-slate-900">{event.title}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 bg-white border border-slate-200 rounded-xl">
            <button
              type="button"
              onClick={() => updateViewMode('editor')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === 'editor'
                  ? 'bg-violet-700 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Editor Slide & Materi
            </button>
            <button
              type="button"
              onClick={() => updateViewMode('presenter')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === 'presenter'
                  ? 'bg-violet-700 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MonitorPlay className="w-3.5 h-3.5" />
              Mode Pemateri
            </button>
          </div>

          {viewMode === 'editor' && (
            <>
              <button
                type="button"
                onClick={() => setUploadModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800 shadow-sm"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Materi (PPTX / PDF)
              </button>

              <button
                type="button"
                disabled={seedingDeck}
                onClick={handleSeedStarterDeck}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-blue-200 bg-blue-50 text-blue-800 text-xs font-semibold hover:bg-blue-100 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {seedingDeck ? 'Menambahkan...' : 'Paket Materi Contoh'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Pustaka File Materi Unggahan (PPTX / PDF) */}
      {viewMode === 'editor' && decks.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              Pustaka File Materi Tersimpan ({decks.length})
            </h2>
            <span className="text-xs text-slate-500">
              File asli tersimpan di penyimpanan server & dapat diunduh ulang kapan saja
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {decks.map((deck) => {
              const linkedCount = slides.filter((s) => s.sourceDeckId === deck.id).length;
              return (
                <div
                  key={deck.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {deck.fileType === 'pptx' ? (
                        <FileSpreadsheet className="w-4 h-4 text-amber-600 shrink-0" />
                      ) : (
                        <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                      )}
                      <span className="text-sm font-bold text-slate-900 truncate">
                        {deck.title}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5 truncate">
                      {deck.fileName} · {formatFileSize(deck.fileSizeBytes)} · {linkedCount || deck.pageCount} slide aktif
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handlePushDeckLive(deck)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-700"
                    >
                      <Play className="w-3 h-3" />
                      Tayangkan
                    </button>
                    <a
                      href={deck.originalFileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      download={deck.fileName}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Download className="w-3 h-3" />
                      Unduh Asli
                    </a>
                    {canDelete && (
                      <button
                        type="button"
                        disabled={deletingDeckId === deck.id}
                        onClick={() => handleDeleteDeck(deck)}
                        aria-label={`Hapus file materi ${deck.title}`}
                        className="p-1.5 rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {viewMode === 'presenter' ? (
        <PresenterModeView
          event={event}
          slides={slides}
          session={session}
          participants={participants}
          appSettings={appSettings}
          onPushSlide={async (slide, idx) => {
            await pushSlideLive(event.id, slide, idx);
          }}
          onTriggerHostSpeak={async (slide) => {
            if (!slide.hostDialog?.trim()) return;
            await updateLiveSession(event.id, {
              hostDialogText: slide.hostDialog.trim().slice(0, 500),
              hostSpeaker: slide.hostSpeaker ?? 'A',
              hostExpression: 'talking',
            });
          }}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Panel: Pengelolaan Materi & Urutan Slide */}
          <div className="lg:col-span-4 min-w-0 bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
            {/* Quick Add Slide with Template Selector */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <label htmlFor="new-slide-tpl" className="block text-[11px] font-semibold text-slate-600">
                Tambah Slide Baru dari Template
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  id="new-slide-tpl"
                  value={newSlideTemplate}
                  onChange={(e) => setNewSlideTemplate(e.target.value as SlideTemplate)}
                  className="flex-1 min-w-0 px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  {TEMPLATES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleNewSlide}
                  className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah
                </button>
              </div>
            </div>

            {/* Module / Materi Filter */}
            {moduleGroups.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 px-1">
                  <span className="inline-flex items-center gap-1">
                    <BookOpen className="w-3.5 h-3.5 text-violet-700" />
                    Filter Materi ({moduleGroups.length} modul)
                  </span>
                  <span className="tabular-nums">{slides.length} slide</span>
                </div>
                <select
                  aria-label="Filter berdasarkan materi"
                  value={moduleFilter}
                  onChange={(e) => setModuleFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium bg-white"
                >
                  <option value="ALL">Semua Materi ({slides.length} slide)</option>
                  {moduleGroups.map((g) => (
                    <option key={g.moduleTitle} value={g.moduleTitle}>
                      {g.moduleTitle} ({g.slides.length} slide)
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Slide List with Thumbnails */}
            <div className="space-y-2 max-h-[640px] overflow-y-auto pr-0.5">
              {visibleSlides.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 space-y-3">
                  <p>Belum ada slide pada materi ini.</p>
                  <div className="flex flex-col gap-2 items-center">
                    <button
                      type="button"
                      onClick={() => setUploadModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-violet-700 text-white font-semibold hover:bg-violet-800"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload PPTX atau PDF
                    </button>
                    <button
                      type="button"
                      onClick={handleSeedStarterDeck}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-violet-50 text-violet-700 font-semibold hover:bg-violet-100"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Buat 4 Slide Materi Contoh
                    </button>
                  </div>
                </div>
              ) : (
                visibleSlides.map((s) => {
                  const globalIdx = slides.findIndex((item) => item.id === s.id);
                  const isLiveNow =
                    session?.mode === 'presentation' && session?.activeSlideId === s.id;
                  const thumbSrc = s.thumbnailUrl || (s.renderMode === 'image_slide' ? s.imageUrl : undefined);
                  return (
                    <div
                      key={s.id}
                      className={`p-2.5 rounded-xl border transition-colors ${
                        selectedSlide?.id === s.id
                          ? 'border-violet-600 bg-violet-50'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => setSelectedSlideId(s.id)}
                          className="text-left w-full min-w-0 flex items-start gap-2.5"
                        >
                          {thumbSrc && (
                            <div className="w-16 h-10 rounded-md overflow-hidden border border-slate-200 bg-white shrink-0 mt-0.5">
                              <img
                                src={thumbSrc}
                                alt={`Thumbnail ${s.title}`}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-contain"
                              />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono-nums text-slate-500">
                              <span>Slide {globalIdx + 1}</span>
                              <span aria-hidden="true">·</span>
                              <span>{s.renderMode === 'image_slide' ? 'Halaman Dokumen' : s.template}</span>
                              {isLiveNow && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-emerald-700 font-bold">Sedang Tayang</span>
                                </>
                              )}
                            </div>
                            <div className="text-sm font-bold text-slate-900 truncate mt-0.5">
                              {s.title}
                            </div>
                            {s.moduleTitle && (
                              <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                {s.moduleTitle}
                              </div>
                            )}
                          </div>
                        </button>

                        <div className="flex items-center justify-end gap-1 pt-1.5 border-t border-slate-100">
                          <button
                            type="button"
                            disabled={globalIdx === 0}
                            onClick={() => reorderSlideNormalized(slides, s.id, 'up')}
                            aria-label={`Naikkan urutan slide ${s.title}`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={globalIdx === slides.length - 1}
                            onClick={() => reorderSlideNormalized(slides, s.id, 'down')}
                            aria-label={`Turunkan urutan slide ${s.title}`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicate(s)}
                            aria-label={`Duplikasi slide ${s.title}`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteSlide(s)}
                              aria-label={`Hapus slide ${s.title}`}
                              className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Panel: Editor Konten Slide & Live Preview */}
          <div className="lg:col-span-8 min-w-0 space-y-6">
            {selectedSlide && (
              <>
                <form
                  onSubmit={handleSave}
                  className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h2 className="text-base font-bold text-slate-900">
                      {renderMode === 'image_slide'
                        ? 'Pengaturan Slide Dokumen (PPTX / PDF)'
                        : 'Editor Konten Slide & Materi'}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateViewMode('presenter')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <MonitorPlay className="w-3.5 h-3.5" />
                        Buka Mode Pemateri
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleSaveAndPushLive}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        Simpan & Tayangkan Live
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="sm:col-span-2 lg:col-span-1">
                      <label htmlFor="sld-module" className="block text-xs font-semibold text-slate-700 mb-1">
                        Nama Materi / Modul
                      </label>
                      <input
                        id="sld-module"
                        type="text"
                        value={moduleTitle}
                        onChange={(e) => setModuleTitle(e.target.value)}
                        placeholder="Contoh: Materi 1: Pedagogi"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="sld-render" className="block text-xs font-semibold text-slate-700 mb-1">
                        Mode Tampilan Slide
                      </label>
                      <select
                        id="sld-render"
                        value={renderMode}
                        onChange={(e) => setRenderMode(e.target.value as SlideRenderMode)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                      >
                        <option value="template">Slide Template Teks</option>
                        <option value="image_slide">Slide Gambar Penuh (PPTX/PDF)</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="sld-tpl" className="block text-xs font-semibold text-slate-700 mb-1">
                        Kategori Template
                      </label>
                      <select
                        id="sld-tpl"
                        value={template}
                        onChange={(e) => setTemplate(e.target.value as SlideTemplate)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                      >
                        {TEMPLATES.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="sld-spk" className="block text-xs font-semibold text-slate-700 mb-1">
                        Karakter Pembicara
                      </label>
                      <select
                        id="sld-spk"
                        value={hostSpeaker}
                        onChange={(e) => setHostSpeaker(e.target.value as HostSpeaker)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                      >
                        <option value="A">{appSettings.hostAName} (Host A)</option>
                        <option value="B">{appSettings.hostBName} (Host B)</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="sld-title" className="block text-xs font-semibold text-slate-700 mb-1">
                        Judul Slide
                      </label>
                      <input
                        id="sld-title"
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="sld-bg" className="block text-xs font-semibold text-slate-700 mb-1">
                        Warna Latar
                      </label>
                      <select
                        id="sld-bg"
                        value={bgColor}
                        onChange={(e) => {
                          const val = e.target.value;
                          setBgColor(val);
                          setTextColor(val === '#1E1B4B' || val === '#0F172A' ? '#FFFFFF' : '#0F172A');
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                      >
                        <option value="#FFFFFF">Putih Bersih</option>
                        <option value="#F8FAFC">Abu Lembut</option>
                        <option value="#EEF2FF">Biru Muda</option>
                        <option value="#1E1B4B">Indigo Gelap</option>
                        <option value="#0F172A">Slate Gelap</option>
                      </select>
                    </div>
                  </div>

                  {renderMode === 'template' && (
                    <>
                      <div>
                        <label htmlFor="sld-sub" className="block text-xs font-semibold text-slate-700 mb-1">
                          Subjudul
                        </label>
                        <input
                          id="sld-sub"
                          type="text"
                          value={subtitle}
                          onChange={(e) => setSubtitle(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                        />
                      </div>

                      <div>
                        <label htmlFor="sld-body" className="block text-xs font-semibold text-slate-700 mb-1">
                          Isi Materi
                        </label>
                        <textarea
                          id="sld-body"
                          rows={4}
                          value={bodyText}
                          onChange={(e) => setBodyText(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                        />
                      </div>
                    </>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="sld-img" className="block text-xs font-semibold text-slate-700 mb-1">
                        Gambar Slide (URL atau Unggah ke Storage)
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          id="sld-img"
                          type="text"
                          value={imageUrl}
                          onChange={(e) => setImageUrl(e.target.value)}
                          placeholder="/images/... atau https://..."
                          className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                        />
                        <label className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0">
                          <Upload className="w-3.5 h-3.5" />
                          {uploadingImage ? 'Unggah...' : 'Unggah'}
                          <input
                            type="file"
                            accept=".png,.jpg,.jpeg,.webp,.gif,.svg,image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                            disabled={uploadingImage}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              if (f) void handleUploadSlideImage(f);
                            }}
                            className="sr-only"
                          />
                        </label>
                      </div>
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        {PRESET_IMAGES.map((img) => (
                          <button
                            key={img.url}
                            type="button"
                            onClick={() => setImageUrl(img.url)}
                            className="text-[11px] px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700"
                          >
                            {img.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label htmlFor="sld-vid" className="block text-xs font-semibold text-slate-700 mb-1">
                        URL Video (YouTube / MP4)
                      </label>
                      <input
                        id="sld-vid"
                        type="text"
                        value={videoUrl}
                        onChange={(e) => setVideoUrl(e.target.value)}
                        placeholder="https://youtube.com/watch?v=..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="sld-att-lbl" className="block text-xs font-semibold text-slate-700 mb-1">
                        Label Lampiran Materi (Opsional)
                      </label>
                      <input
                        id="sld-att-lbl"
                        type="text"
                        value={attachmentLabel}
                        onChange={(e) => setAttachmentLabel(e.target.value)}
                        placeholder="Contoh: Unduh Modul PDF / LKPD"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="sld-att-url" className="block text-xs font-semibold text-slate-700 mb-1">
                        Tautan Lampiran / File Asli (HTTPS)
                      </label>
                      <input
                        id="sld-att-url"
                        type="text"
                        value={attachmentUrl}
                        onChange={(e) => setAttachmentUrl(e.target.value)}
                        placeholder="https://..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="sld-dialog" className="block text-xs font-semibold text-slate-700 mb-1">
                        Dialog Karakter Virtual (TTS)
                      </label>
                      <input
                        id="sld-dialog"
                        type="text"
                        value={hostDialog}
                        onChange={(e) => setHostDialog(e.target.value)}
                        placeholder="Kalimat pengantar yang diucapkan Host..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="sld-notes" className="block text-xs font-semibold text-slate-700 mb-1">
                        Catatan Pemateri (Hanya Admin)
                      </label>
                      <input
                        id="sld-notes"
                        type="text"
                        value={presenterNotes}
                        onChange={(e) => setPresenterNotes(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-700 text-white text-sm font-semibold hover:bg-violet-800 disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" />
                      {saving ? 'Menyimpan...' : 'Simpan Perubahan Slide'}
                    </button>
                  </div>
                </form>

                <div>
                  <div className="text-xs font-semibold text-slate-500 mb-2">
                    Pratinjau Tampilan Peserta & Proyektor
                  </div>
                  <PresentationStage
                    slide={{
                      ...selectedSlide,
                      moduleTitle,
                      template,
                      renderMode,
                      title,
                      subtitle,
                      bodyText,
                      imageUrl,
                      thumbnailUrl: thumbnailUrl || selectedSlide.thumbnailUrl,
                      videoUrl,
                      attachmentLabel,
                      attachmentUrl,
                      bgColor,
                      textColor,
                      presenterNotes,
                    }}
                    slideIndex={slides.findIndex((s) => s.id === selectedSlide.id)}
                    totalSlides={slides.length}
                    isPresenterMode
                    canPrev={slides.findIndex((s) => s.id === selectedSlide.id) > 0}
                    canNext={slides.findIndex((s) => s.id === selectedSlide.id) < slides.length - 1}
                    onPrevSlide={() => {
                      const cur = slides.findIndex((s) => s.id === selectedSlide.id);
                      if (cur > 0) setSelectedSlideId(slides[cur - 1].id);
                    }}
                    onNextSlide={() => {
                      const cur = slides.findIndex((s) => s.id === selectedSlide.id);
                      if (cur < slides.length - 1) setSelectedSlideId(slides[cur + 1].id);
                    }}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {uploadModalOpen && (
        <Suspense fallback={null}>
          <PresentationUploadModal
            open={uploadModalOpen}
            eventId={event.id}
            uploadedByUid={ownerUid}
            existingSlides={slides}
            existingDecks={decks}
            canReplaceExisting={canDelete}
            onClose={() => setUploadModalOpen(false)}
            onPublished={({ deckTitle, slideCount, publishedLive, firstSlideId }) => {
              setUploadModalOpen(false);
              setModuleFilter('ALL');
              if (firstSlideId) {
                setSelectedSlideId(firstSlideId);
              }
              notifySuccess(
                publishedLive ? 'Materi Diunggah & Ditayangkan' : 'Materi Berhasil Disimpan',
                publishedLive
                  ? `Materi "${deckTitle}" (${slideCount} slide) berhasil dipublikasikan dan sedang ditayangkan real-time.`
                  : `Materi "${deckTitle}" (${slideCount} slide) berhasil disimpan dan dipublikasikan ke daftar slide.`
              );
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
