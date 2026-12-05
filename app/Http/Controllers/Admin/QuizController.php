<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\LiveSession;
use App\Models\Quiz;
use App\Models\QuizQuestion;
use App\Models\TrainingEvent;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class QuizController extends Controller
{
    public function storeQuiz(Request $request, TrainingEvent $event): RedirectResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:160'],
            'description' => ['nullable', 'string', 'max:1000'],
            'speed_formula' => ['required', 'in:linear,tiered,exponential'],
        ]);

        $quiz = Quiz::create([
            'event_id' => $event->id,
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'speed_formula' => $data['speed_formula'],
        ]);

        LiveSession::where('event_id', $event->id)
            ->whereNull('active_quiz_id')
            ->update(['active_quiz_id' => $quiz->id]);

        return back()->with('status', "Set kuis \"{$quiz->title}\" berhasil dibuat.");
    }

    public function destroyQuiz(TrainingEvent $event, Quiz $quiz): RedirectResponse
    {
        abort_unless((int) $quiz->event_id === (int) $event->id, 404);
        $quiz->delete();

        return back()->with('status', 'Set kuis berhasil dihapus.');
    }

    public function storeQuestion(Request $request, TrainingEvent $event, Quiz $quiz): RedirectResponse
    {
        abort_unless((int) $quiz->event_id === (int) $event->id, 404);

        $data = $request->validate([
            'type' => ['required', 'in:multiple_choice,true_false,short_answer'],
            'prompt' => ['required', 'string', 'max:600'],
            'options_raw' => ['nullable', 'string'],
            'correct_answer' => ['required', 'string', 'max:300'],
            'explanation' => ['nullable', 'string', 'max:1000'],
            'duration_seconds' => ['required', 'integer', 'min:5', 'max:300'],
            'base_points' => ['required', 'integer', 'min:10', 'max:1000'],
            'max_speed_bonus' => ['required', 'integer', 'min:0', 'max:500'],
            'speed_formula' => ['nullable', 'in:linear,tiered,exponential'],
        ]);

        $options = [];
        if ($data['type'] === 'true_false') {
            $options = ['Benar', 'Salah'];
        } elseif ($data['type'] === 'multiple_choice') {
            $lines = preg_split("/\r\n|\n|\r/", trim((string) ($data['options_raw'] ?? ''))) ?: [];
            $options = array_values(array_filter(array_map('trim', $lines), fn ($v) => $v !== ''));
            if (count($options) < 2) {
                return back()->withErrors(['options_raw' => 'Pilihan ganda membutuhkan minimal 2 opsi jawaban (1 opsi per baris).']);
            }
        }

        $question = QuizQuestion::create([
            'event_id' => $event->id,
            'quiz_id' => $quiz->id,
            'order_index' => $quiz->questions()->count(),
            'type' => $data['type'],
            'prompt' => $data['prompt'],
            'options' => $options,
            'duration_seconds' => $data['duration_seconds'],
            'base_points' => $data['base_points'],
            'max_speed_bonus' => $data['max_speed_bonus'],
            'speed_formula' => $data['speed_formula'] ?? $quiz->speed_formula,
            'correct_answer' => trim($data['correct_answer']),
            'explanation' => trim((string) ($data['explanation'] ?? '')),
        ]);

        LiveSession::where('event_id', $event->id)
            ->whereNull('active_question_id')
            ->update(['active_quiz_id' => $quiz->id, 'active_question_id' => $question->id]);

        return back()->with('status', 'Soal kuis berhasil ditambahkan.');
    }

    public function destroyQuestion(TrainingEvent $event, QuizQuestion $question): RedirectResponse
    {
        abort_unless((int) $question->event_id === (int) $event->id, 404);
        $question->delete();

        return back()->with('status', 'Soal kuis berhasil dihapus.');
    }
}
