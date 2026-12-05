<?php

namespace App\Services;

use App\Models\PresentationDeck;
use App\Models\PresentationSlide;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use ZipArchive;

class PresentationProcessorService
{
    public function importDeck(
        int $eventId,
        UploadedFile $file,
        string $title,
        ?int $userId = null,
        array $renderedPageImages = []
    ): array {
        $ext = strtolower($file->getClientOriginalExtension());
        $fileType = $ext === 'pdf' ? 'pdf' : 'pptx';
        $safeBase = Str::slug(pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME)) ?: 'presentasi';
        $storedName = $safeBase.'-'.Str::random(8).'.'.$fileType;
        $storagePath = $file->storeAs("presentations/{$eventId}", $storedName, 'public');
        $originalUrl = Storage::disk('public')->url($storagePath);

        $deck = PresentationDeck::create([
            'event_id' => $eventId,
            'title' => Str::limit($title, 160, ''),
            'file_name' => Str::limit($file->getClientOriginalName(), 200, ''),
            'file_type' => $fileType,
            'file_size_bytes' => $file->getSize() ?: 0,
            'original_file_path' => $storagePath,
            'original_file_url' => $originalUrl,
            'conversion_engine' => $fileType === 'pdf' && count($renderedPageImages) > 0 ? 'pdfjs' : 'xml_svg_fallback',
            'page_count' => 1,
            'published' => true,
            'uploaded_by_id' => $userId,
        ]);

        $nextOrder = ((int) PresentationSlide::where('event_id', $eventId)->max('order_index')) + 1;
        if (PresentationSlide::where('event_id', $eventId)->count() === 0) {
            $nextOrder = 0;
        }

        $createdSlides = [];

        if ($fileType === 'pdf' && count($renderedPageImages) > 0) {
            foreach ($renderedPageImages as $idx => $imgFile) {
                if (! $imgFile instanceof UploadedFile) {
                    continue;
                }
                $pageNum = $idx + 1;
                $pagePath = $imgFile->storeAs("presentations/{$eventId}/deck-{$deck->id}", "page-{$pageNum}.png", 'public');
                $pageUrl = Storage::disk('public')->url($pagePath);

                $createdSlides[] = PresentationSlide::create([
                    'event_id' => $eventId,
                    'source_deck_id' => $deck->id,
                    'order_index' => $nextOrder + $idx,
                    'template' => $idx === 0 ? 'cover' : 'image_explain',
                    'render_mode' => 'image_slide',
                    'title' => "{$title} - Halaman {$pageNum}",
                    'subtitle' => $file->getClientOriginalName(),
                    'body_text' => '',
                    'image_url' => $pageUrl,
                    'thumbnail_url' => $pageUrl,
                    'bg_color' => '#0F172A',
                    'text_color' => '#FFFFFF',
                    'module_title' => $title,
                    'page_number' => $pageNum,
                    'aspect_ratio' => 16 / 9,
                    'attachment_label' => 'Unduh File Asli (PDF)',
                    'attachment_url' => $originalUrl,
                    'host_speaker' => $idx % 2 === 0 ? 'A' : 'B',
                ]);
            }
        } elseif ($fileType === 'pptx') {
            $parsedSlides = $this->extractPptxSlides(Storage::disk('public')->path($storagePath), $title);
            foreach ($parsedSlides as $idx => $parsed) {
                $pageNum = $idx + 1;
                $svgContent = $this->renderSlideSvg($parsed['title'], $parsed['lines'], $pageNum, count($parsedSlides), $title);
                $svgPath = "presentations/{$eventId}/deck-{$deck->id}/slide-{$pageNum}.svg";
                Storage::disk('public')->put($svgPath, $svgContent);
                $svgUrl = Storage::disk('public')->url($svgPath);

                $createdSlides[] = PresentationSlide::create([
                    'event_id' => $eventId,
                    'source_deck_id' => $deck->id,
                    'order_index' => $nextOrder + $idx,
                    'template' => $idx === 0 ? 'cover' : 'image_explain',
                    'render_mode' => 'image_slide',
                    'title' => Str::limit($parsed['title'], 160, ''),
                    'subtitle' => $title,
                    'body_text' => implode("\n", $parsed['lines']),
                    'image_url' => $svgUrl,
                    'thumbnail_url' => $svgUrl,
                    'bg_color' => '#1E1B4B',
                    'text_color' => '#FFFFFF',
                    'module_title' => $title,
                    'page_number' => $pageNum,
                    'aspect_ratio' => 16 / 9,
                    'attachment_label' => 'Unduh File Asli (PPTX)',
                    'attachment_url' => $originalUrl,
                    'presenter_notes' => $parsed['notes'] ?? null,
                    'host_speaker' => $idx % 2 === 0 ? 'A' : 'B',
                ]);
            }
        }

        if (count($createdSlides) === 0) {
            $createdSlides[] = PresentationSlide::create([
                'event_id' => $eventId,
                'source_deck_id' => $deck->id,
                'order_index' => $nextOrder,
                'template' => 'main',
                'render_mode' => 'template',
                'title' => $title,
                'subtitle' => $file->getClientOriginalName(),
                'body_text' => 'Materi presentasi siap diunduh dan ditampilkan kepada peserta.',
                'bg_color' => '#1E1B4B',
                'text_color' => '#FFFFFF',
                'module_title' => $title,
                'page_number' => 1,
                'attachment_label' => 'Unduh Materi Asli',
                'attachment_url' => $originalUrl,
                'host_speaker' => 'A',
            ]);
        }

