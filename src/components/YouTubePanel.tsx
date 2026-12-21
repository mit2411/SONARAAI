import { useCallback, useEffect, useState } from 'react';
import {
  ArrowSquareOut,
  CircleNotch,
  MagnifyingGlass,
  Play,
  X,
  YoutubeLogo,
} from '@phosphor-icons/react';
import type { YouTubeVideoResult } from '../types/sonara';

interface YouTubeSearchResponse {
  configured: boolean;
  videos: YouTubeVideoResult[];
  query?: string;
  externalSearchUrl?: string;
  error?: string;
}

export function YouTubePanel() {
  const [query, setQuery] = useState('Arijit Singh');
  const [submittedQuery, setSubmittedQuery] = useState('Arijit Singh');
  const [videos, setVideos] = useState<YouTubeVideoResult[]>([]);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [externalUrl, setExternalUrl] = useState('https://music.youtube.com/search?q=Arijit%20Singh');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeVideo, setActiveVideo] = useState<YouTubeVideoResult | null>(null);

  const runSearch = useCallback(async (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setLoading(true);
    setErrorMsg(null);
    setSubmittedQuery(clean);
    setExternalUrl(`https://music.youtube.com/search?q=${encodeURIComponent(clean)}`);
    try {
      const res = await fetch(
        `/api/youtube/search?q=${encodeURIComponent(clean)}&limit=8`
      );
      const data = (await res.json()) as YouTubeSearchResponse;
      setConfigured(Boolean(data.configured));
      if (data.externalSearchUrl) setExternalUrl(data.externalSearchUrl);
      if (!res.ok) {
        setVideos([]);
        setErrorMsg(data.error || 'Could not load YouTube videos right now.');
      } else {
        setVideos(data.videos || []);
      }
    } catch {
      setVideos([]);
      setErrorMsg('Unable to reach YouTube search right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void runSearch('Arijit Singh');
  }, [runSearch]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(query);
  };

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0c0c15] p-5 md:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <YoutubeLogo size={20} weight="fill" className="text-red-500" />
            <h2 className="text-lg font-semibold tracking-tight">YouTube Music Videos</h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Stream official embeddable music videos from YouTube directly in-app, or launch YouTube Music.
          </p>
        </div>

        <a
          href={externalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-300 text-xs font-medium transition-colors shrink-0"
        >
          <YoutubeLogo size={15} weight="fill" />
          Open YouTube Music
          <ArrowSquareOut size={13} />
        </a>
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <MagnifyingGlass
            size={16}
            weight="bold"
            className="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search official YouTube music videos..."
            className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#141422] pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500/50"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors shrink-0 disabled:opacity-60"
        >
          {loading ? 'Searching...' : 'Search'}
        </button>
      </form>

      {loading && (
        <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-400">
          <CircleNotch size={16} className="animate-spin text-red-500" />
          Finding official videos for &ldquo;{query}&rdquo;...
        </div>
      )}

      {!loading && errorMsg && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/[0.06] px-4 py-3 text-xs text-red-600 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {!loading && configured === false && (
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-medium">Search &ldquo;{submittedQuery}&rdquo; on YouTube Music</div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add a <span className="font-mono text-[11px]">YOUTUBE_API_KEY</span> secret to enable in-app official video playback here. Until then, open results directly on YouTube Music.
            </p>
          </div>
          <a
            href={externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors shrink-0"
          >
            <YoutubeLogo size={16} weight="fill" />
            Search on YouTube Music
            <ArrowSquareOut size={13} />
          </a>
        </div>
      )}

      {!loading && configured === true && videos.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {videos.map((video) => (
            <button
              key={video.videoId}
              type="button"
              onClick={() => setActiveVideo(video)}
              className="group rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#12121f] overflow-hidden text-left hover:border-red-500/40 transition-colors"
            >
              <div className="relative aspect-video bg-slate-900 overflow-hidden">
                {video.thumbnailUrl ? (
                  <img
                    src={video.thumbnailUrl}
                    alt={video.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-red-500">
                    <YoutubeLogo size={32} weight="fill" />
                  </div>
                )}
                <span className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <span className="h-11 w-11 rounded-full bg-red-600 text-white flex items-center justify-center shadow-lg">
                    <Play size={18} weight="fill" className="ml-0.5" />
                  </span>
                </span>
              </div>
              <div className="p-3">
                <div className="text-xs font-semibold line-clamp-2 leading-snug">{video.title}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-1">
                  {video.channelTitle}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {!loading && configured === true && !errorMsg && videos.length === 0 && (
        <div className="py-6 text-center text-xs text-slate-400">
          No embeddable music videos matched &ldquo;{submittedQuery}&rdquo;. Try another artist or song name.
        </div>
      )}

      {/* Official Embed Playback Modal */}
      {activeVideo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeVideo.title}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setActiveVideo(null)}
        >
          <div
            className="w-full max-w-3xl rounded-2xl border border-white/15 bg-[#0d0d16] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white truncate">{activeVideo.title}</div>
                <div className="text-[11px] text-slate-400 truncate">{activeVideo.channelTitle}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={activeVideo.watchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/15 text-[11px] text-slate-200 hover:bg-white/10"
                >
                  YouTube Music
                  <ArrowSquareOut size={12} />
                </a>
                <button
                  type="button"
                  onClick={() => setActiveVideo(null)}
                  aria-label="Close video player"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                >
                  <X size={18} weight="bold" />
                </button>
              </div>
            </div>
            <div className="aspect-video bg-black">
              <iframe
                src={activeVideo.embedUrl}
                title={activeVideo.title}
                className="w-full h-full border-0"
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
