import { useState } from 'react';
import { GlobeHemisphereWest, MicrophoneStage, Pause, Play } from '@phosphor-icons/react';
import {
  ACTIVITIES,
  FEATURED_ARCHIVE_SINGERS,
  MOODS,
  REGIONS,
  type ArchiveSingerPreset,
} from '../data/catalog';
import type { Playlist, Track } from '../types/sonara';
import { ArchiveSearchPanel } from './ArchiveSearchPanel';
import { ArtworkTile } from './ArtworkTile';
import { GlobalRadioPanel } from './GlobalRadioPanel';
import { LiveSearchBar } from './LiveSearchBar';
import type { ActiveYouTubeVideo } from './YouTubeMiniPlayer';
import { YouTubeMusicPanel } from './YouTubeMusicPanel';

interface DiscoverViewProps {
  tracks: Track[];
  currentTrackId: string | null;
  isPlaying: boolean;
  favoriteTrackIds?: string[];
  playlists?: Playlist[];
  activeYouTubeVideoId?: string | null;
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onPlayYouTubeVideo?: (video: ActiveYouTubeVideo) => void;
  onToggleLike?: (trackId: string) => void;
  onAddTrackToPlaylist?: (playlistId: string, trackId: string) => void;
  onTrackLoaded?: (track: Track) => void;
}

