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
    public static function publicStorageUrl(string $relativePath): string
    {
        $clean = ltrim(str_replace('\\', '/', $relativePath), '/');
        try {
            return route('media.file', ['path' => $clean], false);
        } catch (\Throwable) {
            return '/media/'.$clean;
        }
    }

    public function importDeck(
        int $eventId,
        UploadedFile $file,
        string $title,
        ?int $userId = null
    ): array {
        $ext = strtolower($file->getClientOriginalExtension());
        $fileType = $ext === 'pdf' ? 'pdf' : 'pptx';
        $safeBase = Str::slug(pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME)) ?: 'presentasi';
        $storedName = $safeBase.'-'.Str::random(8).'.'.$fileType;
        $storagePath = $file->storeAs("presentations/{$eventId}", $storedName, 'public');
        $originalUrl = self::publicStorageUrl($storagePath);

        $deck = PresentationDeck::create([
            'event_id' => $eventId,
            'title' => Str::limit($title, 160, ''),
            'file_name' => Str::limit($file->getClientOriginalName(), 200, ''),
            'file_type' => $fileType,
            'file_size_bytes' => $file->getSize() ?: 0,
            'original_file_path' => $storagePath,
            'original_file_url' => $originalUrl,
            'conversion_engine' => 'xml_svg_fallback',
            'page_count' => 1,
            'published' => true,
            'uploaded_by_id' => $userId,
        ]);

        $existingCount = PresentationSlide::where('event_id', $eventId)->count();
        $nextOrder = $existingCount === 0
            ? 0
            : ((int) PresentationSlide::where('event_id', $eventId)->max('order_index')) + 1;

        $createdSlides = [];
        $fullDiskPath = Storage::disk('public')->path($storagePath);

        if ($fileType === 'pptx') {
            $parsedSlides = $this->extractPptxSlides($fullDiskPath, $title);
            $totalParsed = count($parsedSlides);

            foreach ($parsedSlides as $idx => $parsed) {
                $pageNum = $idx + 1;
                $bgColor = $parsed['bgColor'] ?? '#1E1B4B';
                $isDark = $this->isHexDark($bgColor);
                $textColor = $isDark ? '#FFFFFF' : '#0F172A';
                $svgContent = $this->renderPptxSlideSvg(
                    $parsed['title'],
                    $parsed['lines'],
                    $parsed['images'] ?? [],
                    $pageNum,
                    $totalParsed,
                    $title,
                    $bgColor
                );
                $svgPath = "presentations/{$eventId}/deck-{$deck->id}/slide-{$pageNum}.svg";
                Storage::disk('public')->put($svgPath, $svgContent);
                $svgUrl = self::publicStorageUrl($svgPath);

                $createdSlides[] = PresentationSlide::create([
                    'event_id' => $eventId,
                    'source_deck_id' => $deck->id,
                    'order_index' => $nextOrder + $idx,
                    'template' => $idx === 0 ? 'cover' : 'image_explain',
                    'render_mode' => 'image_slide',
                    'title' => Str::limit($parsed['title'], 160, ''),
                    'subtitle' => $title,
                    'body_text' => Str::limit(implode("\n", $parsed['lines']), 3500, ''),
                    'image_url' => $svgUrl,
                    'thumbnail_url' => $svgUrl,
                    'bg_color' => $bgColor,
                    'text_color' => $textColor,
                    'module_title' => Str::limit($title, 120, ''),
                    'page_number' => $pageNum,
                    'aspect_ratio' => 16 / 9,
                    'attachment_label' => 'Unduh File Asli (PPTX)',
                    'attachment_url' => $originalUrl,
                    'presenter_notes' => $parsed['notes'] ?? null,
                    'host_speaker' => $idx % 2 === 0 ? 'A' : 'B',
                ]);
            }
        } else {
            // PDF: try native server rasterizer (pdftoppm / Imagick) first, then pure-PHP PDF page & text extraction
            $rasterFiles = $this->tryServerPdfToPng($fullDiskPath, $eventId, $deck->id);
            $pdfPages = $this->extractPdfPages($fullDiskPath, $title);
            $totalPages = max(count($rasterFiles), count($pdfPages));

            for ($idx = 0; $idx < $totalPages; $idx++) {
                $pageNum = $idx + 1;
                $meta = $pdfPages[$idx] ?? [
                    'title' => "{$title} - Halaman {$pageNum}",
                    'lines' => [],
                ];

                $svgContent = $this->renderPdfPageSvg(
                    $meta['title'],
                    $meta['lines'],
                    $pageNum,
                    $totalPages,
                    $title
                );
                $svgPath = "presentations/{$eventId}/deck-{$deck->id}/page-{$pageNum}.svg";
                Storage::disk('public')->put($svgPath, $svgContent);
                $svgUrl = self::publicStorageUrl($svgPath);

                $pngUrl = $rasterFiles[$idx] ?? null;
                $imageUrl = $pngUrl ?: $svgUrl;
                $thumbUrl = $pngUrl ?: $svgUrl;

                $createdSlides[] = PresentationSlide::create([
                    'event_id' => $eventId,
                    'source_deck_id' => $deck->id,
                    'order_index' => $nextOrder + $idx,
                    'template' => $idx === 0 ? 'cover' : 'image_explain',
                    'render_mode' => 'image_slide',
                    'title' => Str::limit($meta['title'], 160, ''),
                    'subtitle' => $file->getClientOriginalName(),
                    'body_text' => Str::limit(implode("\n", $meta['lines']), 3500, ''),
                    'image_url' => $imageUrl,
                    'thumbnail_url' => $thumbUrl,
                    'bg_color' => '#FFFFFF',
                    'text_color' => '#0F172A',
                    'module_title' => Str::limit($title, 120, ''),
                    'page_number' => $pageNum,
                    'aspect_ratio' => 16 / 9,
                    'attachment_label' => 'Unduh File Asli (PDF)',
                    'attachment_url' => $originalUrl,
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
                'title' => Str::limit($title, 160, ''),
                'subtitle' => $file->getClientOriginalName(),
                'body_text' => 'Materi presentasi berhasil diunggah. Klik tombol lampiran di bawah untuk membuka atau mengunduh file asli.',
                'bg_color' => '#1E1B4B',
                'text_color' => '#FFFFFF',
                'module_title' => Str::limit($title, 120, ''),
                'page_number' => 1,
                'attachment_label' => 'Unduh Materi Asli ('.strtoupper($fileType).')',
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

    // -------------------------------------------------------------------------
    // PPTX Extraction & SVG Rendering (Pure PHP ZipArchive + Simple/Regex XML)
    // -------------------------------------------------------------------------
    private function extractPptxSlides(string $fullPath, string $fallbackTitle): array
    {
        if (! class_exists(ZipArchive::class)) {
            return [[
                'title' => $fallbackTitle,
                'lines' => ['Ekstensi PHP zip (ZipArchive) belum aktif. Aktifkan extension=zip di php.ini agar isi slide PPTX dapat diekstrak otomatis.'],
                'notes' => null,
                'bgColor' => '#1E1B4B',
                'images' => [],
            ]];
        }

        $zip = new ZipArchive();
        if ($zip->open($fullPath) !== true) {
            return [[
                'title' => $fallbackTitle,
                'lines' => ['File PPTX tersimpan, namun arsip presentasi tidak dapat dibuka.'],
                'notes' => null,
                'bgColor' => '#1E1B4B',
                'images' => [],
            ]];
        }

        $presXml = $zip->getFromName('ppt/presentation.xml') ?: '';
        $themeXml = $zip->getFromName('ppt/theme/theme1.xml') ?: '';
        $masterXml = $zip->getFromName('ppt/slideMasters/slideMaster1.xml') ?: '';
        $themeColors = $this->parseThemeColors($themeXml);

        $slideWidthEmu = 12192000;
        $slideHeightEmu = 6858000;
        if (preg_match('/<p:sldSz\b([^>]*)\/?>/i', $presXml, $szMatch)) {
            if (preg_match('/\bcx=["\'](\d+)["\']/i', $szMatch[1], $cxM)) {
                $slideWidthEmu = max(1, (int) $cxM[1]);
            }
            if (preg_match('/\bcy=["\'](\d+)["\']/i', $szMatch[1], $cyM)) {
                $slideHeightEmu = max(1, (int) $cyM[1]);
            }
        }

        $masterBgColor = null;
        if ($masterXml !== '' && preg_match('/<p:bg\b[^>]*>(.*?)<\/p:bg>/si', $masterXml, $mBg)) {
            $masterBgColor = $this->resolvePptxColor($mBg[1], $themeColors);
        }

        $slidePaths = $this->getOrderedPptxSlidePaths($zip, $presXml);
        $slides = [];

        foreach ($slidePaths as $idx => $entry) {
            $num = $idx + 1;
            $xml = $zip->getFromName($entry);
            $paragraphs = [];
            $images = [];
            $bgColor = '#1E1B4B';

            if ($xml !== false) {
                if (preg_match('/<p:bg\b[^>]*>(.*?)<\/p:bg>/si', $xml, $sBg)) {
                    $resolvedBg = $this->resolvePptxColor($sBg[1], $themeColors);
                    if ($resolvedBg) {
                        $bgColor = $resolvedBg;
                    }
                } elseif ($masterBgColor) {
                    $bgColor = $masterBgColor;
                }

                // Extract paragraphs across all text containers (<p:sp>, <a:tbl>, <p:grpSp>)
                if (preg_match_all('/<a:p\b[^>]*>(.*?)<\/a:p>/s', $xml, $pMatches)) {
                    foreach ($pMatches[1] as $pInner) {
                        if (preg_match_all('/<a:t[^>]*>(.*?)<\/a:t>/s', $pInner, $tMatches)) {
                            $joined = '';
                            foreach ($tMatches[1] as $rawRun) {
                                $joined .= html_entity_decode(strip_tags($rawRun), ENT_QUOTES | ENT_XML1, 'UTF-8');
                            }
                            $clean = trim(preg_replace('/\s+/u', ' ', $joined) ?? '');
                            if ($clean !== '' && ! in_array($clean, $paragraphs, true)) {
                                $paragraphs[] = $clean;
                            }
                        }
                    }
                } elseif (preg_match_all('/<a:t[^>]*>(.*?)<\/a:t>/s', $xml, $matches)) {
                    foreach ($matches[1] as $raw) {
                        $clean = trim(html_entity_decode(strip_tags($raw), ENT_QUOTES | ENT_XML1, 'UTF-8'));
                        if ($clean !== '' && ! in_array($clean, $paragraphs, true)) {
                            $paragraphs[] = $clean;
                        }
                    }
                }

                // Extract embedded pictures (<p:pic>) from slide relationships
                $fileBase = basename($entry);
                $relsContent = $zip->getFromName("ppt/slides/_rels/{$fileBase}.rels") ?: '';
                $relsMap = $this->parseRelationshipsXml($relsContent);

                if ($relsMap !== [] && preg_match_all('/<p:pic\b[^>]*>(.*?)<\/p:pic>/si', $xml, $picMatches)) {
                    $scaleX = 1280 / $slideWidthEmu;
                    $scaleY = 720 / $slideHeightEmu;
                    foreach ($picMatches[1] as $picXml) {
                        if (! preg_match('/<a:blip\b[^>]*r:embed=["\']([^"\']+)["\']/i', $picXml, $blipM)) {
                            continue;
                        }
                        $rId = $blipM[1];
                        $target = $relsMap[$rId] ?? null;
                        if (! $target) {
                            continue;
                        }
                        $mediaPath = $this->resolveZipTarget('ppt/slides', $target);
                        $mediaBytes = $zip->getFromName($mediaPath);
                        if ($mediaBytes === false || strlen($mediaBytes) > 4 * 1024 * 1024) {
                            continue;
                        }
                        $mime = $this->guessImageMime($mediaPath);
                        if (! $mime) {
                            continue;
                        }
                        $box = ['x' => 760.0, 'y' => 140.0, 'w' => 420.0, 'h' => 420.0];
                        if (preg_match('/<a:off\b([^>]*)\/?>/i', $picXml, $offM) && preg_match('/<a:ext\b([^>]*)\/?>/i', $picXml, $extM)) {
                            $ox = preg_match('/\bx=["\'](-?\d+)["\']/i', $offM[1], $m1) ? (float) $m1[1] : 0;
                            $oy = preg_match('/\by=["\'](-?\d+)["\']/i', $offM[1], $m2) ? (float) $m2[1] : 0;
                            $cx = preg_match('/\bcx=["\'](\d+)["\']/i', $extM[1], $m3) ? (float) $m3[1] : 0;
                            $cy = preg_match('/\bcy=["\'](\d+)["\']/i', $extM[1], $m4) ? (float) $m4[1] : 0;
                            if ($cx > 0 && $cy > 0) {
                                $box = [
                                    'x' => max(0.0, $ox * $scaleX),
                                    'y' => max(0.0, $oy * $scaleY),
                                    'w' => min(1280.0, $cx * $scaleX),
                                    'h' => min(720.0, $cy * $scaleY),
                                ];
                            }
                        }
                        $images[] = [
                            'x' => $box['x'],
                            'y' => $box['y'],
                            'w' => $box['w'],
                            'h' => $box['h'],
                            'dataUri' => 'data:'.$mime.';base64,'.base64_encode($mediaBytes),
                        ];
                        if (count($images) >= 6) {
                            break;
                        }
                    }
                }
            }

            if (preg_match('/slide(\d+)\.xml$/i', $entry, $numM)) {
                $notesNum = (int) $numM[1];
            } else {
                $notesNum = $num;
            }
            $notesXml = $zip->getFromName("ppt/notesSlides/notesSlide{$notesNum}.xml");
            $notes = null;
            if ($notesXml !== false && preg_match_all('/<a:t[^>]*>(.*?)<\/a:t>/s', $notesXml, $nMatches)) {
                $noteLines = array_filter(array_map(
                    fn ($t) => trim(html_entity_decode(strip_tags($t), ENT_QUOTES | ENT_XML1, 'UTF-8')),
                    $nMatches[1]
                ));
                if (count($noteLines) > 0) {
                    $notes = implode(' ', $noteLines);
                }
            }

            $slideTitle = $paragraphs[0] ?? "{$fallbackTitle} - Slide {$num}";
            $bodyLines = array_slice($paragraphs, 1);

            $slides[] = [
                'title' => $slideTitle,
                'lines' => $bodyLines,
                'notes' => $notes,
                'bgColor' => $bgColor,
                'images' => $images,
            ];
        }

        $zip->close();

        return $slides ?: [[
            'title' => $fallbackTitle,
            'lines' => ['Materi presentasi siap ditayangkan.'],
            'notes' => null,
            'bgColor' => '#1E1B4B',
            'images' => [],
        ]];
    }

    private function getOrderedPptxSlidePaths(ZipArchive $zip, string $presXml): array
    {
        $presRels = $zip->getFromName('ppt/_rels/presentation.xml.rels') ?: '';
        $relsMap = $this->parseRelationshipsXml($presRels);

        if ($presXml !== '' && $relsMap !== []) {
            $ordered = [];
            if (preg_match_all('/<p:sldId\b([^>]*)\/?>/i', $presXml, $m)) {
                foreach ($m[1] as $attrs) {
                    if (preg_match('/\br:id=["\']([^"\']+)["\']/i', $attrs, $rM)) {
                        $target = $relsMap[$rM[1]] ?? null;
                        if ($target) {
                            $full = $this->resolveZipTarget('ppt', $target);
                            if ($zip->locateName($full) !== false) {
                                $ordered[] = $full;
                            }
                        }
                    }
                }
            }
            if (count($ordered) > 0) {
                return $ordered;
            }
        }

        $slideFiles = [];
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $name = $zip->getNameIndex($i);
            if ($name && preg_match('#^ppt/slides/slide(\d+)\.xml$#i', $name, $m)) {
                $slideFiles[(int) $m[1]] = $name;
            }
        }
        ksort($slideFiles);

        return array_values($slideFiles);
    }

    private function parseRelationshipsXml(string $xml): array
    {
        $map = [];
        if ($xml === '') {
            return $map;
        }
        if (preg_match_all('/<Relationship\b([^>]*)\/?>/i', $xml, $matches)) {
            foreach ($matches[1] as $attrs) {
                $id = preg_match('/\bId=["\']([^"\']+)["\']/i', $attrs, $m1) ? $m1[1] : null;
                $target = preg_match('/\bTarget=["\']([^"\']+)["\']/i', $attrs, $m2) ? $m2[1] : null;
                if ($id && $target) {
                    $map[$id] = $target;
                }
            }
        }

        return $map;
    }

    private function resolveZipTarget(string $baseDir, string $target): string
    {
        if (str_starts_with($target, '/')) {
            return ltrim($target, '/');
        }
        $parts = explode('/', trim($baseDir, '/').'/'.$target);
        $resolved = [];
        foreach ($parts as $part) {
            if ($part === '' || $part === '.') {
                continue;
            }
            if ($part === '..') {
                array_pop($resolved);
            } else {
                $resolved[] = $part;
            }
        }

        return implode('/', $resolved);
    }

    private function guessImageMime(string $path): ?string
    {
        return match (strtolower(pathinfo($path, PATHINFO_EXTENSION))) {
            'png' => 'image/png',
            'jpg', 'jpeg' => 'image/jpeg',
            'webp' => 'image/webp',
            'gif' => 'image/gif',
            'svg' => 'image/svg+xml',
            default => null,
        };
    }

    private function parseThemeColors(string $themeXml): array
    {
        $colors = [
            'dk1' => '#0F172A', 'lt1' => '#FFFFFF',
            'dk2' => '#1E293B', 'lt2' => '#F8FAFC',
            'accent1' => '#4F46E5', 'accent2' => '#0EA5E9',
            'accent3' => '#10B981', 'accent4' => '#F59E0B',
            'accent5' => '#EC4899', 'accent6' => '#8B5CF6',
        ];
        if ($themeXml !== '' && preg_match('/<a:clrScheme\b[^>]*>(.*?)<\/a:clrScheme>/si', $themeXml, $m)) {
            foreach (array_keys($colors) as $key) {
                if (preg_match('/<a:'.$key.'\b[^>]*>(.*?)<\/a:'.$key.'>/si', $m[1], $bm)) {
                    if (preg_match('/val=["\']([0-9a-fA-F]{6})["\']/', $bm[1], $hexM)) {
                        $colors[$key] = '#'.strtoupper($hexM[1]);
                    } elseif (preg_match('/lastClr=["\']([0-9a-fA-F]{6})["\']/', $bm[1], $hexM)) {
                        $colors[$key] = '#'.strtoupper($hexM[1]);
                    }
                }
            }
        }
        $colors['tx1'] = $colors['dk1'];
        $colors['tx2'] = $colors['dk2'];
        $colors['bg1'] = $colors['lt1'];
        $colors['bg2'] = $colors['lt2'];

        return $colors;
    }

    private function resolvePptxColor(string $xmlFragment, array $theme): ?string
    {
        if (preg_match('/<a:srgbClr\b[^>]*val=["\']([0-9a-fA-F]{6})["\']/i', $xmlFragment, $m)) {
            return '#'.strtoupper($m[1]);
        }
        if (preg_match('/<a:schemeClr\b[^>]*val=["\']([^"\']+)["\']/i', $xmlFragment, $m)) {
            return $theme[$m[1]] ?? null;
        }

        return null;
    }

    private function isHexDark(string $hex): bool
    {
        $clean = ltrim($hex, '#');
        if (strlen($clean) !== 6) {
            return true;
        }
        $r = hexdec(substr($clean, 0, 2));
        $g = hexdec(substr($clean, 2, 2));
        $b = hexdec(substr($clean, 4, 2));

        return ((0.299 * $r + 0.587 * $g + 0.114 * $b) / 255) < 0.52;
    }

    private function renderPptxSlideSvg(
        string $title,
        array $lines,
        array $images,
        int $page,
        int $total,
        string $deckTitle,
        string $bgColor = '#1E1B4B'
    ): string {
        $esc = static fn (string $s): string => htmlspecialchars($s, ENT_XML1 | ENT_QUOTES, 'UTF-8');
        $isDark = $this->isHexDark($bgColor);
        $titleFill = $isDark ? '#FFFFFF' : '#0F172A';
        $bodyFill = $isDark ? '#E2E8F0' : '#334155';
        $mutedFill = $isDark ? '#A5B4FC' : '#6D28D9';
        $cardHex = $isDark ? '#0F172A' : '#FFFFFF';
        $cardOp = $isDark ? '0.38' : '0.88';
        $strokeHex = $isDark ? '#FFFFFF' : '#0F172A';
        $strokeOp = $isDark ? '0.16' : '0.10';

        $imageNodes = '';
        foreach ($images as $img) {
            $imageNodes .= sprintf(
                '<image x="%.1f" y="%.1f" width="%.1f" height="%.1f" preserveAspectRatio="xMidYMid meet" href="%s"/>',
                $img['x'],
                $img['y'],
                $img['w'],
                $img['h'],
                $esc($img['dataUri'])
            );
        }

        $hasSideImages = count($images) > 0;
        $titleMaxChars = $hasSideImages ? 28 : 42;
        $bodyMaxChars = $hasSideImages ? 42 : 66;

        $titleWrapped = $this->wrapUtf8($title, $titleMaxChars);
        $titleNodes = '';
        $ty = 148;
        foreach (array_slice($titleWrapped, 0, 2) as $tLine) {
            $titleNodes .= '<text x="92" y="'.$ty.'" fill="'.$titleFill.'" font-family="Plus Jakarta Sans, DM Sans, sans-serif" font-size="38" font-weight="800">'.$esc($tLine).'</text>';
            $ty += 48;
        }

        $y = max(238, $ty + 18);
        $lineNodes = '';
        foreach (array_slice($lines, 0, 9) as $line) {
            foreach ($this->wrapUtf8($line, $bodyMaxChars) as $subIdx => $subLine) {
                if ($y > 612) {
                    break 2;
                }
                $prefix = $subIdx === 0 ? '• ' : '  ';
                $lineNodes .= '<text x="92" y="'.$y.'" fill="'.$bodyFill.'" font-family="DM Sans, sans-serif" font-size="23" font-weight="500">'.$esc($prefix.$subLine).'</text>';
                $y += 35;
            }
            $y += 8;
        }

        $bgRect = $bgColor === '#1E1B4B'
            ? '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1E1B4B"/><stop offset="55%" stop-color="#312E81"/><stop offset="100%" stop-color="#0F172A"/></linearGradient></defs><rect width="1280" height="720" fill="url(#bg)"/>'
            : '<rect width="1280" height="720" fill="'.$esc($bgColor).'"/>';

        return <<<SVG
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
  {$bgRect}
  <circle cx="1160" cy="110" r="180" fill="#7C3AED" opacity="0.16"/>
  <circle cx="140" cy="650" r="220" fill="#10B981" opacity="0.12"/>
  <rect x="60" y="46" width="1160" height="628" rx="24" fill="{$cardHex}" fill-opacity="{$cardOp}" stroke="{$strokeHex}" stroke-opacity="{$strokeOp}"/>
  {$imageNodes}
  <text x="92" y="94" fill="{$mutedFill}" font-family="Plus Jakarta Sans, DM Sans, sans-serif" font-size="18" font-weight="700">{$esc($deckTitle)}</text>
  {$titleNodes}
  {$lineNodes}
  <text x="1188" y="646" text-anchor="end" fill="{$mutedFill}" font-family="Plus Jakarta Sans, DM Sans, sans-serif" font-size="17" font-weight="700">Slide {$page} / {$total}</text>
</svg>
SVG;
    }

    // -------------------------------------------------------------------------
    // PDF Extraction & Rendering (Server pdftoppm/Imagick OR Pure PHP Fallback)
    // -------------------------------------------------------------------------
    private function tryServerPdfToPng(string $pdfPath, int $eventId, int $deckId): array
    {
        $urls = [];
        $outDir = Storage::disk('public')->path("presentations/{$eventId}/deck-{$deckId}");
        if (! is_dir($outDir)) {
            @mkdir($outDir, 0775, true);
        }

        // Option 1: pdftoppm (Poppler) if installed on system
        if (function_exists('exec') && ! $this->isExecDisabled()) {
            $bin = null;
            foreach (['pdftoppm', '/usr/bin/pdftoppm', '/usr/local/bin/pdftoppm'] as $cand) {
                $checkOut = [];
                $code = 1;
                @exec(escapeshellcmd($cand).' -v 2>&1', $checkOut, $code);
                if ($code === 0 || $code === 99) {
                    $bin = $cand;
                    break;
                }
            }
            if ($bin) {
                $prefix = $outDir.DIRECTORY_SEPARATOR.'pdfpage';
                $cmd = escapeshellcmd($bin).' -png -r 140 -l 80 '.escapeshellarg($pdfPath).' '.escapeshellarg($prefix).' 2>&1';
                @exec($cmd);
                $files = glob($prefix.'-*.png') ?: [];
                natsort($files);
                foreach (array_values($files) as $i => $pngFile) {
                    $pageNum = $i + 1;
                    $target = "presentations/{$eventId}/deck-{$deckId}/page-{$pageNum}.png";
                    @rename($pngFile, Storage::disk('public')->path($target));
                    $urls[] = self::publicStorageUrl($target);
                }
                if (count($urls) > 0) {
                    return $urls;
                }
            }
        }

        // Option 2: PHP Imagick extension
        if (extension_loaded('imagick') && class_exists(\Imagick::class)) {
            try {
                $im = new \Imagick();
                $im->setResolution(144, 144);
                $im->readImage($pdfPath);
                $count = min(80, $im->getNumberImages());
                for ($i = 0; $i < $count; $i++) {
                    $im->setIteratorIndex($i);
                    $im->setImageBackgroundColor('white');
                    $im->setImageAlphaChannel(\Imagick::ALPHACHANNEL_REMOVE);
                    $im->setImageFormat('png');
                    $pageNum = $i + 1;
                    $relPath = "presentations/{$eventId}/deck-{$deckId}/page-{$pageNum}.png";
                    Storage::disk('public')->put($relPath, $im->getImageBlob());
                    $urls[] = self::publicStorageUrl($relPath);
                }
                $im->clear();
            } catch (\Throwable) {
                return [];
            }
        }

        return $urls;
    }

    private function isExecDisabled(): bool
    {
        $disabled = array_map('trim', explode(',', (string) ini_get('disable_functions')));

        return in_array('exec', $disabled, true);
    }

    private function extractPdfPages(string $fullPath, string $fallbackTitle): array
    {
        $raw = @file_get_contents($fullPath);
        if ($raw === false || $raw === '') {
            return [['title' => "{$fallbackTitle} - Halaman 1", 'lines' => []]];
        }

        // Determine page count from /Pages /Count N or individual /Type /Page objects
        $pageCount = 0;
        if (preg_match_all('/\/Type\s*\/Pages\b[^>]*\/Count\s+(\d+)/s', $raw, $cntMatches)) {
            foreach ($cntMatches[1] as $cnt) {
                $pageCount = max($pageCount, (int) $cnt);
            }
        }

        // Index PDF objects ("N 0 obj ... endobj")
        $objects = [];
        if (preg_match_all('/(\d+)\s+\d+\s+obj\b(.*?)endobj/s', $raw, $objMatches, PREG_SET_ORDER)) {
            foreach ($objMatches as $m) {
                $objects[(int) $m[1]] = $m[2];
            }
        }

        $pageObjects = [];
        foreach ($objects as $objId => $body) {
            if (preg_match('/\/Type\s*\/Page\b(?!s)/', $body)) {
                $pageObjects[$objId] = $body;
            }
        }

        if ($pageCount <= 0) {
            $pageCount = count($pageObjects) ?: 1;
        }
        $pageCount = max(1, min(120, $pageCount));

        // Extract text per Page object when /Contents references map cleanly
        $pages = [];
        if (count($pageObjects) > 0) {
            $idx = 0;
            foreach (array_slice($pageObjects, 0, $pageCount) as $pageBody) {
                $idx++;
                $contentIds = [];
                if (preg_match('/\/Contents\s*\[([^\]]+)\]/s', $pageBody, $cArr)) {
                    if (preg_match_all('/(\d+)\s+\d+\s+R/', $cArr[1], $refs)) {
                        $contentIds = array_map('intval', $refs[1]);
                    }
                } elseif (preg_match('/\/Contents\s+(\d+)\s+\d+\s+R/', $pageBody, $cOne)) {
                    $contentIds = [(int) $cOne[1]];
                }

                $lines = [];
                foreach ($contentIds as $cid) {
                    if (isset($objects[$cid])) {
                        array_push($lines, ...$this->extractTextFromPdfStreamObject($objects[$cid]));
                    }
                }

                $lines = $this->cleanPdfLines($lines);
                $pageTitle = $lines[0] ?? "{$fallbackTitle} - Halaman {$idx}";
                $pages[] = [
                    'title' => $pageTitle,
                    'lines' => array_slice($lines, 1, 10),
                ];
            }
        }

        // Pad if /Count exceeded matched leaf page objects (e.g. compressed object streams in PDF 1.5+)
        while (count($pages) < $pageCount) {
            $num = count($pages) + 1;
            $pages[] = [
                'title' => "{$fallbackTitle} - Halaman {$num}",
                'lines' => [],
            ];
        }

        return $pages;
    }

    private function extractTextFromPdfStreamObject(string $objBody): array
    {
        if (! preg_match('/stream\r?\n(.*?)\r?\n?endstream/s', $objBody, $sm)) {
            return [];
        }
        $data = $sm[1];
        if (str_contains($objBody, '/FlateDecode')) {
            $decoded = @gzuncompress($data);
            if ($decoded === false && strlen($data) > 2) {
                $decoded = @gzinflate(substr($data, 2));
            }
            if ($decoded !== false) {
                $data = $decoded;
            }
        }

        $lines = [];
        if (preg_match_all('/BT\b(.*?)\bET/s', $data, $btBlocks)) {
            foreach ($btBlocks[1] as $bt) {
                $lineParts = [];
                if (preg_match_all('/\((?:\\\\.|[^\\\\()])*\)\s*Tj|\[(.*?)\]\s*TJ/s', $bt, $txtOps, PREG_SET_ORDER)) {
                    foreach ($txtOps as $op) {
                        $segment = $op[0];
                        if (preg_match_all('/\(((?:\\\\.|[^\\\\()])*)\)/s', $segment, $strM)) {
                            foreach ($strM[1] as $rawStr) {
                                $lineParts[] = $this->decodePdfLiteralString($rawStr);
                            }
                        }
                    }
                }
                $joined = trim(preg_replace('/\s+/u', ' ', implode('', $lineParts)) ?? '');
                if ($joined !== '') {
                    $lines[] = $joined;
                }
            }
        }

        return $lines;
    }

    private function decodePdfLiteralString(string $raw): string
    {
        $un = strtr($raw, [
            '\\n' => "\n",
            '\\r' => ' ',
            '\\t' => ' ',
            '\\(' => '(',
            '\\)' => ')',
            '\\\\' => '\\',
        ]);
        $un = preg_replace('/[^\P{C}\n]/u', '', $un) ?? '';

        return mb_convert_encoding($un, 'UTF-8', 'UTF-8, ISO-8859-1');
    }

    private function cleanPdfLines(array $lines): array
    {
        $out = [];
        foreach ($lines as $line) {
            $clean = trim(preg_replace('/\s+/u', ' ', $line) ?? '');
            if (mb_strlen($clean, 'UTF-8') < 2) {
                continue;
            }
            if (! in_array($clean, $out, true)) {
                $out[] = $clean;
            }
        }

        return $out;
    }

    private function renderPdfPageSvg(string $title, array $lines, int $page, int $total, string $deckTitle): string
    {
        $esc = static fn (string $s): string => htmlspecialchars($s, ENT_XML1 | ENT_QUOTES, 'UTF-8');

        $titleWrapped = $this->wrapUtf8($title, 42);
        $titleNodes = '';
        $ty = 154;
        foreach (array_slice($titleWrapped, 0, 2) as $tLine) {
            $titleNodes .= '<text x="96" y="'.$ty.'" fill="#0F172A" font-family="Plus Jakarta Sans, DM Sans, sans-serif" font-size="36" font-weight="800">'.$esc($tLine).'</text>';
            $ty += 46;
        }

        $displayLines = count($lines) > 0
            ? $lines
            : ['Halaman PDF ini berisi materi visual/grafis dan siap ditampilkan pada penampil PDF bawaan maupun diunduh.'];

        $y = max(246, $ty + 22);
        $lineNodes = '';
        foreach (array_slice($displayLines, 0, 8) as $line) {
            foreach ($this->wrapUtf8($line, 66) as $subIdx => $subLine) {
                if ($y > 604) {
                    break 2;
                }
                $prefix = $subIdx === 0 ? '• ' : '  ';
                $lineNodes .= '<text x="96" y="'.$y.'" fill="#334155" font-family="DM Sans, sans-serif" font-size="22" font-weight="500">'.$esc($prefix.$subLine).'</text>';
                $y += 34;
            }
            $y += 6;
        }

        return <<<SVG
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
  <rect width="1280" height="720" fill="#F8FAFC"/>
  <rect x="48" y="40" width="1184" height="640" rx="22" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
  <rect x="48" y="40" width="1184" height="10" rx="5" fill="#6D28D9"/>
  <text x="96" y="98" fill="#6D28D9" font-family="Plus Jakarta Sans, DM Sans, sans-serif" font-size="18" font-weight="700">{$esc($deckTitle)} · DOKUMEN PDF</text>
  {$titleNodes}
  {$lineNodes}
  <text x="1184" y="644" text-anchor="end" fill="#64748B" font-family="Plus Jakarta Sans, DM Sans, sans-serif" font-size="18" font-weight="700">Halaman {$page} / {$total}</text>
</svg>
SVG;
    }

    private function wrapUtf8(string $text, int $maxChars): array
    {
        $words = preg_split('/\s+/u', trim($text)) ?: [];
        $lines = [];
        $current = '';
        foreach ($words as $word) {
            $candidate = $current === '' ? $word : $current.' '.$word;
            if (mb_strlen($candidate, 'UTF-8') <= $maxChars) {
                $current = $candidate;
            } else {
                if ($current !== '') {
                    $lines[] = $current;
                }
                $current = mb_strlen($word, 'UTF-8') > $maxChars
                    ? mb_substr($word, 0, $maxChars - 1, 'UTF-8').'…'
                    : $word;
            }
        }
        if ($current !== '') {
            $lines[] = $current;
        }

        return $lines ?: [''];
    }
}