        $deck->update(['page_count' => count($createdSlides)]);

        return [
            'deck' => $deck->fresh(),
            'slides' => $createdSlides,
        ];
    }

    private function extractPptxSlides(string $fullPath, string $fallbackTitle): array
    {
        if (! class_exists(ZipArchive::class)) {
            return [['title' => $fallbackTitle, 'lines' => ['Slide PowerPoint tersimpan di penyimpanan lokal.'], 'notes' => null]];
        }

        $zip = new ZipArchive();
        if ($zip->open($fullPath) !== true) {
            return [['title' => $fallbackTitle, 'lines' => ['Slide PowerPoint tersimpan di penyimpanan lokal.'], 'notes' => null]];
        }

        $slideFiles = [];
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $name = $zip->getNameIndex($i);
            if ($name && preg_match('#^ppt/slides/slide(\d+)\.xml$#', $name, $m)) {
                $slideFiles[(int) $m[1]] = $name;
            }
        }
        ksort($slideFiles);

        $slides = [];
        foreach ($slideFiles as $num => $entry) {
            $xml = $zip->getFromName($entry);
            $lines = [];
            if ($xml !== false && preg_match_all('/<a:t[^>]*>(.*?)<\/a:t>/s', $xml, $matches)) {
                foreach ($matches[1] as $raw) {
                    $clean = trim(html_entity_decode(strip_tags($raw), ENT_QUOTES | ENT_XML1, 'UTF-8'));
                    if ($clean !== '') {
                        $lines[] = $clean;
                    }
                }
            }

            $notesXml = $zip->getFromName("ppt/notesSlides/notesSlide{$num}.xml");
            $notes = null;
            if ($notesXml !== false && preg_match_all('/<a:t[^>]*>(.*?)<\/a:t>/s', $notesXml, $nMatches)) {
                $noteLines = array_filter(array_map(fn ($t) => trim(html_entity_decode($t, ENT_QUOTES | ENT_XML1, 'UTF-8')), $nMatches[1]));
                if (count($noteLines) > 0) {
                    $notes = implode(' ', $noteLines);
                }
            }

            $slideTitle = $lines[0] ?? "{$fallbackTitle} - Slide {$num}";
            $bodyLines = array_slice($lines, 1);

            $slides[] = [
                'title' => $slideTitle,
                'lines' => $bodyLines,
                'notes' => $notes,
            ];
        }

        $zip->close();

        return $slides ?: [['title' => $fallbackTitle, 'lines' => ['Materi presentasi siap ditayangkan.'], 'notes' => null]];
    }

    private function renderSlideSvg(string $title, array $lines, int $page, int $total, string $deckTitle): string
    {
        $esc = static fn (string $s): string => htmlspecialchars($s, ENT_XML1 | ENT_QUOTES, 'UTF-8');
        $y = 250;
        $lineNodes = '';
        foreach (array_slice($lines, 0, 8) as $line) {
            $wrapped = wordwrap($line, 68, "\n", true);
            foreach (explode("\n", $wrapped) as $subLine) {
                if ($y > 640) {
                    break 2;
                }
                $lineNodes .= '<text x="96" y="'.$y.'" fill="#E2E8F0" font-family="Plus Jakarta Sans, Inter, sans-serif" font-size="26" font-weight="500">• '.$esc($subLine).'</text>';
                $y += 42;
            }
            $y += 8;
        }

        $titleWrapped = explode("\n", wordwrap($title, 44, "\n", true));
        $titleNodes = '';
        $ty = 150;
        foreach (array_slice($titleWrapped, 0, 2) as $tLine) {
            $titleNodes .= '<text x="96" y="'.$ty.'" fill="#FFFFFF" font-family="Plus Jakarta Sans, Inter, sans-serif" font-size="44" font-weight="800">'.$esc($tLine).'</text>';
            $ty += 54;
        }

        return <<<SVG
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1E1B4B"/>
      <stop offset="55%" stop-color="#312E81"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
  </defs>
  <rect width="1280" height="720" fill="url(#bg)"/>
  <circle cx="1160" cy="110" r="180" fill="#7C3AED" opacity="0.22"/>
  <circle cx="140" cy="650" r="220" fill="#10B981" opacity="0.14"/>
  <rect x="64" y="48" width="1152" height="624" rx="28" fill="#0F172A" fill-opacity="0.38" stroke="#FFFFFF" stroke-opacity="0.16"/>
  <text x="96" y="96" fill="#A5B4FC" font-family="Plus Jakarta Sans, Inter, sans-serif" font-size="18" font-weight="700">{$esc($deckTitle)}</text>
  {$titleNodes}
  {$lineNodes}
  <text x="1184" y="644" text-anchor="end" fill="#94A3B8" font-family="Plus Jakarta Sans, Inter, sans-serif" font-size="18" font-weight="700">Slide {$page} / {$total}</text>
</svg>
SVG;
    }
}
