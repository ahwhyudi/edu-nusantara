import type { PresentationSlide } from './types';

export function getNextSlideOrderIndex(slides: Array<Pick<PresentationSlide, 'orderIndex'>>): number {
  if (slides.length === 0) return 0;
  let maxOrder = -1;
  for (const s of slides) {
    if (typeof s.orderIndex === 'number' && Number.isFinite(s.orderIndex) && s.orderIndex > maxOrder) {
      maxOrder = Math.round(s.orderIndex);
    }
  }
  return maxOrder + 1;
}

export function computeReorderedSlides(
  slides: PresentationSlide[],
  slideId: string,
  direction: 'up' | 'down'
): Array<{ id: string; orderIndex: number }> {
  const ordered = [...slides].sort((a, b) => a.orderIndex - b.orderIndex);
  const currentIdx = ordered.findIndex((s) => s.id === slideId);
  if (currentIdx === -1) return [];

  const targetIdx = direction === 'up' ? currentIdx - 1 : currentIdx + 1;
  if (targetIdx < 0 || targetIdx >= ordered.length) return [];

  const swapped = [...ordered];
  const temp = swapped[currentIdx];
  swapped[currentIdx] = swapped[targetIdx];
  swapped[targetIdx] = temp;

  return swapped.map((slide, idx) => ({
    id: slide.id,
    orderIndex: idx,
  }));
}

export function resolveActiveSlide(
  slides: PresentationSlide[],
  activeSlideId?: string | null,
  activeSlideIndex?: number | null
): { slide: PresentationSlide | null; index: number } {
  if (slides.length === 0) {
    return { slide: null, index: 0 };
  }

  if (activeSlideId) {
    const byIdIdx = slides.findIndex((s) => s.id === activeSlideId);
    if (byIdIdx !== -1) {
      return { slide: slides[byIdIdx], index: byIdIdx };
    }
  }

  if (typeof activeSlideIndex === 'number' && Number.isFinite(activeSlideIndex)) {
    const clamped = Math.max(0, Math.min(slides.length - 1, Math.round(activeSlideIndex)));
    return { slide: slides[clamped], index: clamped };
  }

  return { slide: slides[0], index: 0 };
}

export function getAdjacentSlideIndex(
  totalSlides: number,
  currentIndex: number,
  direction: 'prev' | 'next'
): number {
  if (totalSlides <= 0) return 0;
  const safeCurrent = Math.max(0, Math.min(totalSlides - 1, currentIndex));
  if (direction === 'prev') {
    return Math.max(0, safeCurrent - 1);
  }
  return Math.min(totalSlides - 1, safeCurrent + 1);
}

export interface SlideModuleGroup {
  moduleTitle: string;
  slides: Array<{ slide: PresentationSlide; globalIndex: number }>;
}

export function groupSlidesByModule(slides: PresentationSlide[]): SlideModuleGroup[] {
  const groups: SlideModuleGroup[] = [];
  const map = new Map<string, SlideModuleGroup>();

  slides.forEach((slide, idx) => {
    const key = slide.moduleTitle?.trim() || 'Materi Umum';
    let group = map.get(key);
    if (!group) {
      group = { moduleTitle: key, slides: [] };
      map.set(key, group);
      groups.push(group);
    }
    group.slides.push({ slide, globalIndex: idx });
  });

  return groups;
}

export function formatPresenterTimer(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function reorderListItem<T>(items: T[], index: number, direction: 'up' | 'down'): T[] {
  if (index < 0 || index >= items.length) return items;
  const target = direction === 'up' ? index - 1 : index + 1;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  const temp = next[index];
  next[index] = next[target];
  next[target] = temp;
  return next;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

