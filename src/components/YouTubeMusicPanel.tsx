import { useState, type FormEvent } from 'react';
import {
  ArrowSquareOut,
  CircleNotch,
  LinkSimple,
  MagnifyingGlass,
  Play,
  YoutubeLogo,
} from '@phosphor-icons/react';
import type { ActiveYouTubeVideo } from './YouTubeMiniPlayer';

type SearchVariant = 'all' | 'official' | 'lyrics' | 'live' | 'remix';

interface YouTubeVideoItem {
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  publishedAt: string;
  watchUrl: string;
  embedUrl: string;
}

interface YouTubeMusicPanelProps {
  activeVideoId: string | null;
  onPlayVideo: (video: ActiveYouTubeVideo) => void;
}

const VARIANT_OPTIONS: Array<{ id: SearchVariant; label: string }> = [
  { id: 'all', label: 'All Versions' },
  { id: 'official', label: 'Official' },
  { id: 'lyrics', label: 'Lyrics' },
  { id: 'live', label: 'Live' },
  { id: 'remix', label: 'Remix' },
];

const QUICK_CHIPS = [
  'Arijit Singh',
  'Kesariya',
  'Darshan Raval',
  'Punjabi Hits',
  'Hindi Romantic',
  '90s Bollywood',
  'English Pop',
  'Lo-Fi',
];

const YT_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

