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
use Illuminate\Support\Facades\Storage;
use Illuminate\View\View;

class PresentationController extends Controller
{
    public function uploadDeck(Request $request, TrainingEvent $event, PresentationProcessorService $processor): RedirectResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:160'],
            'deck_file' => ['required', 'file', 'mimes:pdf,pptx', 'max:51200'],
            'page_images.*' => ['nullable', 'image', 'max:8192'],
        ]);

        $result = $processor->importDeck(
            $event->id,
            $request->file('deck_file'),
            $data['title'],
            $request->user()?->id,
            $request->file('page_images', [])
        );

        $firstSlide = $result['slides'][0] ?? null;
        if ($firstSlide) {
            LiveSession::where('event_id', $event->id)
                ->whereNull('active_slide_id')
                ->update(['active_slide_id' => $firstSlide->id, 'active_slide_index' => 0]);
        }

        return back()->with('status', 'File materi berhasil diunggah dan dikonversi menjadi '.count($result['slides']).' slide.');
    }

    public function storeSlide(Request $request, TrainingEvent $event): RedirectResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:160'],
            'subtitle' => ['nullable', 'string', 'max:255'],
            'module_title' => ['nullable', 'string', 'max:120'],
            'template' => ['required', 'in:cover,intro,main,image_explain,video,discussion,reflection,conclusion'],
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
            $imageUrl = Storage::disk('public')->url($path);
        }

        $nextOrder = PresentationSlide::where('event_id', $event->id)->count();

        $slide = PresentationSlide::create([
            'event_id' => $event->id,
            'order_index' => $nextOrder,
            'template' => $data['template'],
            'render_mode' => 'template',
            'title' => $data['title'],
            'subtitle' => $data['subtitle'] ?? null,
            'module_title' => $data['module_title'] ?? null,
            'body_text' => $data['body_text'] ?? '',
            'bg_color' => $data['bg_color'] ?: '#1E1B4B',
            'text_color' => $data['text_color'] ?: '#FFFFFF',
            'image_url' => $imageUrl,
            'video_url' => $data['video_url'] ?? null,
            'presenter_notes' => $data['presenter_notes'] ?? null,
            'host_dialog' => $data['host_dialog'] ?? null,
            'host_speaker' => $data['host_speaker'] ?? 'A',
        ]);

        LiveSession::where('event_id', $event->id)
            ->whereNull('active_slide_id')
            ->update(['active_slide_id' => $slide->id, 'active_slide_index' => 0]);

        return back()->with('status', "Slide \"{$slide->title}\" berhasil ditambahkan.");
    }

    public function updateSlide(Request $request, TrainingEvent $event, PresentationSlide $slide): RedirectResponse
    {
        abort_unless((int) $slide->event_id === (int) $event->id, 404);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:160'],
            'subtitle' => ['nullable', 'string', 'max:255'],
            'module_title' => ['nullable', 'string', 'max:120'],
            'template' => ['required', 'in:cover,intro,main,image_explain,video,discussion,reflection,conclusion'],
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

        $imageUrl = array_key_exists('image_url', $data) ? ($data['image_url'] ?: null) : $slide->image_url;
        if ($request->hasFile('image_file')) {
            $path = $request->file('image_file')->store("slides/{$event->id}", 'public');
            $imageUrl = Storage::disk('public')->url($path);
        }

        $slide->update([
            'template' => $data['template'],
            'title' => $data['title'],
            'subtitle' => $data['subtitle'] ?? null,
            'module_title' => $data['module_title'] ?? null,
            'body_text' => $data['body_text'] ?? '',
            'bg_color' => $data['bg_color'] ?: $slide->bg_color,
            'text_color' => $data['text_color'] ?: $slide->text_color,
            'image_url' => $imageUrl,
            'video_url' => $data['video_url'] ?? null,
            'presenter_notes' => $data['presenter_notes'] ?? null,
            'host_dialog' => $data['host_dialog'] ?? null,
            'host_speaker' => $data['host_speaker'] ?? 'A',
        ]);

        return back()->with('status', "Slide \"{$slide->title}\" berhasil diperbarui.");
    }

    public function duplicateSlide(TrainingEvent $event, PresentationSlide $slide): RedirectResponse
    {
        abort_unless((int) $slide->event_id === (int) $event->id, 404);
        $nextOrder = PresentationSlide::where('event_id', $event->id)->count();

        $copy = $slide->replicate();
        $copy->title = $slide->title.' (Salinan)';
        $copy->order_index = $nextOrder;
        $copy->save();

        return back()->with('status', "Slide \"{$slide->title}\" berhasil diduplikasi.");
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
        $slide->delete();

        $remaining = PresentationSlide::where('event_id', $event->id)->orderBy('order_index')->get();
        foreach ($remaining as $index => $item) {
            $item->update(['order_index' => $index]);
        }

        return back()->with('status', 'Slide berhasil dihapus.');
    }

    public function destroyDeck(TrainingEvent $event, PresentationDeck $deck): RedirectResponse
    {
        abort_unless((int) $deck->event_id === (int) $event->id, 404);
        if ($deck->original_file_path) {
            Storage::disk('public')->delete($deck->original_file_path);
        }
        Storage::disk('public')->deleteDirectory("presentations/{$event->id}/deck-{$deck->id}");
        $deck->delete();

        return back()->with('status', 'File presentasi dan slide turunannya berhasil dihapus.');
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
