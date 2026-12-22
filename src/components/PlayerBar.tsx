import { useState } from 'react';
import {
  ArrowSquareOut,
  CaretDown,
  Check,
  CornersOut,
  Crown,
  DownloadSimple,
  Gauge,
  Heart,
  LockKey,
  Pause,
  Play,
  Plus,
  Queue,
  Repeat,
  RepeatOnce,
  ShieldCheck,
  Shuffle,
  SkipBack,
  SkipForward,
  SpeakerHigh,
  SpeakerSlash,
  Timer,
  X,
} from '@phosphor-icons/react';
import type { AudioQuality, Playlist, Track } from '../types/sonara';
import { ArtworkTile } from './ArtworkTile';

interface PlayerBarProps {
  currentTrack: Track | null;
  isPlaying: boolean;
  progress: number;
  duration: number;
  volume: number;
  shuffle: boolean;
  repeatMode: 'off' | 'all' | 'one';
  queue: Track[];
  isLiked: boolean;
  playlists: Playlist[];
  isPremium: boolean;
  audioQuality: AudioQuality;
  offlineTrackIds: string[];
  skipsRemaining: number;
  playbackRate?: number;
  sleepTimerLabel?: string | null;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onVolume: (v: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: (trackId: string) => void;
  onPlayFromQueue: (track: Track) => void;
  onRemoveFromQueue: (trackId: string) => void;
  onAddTrackToPlaylist: (playlistId: string, trackId: string) => void;
  onChangeQuality: (q: AudioQuality) => void;
  onToggleOfflineDownload: (track: Track) => void;
  onOpenUpgrade: () => void;
  onChangePlaybackRate?: (rate: number) => void;
  onCycleSleepTimer?: () => void;
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export function PlayerBar({
  currentTrack,
  isPlaying,
  progress,
  duration,
  volume,
  shuffle,
  repeatMode,
  queue,
  isLiked,
  playlists,
  isPremium,
  audioQuality,
  offlineTrackIds,
  skipsRemaining,
  playbackRate = 1,
  sleepTimerLabel = null,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolume,
  onToggleShuffle,
  onCycleRepeat,
  onToggleLike,
  onPlayFromQueue,
  onRemoveFromQueue,
  onAddTrackToPlaylist,
  onChangeQuality,
  onToggleOfflineDownload,
  onOpenUpgrade,
  onChangePlaybackRate,
  onCycleSleepTimer,
}: PlayerBarProps) {
  const [expanded, setExpanded] = useState(false);
  const [showQueue, setShowQueue] = useState(false);
  const [showPlPicker, setShowPlPicker] = useState(false);

  if (!currentTrack) {
    return null;
  }

  const pct = duration > 0 ? Math.min(100, (progress / duration) * 100) : 0;
  const isDownloaded = offlineTrackIds.includes(currentTrack.id);
  const sourceLabel =
    currentTrack.sourceType === 'audius'
      ? 'Full Stream · Audius'
      : currentTrack.sourceType === 'openverse'
        ? 'Full Stream · Jamendo CC'
        : currentTrack.sourceType === 'radio'
          ? `Live 24/7 · ${currentTrack.licenseLabel || 'Free Radio'}`
          : currentTrack.sourceType === 'itunes'
            ? 'Official 30s Preview'
            : currentTrack.sourceType === 'internet_archive'
              ? `Internet Archive · ${currentTrack.licenseLabel || 'Free & Legal'}`
              : currentTrack.sourceType === 'ai_generated'
                ? 'Studio audio'
                : currentTrack.sourceType === 'uploaded_authorized'
                  ? 'Authorized audio'
                  : 'Original demo';
  const SPEED_STEPS = [0.75, 1, 1.25, 1.5];
  const nextSpeed = () => {
    if (!onChangePlaybackRate) return;
    const idx = SPEED_STEPS.indexOf(playbackRate);
    onChangePlaybackRate(SPEED_STEPS[(idx + 1) % SPEED_STEPS.length]);
  };

  return (
    <>
      {/* Full-Screen Now Playing View */}
      {expanded && (
        <div className="fixed inset-0 z-50 bg-gradient-to-b from-[#17122a] via-[#0b0b12] to-[#060609] text-[#f2f3f7] flex flex-col p-5 md:p-10 overflow-y-auto">
          <div className="flex items-center justify-between gap-4 mb-6">
            <button
              onClick={() => setExpanded(false)}
              className="inline-flex items-center gap-2 text-sm text-slate-300 hover:text-white transition-colors"
            >
              <CaretDown size={20} weight="bold" />
              Now Playing
            </button>
            <div className="text-xs text-slate-400 hidden sm:block">
              <span>{currentTrack.albumTitle}</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>{audioQuality === 'high' ? '320 kbps High Quality' : '128 kbps Standard'}</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>{sourceLabel}</span>
            </div>
            <button
              onClick={() => setShowQueue((q) => !q)}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                showQueue ? 'bg-blue-600 text-white' : 'bg-white/10 text-slate-200 hover:bg-white/15'
              }`}
            >
              <Queue size={16} weight={showQueue ? 'fill' : 'regular'} />
              Queue ({queue.length})
            </button>
          </div>

          <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-8 md:gap-10 max-w-6xl w-full mx-auto items-center">
            <div className={`${showQueue ? 'lg:col-span-6' : 'lg:col-span-5 lg:col-start-2'} flex flex-col items-center`}>
              <div className="relative p-1.5 rounded-3xl">
                {isPlaying && (
                  <div
                    aria-hidden="true"
                    className="sonara-spin-slow absolute inset-0 rounded-3xl bg-gradient-to-tr from-cyan-400/60 via-violet-500/40 to-fuchsia-500/60 blur-lg opacity-60 pointer-events-none"
                  />
                )}
                <div className="relative w-full max-w-sm rounded-2xl overflow-hidden shadow-2xl border border-white/10">
                  <ArtworkTile
                    src={currentTrack.coverUrl}
                    alt={currentTrack.title}
                    gradient={currentTrack.accentGradient}
                    titleHint={currentTrack.title}
                  />
                </div>
              </div>
              <div className="mt-6 text-center max-w-md">
                <h2 className="text-2xl md:text-3xl font-semibold tracking-tight">{currentTrack.title}</h2>
                <p className="text-sm text-slate-400 mt-1">
                  {currentTrack.artistName}
                  <span className="mx-2" aria-hidden="true">·</span>
                  {currentTrack.genre}
                  {currentTrack.sourceType !== 'internet_archive' && (
                    <>
                      <span className="mx-2" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{currentTrack.bpm} BPM</span>
                    </>
                  )}
                </p>
                {currentTrack.licenseLabel && (
                  <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-300">
                    <ShieldCheck size={14} weight="fill" />
                    <span>{currentTrack.licenseLabel}</span>
                    {currentTrack.archiveUrl && (
                      <a
                        href={currentTrack.archiveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-emerald-200 hover:underline ml-1"
                        title="View source on Internet Archive"
                      >
                        Source <ArrowSquareOut size={12} weight="bold" />
                      </a>
                    )}
                  </div>
                )}
                {currentTrack.lyricsSnippet && (
                  <p className="mt-4 text-sm italic text-slate-300/90 leading-relaxed">
                    "{currentTrack.lyricsSnippet}"
                  </p>
                )}
              </div>
            </div>

            <div className={`${showQueue ? 'lg:col-span-6' : 'lg:col-span-5'} space-y-6`}>
              {showQueue ? (
                <div className="border border-white/10 rounded-2xl bg-white/[0.03] p-5 max-h-[60vh] overflow-y-auto">
                  <h3 className="text-sm font-semibold mb-4">Up Next in Queue</h3>
                  <div className="space-y-2">
                    {queue.map((t) => (
                      <div
                        key={t.id}
                        className={`flex items-center justify-between gap-3 p-2.5 rounded-lg transition-colors ${
                          t.id === currentTrack.id ? 'bg-blue-600/20' : 'hover:bg-white/5'
                        }`}
                      >
                        <button
                          onClick={() => onPlayFromQueue(t)}
                          className="flex items-center gap-3 text-left min-w-0 flex-1"
                        >
                          <ArtworkTile
                            src={t.coverUrl}
                            alt={t.title}
                            gradient={t.accentGradient}
                            className="h-10 w-10 rounded-md shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-medium truncate">{t.title}</div>
                            <div className="text-xs text-slate-400 truncate">{t.artistName}</div>
                          </div>
                        </button>
                        <span className="text-xs font-mono tabular-nums text-slate-400">
                          {fmtTime(t.durationSec)}
                        </span>
                        {t.id !== currentTrack.id && (
                          <button
                            onClick={() => onRemoveFromQueue(t.id)}
                            aria-label={`Remove ${t.title} from queue`}
                            className="p-1 text-slate-500 hover:text-white"
                          >
                            <X size={16} weight="bold" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  <div>
                    <input
                      type="range"
                      min={0}
                      max={duration || 1}
                      value={progress}
                      onChange={(e) => onSeek(Number(e.target.value))}
                      className="sonara-range w-full"
                      style={{
                        background: `linear-gradient(to right, #3b82f6 ${pct}%, rgba(255,255,255,0.16) ${pct}%)`,
                        borderRadius: '9999px',
                      }}
                    />
                    <div className="flex justify-between mt-2 text-xs font-mono tabular-nums text-slate-400">
                      <span>{currentTrack.sourceType === 'radio' ? 'LIVE' : fmtTime(progress)}</span>
                      <span>{isPremium ? 'Unlimited skips' : `${skipsRemaining} skips left`}</span>
                      <span>{currentTrack.sourceType === 'radio' ? '24/7' : fmtTime(duration)}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-5">
                    <button
                      onClick={onToggleShuffle}
                      aria-label="Toggle shuffle"
                      className={`p-2 rounded-lg transition-colors ${shuffle ? 'text-blue-400' : 'text-slate-400 hover:text-white'}`}
                    >
                      <Shuffle size={20} weight={shuffle ? 'bold' : 'regular'} />
                    </button>
                    <button
                      onClick={onPrev}
                      aria-label="Previous track"
                      className="p-2 text-slate-200 hover:text-white transition-colors"
                    >
                      <SkipBack size={24} weight="fill" />
                    </button>
                    <button
                      onClick={onTogglePlay}
                      aria-label={isPlaying ? 'Pause' : 'Play'}
                      className="h-14 w-14 rounded-full bg-white text-slate-900 hover:scale-105 flex items-center justify-center transition-transform active:scale-95"
                    >
                      {isPlaying ? <Pause size={24} weight="fill" /> : <Play size={24} weight="fill" className="ml-0.5" />}
                    </button>
                    <button
                      onClick={onNext}
                      aria-label="Next track"
                      className="p-2 text-slate-200 hover:text-white transition-colors"
                    >
                      <SkipForward size={24} weight="fill" />
                    </button>
                    <button
                      onClick={onCycleRepeat}
                      aria-label="Cycle repeat mode"
                      className={`p-2 rounded-lg transition-colors ${
                        repeatMode !== 'off' ? 'text-blue-400' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {repeatMode === 'one' ? (
                        <RepeatOnce size={20} weight="bold" />
                      ) : (
                        <Repeat size={20} weight={repeatMode === 'all' ? 'bold' : 'regular'} />
                      )}
                    </button>
                  </div>

                  {/* Premium Controls: Favorite, Offline Download, Audio Quality */}
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                    <button
                      onClick={() => onToggleLike(currentTrack.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/10 text-xs font-medium transition-colors ${
                        isLiked ? 'text-violet-300 bg-violet-600/20 border-violet-500/40' : 'text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      <Heart size={15} weight={isLiked ? 'fill' : 'regular'} />
                      {isLiked ? 'Saved' : 'Favorite'}
                    </button>

                    <button
                      onClick={() =>
                        isPremium ? onToggleOfflineDownload(currentTrack) : onOpenUpgrade()
                      }
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors ${
                        isDownloaded
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : 'border-white/10 text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      {isDownloaded ? (
                        <Check size={15} weight="bold" />
                      ) : isPremium ? (
                        <DownloadSimple size={15} weight="bold" />
                      ) : (
                        <LockKey size={15} weight="fill" className="text-amber-400" />
                      )}
                      {isDownloaded ? 'Offline Ready' : 'Offline Download'}
                    </button>

                    <button
                      onClick={() =>
                        isPremium
                          ? onChangeQuality(audioQuality === 'high' ? 'standard' : 'high')
                          : onOpenUpgrade()
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/10 text-xs font-medium text-slate-300 hover:bg-white/5 transition-colors"
                    >
                      {!isPremium && <Crown size={15} weight="fill" className="text-amber-400" />}
                      {audioQuality === 'high' ? '320 kbps HD' : '128 kbps Std'}
                    </button>

                    {onChangePlaybackRate && (
                      <button
                        onClick={nextSpeed}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/10 text-xs font-medium font-mono tabular-nums text-slate-300 hover:bg-white/5 transition-colors"
                        title="Change playback speed"
                      >
                        <Gauge size={15} weight="duotone" className="text-blue-400" />
                        {playbackRate}x
                      </button>
                    )}

                    {onCycleSleepTimer && (
                      <button
                        onClick={onCycleSleepTimer}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors ${
                          sleepTimerLabel
                            ? 'border-blue-500/40 bg-blue-500/15 text-blue-300'
                            : 'border-white/10 text-slate-300 hover:bg-white/5'
                        }`}
                        title="Sleep timer"
                      >
                        <Timer size={15} weight={sleepTimerLabel ? 'fill' : 'regular'} />
                        {sleepTimerLabel || 'Sleep Timer'}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-center gap-3 pt-1">
                    <button
                      onClick={() => onVolume(volume > 0 ? 0 : 0.72)}
                      aria-label="Toggle mute"
                      className="text-slate-400 hover:text-white"
                    >
                      {volume === 0 ? <SpeakerSlash size={18} weight="fill" /> : <SpeakerHigh size={18} weight="fill" />}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={volume}
                      onChange={(e) => onVolume(Number(e.target.value))}
                      className="sonara-range w-44"
                      style={{
                        background: `linear-gradient(to right, #7c3aed ${volume * 100}%, rgba(255,255,255,0.16) ${volume * 100}%)`,
                        borderRadius: '9999px',
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Compact Sticky Mini-Player (shifts neatly above mobile bottom nav) */}
      <div className="fixed bottom-16 lg:bottom-0 left-0 right-0 z-40 border-t border-slate-200 dark:border-white/10 bg-white/95 dark:bg-[#0d0d14]/95 backdrop-blur-xl">
        <div className="h-0.5 w-full bg-slate-200 dark:bg-white/10">
          <div className="h-full bg-gradient-to-r from-violet-600 to-blue-500 transition-all duration-150" style={{ width: `${pct}%` }} />
        </div>
        <div className="px-3 md:px-6 h-16 md:h-[74px] flex items-center justify-between gap-3 md:gap-6">
          {/* Left: Track info */}
          <div className="flex items-center gap-3 min-w-0 flex-1 md:flex-none md:w-[280px]">
            <button
              onClick={() => setExpanded(true)}
              className="relative shrink-0 p-[2px] rounded-lg overflow-hidden"
              aria-label="Open full-screen player"
            >
              {isPlaying && (
                <span
                  aria-hidden="true"
                  className="sonara-spin-slow absolute -inset-3 bg-[conic-gradient(from_0deg,#22d3ee,#8b5cf6,#ec4899,#22d3ee)] opacity-90 pointer-events-none"
                />
              )}
              <span className="relative block rounded-md overflow-hidden border border-slate-200 dark:border-white/10">
                <ArtworkTile
                  src={currentTrack.coverUrl}
                  alt={currentTrack.title}
                  gradient={currentTrack.accentGradient}
                  className="h-11 w-11"
                />
                {isPlaying && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 bg-black/40 flex items-center justify-center gap-0.5"
                  >
                    <span className="w-0.5 h-3.5 bg-cyan-300 rounded-full sonara-eq-bar" />
                    <span className="w-0.5 h-4 bg-white rounded-full sonara-eq-bar" style={{ animationDelay: '160ms' }} />
                    <span className="w-0.5 h-3 bg-cyan-300 rounded-full sonara-eq-bar" style={{ animationDelay: '320ms' }} />
                  </span>
                )}
              </span>
            </button>
            <div className="min-w-0 flex-1">
              <button
                onClick={() => setExpanded(true)}
                className="block text-sm font-medium truncate hover:text-blue-500 transition-colors text-left max-w-full"
              >
                {currentTrack.title}
              </button>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {currentTrack.artistName}
                <span className="hidden sm:inline mx-1.5" aria-hidden="true">·</span>
                <span className="hidden sm:inline">{audioQuality === 'high' ? '320k' : '128k'}</span>
              </div>
            </div>
            <button
              onClick={() => onToggleLike(currentTrack.id)}
              aria-label={isLiked ? 'Remove from favorites' : 'Add to favorites'}
              className={`hidden sm:inline-flex p-1.5 rounded-md transition-colors ${
                isLiked ? 'text-violet-500' : 'text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Heart size={18} weight={isLiked ? 'fill' : 'regular'} />
            </button>
          </div>

          {/* Center: Controls & Scrubber */}
          <div className="flex flex-col items-center justify-center md:flex-1 max-w-xl">
            <div className="flex items-center gap-2 md:gap-4">
              <button
                onClick={onToggleShuffle}
                aria-label="Shuffle"
                className={`hidden sm:inline-flex p-1.5 rounded-md transition-colors ${
                  shuffle ? 'text-blue-500' : 'text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Shuffle size={17} weight={shuffle ? 'bold' : 'regular'} />
              </button>
              <button
                onClick={onPrev}
                aria-label="Previous"
                className="hidden sm:inline-flex p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              >
                <SkipBack size={18} weight="fill" />
              </button>
              <button
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="h-9 w-9 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center transition-transform active:scale-95"
              >
                {isPlaying ? <Pause size={17} weight="fill" /> : <Play size={17} weight="fill" className="ml-0.5" />}
              </button>
              <button
                onClick={onNext}
                aria-label="Next"
                className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              >
                <SkipForward size={18} weight="fill" />
              </button>
              <button
                onClick={onCycleRepeat}
                aria-label="Repeat"
                className={`hidden sm:inline-flex p-1.5 rounded-md transition-colors ${
                  repeatMode !== 'off' ? 'text-blue-500' : 'text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {repeatMode === 'one' ? (
                  <RepeatOnce size={17} weight="bold" />
                ) : (
                  <Repeat size={17} weight={repeatMode === 'all' ? 'bold' : 'regular'} />
                )}
              </button>
            </div>
            <div className="hidden md:flex items-center gap-2.5 w-full mt-1">
              <span className="text-[11px] font-mono tabular-nums text-slate-400 w-9 text-right">
                {currentTrack.sourceType === 'radio' ? 'LIVE' : fmtTime(progress)}
              </span>
              <input
                type="range"
                min={0}
                max={currentTrack.sourceType === 'radio' ? 1 : duration || 1}
                value={currentTrack.sourceType === 'radio' ? 1 : progress}
                disabled={currentTrack.sourceType === 'radio'}
                onChange={(e) => onSeek(Number(e.target.value))}
                aria-label="Seek audio position"
                className="sonara-range flex-1"
                style={{
                  background: `linear-gradient(to right, #3b82f6 ${currentTrack.sourceType === 'radio' ? 100 : pct}%, rgba(148,163,184,0.3) ${currentTrack.sourceType === 'radio' ? 100 : pct}%)`,
                  borderRadius: '9999px',
                }}
              />
              <span className="text-[11px] font-mono tabular-nums text-slate-400 w-9">
                {currentTrack.sourceType === 'radio' ? '24/7' : fmtTime(duration)}
              </span>
            </div>
          </div>

          {/* Right: Add to playlist, download, volume, expand */}
          <div className="flex items-center gap-1.5 shrink-0 relative">
            <button
              onClick={() => (isPremium ? onToggleOfflineDownload(currentTrack) : onOpenUpgrade())}
              aria-label="Offline download"
              title={isPremium ? (isDownloaded ? 'Saved offline' : 'Download offline') : 'Premium: Offline download'}
              className={`hidden md:inline-flex p-2 rounded-lg transition-colors ${
                isDownloaded
                  ? 'text-emerald-500'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
            >
              {isDownloaded ? <Check size={17} weight="bold" /> : <DownloadSimple size={17} weight="bold" />}
            </button>
            <button
              onClick={() => setShowPlPicker((v) => !v)}
              aria-label="Add to playlist"
              className="hidden sm:inline-flex p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5"
            >
              <Plus size={17} weight="bold" />
            </button>
            {showPlPicker && (
              <div className="absolute bottom-12 right-0 w-56 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12121d] p-2 shadow-xl z-50">
                <div className="px-2 py-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  Add to playlist
                </div>
                {playlists.map((pl) => (
                  <button
                    key={pl.id}
                    onClick={() => {
                      onAddTrackToPlaylist(pl.id, currentTrack.id);
                      setShowPlPicker(false);
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-white/10 truncate transition-colors"
                  >
                    {pl.name}
                  </button>
                ))}
              </div>
            )}
            <div className="hidden lg:flex items-center gap-2 w-24">
              <button
                onClick={() => onVolume(volume > 0 ? 0 : 0.72)}
                aria-label="Mute"
                className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                {volume === 0 ? <SpeakerSlash size={17} weight="fill" /> : <SpeakerHigh size={17} weight="fill" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={volume}
                onChange={(e) => onVolume(Number(e.target.value))}
                aria-label="Volume"
                className="sonara-range w-full"
                style={{
                  background: `linear-gradient(to right, #7c3aed ${volume * 100}%, rgba(148,163,184,0.3) ${volume * 100}%)`,
                  borderRadius: '9999px',
                }}
              />
            </div>
            <button
              onClick={() => {
                setShowQueue(false);
                setExpanded(true);
              }}
              aria-label="Expand full-screen player"
              className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5"
            >
              <CornersOut size={17} weight="bold" />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
