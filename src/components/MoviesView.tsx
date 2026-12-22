import { useCallback, useEffect, useState } from 'react';
import {
  ArrowSquareOut,
  CircleNotch,
  FilmSlate,
  MagnifyingGlass,
  Play,
  ShieldCheck,
  Sparkle,
  Television,
  X,
} from '@phosphor-icons/react';
import {
  fetchMovieEpisodes,
  searchFreeMovies,
  type FreeMovieItem,
  type MovieCategory,
  type MovieEpisode,
} from '../lib/moviesClient';

const CATEGORIES: Array<{ id: MovieCategory; label: string }> = [
  { id: 'all', label: 'All Free' },
  { id: 'feature_films', label: 'Feature Films' },
  { id: 'classic_tv', label: 'Classic Series' },
  { id: 'animation', label: 'Animation' },
  { id: 'scifi', label: 'Sci-Fi & Horror' },
  { id: 'indian', label: 'Indian Classics' },
  { id: 'documentary', label: 'Documentaries' },
];

function formatDuration(sec: number): string {
  if (!sec || sec <= 0) return 'Full Stream';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function MoviesView() {
  const [category, setCategory] = useState<MovieCategory>('all');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<FreeMovieItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeMovie, setActiveMovie] = useState<FreeMovieItem | null>(null);
  const [episodes, setEpisodes] = useState<MovieEpisode[]>([]);
  const [activeEpisode, setActiveEpisode] = useState<MovieEpisode | null>(null);
  const [loadingVideo, setLoadingVideo] = useState(false);

  const loadMovies = useCallback(async (cat: MovieCategory, q: string) => {
    setLoading(true);
    setError('');
    try {
      const results = await searchFreeMovies({ category: cat, query: q, limit: 18 });
      setItems(results);
    } catch (err) {
      setItems([]);
      setError(err instanceof Error ? err.message : 'Unable to load free movies right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMovies(category, '');
  }, [category, loadMovies]);

  const openMovie = async (movie: FreeMovieItem) => {
    setActiveMovie(movie);
    setEpisodes([]);
    setActiveEpisode(null);
    setLoadingVideo(true);
    try {
      const eps = await fetchMovieEpisodes(movie.identifier);
      setEpisodes(eps);
      setActiveEpisode(eps[0] || null);
    } finally {
      setLoadingVideo(false);
    }
  };

  const featured = items[0] || null;

  return (
    <div className="space-y-8 pb-10">
      {/* Animated Cinema Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-200/80 dark:border-white/10 bg-gradient-to-br from-[#0e1026] via-[#121630] to-[#0a0c18] sonara-gradient-animate text-white p-6 md:p-9 shadow-2xl">
        <div className="sonara-aurora-orb -top-20 -left-12 h-64 w-64 bg-cyan-500/30" />
        <div className="sonara-aurora-orb -bottom-20 right-12 h-72 w-72 bg-fuchsia-600/25" style={{ animationDelay: '-3.5s' }} />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-cyan-300">
              <FilmSlate size={16} weight="duotone" />
              Free &amp; Legal Cinema Hub · Public Domain &amp; Creative Commons
            </div>
            <h1 className="text-3xl md:text-4xl font-display font-bold tracking-tight leading-tight">
              Watch free classic movies, animations &amp; series.
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Stream full-length Public Domain feature films, open-source animated shorts, sci-fi classics, documentaries, and vintage TV series directly from Internet Archive — 100% free with zero sign-up fees.
            </p>
            {featured && (
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void openMovie(featured)}
                  className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-white text-slate-950 hover:bg-slate-200 text-xs font-semibold transition-all hover:scale-[1.03]"
                >
                  <Play size={15} weight="fill" className="ml-0.5" />
                  Watch &ldquo;{featured.title.slice(0, 28)}&rdquo;
                </button>
                <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
                  <ShieldCheck size={15} weight="fill" />
                  Verified Free Archive Stream
                </span>
              </div>
            )}
          </div>

          {/* Search Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadMovies(category, query);
            }}
            className="w-full lg:w-80 shrink-0"
          >
            <div className="relative">
              <MagnifyingGlass
                size={16}
                weight="bold"
                className="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search movie, series, cartoon..."
                className="w-full rounded-full border border-white/15 bg-white/10 backdrop-blur-md pl-10 pr-20 py-2.5 text-sm text-white placeholder:text-slate-300/70 focus:outline-none focus:ring-2 focus:ring-cyan-400/70"
              />
              <button
                type="submit"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3.5 py-1.5 rounded-full bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-semibold transition-colors"
              >
                Find
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {CATEGORIES.map((cat) => {
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                active
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-sm'
                  : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#11111b] text-slate-600 dark:text-slate-300 hover:border-cyan-500/40'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200">
          {error}
        </div>
      )}

      {/* Loading Grid */}
      {loading && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <div
              key={i}
              className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#11111b] p-2.5 animate-pulse space-y-2.5"
            >
              <div className="aspect-[2/3] rounded-xl bg-slate-200 dark:bg-white/10" />
              <div className="h-3 w-4/5 rounded bg-slate-200 dark:bg-white/10" />
              <div className="h-2.5 w-1/2 rounded bg-slate-200 dark:bg-white/10" />
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && items.length === 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#11111b] p-10 text-center space-y-3">
          <Television size={28} className="mx-auto text-slate-400" />
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No free Public Domain movies or series matched this search. Try another title or category.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategory('all');
              void loadMovies('all', '');
            }}
            className="px-4 py-2 rounded-lg bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 text-xs font-medium"
          >
            Browse All Free Titles
          </button>
        </div>
      )}

      {/* Movie Grid */}
      {!loading && items.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {items.map((movie, idx) => (
            <button
              key={movie.id}
              type="button"
              onClick={() => void openMovie(movie)}
              style={{ animationDelay: `${Math.min(idx * 35, 350)}ms` }}
              className="group sonara-fade-up sonara-card-lift text-left rounded-2xl border border-slate-200/80 dark:border-white/[0.07] bg-white dark:bg-[#11111b] p-2.5 flex flex-col"
            >
              <div className="relative aspect-[2/3] w-full rounded-xl overflow-hidden bg-slate-900 mb-2.5">
                <img
                  src={movie.posterUrl}
                  alt={movie.title}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent opacity-80 group-hover:opacity-100 transition-opacity" />
                <span className="absolute bottom-2.5 right-2.5 h-9 w-9 rounded-full bg-cyan-400 text-slate-950 shadow-xl flex items-center justify-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200">
                  <Play size={15} weight="fill" className="ml-0.5" />
                </span>
                {movie.year && (
                  <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-mono text-white">
                    {movie.year}
                  </span>
                )}
              </div>
              <div className="text-xs font-semibold line-clamp-2 leading-snug text-slate-900 dark:text-white group-hover:text-cyan-500 transition-colors">
                {movie.title}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-auto pt-1">
                {movie.category}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Free Cinema Player Modal */}
      {activeMovie && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={`Watching ${activeMovie.title}`}
        >
          <div className="sonara-modal-enter w-full max-w-4xl rounded-3xl border border-white/15 bg-[#0c0c16] text-white shadow-2xl overflow-hidden my-6">
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/10">
              <div className="min-w-0">
                <h2 className="text-base font-display font-semibold truncate">{activeMovie.title}</h2>
                <p className="text-[11px] text-slate-400 truncate">
                  {activeMovie.creator}
                  {activeMovie.year ? ` · ${activeMovie.year}` : ''} · {activeMovie.licenseLabel}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={activeMovie.archiveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 text-xs hover:bg-white/10"
                >
                  Source <ArrowSquareOut size={13} />
                </a>
                <button
                  type="button"
                  onClick={() => setActiveMovie(null)}
                  aria-label="Close movie player"
                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                >
                  <X size={18} weight="bold" />
                </button>
              </div>
            </div>

            <div className="aspect-video w-full bg-black flex items-center justify-center">
              {loadingVideo ? (
                <div className="flex items-center gap-2.5 text-sm text-slate-300">
                  <CircleNotch size={20} className="animate-spin text-cyan-400" />
                  Loading full-length stream...
                </div>
              ) : activeEpisode ? (
                <video
                  key={activeEpisode.videoUrl}
                  src={activeEpisode.videoUrl}
                  controls
                  autoPlay
                  playsInline
                  poster={activeMovie.posterUrl}
                  className="h-full w-full"
                />
              ) : (
                <div className="p-8 text-center space-y-3 text-sm text-slate-300">
                  <Sparkle size={24} className="mx-auto text-cyan-400" />
                  <p>Direct MP4 stream unavailable for this item. Open it directly on Internet Archive.</p>
                  <a
                    href={activeMovie.archiveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold"
                  >
                    Watch on Internet Archive <ArrowSquareOut size={13} />
                  </a>
                </div>
              )}
            </div>

            <div className="p-5 space-y-4">
              {activeMovie.description && (
                <p className="text-xs text-slate-300 leading-relaxed">{activeMovie.description}</p>
              )}

              {episodes.length > 1 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    Files &amp; Episodes ({episodes.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-44 overflow-y-auto pr-1">
                    {episodes.map((ep, idx) => {
                      const selected = activeEpisode?.id === ep.id;
                      return (
                        <button
                          key={ep.id}
                          type="button"
                          onClick={() => setActiveEpisode(ep)}
                          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left text-xs transition-colors ${
                            selected
                              ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                              : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.08]'
                          }`}
                        >
                          <span className="truncate font-medium">
                            {idx + 1}. {ep.title}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400 shrink-0">
                            {formatDuration(ep.durationSec)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
