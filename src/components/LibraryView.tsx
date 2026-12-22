import { useState } from 'react';
import {
  Check,
  Edit3,
  Globe,
  Heart,
  Loader2,
  Lock,
  Play,
  Plus,
  Share2,
  Trash2,
  Users,
} from 'lucide-react';
import type { Playlist, Track } from '../types/sonara';
import { ArtworkTile } from './ArtworkTile';

interface LibraryViewProps {
  tracks: Track[];
  playlists: Playlist[];
  favoriteTrackIds: string[];
  recentTrackIds: string[];
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onPlayPlaylist: (playlist: Playlist) => void;
  onCreatePlaylist: (payload: {
    name: string;
    description: string;
    mood: string;
    visibility: 'public' | 'private';
    collaborative: boolean;
    trackIds: string[];
    isAiGenerated: boolean;
  }) => void;
  onUpdatePlaylist: (id: string, patch: Partial<Playlist>) => void;
  onDeletePlaylist: (id: string) => void;
  onToggleLike: (trackId: string) => void;
}

type LibTab = 'playlists' | 'favorites' | 'history';

export function LibraryView({
  tracks,
  playlists,
  favoriteTrackIds,
  recentTrackIds,
  onPlayTrack,
  onPlayPlaylist,
  onCreatePlaylist,
  onUpdatePlaylist,
  onDeletePlaylist,
  onToggleLike,
}: LibraryViewProps) {
  const [tab, setTab] = useState<LibTab>('playlists');
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [collaborative, setCollaborative] = useState(false);

  const [magicPrompt, setMagicPrompt] = useState('');
  const [magicBusy, setMagicBusy] = useState(false);
  const [magicError, setMagicError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreatePlaylist({
      name: name.trim(),
      description: desc.trim() || 'Personal SONARA collection.',
      mood: 'Custom',
      visibility,
      collaborative,
      trackIds: [],
      isAiGenerated: false,
    });
    setName('');
    setDesc('');
  };

  const handleMagic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!magicPrompt.trim()) return;
    setMagicBusy(true);
    setMagicError('');
    try {
      const promptClean = magicPrompt.trim();
      let payload: {
        name?: string;
        description?: string;
        mood?: string;
        trackIds?: string[];
      } | null = null;

      try {
        const res = await fetch('/api/ai/playlist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: promptClean,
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
          payload = (await res.json()) as {
            name?: string;
            description?: string;
            mood?: string;
            trackIds?: string[];
          };
        }
      } catch {
        payload = null;
      }

      if (!payload || !payload.trackIds?.length) {
        const lower = promptClean.toLowerCase();
        const tokens = lower.split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
        const wantsFast = /\b(run|workout|gym|fast|energy|party|dance|edm|cardio)\b/.test(lower);
        const wantsCalm = /\b(night|rain|monsoon|calm|chill|focus|study|sleep|ambient|lofi|lo-fi|warm|synth)\b/.test(lower);

        const scored = tracks
          .map((t) => {
            const hay = `${t.title} ${t.artistName} ${t.genre} ${t.mood} ${t.region}`.toLowerCase();
            let score = 0;
            for (const tok of tokens) {
              if (hay.includes(tok)) score += 16;
            }
            if (wantsFast && t.bpm >= 115) score += 18;
            if (wantsCalm && t.bpm <= 110) score += 18;
            if (t.audioUrl || t.isFullTrack) score += 5;
            return { id: t.id, score };
          })
          .sort((a, b) => b.score - a.score)
          .slice(0, 6)
          .map((s) => s.id);

        const words = promptClean
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 4)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1));

        payload = {
          name: words.length > 0 ? words.join(' ') : 'SONARA Curated Mix',
          description: `Curated for "${promptClean}" from loaded full-length tracks.`,
          mood: wantsFast ? 'Energetic' : wantsCalm ? 'Chill' : 'Curated',
          trackIds: scored,
        };
      }

      onCreatePlaylist({
        name: payload.name || 'AI Curated Mix',
        description: payload.description || promptClean,
        mood: payload.mood || 'Curated',
        visibility: 'public',
        collaborative: false,
        trackIds: payload.trackIds || [],
        isAiGenerated: true,
      });
      setMagicPrompt('');
    } catch (err) {
      setMagicError(err instanceof Error ? err.message : 'Unable to create AI playlist.');
    } finally {
      setMagicBusy(false);
    }
  };

  const handleShare = async (pl: Playlist) => {
    const shareUrl = `${window.location.origin}/?playlist=${encodeURIComponent(pl.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(pl.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setCopiedId(null);
    }
  };

  const favTracks = favoriteTrackIds
    .map((id) => tracks.find((t) => t.id === id))
    .filter((t): t is Track => Boolean(t));

  const historyTracks = recentTrackIds
    .map((id) => tracks.find((t) => t.id === id))
    .filter((t): t is Track => Boolean(t));

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">Library & Playlists</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Create collaborative collections, generate AI playlists from natural language, and revisit favorites.
        </p>
      </div>

      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-white/[0.06]">
        {(
          [
            { id: 'playlists', label: `Playlists (${playlists.length})` },
            { id: 'favorites', label: `Favorites (${favTracks.length})` },
            { id: 'history', label: `History (${historyTracks.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`px-4 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === item.id
                ? 'bg-white dark:bg-[#171724] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'playlists' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* AI Playlist Magic */}
            <form
              onSubmit={handleMagic}
              className="rounded-xl border border-violet-500/30 bg-violet-50/40 dark:bg-violet-950/20 p-5 space-y-3"
            >
              <h2 className="text-sm font-semibold">AI Playlist Magic</h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Describe the exact mood, tempo, or occasion and SONARA will assemble a matching track sequence.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={magicPrompt}
                  onChange={(e) => setMagicPrompt(e.target.value)}
                  placeholder="e.g. Late monsoon train ride with warm synths"
                  className="flex-1 rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-[#090910] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
                <button
                  type="submit"
                  disabled={magicBusy}
                  className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  {magicBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Generate'}
                </button>
              </div>
              {magicError && <p className="text-xs text-red-500">{magicError}</p>}
            </form>

            {/* Manual Create Playlist */}
            <form
              onSubmit={handleCreate}
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-5 space-y-3"
            >
              <h2 className="text-sm font-semibold">Create New Playlist</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Playlist title"
                  className="rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#090910] px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  placeholder="Short description"
                  className="rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#090910] px-3 py-2 text-sm"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={visibility === 'private'}
                      onChange={(e) => setVisibility(e.target.checked ? 'private' : 'public')}
                    />
                    Private
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={collaborative}
                      onChange={(e) => setCollaborative(e.target.checked)}
                    />
                    Collaborative
                  </label>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create Playlist
                </button>
              </div>
            </form>
          </div>

          {/* Playlist Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {playlists.map((pl) => {
              const first = tracks.find((t) => t.id === pl.trackIds[0]);
              const isSystem = pl.ownerId === 'system_sonara';
              return (
                <div
                  key={pl.id}
                  className="sonara-card-lift sonara-fade-up rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-4 flex flex-col justify-between gap-4"
                >
                  <div className="flex gap-3.5">
                    <ArtworkTile
                      src={first?.coverUrl}
                      alt={pl.name}
                      gradient="from-indigo-950 via-violet-950 to-slate-950"
                      className="h-16 w-16 rounded-lg shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      {editingId === pl.id ? (
                        <div className="flex gap-1.5">
                          <input
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full rounded border border-blue-500 bg-transparent px-2 py-0.5 text-sm"
                          />
                          <button
                            onClick={() => {
                              if (editName.trim()) onUpdatePlaylist(pl.id, { name: editName.trim() });
                              setEditingId(null);
                            }}
                            className="text-blue-500"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <h3 className="text-sm font-semibold truncate">{pl.name}</h3>
                      )}
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                        {pl.description}
                      </p>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-1.5">
                        {pl.visibility === 'private' ? (
                          <Lock className="h-3 w-3" />
                        ) : (
                          <Globe className="h-3 w-3" />
                        )}
                        <span>{pl.trackIds.length} tracks</span>
                        {pl.collaborative && (
                          <>
                            <span aria-hidden="true">·</span>
                            <Users className="h-3 w-3" />
                            <span>Collaborative</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-white/10">
                    <button
                      onClick={() => onPlayPlaylist(pl)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      Play
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => void handleShare(pl)}
                        aria-label="Share playlist"
                        className="p-1.5 rounded-md text-slate-500 hover:text-blue-500"
                        title={copiedId === pl.id ? 'Link copied' : 'Copy share link'}
                      >
                        {copiedId === pl.id ? <Check className="h-4 w-4 text-emerald-500" /> : <Share2 className="h-4 w-4" />}
                      </button>
                      {!isSystem && (
                        <>
                          <button
                            onClick={() => {
                              setEditingId(pl.id);
                              setEditName(pl.name);
                            }}
                            aria-label="Edit playlist"
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => onDeletePlaylist(pl.id)}
                            aria-label="Delete playlist"
                            className="p-1.5 rounded-md text-slate-500 hover:text-red-500"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'favorites' && (
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] overflow-hidden">
          {favTracks.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Tap the heart icon on any track to save it to your favorites.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-white/10">
              {favTracks.map((track) => (
                <div key={track.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <button
                    onClick={() => onPlayTrack(track, favTracks)}
                    className="flex items-center gap-3 text-left min-w-0 flex-1"
                  >
                    <ArtworkTile
                      src={track.coverUrl}
                      alt={track.title}
                      gradient={track.accentGradient}
                      className="h-10 w-10 rounded-md shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{track.title}</div>
                      <div className="text-xs text-slate-500 truncate">{track.artistName} · {track.genre}</div>
                    </div>
                  </button>
                  <button onClick={() => onToggleLike(track.id)} className="text-violet-500 p-1.5">
                    <Heart className="h-4 w-4 fill-current" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] overflow-hidden">
          {historyTracks.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Tracks you listen to will appear here automatically.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-white/10">
              {historyTracks.map((track, idx) => (
                <button
                  key={`${track.id}_${idx}`}
                  onClick={() => onPlayTrack(track, historyTracks)}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-white/[0.03] text-left"
                >
                  <ArtworkTile
                    src={track.coverUrl}
                    alt={track.title}
                    gradient={track.accentGradient}
                    className="h-10 w-10 rounded-md shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{track.title}</div>
                    <div className="text-xs text-slate-500 truncate">{track.artistName} · {track.mood}</div>
                  </div>
                  <Play className="h-4 w-4 text-blue-500 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