function extractYouTubeVideoId(raw: string): string | null {
  const input = raw.trim();
  if (!input) return null;
  if (YT_ID_REGEX.test(input)) return input;

  try {
    const candidate = /^https?:\/\//i.test(input) ? input : `https://${input}`;
    const url = new URL(candidate);
    const host = url.hostname.replace(/^www\./i, '').toLowerCase();

    if (host === 'youtu.be') {
      const seg = url.pathname.split('/').filter(Boolean)[0] || '';
      return YT_ID_REGEX.test(seg) ? seg : null;
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const v = url.searchParams.get('v');
      if (v && YT_ID_REGEX.test(v)) return v;

      const parts = url.pathname.split('/').filter(Boolean);
      const markerIdx = parts.findIndex((p) => p === 'shorts' || p === 'embed' || p === 'live' || p === 'v');
      if (markerIdx >= 0 && parts[markerIdx + 1] && YT_ID_REGEX.test(parts[markerIdx + 1])) {
        return parts[markerIdx + 1];
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function YouTubeMusicPanel({ activeVideoId, onPlayVideo }: YouTubeMusicPanelProps) {
  const [query, setQuery] = useState('');
  const [variant, setVariant] = useState<SearchVariant>('all');
  const [videos, setVideos] = useState<YouTubeVideoItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchedQuery, setSearchedQuery] = useState('');
  const [apiStatus, setApiStatus] = useState<'idle' | 'ready' | 'unconfigured' | 'offline' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const [directLink, setDirectLink] = useState('');
  const [linkError, setLinkError] = useState('');

  const runSearch = async (targetQuery: string, targetVariant: SearchVariant) => {
    const clean = targetQuery.trim();
    if (!clean) return;
    setLoading(true);
    setErrorMessage('');
    setSearchedQuery(clean);

    try {
      const params = new URLSearchParams({
        q: clean,
        limit: '18',
        variant: targetVariant,
      });
      const res = await fetch(`/api/youtube/search?${params.toString()}`);
      const contentType = res.headers.get('content-type') || '';

      if (!contentType.includes('application/json')) {
        setApiStatus('offline');
        setVideos([]);
        return;
      }

      const data = (await res.json()) as {
        configured?: boolean;
        videos?: YouTubeVideoItem[];
        error?: string;
      };

      if (!res.ok) {
        setApiStatus('error');
        setErrorMessage(data.error || 'Could not load YouTube videos right now.');
        setVideos([]);
        return;
      }

      if (data.configured === false) {
        setApiStatus('unconfigured');
        setVideos([]);
        return;
      }

      setApiStatus('ready');
      setVideos(Array.isArray(data.videos) ? data.videos : []);
    } catch {
      setApiStatus('offline');
      setVideos([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runSearch(query, variant);
  };

  const handleDirectLinkSubmit = (e: FormEvent) => {
    e.preventDefault();
    const id = extractYouTubeVideoId(directLink);
    if (!id) {
      setLinkError('Paste a valid YouTube / YouTube Music link or 11-character Video ID.');
      return;
    }
    setLinkError('');
    onPlayVideo({
      videoId: id,
      title: `YouTube Video (${id})`,
      channelTitle: 'Direct Link',
    });
    setDirectLink('');
  };

  const externalSearchUrl = `https://music.youtube.com/search?q=${encodeURIComponent(
    (searchedQuery || query || 'trending music').trim()
  )}`;

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center shrink-0">
            <YoutubeLogo size={20} weight="fill" className="text-red-500" />
          </div>
          <div>
            <h2 className="text-lg font-semibold tracking-tight">YouTube Music Videos</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Find multiple versions (official, lyrics, live, remix) and watch inside the floating mini-player.
            </p>
          </div>
        </div>
        <a
          href={externalSearchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 self-start sm:self-auto px-3 py-1.5 rounded-lg border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-300 text-xs font-medium transition-colors whitespace-nowrap"
        >
          <span>Search on YouTube Music</span>
          <ArrowSquareOut size={13} weight="bold" />
        </a>
      </div>

      {/* Multi-video Search Form */}
      <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1 min-w-0">
          <MagnifyingGlass
            size={16}
            weight="bold"
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any song or singer on YouTube (multiple videos)..."
            className="w-full rounded-xl border border-slate-300/80 dark:border-white/15 bg-white/70 dark:bg-white/[0.06] pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/70"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-sm font-medium transition-colors shrink-0"
        >
          {loading ? <CircleNotch size={16} weight="bold" className="animate-spin" /> : <MagnifyingGlass size={16} weight="bold" />}
          <span>Search Videos</span>
        </button>
      </form>

      {/* Version Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {VARIANT_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => {
              setVariant(opt.id);
              if (query.trim()) {
                void runSearch(query, opt.id);
              }
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              variant === opt.id
                ? 'bg-red-600 text-white shadow-sm shadow-red-600/30'
                : 'bg-white/60 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-red-400/50'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Quick Chips */}
      <div className="flex flex-wrap gap-1.5">
        {QUICK_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => {
              setQuery(chip);
              void runSearch(chip, variant);
            }}
            className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-100/80 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-300 transition-colors"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Direct YouTube Link / Video ID Bar (Works 100% without backend or API key) */}
      <form
        onSubmit={handleDirectLinkSubmit}
        className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/50 dark:bg-white/[0.04] p-3 space-y-2"
      >
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
          <LinkSimple size={14} weight="bold" className="text-cyan-500" />
          <span>Instant Play — Paste any YouTube / YT Music link or Video ID</span>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={directLink}
            onChange={(e) => {
              setDirectLink(e.target.value);
              if (linkError) setLinkError('');
            }}
            placeholder="https://www.youtube.com/watch?v=... or youtu.be/... or 11-char ID"
            className="flex-1 min-w-0 rounded-lg border border-slate-300/80 dark:border-white/10 bg-white/80 dark:bg-[#0c0d16]/70 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/70"
          />
          <button
            type="submit"
            disabled={!directLink.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors shrink-0"
          >
            <Play size={13} weight="fill" />
            <span>Play Video</span>
          </button>
        </div>
        {linkError && <p className="text-[11px] text-red-500 dark:text-red-400">{linkError}</p>}
      </form>

      {/* Honest API Status Notices */}
      {(apiStatus === 'unconfigured' || apiStatus === 'offline') && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">
              {apiStatus === 'unconfigured'
                ? 'Live YouTube search needs YOUTUBE_API_KEY on the server'
                : 'Live YouTube API search is unavailable on static hosting'}
            </div>
            <p className="text-xs text-amber-900/80 dark:text-amber-100/75 leading-relaxed">
              {apiStatus === 'unconfigured'
                ? 'Add your official YouTube Data API v3 key as YOUTUBE_API_KEY in server secrets to show multiple videos here automatically. Until then, paste any YouTube link above or search on YouTube Music.'
                : 'Use the Instant Play link box above to play any YouTube video right inside SONARA AI, or tap Search on YouTube Music to find videos.'}
            </p>
          </div>
          <a
            href={externalSearchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            <span>Open YT Music</span>
            <ArrowSquareOut size={13} weight="bold" />
          </a>
        </div>
      )}

      {apiStatus === 'error' && errorMessage && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
          {errorMessage}
        </div>
      )}

      {/* Results Grid */}
      {loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-white/40 dark:bg-white/[0.04] p-2.5 animate-pulse space-y-2.5"
            >
              <div className="aspect-video w-full rounded-lg bg-slate-200 dark:bg-white/10" />
              <div className="h-3.5 w-4/5 rounded bg-slate-200 dark:bg-white/10" />
              <div className="h-3 w-1/2 rounded bg-slate-200 dark:bg-white/10" />
            </div>
          ))}
        </div>
      )}

      {!loading && apiStatus === 'ready' && videos.length === 0 && (
        <div className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-white/40 dark:bg-white/[0.04] p-6 text-center text-xs text-slate-500 dark:text-slate-400">
          No embeddable music videos found for &ldquo;{searchedQuery}&rdquo;. Try another song name or version filter.
        </div>
      )}

      {!loading && videos.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Showing {videos.length} embeddable YouTube videos for &ldquo;{searchedQuery}&rdquo;
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {videos.map((v) => {
              const isCurrent = activeVideoId === v.videoId;
              return (
                <article
                  key={v.videoId}
                  className={`sonara-glass-card rounded-xl p-2.5 flex flex-col gap-2.5 ${
                    isCurrent ? 'ring-2 ring-red-500/70 border-red-500/50' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      onPlayVideo({
                        videoId: v.videoId,
                        title: v.title,
                        channelTitle: v.channelTitle,
                      })
                    }
                    className="group relative aspect-video w-full overflow-hidden rounded-lg bg-slate-900 text-left"
                  >
                    {v.thumbnailUrl ? (
                      <img
                        src={v.thumbnailUrl}
                        alt={v.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center bg-gradient-to-br from-red-900/60 to-slate-950">
                        <YoutubeLogo size={36} weight="fill" className="text-red-400/70" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/25 group-hover:bg-black/40 transition-colors flex items-center justify-center">
                      <span className="h-11 w-11 rounded-full bg-red-600/95 text-white flex items-center justify-center shadow-lg transition-transform group-hover:scale-110">
                        <Play size={18} weight="fill" className="ml-0.5" />
                      </span>
                    </div>
                  </button>

                  <div className="min-w-0 flex-1 flex flex-col justify-between gap-2 px-0.5">
                    <div className="min-w-0">
                      <h3 className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                        {v.title}
                      </h3>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {v.channelTitle}
                        {v.publishedAt ? ` · ${v.publishedAt}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onPlayVideo({
                            videoId: v.videoId,
                            title: v.title,
                            channelTitle: v.channelTitle,
                          })
                        }
                        className={`flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                          isCurrent
                            ? 'bg-red-600 text-white'
                            : 'bg-slate-900/90 dark:bg-white/10 hover:bg-red-600 text-white'
                        }`}
                      >
                        <Play size={11} weight="fill" />
                        <span>{isCurrent ? 'Playing' : 'Watch Here'}</span>
                      </button>
                      <a
                        href={v.watchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300/70 dark:border-white/15 hover:border-red-400/50 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                      >
                        <span>Open YT</span>
                        <ArrowSquareOut size={11} weight="bold" />
                      </a>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
