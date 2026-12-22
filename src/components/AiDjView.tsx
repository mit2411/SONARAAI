import { useState } from 'react';
import { AlertCircle, BookmarkPlus, Loader2, Play, Send } from 'lucide-react';
import type { DjMessage, Track } from '../types/sonara';
import { ArtworkTile } from './ArtworkTile';

interface AiDjViewProps {
  tracks: Track[];
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onSavePlaylist: (name: string, trackIds: string[], description: string) => void;
}

const QUICK_PROMPTS = [
  'Build a late-night coding playlist with atmospheric electronics.',
  'Recommend Indian fusion tracks with contemplative energy.',
  'I need focused high-BPM rhythms for a 45-minute run.',
  'What should I listen to after a rainy evening commute?',
];

function buildLocalDjResponse(prompt: string, catalog: Track[]) {
  const clean = prompt.toLowerCase();
  const tokens = clean.split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
  const wantsFast = /\b(run|workout|gym|fast|high|energy|party|dance|edm|cardio|bpm)\b/.test(clean);
  const wantsCalm = /\b(night|sleep|rain|calm|chill|focus|cod|study|ambient|relax|lofi|lo-fi|commute|evening)\b/.test(clean);
  const wantsIndian = /\b(india|indian|hindi|bollywood|arijit|darshan|raga|punjabi|sitar|fusion|desh|monsoon)\b/.test(clean);

  const scored = catalog.map((t) => {
    const hay = `${t.title} ${t.artistName} ${t.genre} ${t.mood} ${t.region}`.toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (hay.includes(tok)) score += 18;
    }
    if (wantsFast && t.bpm >= 115) score += 22;
    if (wantsCalm && t.bpm <= 108) score += 22;
    if (wantsIndian && (t.region === 'India' || /hindi|indian|bollywood|raga|sitar|punjabi/i.test(hay))) {
      score += 24;
    }
    if (t.isFullTrack || t.audioUrl) score += 6;
    return { track: t, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const picked = scored.slice(0, 4).map((s) => s.track);
  const titleHint = wantsFast
    ? 'High-Tempo Momentum Mix'
    : wantsIndian
      ? 'Indian Fusion Night Session'
      : wantsCalm
        ? 'Late-Night Focus & Calm'
        : 'SONARA Curated Session';
  const vibeNote = wantsFast
    ? 'higher-BPM rhythms to keep your pace steady'
    : wantsIndian
      ? 'expressive Indian-inspired melodies and atmospheric grooves'
      : wantsCalm
        ? 'warm, focused textures built for deep listening'
        : 'full-length tracks matching your request';

  return {
    reply: picked.length
      ? `Pulled ${picked.length} full-length tracks from your loaded SONARA catalog focused on ${vibeNote}. Hit any track below to start streaming, or save the set as a playlist.`
      : 'Your catalog is still loading tracks. Try searching a song on Home or Discover, then ask me again to build your set.',
    recommendedTrackIds: picked.map((t) => t.id),
    playlistTitle: titleHint,
  };
}

export function AiDjView({ tracks, onPlayTrack, onSavePlaylist }: AiDjViewProps) {
  const [messages, setMessages] = useState<DjMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Welcome to the booth. Tell me your mood, setting, or tempo preference and I will curate a live session or build a playable playlist from the SONARA catalog.',
      recommendedTrackIds: ['trk_midnight_mumbai', 'trk_velvet_raga'],
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const sendMessage = async (text?: string) => {
    const clean = (text ?? input).trim();
    if (!clean || busy) return;

    const userMsg: DjMessage = { id: `u_${Date.now()}`, role: 'user', content: clean };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setBusy(true);
    setError('');

    try {
      let replyPayload: {
        reply?: string;
        recommendedTrackIds?: string[];
        playlistTitle?: string;
      } | null = null;

      try {
        const res = await fetch('/api/ai/dj', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: clean,
            history: nextHistory.slice(-8).map((m) => ({ role: m.role, content: m.content })),
            catalog: tracks.map((t) => ({
              id: t.id,
              title: t.title,
              artist: t.artistName,
              genre: t.genre,
              mood: t.mood,
              region: t.region,
              bpm: t.bpm,
            })),
          }),
        });
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (res.ok && ct.includes('application/json')) {
          replyPayload = (await res.json()) as {
            reply?: string;
            recommendedTrackIds?: string[];
            playlistTitle?: string;
          };
        }
      } catch {
        replyPayload = null;
      }

      const finalPayload = replyPayload?.reply
        ? replyPayload
        : buildLocalDjResponse(clean, tracks);

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: finalPayload.reply || 'Here is what I pulled for your session.',
          recommendedTrackIds: finalPayload.recommendedTrackIds || [],
          playlistTitle: finalPayload.playlistTitle,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach SONARA AI DJ.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-170px)] min-h-[520px] pb-4">
      <div className="mb-4">
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">SONARA AI DJ</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Interactive music host for curating moods, transitions, and custom playlists.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-4 md:p-6 space-y-5">
        {messages.map((msg) => {
          const recs = (msg.recommendedTrackIds || [])
            .map((id) => tracks.find((t) => t.id === id))
            .filter((t): t is Track => Boolean(t));

          return (
            <div key={msg.id} className={`sonara-fade-up flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
              <div
                className={`max-w-2xl rounded-xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-white/[0.05] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-white/10'
                }`}
              >
                {msg.content}
              </div>

              {recs.length > 0 && (
                <div className="mt-3 w-full max-w-2xl space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {recs.map((track) => (
                      <button
                        key={track.id}
                        onClick={() => onPlayTrack(track, recs)}
                        className="sonara-card-lift flex items-center gap-3 p-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090910] hover:border-blue-500/50 text-left"
                      >
                        <ArtworkTile
                          src={track.coverUrl}
                          alt={track.title}
                          gradient={track.accentGradient}
                          className="h-10 w-10 rounded-md shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium truncate">{track.title}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {track.artistName} · {track.bpm} BPM
                          </div>
                        </div>
                        <Play className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() =>
                      onSavePlaylist(
                        msg.playlistTitle || 'SONARA DJ Session',
                        recs.map((r) => r.id),
                        'Curated in conversation with SONARA AI DJ.'
                      )
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    Save {msg.playlistTitle ? `"${msg.playlistTitle}"` : 'selection'} as playlist
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {busy && (
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
            Curating your next tracks...
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2 mt-3">
        {QUICK_PROMPTS.map((qp) => (
          <button
            key={qp}
            disabled={busy}
            onClick={() => void sendMessage(qp)}
            className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] text-slate-600 dark:text-slate-300 hover:border-blue-500/40 transition-colors"
          >
            {qp}
          </button>
        ))}
      </div>

      {/* Message Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage();
        }}
        className="flex items-center gap-2.5 mt-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask SONARA AI DJ for a mood, genre transition, or playlist..."
          className="flex-1 rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0f0f17] px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Send className="h-4 w-4" />
          Send
        </button>
      </form>
    </div>
  );
}
