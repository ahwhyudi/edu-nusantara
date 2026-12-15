import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckSquare,
  FileSpreadsheet,
  FileText,
  Loader2,
  Square,
  Upload,
  X,
} from 'lucide-react';
import type { ConversionEngine, PresentationDeck, PresentationSlide } from '../../shared/types';
import {
  formatFileSize,
  getNextSlideOrderIndex,
  reorderListItem,
} from '../../shared/presentationHelpers';
import {
  processPresentationFile,
  type ProcessedSlidePage,
} from '../../lib/presentationProcessor';
import {
  uploadOriginalPresentationFile,
  uploadRenderedSlideAssets,
} from '../../lib/storageService';
import {
  createPresentationDeckWithSlides,
  createTemplateSlidesFromPresentation,
  makeSafeId,
} from '../../lib/firestoreService';
import { StorageUploadError } from '../../shared/storageError';

interface PresentationUploadModalProps {
  open: boolean;
  eventId: string;
  uploadedByUid: string;
  existingSlides: PresentationSlide[];
  existingDecks?: PresentationDeck[];
  canReplaceExisting?: boolean;
  onClose: () => void;
  onPublished: (info: {
    deckTitle: string;
    slideCount: number;
    publishedLive: boolean;
    firstSlideId: string | null;
  }) => void;
}

