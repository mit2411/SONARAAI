import { useEffect, useRef, useState } from 'react';
import {
  ArrowSquareOut,
  CircleNotch,
  Heart,
  MagnifyingGlass,
  Pause,
  Play,
  Plus,
  X,
  YoutubeLogo,
} from '@phosphor-icons/react';
import type { MusicSourceId, Playlist, Track, UnifiedMusicTrack } from '../types/sonara';
import { ArtworkTile } from './ArtworkTile';

interface LiveSearchBarProps {
  currentTrackId: string | null;
  isPlaying: boolean;
  favoriteTrackIds?: string[];
  playlists?: Playlist[];
  placeholder?: string;
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onToggleLike?: (trackId: string) => void;
  onAddTrackToPlaylist?: (playlistId: string, trackId: string) => void;
  onTrackLoaded?: (track: Track) => void;
  /** When true, renders full grid/table of results beneath the input instead of only a dropdown */
  expandedResults?: boolean;
  initialQuery?: string;
}

export function unifiedToPlayableTrack(item: UnifiedMusicTrack): Track {
  const sourceType: Track['sourceType'] =
    item.source === 'audius'
      ? 'audius'
      : item.source === 'openverse'
        ? 'openverse'
        : item.source === 'archive'
          ? 'internet_archive'
          : 'itunes';
  return {
    id: item.id,
    title: item.title,
    artistId: `${item.source}_art_${item.sourceTrackId}`,
    artistName: item.artist,
    albumTitle: item.album,
    coverUrl: item.coverUrl,
    accentGradient:
      item.source === 'audius'
        ? 'from-cyan-950 via-blue-950 to-slate-950'
        : item.source === 'openverse'
          ? 'from-indigo-950 via-purple-950 to-slate-950'
          : item.source === 'archive'
            ? 'from-emerald-950 via-teal-950 to-slate-950'
            : 'from-blue-950 via-slate-900 to-indigo-950',
    genre: item.genre || 'Music',
    mood: item.isFullTrack ? 'Full Song' : 'Preview',
    region: 'Global',
    durationSec: item.isFullTrack ? item.durationSec : 30,
    bpm: 100,
    plays: 50000,
    likes: 0,
    releaseDate: item.releaseDate || (item.year ? `${item.year}-01-01` : '2026-01-01'),
    sourceType,
    sourceTrackId: item.sourceTrackId,
    isFullTrack: item.isFullTrack,
    externalUrl: item.externalUrl,
    audioUrl: item.audioUrl || undefined,
    licenseLabel: item.licenseLabel,
    approvalStatus: 'approved',
  };
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export function LiveSearchBar({
  currentTrackId,
  isPlaying,
  favoriteTrackIds = [],
  playlists = [],
  placeholder = 'Search any song, Arijit Singh, Darshan Raval, or global open hits...',
  onPlayTrack,
  onToggleLike,
  onAddTrackToPlaylist,
  onTrackLoaded,
  expandedResults = false,
  initialQuery = '',
}: LiveSearchBarProps) {
  const [query, setQuery] = useState(initialQuery);
  const [source, setSource] = useState<MusicSourceId>('all');
  const [results, setResults] = useState<UnifiedMusicTrack[]>([]);
  const [relatedUsed, setRelatedUsed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [plPickerId, setPlPickerId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Instant live autocomplete on every single character typed (200ms debounce)
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      abortRef.current?.abort();
      setResults([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setDropdownOpen(true);

    const timer = window.setTimeout(() => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      const params = new URLSearchParams({
        q: trimmed,
        source,
        limit: String(expandedResults ? 24 : 12),
        country: 'IN',
      });

      fetch(`/api/music/search?${params.toString()}`, { signal: ctrl.signal })
        .then((res) => res.json() as Promise<{ tracks?: UnifiedMusicTrack[]; relatedUsed?: boolean }>)
        .then((data) => {
          setResults(data.tracks || []);
          setRelatedUsed(Boolean(data.relatedUsed));
          setLoading(false);
        })
        .catch((err) => {
          if (err?.name !== 'AbortError') {
            setResults([]);
            setRelatedUsed(false);
            setLoading(false);
          }
        });
    }, 200);

    return () => window.clearTimeout(timer);
  }, [query, source, expandedResults]);

  // Close dropdown on outside click (only for non-expanded header mode)
  useEffect(() => {
    if (expandedResults) return;
    function onDocClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [expandedResults]);

  const handlePlay = (item: UnifiedMusicTrack) => {
    if (!item.audioUrl) return;
    const playableList = results.filter((r) => Boolean(r.audioUrl)).map(unifiedToPlayableTrack);
    const chosen = playableList.find((t) => t.id === item.id) || unifiedToPlayableTrack(item);
    onTrackLoaded?.(chosen);
    onPlayTrack(chosen, playableList);
    if (!expandedResults) setDropdownOpen(false);
  };

  const sourceLabelText = (item: UnifiedMusicTrack) => {
    if (item.source === 'audius') return 'Audius · Full';
    if (item.source === 'openverse') return 'Jamendo CC · Full';
    if (item.source === 'archive') return 'Archive PD/CC · Full';
    return '30s Clip';
  };

  const sourceAccentClass = (item: UnifiedMusicTrack) => {
    if (item.source === 'audius') return 'text-cyan-600 dark:text-cyan-300';
    if (item.source === 'openverse') return 'text-violet-600 dark:text-violet-300';
    if (item.source === 'archive') return 'text-emerald-600 dark:text-emerald-300';
    return 'text-blue-600 dark:text-blue-300';
  };

  const renderRows = () => (
    <div className="divide-y divide-slate-200/70 dark:divide-white/5">
      {results.map((item) => {
        const active = currentTrackId === item.id && isPlaying;
        const liked = favoriteTrackIds.includes(item.id);
        return (
          <div
            key={item.id}
            className={`flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-slate-100 dark:hover:bg-white/[0.04] transition-colors ${
              currentTrackId === item.id ? 'bg-cyan-500/[0.07]' : ''
            }`}
          >
            <button
              type="button"
              onClick={() => handlePlay(item)}
              className="flex items-center gap-3 min-w-0 flex-1 text-left"
              disabled={!item.audioUrl}
            >
              <div className="relative shrink-0 rounded-lg overflow-hidden">
                <ArtworkTile
                  src={item.coverUrl}
                  alt={item.title}
                  gradient="from-cyan-950 via-violet-950 to-slate-950"
                  className="h-11 w-11"
                />
                {active && (
                  <span className="absolute inset-0 bg-black/50 flex items-center justify-center">
                    <Pause size={16} weight="fill" className="text-white" />
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div
                  className={`text-sm font-medium truncate ${
                    currentTrackId === item.id ? 'text-cyan-600 dark:text-cyan-300' : ''
                  }`}
                >
                  {item.title}
                </div>
                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  <span className="truncate">{item.artist}</span>
                  <span className="hidden sm:inline" aria-hidden="true">·</span>
                  <span className={`hidden sm:inline font-medium ${sourceAccentClass(item)}`}>
                    {sourceLabelText(item)}
                  </span>
                </div>
              </div>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <span className="hidden md:inline text-[11px] font-mono tabular-nums text-slate-400 w-10 text-right">
                {fmtTime(item.durationSec)}
              </span>
              {item.audioUrl && (
                <button
                  type="button"
                  onClick={() => handlePlay(item)}
                  aria-label={active ? `Pause ${item.title}` : `Play ${item.title}`}
                  className="h-9 w-9 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:scale-105 flex items-center justify-center transition-transform shrink-0 shadow"
                >
                  {active ? (
                    <Pause size={15} weight="fill" />
                  ) : (
                    <Play size={15} weight="fill" className="ml-0.5" />
                  )}
                </button>
              )}
              {onToggleLike && (
                <button
                  type="button"
                  onClick={() => {
                    onTrackLoaded?.(unifiedToPlayableTrack(item));
                    onToggleLike(item.id);
                  }}
                  aria-label="Favorite"
                  className={`hidden sm:flex h-9 w-9 rounded-lg items-center justify-center transition-colors ${
                    liked ? 'text-fuchsia-500' : 'text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Heart size={16} weight={liked ? 'fill' : 'regular'} />
                </button>
              )}
              {onAddTrackToPlaylist && playlists.length > 0 && expandedResults && (
                <div className="relative hidden sm:block">
                  <button
                    type="button"
                    onClick={() => setPlPickerId((c) => (c === item.id ? null : item.id))}
                    aria-label="Add to playlist"
                    className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  >
                    <Plus size={16} weight="bold" />
                  </button>
                  {plPickerId === item.id && (
                    <div className="absolute right-0 mt-1 w-44 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#121220] shadow-xl p-1.5 z-40">
                      {playlists.map((pl) => (
                        <button
                          key={pl.id}
                          onClick={() => {
                            onTrackLoaded?.(unifiedToPlayableTrack(item));
                            onAddTrackToPlaylist(pl.id, item.id);
                            setPlPickerId(null);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 truncate"
                        >
                          {pl.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {item.externalUrl && expandedResults && (
                <a
                  href={item.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Open source"
                  className="hidden sm:flex h-9 w-9 rounded-lg items-center justify-center text-slate-400 hover:text-cyan-400"
                >
                  <ArrowSquareOut size={16} weight="regular" />
                </a>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div ref={containerRef} className="relative w-full space-y-3">
      {/* Instant Search Input */}
      <div className="relative">
        <MagnifyingGlass
          size={17}
          weight="bold"
          className="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
        />
        <input
          type="text"
          value={query}
          onFocus={() => {
            if (query.trim()) setDropdownOpen(true);
          }}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          className={`w-full rounded-full border border-slate-300 dark:border-white/12 bg-slate-100 dark:bg-[#141422] pl-10 pr-16 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/60 transition-all ${
            expandedResults ? 'py-3' : 'py-2.5'
          }`}
        />
        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
          {loading && <CircleNotch size={16} weight="bold" className="text-cyan-400 animate-spin" />}
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
                setRelatedUsed(false);
                setDropdownOpen(false);
              }}
              aria-label="Clear search"
              className="p-1.5 rounded-full text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <X size={14} weight="bold" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive Source Filter Controls */}
      {expandedResults && (
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all' as MusicSourceId, label: 'All Full Songs' },
            { id: 'audius' as MusicSourceId, label: 'Audius' },
            { id: 'openverse' as MusicSourceId, label: 'Jamendo CC' },
            { id: 'archive' as MusicSourceId, label: 'Internet Archive' },
            { id: 'itunes' as MusicSourceId, label: 'Official 30s Clips' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSource(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                source === tab.id
                  ? 'border-cyan-400 bg-cyan-500/15 text-cyan-700 dark:text-cyan-200'
                  : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#11111c] text-slate-600 dark:text-slate-300 hover:border-cyan-500/40'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Floating Instant Autocomplete Dropdown (header compact mode) */}
      {!expandedResults && dropdownOpen && query.trim().length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-2 rounded-2xl border border-slate-200 dark:border-white/15 bg-white/98 dark:bg-[#0f0f1a]/98 backdrop-blur-xl shadow-2xl overflow-hidden z-50 max-h-[65vh] overflow-y-auto">
          {loading && results.length === 0 ? (
            <div className="p-5 flex items-center gap-2.5 text-xs text-slate-400">
              <CircleNotch size={16} weight="bold" className="animate-spin text-cyan-400" />
              Searching full songs for "{query}"...
            </div>
          ) : results.length === 0 ? (
            <div className="p-5 text-xs text-slate-400">
              No matches found for "{query}". Try another song or singer name.
            </div>
          ) : (
            <>
              {relatedUsed && (
                <div className="px-3.5 py-2 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200/70 dark:border-white/5">
                  Showing exact matches plus closely related songs for &ldquo;{query.trim()}&rdquo;
                </div>
              )}
              {renderRows()}
            </>
          )}
          <a
            href={`https://music.youtube.com/search?q=${encodeURIComponent(query.trim())}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-t border-slate-200/70 dark:border-white/10 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-slate-100 dark:hover:bg-white/[0.04]"
          >
            <span className="inline-flex items-center gap-2 truncate">
              <YoutubeLogo size={15} weight="fill" />
              Search &ldquo;{query.trim()}&rdquo; on YouTube Music
            </span>
            <ArrowSquareOut size={13} className="shrink-0" />
          </a>
        </div>
      )}

      {/* Inline Instant Results (Discover expanded mode) */}
      {expandedResults && query.trim().length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0e0e18] overflow-hidden">
          {loading && results.length === 0 ? (
            <div className="p-6 flex items-center gap-2.5 text-sm text-slate-400">
              <CircleNotch size={18} weight="bold" className="animate-spin text-cyan-400" />
              Searching Audius, Jamendo CC & Internet Archive for "{query}"...
            </div>
          ) : results.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              No songs matched "{query}". Try another keyword or switch source tab above.
            </div>
          ) : (
            <>
              {relatedUsed && (
                <div className="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200/70 dark:border-white/5 bg-slate-50/70 dark:bg-white/[0.02]">
                  Including closely related full-length songs matching &ldquo;{query.trim()}&rdquo;
                </div>
              )}
              {renderRows()}
            </>
          )}
          <a
            href={`https://music.youtube.com/search?q=${encodeURIComponent(query.trim())}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 px-4 py-3 border-t border-slate-200/70 dark:border-white/10 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-slate-100 dark:hover:bg-white/[0.04]"
          >
            <span className="inline-flex items-center gap-2 truncate">
              <YoutubeLogo size={16} weight="fill" />
              Search &ldquo;{query.trim()}&rdquo; on YouTube Music
            </span>
            <ArrowSquareOut size={14} className="shrink-0" />
          </a>
        </div>
      )}
    </div>
  );
}
