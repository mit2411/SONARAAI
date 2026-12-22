import { ArrowSquareOut, X, YoutubeLogo } from '@phosphor-icons/react';

export interface ActiveYouTubeVideo {
  videoId: string;
  title: string;
  channelTitle?: string;
}

interface YouTubeMiniPlayerProps {
  video: ActiveYouTubeVideo | null;
  onClose: () => void;
}

const VALID_YT_ID = /^[a-zA-Z0-9_-]{6,20}$/;

export function YouTubeMiniPlayer({ video, onClose }: YouTubeMiniPlayerProps) {
  if (!video || !VALID_YT_ID.test(video.videoId)) return null;

  const safeId = encodeURIComponent(video.videoId);
  const embedSrc = `https://www.youtube-nocookie.com/embed/${safeId}?autoplay=1&rel=0&modestbranding=1`;
  const watchUrl = `https://music.youtube.com/watch?v=${safeId}`;

  return (
    <aside
      aria-label="YouTube Music Mini Player"
      className="sonara-glass sonara-fade-up fixed bottom-36 lg:bottom-24 right-3 sm:right-4 z-50 w-[calc(100vw-1.5rem)] max-w-[360px] rounded-2xl overflow-hidden shadow-2xl shadow-black/40 border border-white/15"
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-200/60 dark:border-white/10">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <YoutubeLogo size={18} weight="fill" className="text-red-500 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold truncate text-slate-900 dark:text-white leading-tight">
              {video.title}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate leading-tight">
              {video.channelTitle || 'YouTube'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <a
            href={watchUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open on YouTube Music"
            title="Open on YouTube Music"
            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-300 hover:text-cyan-500 dark:hover:text-cyan-400 hover:bg-white/50 dark:hover:bg-white/10 transition-colors"
          >
            <ArrowSquareOut size={15} weight="bold" />
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close YouTube player"
            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-300 hover:text-red-500 hover:bg-white/50 dark:hover:bg-white/10 transition-colors"
          >
            <X size={15} weight="bold" />
          </button>
        </div>
      </div>

      {/* Visible official YouTube embed (always >= 200x200px per YouTube embed guidelines) */}
      <div className="relative w-full aspect-video min-h-[202px] bg-black">
        <iframe
          key={video.videoId}
          src={embedSrc}
          title={video.title}
          className="h-full w-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
    </aside>
  );
}