export function DiscoverView({
  tracks,
  currentTrackId,
  isPlaying,
  favoriteTrackIds = [],
  playlists = [],
  activeYouTubeVideoId = null,
  onPlayTrack,
  onPlayYouTubeVideo,
  onToggleLike,
  onAddTrackToPlaylist,
  onTrackLoaded,
}: DiscoverViewProps) {
  const [mood, setMood] = useState('All');
  const [activity, setActivity] = useState('');
  const [region, setRegion] = useState('Global');
  const [localFilter, setLocalFilter] = useState('');
  const [selectedSinger, setSelectedSinger] = useState<ArchiveSingerPreset | null>(null);

  const filteredTracks = tracks.filter((t) => {
    const matchesRegion = region === 'Global' || t.region === region;
    const matchesMood = mood === 'All' || t.mood.toLowerCase() === mood.toLowerCase();
    const q = localFilter.trim().toLowerCase();
    const matchesQuery =
      !q ||
      t.title.toLowerCase().includes(q) ||
      t.artistName.toLowerCase().includes(q) ||
      t.genre.toLowerCase().includes(q) ||
      t.mood.toLowerCase().includes(q);
    return matchesRegion && matchesMood && matchesQuery;
  });

  return (
    <div className="space-y-8 pb-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Search & Discover</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Start typing to stream full-length songs across Audius, Jamendo CC & Internet Archive.
        </p>
      </div>

      {/* Instant Multi-Source Live Autocomplete Search */}
      <div className="sonara-glass rounded-2xl p-5 md:p-6 space-y-3">
        <div className="text-xs font-semibold text-cyan-600 dark:text-cyan-400">
          Instant Live Search
        </div>
        <LiveSearchBar
          currentTrackId={currentTrackId}
          isPlaying={isPlaying}
          favoriteTrackIds={favoriteTrackIds}
          playlists={playlists}
          expandedResults
          placeholder="Type even 1 letter — Arijit, Darshan, Kesariya, Bollywood, Punjabi, lofi..."
          onPlayTrack={onPlayTrack}
          onToggleLike={onToggleLike}
          onAddTrackToPlaylist={onAddTrackToPlaylist}
          onTrackLoaded={onTrackLoaded}
        />
      </div>

      {/* Live 24/7 Worldwide Music Channels (Radio Browser + SomaFM) */}
      <div className="sonara-glass rounded-2xl p-5 md:p-6">
        <GlobalRadioPanel
          currentTrackId={currentTrackId}
          isPlaying={isPlaying}
          onPlayTrack={onPlayTrack}
          onTrackLoaded={onTrackLoaded}
          limit={16}
        />
      </div>

      {/* Official YouTube Multi-Video Search & Instant Link Player */}
      {onPlayYouTubeVideo && (
        <div className="sonara-glass rounded-2xl p-5 md:p-6">
          <YouTubeMusicPanel
            activeVideoId={activeYouTubeVideoId}
            onPlayVideo={onPlayYouTubeVideo}
          />
        </div>
      )}

      {/* Live Internet Archive Full-Song Search */}
      <div className="sonara-glass rounded-2xl p-5 md:p-6">
        <ArchiveSearchPanel
          title="Internet Archive Music Search"
          subtitle="Click Filter to browse real-life singers, choose Public Domain or Creative Commons licenses, and sort by popularity."
          currentTrackId={currentTrackId}
          isPlaying={isPlaying}
          favoriteTrackIds={favoriteTrackIds}
          playlists={playlists}
          externalArtistPreset={selectedSinger}
          onPlayTrack={onPlayTrack}
          onToggleLike={onToggleLike}
          onAddTrackToPlaylist={onAddTrackToPlaylist}
          onTrackLoaded={onTrackLoaded}
        />
      </div>

      {/* All Real-Life Singers & Legends Playlists */}
      <section>
        <div className="mb-3">
          <h2 className="text-lg font-semibold tracking-tight">Artist & Singer Playlists</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Click any card to stream verified free & legal tracks directly from Internet Archive.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {FEATURED_ARCHIVE_SINGERS.map((singer) => {
            const active = selectedSinger?.id === singer.id;
            return (
              <button
                key={singer.id}
                onClick={() => {
                  setSelectedSinger(singer);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`group sonara-card-lift sonara-fade-up rounded-xl border p-4 text-left bg-gradient-to-br ${singer.gradient} text-white ${
                  active
                    ? 'border-cyan-400 ring-1 ring-cyan-400/50'
                    : 'border-white/10 hover:border-cyan-400/40'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="h-9 w-9 rounded-full bg-white/10 flex items-center justify-center group-hover:bg-cyan-400 group-hover:text-slate-950 transition-colors">
                    <MicrophoneStage size={18} weight="duotone" />
                  </div>
                  <span className="text-[11px] font-medium text-cyan-200/90">
                    {singer.license === 'publicdomain'
                      ? 'Public Domain'
                      : singer.license === 'cc'
                        ? 'CC Licensed'
                        : 'PD / CC'}
                  </span>
                </div>
                <div className="text-sm font-semibold truncate">{singer.name}</div>
                <div className="text-[11px] text-slate-300/80 mt-0.5 truncate">{singer.era}</div>
                <div className="text-[11px] text-slate-400 mt-1 line-clamp-1">{singer.tagline}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Mood Match & Activity Selector */}
      <div className="space-y-4">
        <div>
          <h2 className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Mood Filter</h2>
          <div className="flex flex-wrap gap-2">
            {MOODS.map((m) => (
              <button
                key={m}
                onClick={() => setMood(m)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  mood === m
                    ? 'bg-blue-600 text-white'
                    : 'bg-white dark:bg-[#0f0f17] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-blue-500/40'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <div>
          <h2 className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Activity</h2>
          <div className="flex flex-wrap gap-2">
            {ACTIVITIES.map((act) => (
              <button
                key={act}
                onClick={() => {
                  const next = activity === act ? '' : act;
                  setActivity(next);
                  if (act === 'Deep Work' || act === 'Study Session') setMood('Focused');
                  else if (act === 'Meditation' || act === 'Evening Unwind') setMood('Calm');
                  else if (act === 'Morning Run') setMood('Workout');
                  else if (act === 'Late Drive') setMood('Nocturnal');
                  else setMood('All');
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activity === act
                    ? 'bg-violet-600 text-white'
                    : 'bg-white dark:bg-[#0f0f17] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-violet-500/40'
                }`}
              >
                {act}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Global Music Radar & Local Catalog Search */}
      <section>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <GlobeHemisphereWest size={18} weight="duotone" className="text-blue-500" />
            <h2 className="text-lg font-semibold tracking-tight">Global Music Radar</h2>
          </div>
          <input
            type="text"
            value={localFilter}
            onChange={(e) => setLocalFilter(e.target.value)}
            placeholder="Filter SONARA catalog..."
            className="w-full sm:w-64 rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0f0f17] px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
          {REGIONS.map((r) => (
            <button
              key={r.id}
              onClick={() => setRegion(r.id)}
              className={`p-4 rounded-xl border text-left transition-colors ${
                region === r.id
                  ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/30'
                  : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] hover:border-blue-500/40'
              }`}
            >
              <div className="text-sm font-semibold">{r.label}</div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{r.highlight}</p>
            </button>
          ))}
        </div>

        {filteredTracks.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-8 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No catalog tracks match this exact filter. Try searching above or reset your filters.
            </p>
            <button
              onClick={() => {
                setMood('All');
                setActivity('');
                setRegion('Global');
                setLocalFilter('');
              }}
              className="mt-3 px-4 py-2 rounded-lg bg-slate-100 dark:bg-white/10 text-xs font-medium"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredTracks.map((track) => (
              <div
                key={track.id}
                className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-3"
              >
                <ArtworkTile
                  src={track.coverUrl}
                  alt={track.title}
                  gradient={track.accentGradient}
                  className="rounded-lg mb-3"
                  titleHint={track.title}
                />
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{track.title}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {track.artistName} · {track.region}
                    </div>
                  </div>
                  <button
                    onClick={() => onPlayTrack(track, filteredTracks)}
                    aria-label={`Play ${track.title}`}
                    className="h-8 w-8 rounded-full bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center shrink-0"
                  >
                    {currentTrackId === track.id && isPlaying ? (
                      <Pause size={15} weight="fill" />
                    ) : (
                      <Play size={15} weight="fill" className="ml-0.5" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
