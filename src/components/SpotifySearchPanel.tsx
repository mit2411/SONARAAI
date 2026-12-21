import { useState } from 'react';
import { AlertCircle, ExternalLink, Loader2, Music, Pause, Play, Search } from 'lucide-react';
import type { SpotifyTrack, Track } from '../types/sonara';
import { ArtworkTile } from './ArtworkTile';

interface SpotifySearchPanelProps {
  title?: string;
  subtitle?: string;
  currentTrackId?: string | null;
  isPlaying?: boolean;
  onPlayPreview?: (track: Track) => void;
  compact?: boolean;
}

function fmtDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function SpotifySearchPanel({
  title = 'Search Songs',
  subtitle = 'Search live tracks by song name, artist, or album.',
  currentTrackId = null,
  isPlaying = false,
  onPlayPreview,
  compact = false,
}: SpotifySearchPanelProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SpotifyTrack[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const handleSearch = async (e?: React.FormEvent, overrideQuery?: string) => {
    e?.preventDefault();
    const q = (overrideQuery ?? query).trim();
    if (!q) return;

    setLoading(true);
    setError('');
    setNotice('');
    setHasSearched(true);
    try {
      const res = await fetch(`/api/spotify/search?q=${encodeURIComponent(q)}&limit=${compact ? 8 : 12}`);
      const data = (await res.json()) as {
        tracks?: SpotifyTrack[];
        error?: string;
        notice?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Song search is currently unavailable.');
      }
      setResults(data.tracks || []);
      if (data.notice) setNotice(data.notice);
    } catch (err) {
      setResults([]);
      setError(err instanceof Error ? err.message : 'Unable to search songs right now.');
    } finally {
      setLoading(false);
    }
  };

  const playSpotifyPreview = (item: SpotifyTrack) => {
    if (!item.previewUrl || !onPlayPreview) return;
    onPlayPreview({
      id: `sp_${item.id}`,
      title: item.title,
      artistId: `sp_art_${item.id}`,
      artistName: item.artist,
      albumTitle: item.album,
      coverUrl: item.albumArt,
      accentGradient: 'from-violet-950 via-blue-950 to-slate-950',
      genre: item.source === 'spotify' ? 'Spotify Catalog' : 'Live Catalog',
      mood: 'Preview',
      region: 'Global',
      durationSec: 30,
      bpm: 110,
      plays: item.popularity * 1000,
      likes: 0,
      releaseDate: item.releaseDate || new Date().toISOString().slice(0, 10),
      sourceType: 'uploaded_authorized',
      audioUrl: item.previewUrl,
      approvalStatus: 'approved',
    });
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
        </div>
      </div>

      <form onSubmit={(e) => void handleSearch(e)} className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search songs, artists, or albums (e.g. Arijit Singh, Midnight City, Blinding Lights)"
            className="w-full rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0f0f17] pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          Search
        </button>
      </form>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span className="text-xs leading-relaxed">{error}</span>
        </div>
      )}

      {!error && notice && results.length > 0 && (
        <div className="flex items-start gap-2 rounded-lg border border-blue-500/20 bg-blue-500/5 px-3.5 py-2 text-xs text-slate-600 dark:text-slate-300">
          <span>{notice}</span>
        </div>
      )}

      {loading && (
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-4 space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="flex items-center gap-3 animate-pulse">
              <div className="h-11 w-11 rounded-md bg-slate-200 dark:bg-white/10 shrink-0" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3.5 w-48 rounded bg-slate-200 dark:bg-white/10" />
                <div className="h-3 w-32 rounded bg-slate-200 dark:bg-white/10" />
              </div>
              <div className="h-3 w-24 rounded bg-slate-200 dark:bg-white/10 hidden md:block" />
            </div>
          ))}
        </div>
      )}

      {!loading && hasSearched && !error && results.length === 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-8 text-center">
          <Music className="h-6 w-6 text-slate-400 mx-auto mb-2" />
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No matching songs found for "{query}". Try another track name, artist, or album.
          </p>
        </div>
      )}

      {!loading && results.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">Track</th>
                  <th className="py-2.5 px-4 hidden sm:table-cell">Artist</th>
                  <th className="py-2.5 px-4 hidden md:table-cell">Album</th>
                  <th className="py-2.5 px-4 text-right w-20">Length</th>
                  <th className="py-2.5 px-4 text-right w-28">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                {results.map((item) => {
                  const previewActive = currentTrackId === `sp_${item.id}` && isPlaying;
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-3 min-w-[180px]">
                          <ArtworkTile
                            src={item.albumArt}
                            alt={item.album || item.title}
                            className="h-11 w-11 rounded-md shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-medium truncate max-w-[240px]">
                              {item.title}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[240px] sm:hidden">
                              {item.artist} · {item.album}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-sm text-slate-700 dark:text-slate-300 hidden sm:table-cell max-w-[200px] truncate">
                        {item.artist}
                      </td>
                      <td className="py-2.5 px-4 text-sm text-slate-500 dark:text-slate-400 hidden md:table-cell max-w-[220px] truncate">
                        {item.album}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-mono tabular-nums text-slate-400 text-right">
                        {fmtDuration(item.durationSec)}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {item.previewUrl && onPlayPreview && (
                            <button
                              onClick={() => playSpotifyPreview(item)}
                              aria-label={`Play 30s preview of ${item.title}`}
                              title="Play 30s preview"
                              className="h-8 w-8 rounded-full bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center transition-colors shrink-0"
                            >
                              {previewActive ? (
                                <Pause className="h-3.5 w-3.5" />
                              ) : (
                                <Play className="h-3.5 w-3.5 ml-0.5 fill-current" />
                              )}
                            </button>
                          )}
                          {(item.externalUrl || item.spotifyUrl) && (
                            <a
                              href={item.externalUrl || item.spotifyUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open ${item.title}`}
                              title={item.source === 'spotify' ? 'Open on Spotify' : 'Open track page'}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:text-blue-500 hover:border-blue-500/40 transition-colors shrink-0"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
