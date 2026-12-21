import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Heart,
  ListMusic,
  Loader2,
  Music,
  Pause,
  Play,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  User,
  X,
} from 'lucide-react';
import { ARCHIVE_GENRES, FEATURED_ARCHIVE_SINGERS, type ArchiveSingerPreset } from '../data/catalog';
import type { ArchiveTrack, Playlist, Track } from '../types/sonara';
import { ArtworkTile } from './ArtworkTile';

interface ArchiveSearchPanelProps {
  title?: string;
  subtitle?: string;
  currentTrackId?: string | null;
  isPlaying?: boolean;
  favoriteTrackIds?: string[];
  playlists?: Playlist[];
  compact?: boolean;
  externalArtistPreset?: ArchiveSingerPreset | null;
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onToggleLike?: (trackId: string) => void;
  onAddTrackToPlaylist?: (playlistId: string, trackId: string) => void;
  onTrackLoaded?: (track: Track) => void;
}

function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${r.toString().padStart(2, '0')}`;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

function toPlayableTrack(item: ArchiveTrack): Track {
  return {
    id: item.id,
    title: item.title,
    artistId: `ia_art_${item.identifier}`,
    artistName: item.creator,
    albumTitle: item.album,
    coverUrl: item.coverUrl,
    accentGradient: 'from-cyan-950 via-violet-950 to-slate-950',
    genre: item.licenseLabel || 'Public Archive',
    mood: 'Full Song',
    region: 'Global',
    durationSec: item.durationSec || 180,
    bpm: 100,
    plays: item.downloads || 1200,
    likes: 0,
    releaseDate: item.year ? `${item.year}-01-01` : '2026-01-01',
    sourceType: 'internet_archive',
    audioUrl: item.audioUrl,
    licenseLabel: item.licenseLabel,
    licenseUrl: item.licenseUrl,
    archiveUrl: item.archiveUrl,
    approvalStatus: 'approved',
  };
}

export function ArchiveSearchPanel({
  title = 'Free & Legal Music Library',
  subtitle = 'Stream full-length Public Domain & Creative Commons songs directly from Internet Archive.',
  currentTrackId = null,
  isPlaying = false,
  favoriteTrackIds = [],
  playlists = [],
  compact = false,
  externalArtistPreset = null,
  onPlayTrack,
  onToggleLike,
  onAddTrackToPlaylist,
  onTrackLoaded,
}: ArchiveSearchPanelProps) {
  const [query, setQuery] = useState('');
  const [selectedArtist, setSelectedArtist] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('All');
  const [license, setLicense] = useState<'all' | 'publicdomain' | 'cc'>('all');
  const [sort, setSort] = useState<'downloads' | 'rating' | 'date'>('downloads');

  const [filterOpen, setFilterOpen] = useState(false);
  const [results, setResults] = useState<ArchiveTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);

  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [albumTracks, setAlbumTracks] = useState<Record<string, ArchiveTrack[]>>({});
  const [loadingAlbumId, setLoadingAlbumId] = useState<string | null>(null);
  const [plPickerTrackId, setPlPickerTrackId] = useState<string | null>(null);

  const filterWrapRef = useRef<HTMLDivElement>(null);

  // Close filter popover when clicking outside
  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (filterWrapRef.current && !filterWrapRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
    }
    if (filterOpen) {
      document.addEventListener('mousedown', handleOutside);
      return () => document.removeEventListener('mousedown', handleOutside);
    }
  }, [filterOpen]);

  const executeSearch = useCallback(
    async (opts?: {
      q?: string;
      artist?: string;
      genre?: string;
      license?: 'all' | 'publicdomain' | 'cc';
      sort?: 'downloads' | 'rating' | 'date';
    }) => {
      const qVal = (opts?.q ?? query).trim();
      const artistVal = opts?.artist ?? selectedArtist;
      const genreVal = opts?.genre ?? selectedGenre;
      const licVal = opts?.license ?? license;
      const sortVal = opts?.sort ?? sort;

      setLoading(true);
      setError('');
      setHasSearched(true);
      setExpandedItemId(null);

      try {
        const params = new URLSearchParams({
          q: qVal,
          artist: artistVal,
          genre: genreVal === 'All' ? '' : genreVal,
          license: licVal,
          sort: sortVal,
          limit: String(compact ? 8 : 14),
        });
        const res = await fetch(`/api/archive/search?${params.toString()}`);
        const data = (await res.json()) as { tracks?: ArchiveTrack[]; error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Could not search Internet Archive right now.');
        }
        setResults(data.tracks || []);
      } catch (err) {
        setResults([]);
        setError(err instanceof Error ? err.message : 'Unable to load free music tracks.');
      } finally {
        setLoading(false);
      }
    },
    [query, selectedArtist, selectedGenre, license, sort, compact]
  );

  // Initial curated fetch so the user immediately sees real playable music
  useEffect(() => {
    if (!externalArtistPreset) {
      void executeSearch({ artist: 'Kevin MacLeod', license: 'cc', genre: 'All', q: '' });
      setSelectedArtist('Kevin MacLeod');
      setLicense('cc');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // React to singer playlist clicks from parent (e.g., Home or Discover)
  useEffect(() => {
    if (!externalArtistPreset) return;
    setQuery('');
    setSelectedArtist(externalArtistPreset.query);
    setSelectedGenre(externalArtistPreset.genre);
    setLicense(externalArtistPreset.license);
    setFilterOpen(false);
    void executeSearch({
      q: '',
      artist: externalArtistPreset.query,
      genre: 'All',
      license: externalArtistPreset.license,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalArtistPreset?.id]);

  const activeFilterCount =
    (selectedArtist ? 1 : 0) +
    (selectedGenre !== 'All' ? 1 : 0) +
    (license !== 'all' ? 1 : 0) +
    (sort !== 'downloads' ? 1 : 0);

  const handlePlayArchiveTrack = (item: ArchiveTrack, sourceList: ArchiveTrack[]) => {
    const queueList = sourceList.map(toPlayableTrack);
    const chosen = queueList.find((t) => t.id === item.id) || toPlayableTrack(item);
    onTrackLoaded?.(chosen);
    onPlayTrack(chosen, queueList);
  };

  const handleExpandItem = async (item: ArchiveTrack) => {
    if (expandedItemId === item.identifier) {
      setExpandedItemId(null);
      return;
    }
    setExpandedItemId(item.identifier);
    if (albumTracks[item.identifier]) return;

    setLoadingAlbumId(item.identifier);
    try {
      const res = await fetch(`/api/archive/item/${encodeURIComponent(item.identifier)}`);
      if (!res.ok) throw new Error('Unable to load tracklist');
      const data = (await res.json()) as { tracks?: ArchiveTrack[] };
      setAlbumTracks((prev) => ({ ...prev, [item.identifier]: data.tracks || [] }));
    } catch {
      setAlbumTracks((prev) => ({ ...prev, [item.identifier]: [] }));
    } finally {
      setLoadingAlbumId(null);
    }
  };

  const applySingerPreset = (preset: ArchiveSingerPreset) => {
    setSelectedArtist(preset.query);
    setSelectedGenre('All');
    setLicense(preset.license);
    setQuery('');
    setFilterOpen(false);
    void executeSearch({
      q: '',
      artist: preset.query,
      genre: 'All',
      license: preset.license,
    });
  };

  const clearFilters = () => {
    setSelectedArtist('');
    setSelectedGenre('All');
    setLicense('all');
    setSort('downloads');
    setFilterOpen(false);
    void executeSearch({ q: query, artist: '', genre: 'All', license: 'all', sort: 'downloads' });
  };

  return (
    <section className="space-y-4">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg md:text-xl font-semibold tracking-tight">{title}</h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 border border-emerald-500/25 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
              <ShieldCheck className="h-3 w-3" />
              PD & CC Only
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{subtitle}</p>
        </div>
      </div>

      {/* Search Bar + Interactive Filter Popover */}
      <div ref={filterWrapRef} className="relative">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setFilterOpen(false);
            void executeSearch();
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search full songs, singers, ragas, jazz, piano, ambient..."
              className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0f0f19] pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/60"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setFilterOpen((o) => !o)}
              aria-expanded={filterOpen}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                filterOpen || activeFilterCount > 0
                  ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
                  : 'border-slate-300 dark:border-white/10 bg-white dark:bg-[#0f0f19] text-slate-700 dark:text-slate-200 hover:border-cyan-500/40'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
              Filter
              {activeFilterCount > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-cyan-500 text-slate-950 text-[11px] font-bold px-1.5">
                  {activeFilterCount}
                </span>
              )}
              {filterOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-sm font-medium transition-all whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              Search
            </button>
          </div>
        </form>

        {/* Expandable Filter Panel */}
        {filterOpen && (
          <div className="mt-2.5 rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#10101c] shadow-2xl p-5 space-y-5 z-20 relative">
            {/* Real-Life Singers & Artists */}
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <User className="h-3.5 w-3.5 text-cyan-400" />
                  Featured Real-Life Singers & Composers (Free & Legal)
                </div>
                {selectedArtist && (
                  <button
                    type="button"
                    onClick={() => setSelectedArtist('')}
                    className="text-[11px] text-cyan-500 hover:underline"
                  >
                    Clear singer
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {FEATURED_ARCHIVE_SINGERS.map((singer) => {
                  const active = selectedArtist.toLowerCase() === singer.query.toLowerCase();
                  return (
                    <button
                      key={singer.id}
                      type="button"
                      onClick={() => applySingerPreset(singer)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        active
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-700 dark:text-cyan-200'
                          : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 hover:border-cyan-500/40'
                      }`}
                    >
                      <span>{singer.name}</span>
                      <span className="text-[10px] opacity-60">· {singer.genre}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* License + Genre + Sort Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-3 border-t border-slate-200 dark:border-white/10">
              <div>
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                  License (Legal Filter)
                </div>
                <div className="flex flex-col gap-1.5">
                  {[
                    { id: 'all' as const, label: 'All Free & Legal (PD + CC)' },
                    { id: 'publicdomain' as const, label: 'Public Domain Only' },
                    { id: 'cc' as const, label: 'Creative Commons Only' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLicense(opt.id)}
                      className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium border transition-colors text-left ${
                        license === opt.id
                          ? 'border-emerald-500/60 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {license === opt.id && <Check className="h-3.5 w-3.5" />}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                  Genre / Style
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ARCHIVE_GENRES.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setSelectedGenre(g)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        selectedGenre === g
                          ? 'border-violet-400 bg-violet-500/20 text-violet-700 dark:text-violet-200'
                          : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                  Sort Results By
                </div>
                <div className="flex flex-col gap-1.5">
                  {[
                    { id: 'downloads' as const, label: 'Most Popular (Downloads)' },
                    { id: 'rating' as const, label: 'Highest Rated' },
                    { id: 'date' as const, label: 'Newest Added' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSort(opt.id)}
                      className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium border transition-colors text-left ${
                        sort === opt.id
                          ? 'border-blue-500/60 bg-blue-500/12 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {sort === opt.id && <Check className="h-3.5 w-3.5" />}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-white/10">
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                Reset all filters
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setFilterOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFilterOpen(false);
                    void executeSearch();
                  }}
                  className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold transition-colors"
                >
                  Apply Filters
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Active Filter Chips */}
      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-400">Active:</span>
          {selectedArtist && (
            <button
              onClick={() => {
                setSelectedArtist('');
                void executeSearch({ artist: '' });
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-700 dark:text-cyan-300"
            >
              Singer: {selectedArtist}
              <X className="h-3 w-3" />
            </button>
          )}
          {selectedGenre !== 'All' && (
            <button
              onClick={() => {
                setSelectedGenre('All');
                void executeSearch({ genre: 'All' });
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-violet-500/15 border border-violet-500/30 text-violet-700 dark:text-violet-300"
            >
              Genre: {selectedGenre}
              <X className="h-3 w-3" />
            </button>
          )}
          {license !== 'all' && (
            <button
              onClick={() => {
                setLicense('all');
                void executeSearch({ license: 'all' });
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
            >
              {license === 'publicdomain' ? 'Public Domain' : 'Creative Commons'}
              <X className="h-3 w-3" />
            </button>
          )}
          {sort !== 'downloads' && (
            <button
              onClick={() => {
                setSort('downloads');
                void executeSearch({ sort: 'downloads' });
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-700 dark:text-blue-300"
            >
              Sort: {sort === 'rating' ? 'Highest Rated' : 'Newest'}
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span className="text-xs leading-relaxed">{error}</span>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f19] p-4 space-y-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="flex items-center gap-3 animate-pulse">
              <div className="h-12 w-12 rounded-lg bg-slate-200 dark:bg-white/10 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-52 rounded bg-slate-200 dark:bg-white/10" />
                <div className="h-3 w-36 rounded bg-slate-200 dark:bg-white/10" />
              </div>
              <div className="h-5 w-20 rounded-full bg-slate-200 dark:bg-white/10 hidden md:block" />
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && hasSearched && !error && results.length === 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f19] p-10 text-center space-y-3">
          <Music className="h-7 w-7 text-slate-400 mx-auto" />
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No Public Domain or Creative Commons tracks matched this search. Try another singer or reset filters.
          </p>
          <button
            onClick={clearFilters}
            className="px-4 py-2 rounded-lg bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 text-xs font-medium hover:bg-cyan-500/25 transition-colors"
          >
            Show All Free Music
          </button>
        </div>
      )}

      {/* Results Track List */}
      {!loading && results.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f19] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-4">Track</th>
                  <th className="py-3 px-4 hidden sm:table-cell">Creator / Artist</th>
                  <th className="py-3 px-4 hidden lg:table-cell">License</th>
                  <th className="py-3 px-4 text-right w-20">Length</th>
                  <th className="py-3 px-4 text-right w-36">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                {results.map((item) => {
                  const active = currentTrackId === item.id && isPlaying;
                  const liked = favoriteTrackIds.includes(item.id);
                  const isExpanded = expandedItemId === item.identifier;
                  const subTracks = albumTracks[item.identifier] || [];

                  return (
                    <Fragment key={item.id}>
                      <tr
                        className={`hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors ${
                          currentTrackId === item.id ? 'bg-cyan-500/[0.06]' : ''
                        }`}
                      >
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-3 min-w-[190px]">
                            <button
                              onClick={() => handlePlayArchiveTrack(item, results)}
                              className="relative group shrink-0 rounded-lg overflow-hidden"
                              aria-label={`Play ${item.title}`}
                            >
                              <ArtworkTile
                                src={item.coverUrl}
                                alt={item.title}
                                gradient="from-cyan-950 via-violet-950 to-slate-950"
                                className="h-12 w-12"
                              />
                              <span
                                className={`absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity ${
                                  active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                                }`}
                              >
                                {active ? (
                                  <Pause className="h-4 w-4 text-white" />
                                ) : (
                                  <Play className="h-4 w-4 text-white ml-0.5 fill-current" />
                                )}
                              </span>
                            </button>
                            <div className="min-w-0">
                              <button
                                onClick={() => handlePlayArchiveTrack(item, results)}
                                className={`block text-sm font-medium truncate max-w-[230px] text-left hover:text-cyan-400 transition-colors ${
                                  currentTrackId === item.id ? 'text-cyan-500 dark:text-cyan-300' : ''
                                }`}
                              >
                                {item.title}
                              </button>
                              <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                <span className="sm:hidden truncate max-w-[140px]">{item.creator}</span>
                                {item.trackCount && item.trackCount > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => void handleExpandItem(item)}
                                    className="inline-flex items-center gap-1 text-cyan-600 dark:text-cyan-400 hover:underline font-medium shrink-0"
                                  >
                                    <ListMusic className="h-3 w-3" />
                                    {item.trackCount} tracks {isExpanded ? '▴' : '▾'}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-sm text-slate-700 dark:text-slate-300 hidden sm:table-cell max-w-[200px] truncate">
                          {item.creator}
                        </td>
                        <td className="py-2.5 px-4 hidden lg:table-cell">
                          <a
                            href={item.licenseUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 hover:underline whitespace-nowrap"
                          >
                            <ShieldCheck className="h-3 w-3" />
                            {item.licenseLabel}
                          </a>
                        </td>
                        <td className="py-2.5 px-4 text-xs font-mono tabular-nums text-slate-400 text-right">
                          {fmtDuration(item.durationSec)}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              onClick={() => handlePlayArchiveTrack(item, results)}
                              aria-label={active ? `Pause ${item.title}` : `Play ${item.title}`}
                              title="Stream full song"
                              className="h-8 w-8 rounded-full bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white flex items-center justify-center transition-all shrink-0"
                            >
                              {active ? (
                                <Pause className="h-3.5 w-3.5" />
                              ) : (
                                <Play className="h-3.5 w-3.5 ml-0.5 fill-current" />
                              )}
                            </button>

                            {onToggleLike && (
                              <button
                                onClick={() => {
                                  onTrackLoaded?.(toPlayableTrack(item));
                                  onToggleLike(item.id);
                                }}
                                aria-label={liked ? 'Remove favorite' : 'Favorite track'}
                                className={`h-8 w-8 rounded-lg flex items-center justify-center transition-colors ${
                                  liked
                                    ? 'text-fuchsia-500'
                                    : 'text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                              >
                                <Heart className={`h-3.5 w-3.5 ${liked ? 'fill-current' : ''}`} />
                              </button>
                            )}

                            {onAddTrackToPlaylist && playlists.length > 0 && (
                              <div className="relative">
                                <button
                                  onClick={() =>
                                    setPlPickerTrackId((curr) => (curr === item.id ? null : item.id))
                                  }
                                  aria-label="Add to playlist"
                                  className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                                {plPickerTrackId === item.id && (
                                  <div className="absolute right-0 mt-1 w-48 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#121220] shadow-xl p-1.5 z-30 text-left">
                                    {playlists.map((pl) => (
                                      <button
                                        key={pl.id}
                                        onClick={() => {
                                          onTrackLoaded?.(toPlayableTrack(item));
                                          onAddTrackToPlaylist(pl.id, item.id);
                                          setPlPickerTrackId(null);
                                        }}
                                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-white/10 truncate"
                                      >
                                        {pl.name}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}

                            <a
                              href={item.archiveUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open ${item.title} on Internet Archive`}
                              title="View on Internet Archive"
                              className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-cyan-400 transition-colors shrink-0"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </div>
                        </td>
                      </tr>

                      {/* Expandable Full Album Tracklist */}
                      {isExpanded && (
                        <tr key={`${item.id}_tracks`} className="bg-slate-50/70 dark:bg-white/[0.02]">
                          <td colSpan={5} className="px-4 py-3">
                            {loadingAlbumId === item.identifier ? (
                              <div className="flex items-center gap-2 text-xs text-slate-400 py-2">
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                Loading full playlist tracks...
                              </div>
                            ) : subTracks.length === 0 ? (
                              <div className="text-xs text-slate-400 py-1">
                                No additional audio files found in this item.
                              </div>
                            ) : (
                              <div className="space-y-1 max-h-60 overflow-y-auto pr-1">
                                <div className="flex items-center justify-between mb-2">
                                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                                    Full Playlist ({subTracks.length} tracks)
                                  </span>
                                  <button
                                    onClick={() => handlePlayArchiveTrack(subTracks[0], subTracks)}
                                    className="text-xs font-medium text-cyan-500 hover:underline"
                                  >
                                    Play All
                                  </button>
                                </div>
                                {subTracks.map((sub, i) => {
                                  const subActive = currentTrackId === sub.id && isPlaying;
                                  return (
                                    <button
                                      key={sub.id}
                                      onClick={() => handlePlayArchiveTrack(sub, subTracks)}
                                      className={`w-full flex items-center justify-between gap-3 px-3 py-1.5 rounded-lg text-left text-xs transition-colors ${
                                        subActive
                                          ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                                          : 'hover:bg-slate-200/60 dark:hover:bg-white/5 text-slate-700 dark:text-slate-300'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <span className="w-5 text-[11px] font-mono text-slate-400">
                                          {subActive ? '▶' : i + 1}
                                        </span>
                                        <span className="truncate font-medium">{sub.title}</span>
                                      </div>
                                      <span className="font-mono tabular-nums text-slate-400 shrink-0">
                                        {fmtDuration(sub.durationSec)}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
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
