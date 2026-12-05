<?php

namespace App\Http\Middleware;

use App\Models\ParticipantSession;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureBoundParticipant
{
    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->session()->get('participant_session_token');
        if (! $token) {
            if ($request->expectsJson()) {
                return response()->json(['message' => 'Sesi peserta belum terhubung.'], 401);
            }

            return redirect()->route('participant.join');
        }

        $participantSession = ParticipantSession::with(['event', 'participant'])
            ->where('session_token', $token)
            ->where('status', 'bound')
            ->first();

        if (! $participantSession || ! $participantSession->participant || ! $participantSession->event) {
            $request->session()->forget('participant_session_token');
            if ($request->expectsJson()) {
                return response()->json(['message' => 'Sesi peserta tidak valid. Silakan gabung ulang.'], 401);
            }

            return redirect()->route('participant.join');
        }

        $request->attributes->set('participantSession', $participantSession);

        return $next($request);
    }
}
