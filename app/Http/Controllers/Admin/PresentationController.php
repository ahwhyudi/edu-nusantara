<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AppSetting;
use App\Models\LiveSession;
use App\Models\PresentationDeck;
use App\Models\PresentationSlide;
use App\Models\TrainingEvent;
use App\Services\PresentationProcessorService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\View\View;

class PresentationController extends Controller
{
    public function uploadDeck(Request $request, TrainingEvent $event, PresentationProcessorService $processor): RedirectResponse
    {
        $data = $request->validate([
            'title' => ['nullable', 'string', 'max:160'],
            'deck_file' => ['required', 'file', 'max:51200'],
            'replace_existing' => ['nullable', 'boolean'],
            'publish_live' => ['nullable', 'boolean'],
        ]);

        $uploadedFile = $request->file('deck_file');
        $ext = strtolower((string) $uploadedFile?->getClientOriginalExtension());
        if (! in_array($ext, ['pdf', 'pptx'], true)) {
            return back()
                ->withInput()
                ->withErrors(['deck_file' => 'Format file harus PowerPoint (.pptx) atau PDF (.pdf).']);
        }

        $deckTitle = trim((string) ($data['title'] ?? ''));
        if ($deckTitle === '') {
            $baseName = pathinfo((string) $uploadedFile->getClientOriginalName(), PATHINFO_FILENAME);
            $deckTitle = trim((string) str_replace(['_', '-'], ' ', $baseName)) ?: 'Materi Presentasi';
        }

        $replaceExisting = $request->boolean('replace_existing');
        $publishLive = $request->has('publish_live') ? $request->boolean('publish_live') : true;

        if ($replaceExisting) {
            DB::transaction(function () use ($event) {
                $oldDecks = PresentationDeck::where('event_id', $event->id)->get();
                foreach ($oldDecks as $oldDeck) {
                    if ($oldDeck->original_file_path) {
                        Storage::disk('public')->delete($oldDeck->original_file_path);
                    }
                    Storage::disk('public')->deleteDirectory("presentations/{$event->id}/deck-{$oldDeck->id}");
                    $oldDeck->delete();
                }
                PresentationSlide::where('event_id', $event->id)->delete();
                LiveSession::where('event_id', $event->id)->update([
                    'active_slide_id' => null,
                    'active_slide_index' => 0,
                ]);
            });
        }

        $result = $processor->importDeck(
            $event->id,
            $uploadedFile,
            $deckTitle,
            $request->user()?->id
        );

        $firstSlide = $result['slides'][0] ?? null;
        if ($firstSlide) {
            $allSlides = PresentationSlide::where('event_id', $event->id)->orderBy('order_index')->get()->values();
            $firstIdx = $allSlides->search(fn ($s) => (int) $s->id === (int) $firstSlide->id);
            $firstIdx = $firstIdx === false ? 0 : (int) $firstIdx;

            if ($publishLive) {
                LiveSession::updateOrCreate(
                    ['event_id' => $event->id],
                    [
                        'mode' => 'presentation',
                        'session_status' => 'live',
                        'active_slide_id' => $firstSlide->id,
                        'active_slide_index' => $firstIdx,
                        'music_track' => 'presentation',
                    ]
                );
            } else {
                LiveSession::where('event_id', $event->id)
                    ->whereNull('active_slide_id')
                    ->update([
                        'active_slide_id' => $firstSlide->id,
                        'active_slide_index' => $firstIdx,
                    ]);
            }
        }

        $slideCount = count($result['slides']);
        $statusMsg = $publishLive
            ? "Materi \"{$deckTitle}\" ({$slideCount} slide) berhasil diunggah dan langsung ditayangkan ke peserta."
            : "Materi \"{$deckTitle}\" ({$slideCount} slide) berhasil diunggah ke daftar slide.";

        $redirectUrl = route('admin.dashboard', [
            'tab' => 'presentations',
            'event_id' => $event->id,
            'slide_id' => $firstSlide?->id,
        ], false);

        return redirect($redirectUrl)->with('status', $statusMsg);
    }