export function PresentationUploadModal({
  open,
  eventId,
  uploadedByUid,
  existingSlides,
  existingDecks = [],
  canReplaceExisting = false,
  onClose,
  onPublished,
}: PresentationUploadModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [cachedFileBlob, setCachedFileBlob] = useState<Blob | null>(null);
  const [deckTitle, setDeckTitle] = useState('');
  const [conversionEngine, setConversionEngine] = useState<ConversionEngine>('pdfjs');
  const [pages, setPages] = useState<ProcessedSlidePage[]>([]);
  const [focusedLocalId, setFocusedLocalId] = useState<string | null>(null);
  const [publishLiveNow, setPublishLiveNow] = useState(true);
  const [replaceExistingSlides, setReplaceExistingSlides] = useState(true);
  const [serverLibreOffice, setServerLibreOffice] = useState<boolean | null>(null);

  const [processing, setProcessing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [stageText, setStageText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [canOfferFirestoreFallback, setCanOfferFirestoreFallback] = useState(false);
  const uploadAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) {
      uploadAbortRef.current?.abort();
      uploadAbortRef.current = null;
      return;
    }
    fetch('/app-api/presentation/capabilities', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { libreofficeAvailable?: boolean } | null) => {
        if (data && typeof data.libreofficeAvailable === 'boolean') {
          setServerLibreOffice(data.libreofficeAvailable);
        }
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const resetState = () => {
    uploadAbortRef.current?.abort();
    uploadAbortRef.current = null;
    setSelectedFile(null);
    setCachedFileBlob(null);
    setDeckTitle('');
    setPages([]);
    setFocusedLocalId(null);
    setStageText('');
    setErrorMsg('');
    setCanOfferFirestoreFallback(false);
    setProcessing(false);
    setPublishing(false);
  };

  const handleClose = () => {
    if (processing) return;
    if (publishing) {
      uploadAbortRef.current?.abort();
      uploadAbortRef.current = null;
      setPublishing(false);
      setStageText('');
      return;
    }
    resetState();
    onClose();
  };

  const handleFileChosen = async (file: File) => {
    setErrorMsg('');
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.pptx')) {
      setErrorMsg('Format file harus PowerPoint (.pptx) atau PDF (.pdf).');
      return;
    }
    if (file.size > 30 * 1024 * 1024) {
      setErrorMsg('Ukuran file maksimal 30 MB agar dapat melewati batas unggahan server.');
      return;
    }

    setSelectedFile(file);
    setCachedFileBlob(null);
    const baseName = file.name.replace(/\.(pptx|pdf)$/i, '').replace(/[_-]+/g, ' ').trim();
    setDeckTitle(baseName || 'Materi Presentasi');
    setPages([]);
    setFocusedLocalId(null);
    setProcessing(true);

    try {
      // Snapshot file bytes into RAM immediately so OS file locks never stall later upload
      const rawBytes = await file.arrayBuffer();
      const snapshotBlob = new Blob([rawBytes], {
        type:
          file.type ||
          (lower.endsWith('.pptx')
            ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
            : 'application/pdf'),
      });
      setCachedFileBlob(snapshotBlob);

      const result = await processPresentationFile(file, (msg) => {
        setStageText(msg);
      });
      setConversionEngine(result.engine);
      setPages(result.pages);
      setFocusedLocalId(result.pages[0]?.localId ?? null);
      setStageText('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses file presentasi.');
      setSelectedFile(null);
      setCachedFileBlob(null);
    } finally {
      setProcessing(false);
    }
  };

  const selectedCount = pages.filter((p) => p.selected).length;
  const focusedPage = pages.find((p) => p.localId === focusedLocalId) ?? pages[0] ?? null;

  const toggleAll = (val: boolean) => {
    setPages((prev) => prev.map((p) => ({ ...p, selected: val })));
  };

  const handlePublish = async () => {
    if (!selectedFile) return;
    const chosen = pages.filter((p) => p.selected);
    if (chosen.length === 0) {
      setErrorMsg('Pilih minimal satu halaman/slide untuk dipublikasikan.');
      return;
    }

    setPublishing(true);
    setErrorMsg('');
    setCanOfferFirestoreFallback(false);
    const deckId = makeSafeId('dck');
    const controller = new AbortController();
    uploadAbortRef.current = controller;

    try {
      setStageText('Mengunggah file asli ke penyimpanan server (0%)...');
      const originalSource = cachedFileBlob ?? selectedFile;
      const originalUpload = await uploadOriginalPresentationFile(
        eventId,
        deckId,
        originalSource,
        (pct) => {
          if (pct >= 96 && pct < 100) {
            setStageText('Menyimpan file asli di server (96%)...');
          } else {
            setStageText(`Mengunggah file asli ke penyimpanan server (${pct}%)...`);
          }
        },
        { signal: controller.signal, fileName: selectedFile.name }
      );

      const uploadedPages: Array<{
        pageNumber: number;
        title: string;
        bodyText: string;
        bgColor: string;
        aspectRatio: number;
        imageUrl: string;
        thumbnailUrl: string;
      }> = [];

      for (let i = 0; i < chosen.length; i += 1) {
        if (controller.signal.aborted) {
          throw new StorageUploadError('canceled', 'Unggahan dibatalkan oleh pengguna.', false);
        }
        const pg = chosen[i];
        setStageText(`Mengunggah gambar & thumbnail slide ${i + 1} dari ${chosen.length}...`);
        const assets = await uploadRenderedSlideAssets(
          eventId,
          deckId,
          i + 1,
          pg.slideImageBlob,
          pg.thumbnailBlob,
          { signal: controller.signal }
        );
        uploadedPages.push({
          pageNumber: i + 1,
          title: pg.title,
          bodyText: pg.bodyText,
          bgColor: pg.bgColor,
          aspectRatio: pg.aspectRatio,
          imageUrl: assets.imageUrl,
          thumbnailUrl: assets.thumbnailUrl,
        });
      }

      setStageText('Menyimpan metadata materi & menyinkronkan ke database...');
      const shouldReplace = canReplaceExisting && replaceExistingSlides && existingSlides.length > 0;
      const startingOrder = shouldReplace ? 0 : getNextSlideOrderIndex(existingSlides);
      const res = await createPresentationDeckWithSlides({
        deckId,
        eventId,
        title: deckTitle || selectedFile.name,
        fileName: selectedFile.name,
        fileType: selectedFile.name.toLowerCase().endsWith('.pptx') ? 'pptx' : 'pdf',
        fileSizeBytes: selectedFile.size,
        originalFileUrl: originalUpload.downloadUrl,
        storagePath: originalUpload.storagePath,
        conversionEngine,
        uploadedByUid,
        startingOrderIndex: startingOrder,
        pages: uploadedPages,
        publishLiveNow,
        replaceExistingSlides: shouldReplace,
        replaceSlideIds: shouldReplace ? existingSlides.map((s) => s.id) : undefined,
        replaceDecks: shouldReplace ? existingDecks : undefined,
      });

      const publishedTitle = deckTitle || selectedFile.name;
      resetState();
      onPublished({
        deckTitle: publishedTitle,
        slideCount: uploadedPages.length,
        publishedLive: publishLiveNow,
        firstSlideId: res.firstSlideId,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan materi ke server.');
      setCanOfferFirestoreFallback(
        err instanceof StorageUploadError ? err.canOfferFirestoreFallback : false
      );
    } finally {
      if (uploadAbortRef.current === controller) {
        uploadAbortRef.current = null;
      }
      setPublishing(false);
      setStageText('');
    }
  };

  const handlePublishTemplateFallback = async () => {
    if (!selectedFile) return;
    const chosen = pages.filter((p) => p.selected);
    if (chosen.length === 0) {
      setErrorMsg('Pilih minimal satu halaman/slide untuk dipublikasikan.');
      return;
    }

    setPublishing(true);
    setErrorMsg('');
    try {
      setStageText('Menyimpan konten teks slide ke database...');
      const shouldReplace = canReplaceExisting && replaceExistingSlides && existingSlides.length > 0;
      const startingOrder = shouldReplace ? 0 : getNextSlideOrderIndex(existingSlides);
      const publishedTitle = deckTitle || selectedFile.name;
      const res = await createTemplateSlidesFromPresentation({
        eventId,
        title: publishedTitle,
        startingOrderIndex: startingOrder,
        pages: chosen.map((pg, idx) => ({
          pageNumber: idx + 1,
          title: pg.title,
          bodyText: pg.bodyText,
          bgColor: pg.bgColor,
          aspectRatio: pg.aspectRatio,
        })),
        publishLiveNow,
        replaceExistingSlides: shouldReplace,
        replaceSlideIds: shouldReplace ? existingSlides.map((s) => s.id) : undefined,
        replaceDecks: shouldReplace ? existingDecks : undefined,
      });
      resetState();
      onPublished({
        deckTitle: publishedTitle,
        slideCount: res.slideCount,
        publishedLive: publishLiveNow,
        firstSlideId: res.firstSlideId,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan slide ke database.');
    } finally {
      setPublishing(false);
      setStageText('');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Upload Materi Presentasi PPTX atau PDF"
      className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 break-words">Upload Materi Presentasi (.PPTX / .PDF)</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              File asli disimpan di penyimpanan server. Halaman dirender menjadi slide HD + thumbnail agar tampil identik di layar peserta.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={processing}
            aria-label={publishing ? 'Batalkan unggahan materi' : 'Tutup modal upload materi'}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-40 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 space-y-2.5">
              <div>{errorMsg}</div>
              {canOfferFirestoreFallback && pages.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={publishing}
                    onClick={handlePublishTemplateFallback}
                    className="px-3.5 py-2 rounded-lg bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800 disabled:opacity-50"
                  >
                    Simpan Sebagai Slide Teks ke Database
                  </button>
                </div>
              )}
            </div>
          )}

          {/* File Picker Dropzone */}
          {pages.length === 0 && (
            <div className="space-y-4">
              <label
                htmlFor="deck-file-input"
                onDragEnter={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!processing) setDragActive(true);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!processing) setDragActive(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragActive(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragActive(false);
                  if (processing) return;
                  const dropped = e.dataTransfer?.files?.[0];
                  if (dropped) void handleFileChosen(dropped);
                }}
                className={`border-2 border-dashed rounded-2xl p-6 sm:p-10 flex flex-col items-center justify-center text-center transition-colors cursor-pointer ${
                  processing
                    ? 'border-violet-300 bg-violet-50/50 cursor-wait'
                    : dragActive
                    ? 'border-violet-600 bg-violet-50'
                    : 'border-slate-300 hover:border-violet-500 hover:bg-violet-50/30'
                }`}
              >
                {processing ? (
                  <>
                    <Loader2 className="w-10 h-10 text-violet-700 animate-spin mb-3" />
                    <div className="text-sm font-bold text-slate-900">
                      Memproses Materi Presentasi...
                    </div>
                    <div className="text-xs text-slate-600 mt-1">{stageText || 'Mohon tunggu sebentar'}</div>
                  </>
                ) : (
                  <>
                    <div className="w-12 h-12 rounded-xl bg-violet-50 text-violet-700 flex items-center justify-center mb-3">
                      <Upload className="w-6 h-6" />
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      {dragActive
                        ? 'Lepaskan file di sini untuk memulai'
                        : 'Klik atau seret file PowerPoint (.pptx) / PDF (.pdf) ke sini'}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      Maksimal 30 MB · Tata letak, warna, gambar, dan tipografi dipertahankan
                    </div>
                  </>
                )}
                <input
                  id="deck-file-input"
                  type="file"
                  accept=".pdf,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                  disabled={processing}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFileChosen(f);
                    e.target.value = '';
                  }}
                  className="sr-only"
                />
              </label>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Mesin PDF: <strong className="text-slate-900">PDF.js</strong> · Mesin PPTX:{' '}
                  <strong className="text-slate-900">
                    {serverLibreOffice === true
                      ? 'LibreOffice Headless (Aktif di Server)'
                      : 'Parser OOXML + SVG Renderer (Kompatibel Cloud/Container)'}
                  </strong>
                </span>
              </div>
            </div>
          )}

          {/* Processed Slide Preview & Reordering Workspace */}
          {pages.length > 0 && selectedFile && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                <div className="sm:col-span-2">
                  <label htmlFor="deck-title-input" className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Materi / Modul Presentasi
                  </label>
                  <input
                    id="deck-title-input"
                    type="text"
                    value={deckTitle}
                    onChange={(e) => setDeckTitle(e.target.value)}
                    disabled={publishing}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-0.5">
                  <div className="font-bold text-slate-900 truncate flex items-center gap-1.5">
                    {selectedFile.name.toLowerCase().endsWith('.pptx') ? (
                      <FileSpreadsheet className="w-4 h-4 text-amber-600 shrink-0" />
                    ) : (
                      <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                    )}
                    <span className="truncate">{selectedFile.name}</span>
                  </div>
                  <div className="text-slate-500">
                    {formatFileSize(selectedFile.size)} · {pages.length} halaman
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left: Thumbnail Grid with Reorder & Selection */}
                <div className="lg:col-span-7 min-w-0 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-800">
                      Pratinjau & Urutan Slide ({selectedCount}/{pages.length} dipilih)
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleAll(true)}
                        disabled={publishing}
                        className="text-xs font-semibold text-violet-700 hover:underline"
                      >
                        Pilih Semua
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={() => toggleAll(false)}
                        disabled={publishing}
                        className="text-xs font-semibold text-slate-600 hover:underline"
                      >
                        Kosongkan
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={resetState}
                        disabled={publishing}
                        className="text-xs font-semibold text-rose-600 hover:underline"
                      >
                        Ganti File
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[420px] overflow-y-auto pr-1">
                    {pages.map((pg, idx) => {
                      const isFocused = focusedPage?.localId === pg.localId;
                      return (
                        <div
                          key={pg.localId}
                          className={`rounded-xl border p-2 transition-colors ${
                            isFocused
                              ? 'border-violet-600 bg-violet-50'
                              : pg.selected
                              ? 'border-slate-200 bg-white'
                              : 'border-slate-200 bg-slate-50 opacity-60'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setFocusedLocalId(pg.localId)}
                            className="w-full text-left"
                          >
                            <div className="aspect-video rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                              <img
                                src={pg.previewDataUrl}
                                alt={`Pratinjau slide ${idx + 1}`}
                                className="w-full h-full object-contain bg-white"
                              />
                            </div>
                            <div className="mt-1.5 text-[11px] font-bold text-slate-900 truncate">
                              #{idx + 1} · {pg.title}
                            </div>
                          </button>

                          <div className="flex items-center justify-between gap-1 mt-1.5 pt-1.5 border-t border-slate-100">
                            <button
                              type="button"
                              disabled={publishing}
                              onClick={() =>
                                setPages((prev) =>
                                  prev.map((item) =>
                                    item.localId === pg.localId
                                      ? { ...item, selected: !item.selected }
                                      : item
                                  )
                                )
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700"
                            >
                              {pg.selected ? (
                                <CheckSquare className="w-3.5 h-3.5 text-violet-700" />
                              ) : (
                                <Square className="w-3.5 h-3.5 text-slate-400" />
                              )}
                              Pakai
                            </button>

                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                disabled={idx === 0 || publishing}
                                onClick={() => setPages((prev) => reorderListItem(prev, idx, 'up'))}
                                aria-label={`Pindah slide ${idx + 1} ke atas`}
                                className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === pages.length - 1 || publishing}
                                onClick={() => setPages((prev) => reorderListItem(prev, idx, 'down'))}
                                aria-label={`Pindah slide ${idx + 1} ke bawah`}
                                className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Right: Large Active Slide Inspection */}
                <div className="lg:col-span-5 min-w-0 space-y-3">
                  <div className="text-xs font-bold text-slate-800">
                    Pratinjau Besar Slide Terpilih
                  </div>
                  {focusedPage && (
                    <div className="rounded-xl border border-slate-200 bg-slate-100 p-3 space-y-2">
                      <div className="aspect-video rounded-lg overflow-hidden bg-white border border-slate-200">
                        <img
                          src={focusedPage.previewDataUrl}
                          alt={focusedPage.title}
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {focusedPage.title}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Halaman asli #{focusedPage.pageNumber} · Resolusi {focusedPage.width}×{focusedPage.height}px
                      </div>
                    </div>
                  )}

                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-emerald-200 bg-emerald-50/70 text-xs text-emerald-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={publishLiveNow}
                      onChange={(e) => setPublishLiveNow(e.target.checked)}
                      disabled={publishing}
                      className="mt-0.5 rounded border-emerald-400 text-emerald-700"
                    />
                    <span>
                      <strong>Langsung tayangkan slide pertama</strong> ke seluruh layar peserta secara real-time setelah tersimpan.
                    </span>
                  </label>

                  {canReplaceExisting && existingSlides.length > 0 && (
                    <label className="flex items-start gap-2.5 p-3 rounded-xl border border-amber-200 bg-amber-50/70 text-xs text-amber-950 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={replaceExistingSlides}
                        onChange={(e) => setReplaceExistingSlides(e.target.checked)}
                        disabled={publishing}
                        className="mt-0.5 rounded border-amber-400 text-amber-700"
                      />
                      <span>
                        <strong>Ganti daftar slide lama</strong> ({existingSlides.length} slide sebelumnya) dengan materi baru ini.
                      </span>
                    </label>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        {errorMsg && pages.length > 0 && (
          <div className="px-4 sm:px-6 py-2.5 border-t border-rose-200 bg-rose-50 text-xs font-medium text-rose-800 shrink-0 break-words">
            {errorMsg}
          </div>
        )}
        <div className="px-4 sm:px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-600 flex items-center gap-2 min-w-0">
            {(processing || publishing) && <Loader2 className="w-4 h-4 text-violet-700 animate-spin shrink-0" />}
            <span className="break-words">{stageText || (pages.length > 0 ? `${selectedCount} slide siap disimpan & dipublikasikan.` : 'Pilih file .pptx atau .pdf untuk memulai.')}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2 justify-end shrink-0">
            <button
              type="button"
              onClick={handleClose}
              disabled={processing}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
            >
              {publishing ? 'Batalkan Unggahan' : 'Batal'}
            </button>
            <button
              type="button"
              disabled={processing || publishing || selectedCount === 0}
              onClick={handlePublish}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800 disabled:opacity-50"
            >
              {publishing ? 'Menyimpan & Mengunggah...' : 'Simpan dan Publikasikan'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