    public function storeSlide(Request $request, TrainingEvent $event): RedirectResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:160'],
            'subtitle' => ['nullable', 'string', 'max:255'],
            'module_title' => ['nullable', 'string', 'max:120'],
            'template' => ['required', 'in:cover,intro,main,image_explain,video,discussion,reflection,conclusion'],
            'render_mode' => ['nullable', 'in:template,image_slide'],
            'body_text' => ['nullable', 'string', 'max:4000'],
            'bg_color' => ['nullable', 'string', 'max:20'],
            'text_color' => ['nullable', 'string', 'max:20'],
            'image_file' => ['nullable', 'image', 'max:5120'],
            'image_url' => ['nullable', 'string', 'max:500'],
            'video_url' => ['nullable', 'string', 'max:500'],
            'presenter_notes' => ['nullable', 'string'],
            'host_dialog' => ['nullable', 'string', 'max:400'],
            'host_speaker' => ['nullable', 'in:A,B'],
        ]);

        $imageUrl = $data['image_url'] ?? null;
        if ($request->hasFile('image_file')) {
            $path = $request->file('image_file')->store("slides/{$event->id}", 'public');
            $imageUrl = PresentationProcessorService::publicStorageUrl($path);
        }

        $nextOrder = ((int) PresentationSlide::where('event_id', $event->id)->max('order_index')) + 1;
        if (PresentationSlide::where('event_id', $event->id)->count() === 0) {
            $nextOrder = 0;
        }

        $slide = PresentationSlide::create([
            'event_id' => $event->id,
            'order_index' => $nextOrder,
            'template' => $data['template'],
            'render_mode' => $data['render_mode'] ?? 'template',
            'title' => $data['title'],
            'subtitle' => $data['subtitle'] ?? null,
            'module_title' => $data['module_title'] ?? null,
            'body_text' => $data['body_text'] ?? '',
            'bg_color' => $data['bg_color'] ?: '#1E1B4B',
            'text_color' => $data['text_color'] ?: '#FFFFFF',
            'image_url' => $imageUrl,
            'thumbnail_url' => $imageUrl,
            'video_url' => $data['video_url'] ?? null,
            'presenter_notes' => $data['presenter_notes'] ?? null,
            'host_dialog' => $data['host_dialog'] ?? null,
            'host_speaker' => $data['host_speaker'] ?? 'A',
        ]);

        LiveSession::where('event_id', $event->id)
            ->whereNull('active_slide_id')
            ->update(['active_slide_id' => $slide->id, 'active_slide_index' => 0]);

        return redirect(route('admin.dashboard', [
            'tab' => 'presentations',
            'event_id' => $event->id,
            'slide_id' => $slide->id,
        ], false))->with('status', "Slide \"{$slide->title}\" berhasil ditambahkan.");
    }

    public function updateSlide(Request $request, TrainingEvent $event, PresentationSlide $slide): RedirectResponse
    {
        abort_unless((int) $slide->event_id === (int) $event->id, 404);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:160'],
            'subtitle' => ['nullable', 'string', 'max:255'],
            'module_title' => ['nullable', 'string', 'max:120'],
            'template' => ['required', 'in:cover,intro,main,image_explain,video,discussion,reflection,conclusion'],
            'render_mode' => ['nullable', 'in:template,image_slide'],
            'body_text' => ['nullable', 'string', 'max:4000'],
            'bg_color' => ['nullable', 'string', 'max:20'],
            'text_color' => ['nullable', 'string', 'max:20'],
            'image_file' => ['nullable', 'image', 'max:5120'],
            'image_url' => ['nullable', 'string', 'max:500'],
            'video_url' => ['nullable', 'string', 'max:500'],
            'attachment_label' => ['nullable', 'string', 'max:120'],
            'attachment_url' => ['nullable', 'string', 'max:500'],
            'presenter_notes' => ['nullable', 'string'],
            'host_dialog' => ['nullable', 'string', 'max:400'],
            'host_speaker' => ['nullable', 'in:A,B'],
            'push_live' => ['nullable', 'boolean'],
        ]);

        $imageUrl = array_key_exists('image_url', $data) ? ($data['image_url'] ?: null) : $slide->image_url;
        if ($request->hasFile('image_file')) {
            $path = $request->file('image_file')->store("slides/{$event->id}", 'public');
            $imageUrl = PresentationProcessorService::publicStorageUrl($path);
        }

        $slide->update([
            'template' => $data['template'],
            'render_mode' => $data['render_mode'] ?? $slide->render_mode,
            'title' => $data['title'],
            'subtitle' => $data['subtitle'] ?? null,
            'module_title' => $data['module_title'] ?? null,
            'body_text' => $data['body_text'] ?? '',
            'bg_color' => $data['bg_color'] ?: $slide->bg_color,
            'text_color' => $data['text_color'] ?: $slide->text_color,
            'image_url' => $imageUrl,
            'thumbnail_url' => $imageUrl ?: $slide->thumbnail_url,
            'video_url' => $data['video_url'] ?? null,
            'attachment_label' => $data['attachment_label'] ?? $slide->attachment_label,
            'attachment_url' => $data['attachment_url'] ?? $slide->attachment_url,
            'presenter_notes' => $data['presenter_notes'] ?? null,
            'host_dialog' => $data['host_dialog'] ?? null,
            'host_speaker' => $data['host_speaker'] ?? 'A',
        ]);

        if ($request->boolean('push_live')) {
            $allSlides = PresentationSlide::where('event_id', $event->id)->orderBy('order_index')->get()->values();
            $idx = $allSlides->search(fn ($s) => (int) $s->id === (int) $slide->id);
            LiveSession::updateOrCreate(
                ['event_id' => $event->id],
                [
                    'mode' => 'presentation',
                    'session_status' => 'live',
                    'active_slide_id' => $slide->id,
                    'active_slide_index' => $idx === false ? 0 : (int) $idx,
                    'host_dialog_text' => $slide->host_dialog ?: '',
                    'host_speaker' => $slide->host_speaker ?: 'A',
                ]
            );

            return back()->with('status', "Slide \"{$slide->title}\" disimpan dan ditayangkan ke peserta.");
        }

        return back()->with('status', "Slide \"{$slide->title}\" berhasil diperbarui.");
    }

    public function pushSlide(TrainingEvent $event, PresentationSlide $slide): RedirectResponse
    {
        abort_unless((int) $slide->event_id === (int) $event->id, 404);
        $allSlides = PresentationSlide::where('event_id', $event->id)->orderBy('order_index')->get()->values();
        $idx = $allSlides->search(fn ($s) => (int) $s->id === (int) $slide->id);

        LiveSession::updateOrCreate(
            ['event_id' => $event->id],
            [
                'mode' => 'presentation',
                'session_status' => 'live',
                'active_slide_id' => $slide->id,
                'active_slide_index' => $idx === false ? 0 : (int) $idx,
                'host_dialog_text' => $slide->host_dialog ?: '',
                'host_speaker' => $slide->host_speaker ?: 'A',
                'music_track' => 'presentation',
            ]
        );

        return redirect(route('admin.dashboard', [
            'tab' => 'presentations',
            'event_id' => $event->id,
            'slide_id' => $slide->id,
        ], false))->with('status', "Slide \"{$slide->title}\" sedang ditayangkan ke peserta.");
    }

    public function pushDeck(TrainingEvent $event, PresentationDeck $deck): RedirectResponse
    {
        abort_unless((int) $deck->event_id === (int) $event->id, 404);
        $allSlides = PresentationSlide::where('event_id', $event->id)->orderBy('order_index')->get()->values();
        $idx = $allSlides->search(fn ($s) => (int) $s->source_deck_id === (int) $deck->id);

        if ($idx === false) {
            return back()->withErrors(['deck' => "Slide untuk materi \"{$deck->title}\" tidak ditemukan."]);
        }

        $targetSlide = $allSlides[$idx];
        LiveSession::updateOrCreate(
            ['event_id' => $event->id],
            [
                'mode' => 'presentation',
                'session_status' => 'live',
                'active_slide_id' => $targetSlide->id,
                'active_slide_index' => (int) $idx,
                'host_dialog_text' => $targetSlide->host_dialog ?: '',
                'host_speaker' => $targetSlide->host_speaker ?: 'A',
                'music_track' => 'presentation',
            ]
        );

        return redirect(route('admin.dashboard', [
            'tab' => 'presentations',
            'event_id' => $event->id,
            'slide_id' => $targetSlide->id,
        ], false))->with('status', "Materi \"{$deck->title}\" mulai ditayangkan real-time ke seluruh peserta.");
    }

    public function duplicateSlide(TrainingEvent $event, PresentationSlide $slide): RedirectResponse
    {
        abort_unless((int) $slide->event_id === (int) $event->id, 404);
        $nextOrder = ((int) PresentationSlide::where('event_id', $event->id)->max('order_index')) + 1;

        $copy = $slide->replicate();
        $copy->title = $slide->title.' (Salinan)';
        $copy->order_index = $nextOrder;
        $copy->save();

        return redirect(route('admin.dashboard', [
            'tab' => 'presentations',
            'event_id' => $event->id,
            'slide_id' => $copy->id,
        ], false))->with('status', "Slide \"{$slide->title}\" berhasil diduplikasi.");
    }

    public function reorderSlide(Request $request, TrainingEvent $event, PresentationSlide $slide): RedirectResponse
    {
        abort_unless((int) $slide->event_id === (int) $event->id, 404);
        $direction = $request->validate(['direction' => ['required', 'in:up,down']])['direction'];

        $slides = PresentationSlide::where('event_id', $event->id)->orderBy('order_index')->get()->values();
        $idx = $slides->search(fn ($s) => (int) $s->id === (int) $slide->id);
        if ($idx !== false) {
            $targetIdx = $direction === 'up' ? $idx - 1 : $idx + 1;
            if ($targetIdx >= 0 && $targetIdx < $slides->count()) {
                $swap = $slides[$targetIdx];
                $temp = $slide->order_index;
                $slide->update(['order_index' => $swap->order_index]);
                $swap->update(['order_index' => $temp]);
            }
        }

        return back()->with('status', 'Urutan slide berhasil diperbarui.');
    }

    public function destroySlide(TrainingEvent $event, PresentationSlide $slide): RedirectResponse
    {
        abort_unless((int) $slide->event_id === (int) $event->id, 404);
        $wasActive = LiveSession::where('event_id', $event->id)->where('active_slide_id', $slide->id)->exists();
        $slide->delete();

        $remaining = PresentationSlide::where('event_id', $event->id)->orderBy('order_index')->get()->values();
        foreach ($remaining as $index => $item) {
            $item->update(['order_index' => $index]);
        }

        if ($wasActive) {
            $nextActive = $remaining->first();
            LiveSession::where('event_id', $event->id)->update([
                'active_slide_id' => $nextActive?->id,
                'active_slide_index' => 0,
            ]);
        }

        return redirect(route('admin.dashboard', [
            'tab' => 'presentations',
            'event_id' => $event->id,
        ], false))->with('status', 'Slide berhasil dihapus.');
    }

    public function destroyDeck(TrainingEvent $event, PresentationDeck $deck): RedirectResponse
    {
        abort_unless((int) $deck->event_id === (int) $event->id, 404);
        if ($deck->original_file_path) {
            Storage::disk('public')->delete($deck->original_file_path);
        }
        Storage::disk('public')->deleteDirectory("presentations/{$event->id}/deck-{$deck->id}");
        PresentationSlide::where('event_id', $event->id)->where('source_deck_id', $deck->id)->delete();
        $deck->delete();

        $remaining = PresentationSlide::where('event_id', $event->id)->orderBy('order_index')->get()->values();
        foreach ($remaining as $index => $item) {
            $item->update(['order_index' => $index]);
        }

        $session = LiveSession::where('event_id', $event->id)->first();
        if ($session && $session->active_slide_id && ! $remaining->contains('id', $session->active_slide_id)) {
            $session->update([
                'active_slide_id' => $remaining->first()?->id,
                'active_slide_index' => 0,
            ]);
        }

        return redirect(route('admin.dashboard', [
            'tab' => 'presentations',
            'event_id' => $event->id,
        ], false))->with('status', 'File presentasi dan slide turunannya berhasil dihapus.');
    }

    public function presenterMode(TrainingEvent $event): View
    {
        $settings = AppSetting::global();
        $liveSession = LiveSession::firstOrCreate(['event_id' => $event->id]);
        $slides = PresentationSlide::where('event_id', $event->id)->orderBy('order_index')->get();
        $participantsOnline = $event->participants()->where('is_online', true)->count();

        return view('admin.presenter', compact('settings', 'event', 'liveSession', 'slides', 'participantsOnline'));
    }
}
