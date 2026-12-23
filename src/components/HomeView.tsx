import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowsClockwise,
  CircleNotch,
  Crown,
  DownloadSimple,
  Heart,
  Pause,
  Play,
  Plus,
} from '@phosphor-icons/react';
import homeHeroStudio from '../assets/images/home_hero_studio_1797863753358.jpg';
import moodArijitSoul from '../assets/images/mood_arijit_soul_1797863752768.jpg';
import moodLateDrive from '../assets/images/mood_late_drive_1797863752982.jpg';
import moodDeepFocus from '../assets/images/mood_deep_focus_1797863755404.jpg';
import type {
  AdCampaignItem,
  Album,
  Artist,
  NavRoute,
  Playlist,
  Track,
  UnifiedMusicTrack,
} from '../types/sonara';
import { EDITORIAL_FAQS, EDITORIAL_GUIDES } from '../data/editorialGuides';
import { ArtworkTile } from './ArtworkTile';
import { GlobalRadioPanel } from './GlobalRadioPanel';
import { unifiedToPlayableTrack } from './LiveSearchBar';
import {
  fetchMoreAudiusSongs,
  fetchNewReleasesFeed,
  fetchTrendingFeed,
} from '../lib/musicClient';

interface HomeViewProps {
  tracks: Track[];
  artists: Artist[];
  albums: Album[];
  playlists: Playlist[];
  recentTrackIds: string[];
  favoriteTrackIds: string[];
  followedArtistIds: string[];
  currentTrackId: string | null;
  isPlaying: boolean;
  isPremium?: boolean;
  activeAd?: AdCampaignItem | null;
  offlineTrackIds?: string[];
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onToggleLike: (trackId: string) => void;
  onToggleFollow: (artistId: string) => void;
  onNavigate: (route: NavRoute) => void;
  onPlayPlaylist: (playlist: Playlist) => void;
  onAddTrackToPlaylist?: (playlistId: string, trackId: string) => void;
  onTrackLoaded?: (track: Track) => void;
  onSeedInitialQueue?: (tracks: Track[]) => void;
}

type FeedFilter = 'all' | 'new' | 'arijit' | 'darshan' | 'studio' | 'global';

const AUTO_REFRESH_MS = 60 * 1000;

const FEED_TABS: Array<{ id: FeedFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'new', label: 'New Releases' },
  { id: 'arijit', label: 'Arijit Singh' },
  { id: 'darshan', label: 'Darshan Raval' },
  { id: 'studio', label: 'Open Studio' },
  { id: 'global', label: 'Worldwide' },
];

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function fmtDur(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
}

function formatUpdatedClock(iso: string | null): string {
  if (!iso) return 'Syncing...';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Live';
  return `Updated ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

function shortSourceName(src: UnifiedMusicTrack['source']): string {
  if (src === 'audius') return 'Audius';
  if (src === 'openverse') return 'Jamendo CC';
  if (src === 'radio') return 'Live 24/7';
  if (src === 'archive') return 'Archive PD/CC';
  return 'Clip';
}

export function HomeView({
  tracks,
  playlists,
  recentTrackIds,
  favoriteTrackIds,
  currentTrackId,
  isPlaying,
  isPremium = false,
  activeAd = null,
  offlineTrackIds = [],
  onPlayTrack,
  onToggleLike,
  onNavigate,
  onPlayPlaylist,
  onAddTrackToPlaylist,
  onTrackLoaded,
  onSeedInitialQueue,
}: HomeViewProps) {
  const [newReleases, setNewReleases] = useState<UnifiedMusicTrack[]>([]);
  const [arijitTracks, setArijitTracks] = useState<UnifiedMusicTrack[]>([]);
  const [darshanTracks, setDarshanTracks] = useState<UnifiedMusicTrack[]>([]);
  const [globalTracks, setGlobalTracks] = useState<UnifiedMusicTrack[]>([]);
  const [studioTracks, setStudioTracks] = useState<UnifiedMusicTrack[]>([]);
  const [extraCatalog, setExtraCatalog] = useState<UnifiedMusicTrack[]>([]);
  const [catalogOffset, setCatalogOffset] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadingTrending, setLoadingTrending] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [plPickerTrackId, setPlPickerTrackId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<FeedFilter>('all');

  const handleLoadMoreSongs = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const nextBatch = await fetchMoreAudiusSongs({ offset: catalogOffset, limit: 16 });
      const existingIds = new Set([
        ...newReleases.map((t) => t.id),
        ...arijitTracks.map((t) => t.id),
        ...darshanTracks.map((t) => t.id),
        ...studioTracks.map((t) => t.id),
        ...globalTracks.map((t) => t.id),
        ...extraCatalog.map((t) => t.id),
      ]);
      const fresh = nextBatch.filter((t) => t.audioUrl && !existingIds.has(t.id)).slice(0, 12);
      if (fresh.length > 0) {
        setExtraCatalog((prev) => [...prev, ...fresh]);
        onSeedInitialQueue?.(fresh.map(unifiedToPlayableTrack));
      }
      setCatalogOffset((prev) => prev + 16);
    } finally {
      setLoadingMore(false);
    }
  };

  const loadCatalogFeeds = useCallback(
    async (force = false) => {
      if (force) setRefreshing(true);
      else setLoadingTrending(true);

      const [newRes, arijitList, darshanList, globalList, studioList] = await Promise.all([
        fetchNewReleasesFeed(16, force).catch(() => ({
          tracks: [] as UnifiedMusicTrack[],
          lastUpdated: new Date().toISOString(),
        })),
        fetchTrendingFeed('Arijit Singh', 16).catch(() => [] as UnifiedMusicTrack[]),
        fetchTrendingFeed('Darshan Raval', 16).catch(() => [] as UnifiedMusicTrack[]),
        fetchTrendingFeed('worldwide', 20).catch(() => [] as UnifiedMusicTrack[]),
        fetchTrendingFeed('openverse', 20).catch(() => [] as UnifiedMusicTrack[]),
      ]);

      const usedIds = new Set<string>();
      const pickUnique = (list: UnifiedMusicTrack[], cap = 12): UnifiedMusicTrack[] => {
        const out: UnifiedMusicTrack[] = [];
        for (const item of list) {
          if (out.length >= cap) break;
          if (!item.audioUrl || usedIds.has(item.id)) continue;
          usedIds.add(item.id);
          out.push(item);
        }
        return out;
      };

      const freshNew = pickUnique(newRes.tracks || [], 12);
      const uniqueArijit = pickUnique(arijitList, 12);
      const uniqueDarshan = pickUnique(darshanList, 12);
      const uniqueStudio = pickUnique(studioList, 12);
      const uniqueGlobal = pickUnique(globalList, 12);

      setNewReleases(freshNew);
      setArijitTracks(uniqueArijit);
      setDarshanTracks(uniqueDarshan);
      setStudioTracks(uniqueStudio);
      setGlobalTracks(uniqueGlobal);
      setLastUpdated(newRes.lastUpdated || new Date().toISOString());
      setLoadingTrending(false);
      setRefreshing(false);

      const seedPool = [
        ...freshNew,
        ...uniqueArijit,
        ...uniqueDarshan,
        ...uniqueStudio,
        ...uniqueGlobal,
      ];
      if (seedPool.length > 0 && onSeedInitialQueue) {
        onSeedInitialQueue(seedPool.filter((t) => Boolean(t.audioUrl)).map(unifiedToPlayableTrack));
      }
    },
    [onSeedInitialQueue]
  );

  useEffect(() => {
    void loadCatalogFeeds(false);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadCatalogFeeds(true);
      }
    }, AUTO_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [loadCatalogFeeds]);

  const recentlyPlayed = recentTrackIds
    .map((id) => tracks.find((t) => t.id === id))
    .filter((t): t is Track => Boolean(t));

  const featuredItem = newReleases[0] || arijitTracks[0] || globalTracks[0] || null;
  const featuredPool = newReleases.length > 0 ? newReleases : arijitTracks;
  const featuredActive = Boolean(featuredItem && currentTrackId === featuredItem.id && isPlaying);
  const featuredLiked = Boolean(featuredItem && favoriteTrackIds.includes(featuredItem.id));

  const handlePlayUnified = (item: UnifiedMusicTrack, group: UnifiedMusicTrack[]) => {
    if (!item.audioUrl) return;
    const queue = group.filter((g) => Boolean(g.audioUrl)).map(unifiedToPlayableTrack);
    const chosen = queue.find((t) => t.id === item.id) || unifiedToPlayableTrack(item);
    onTrackLoaded?.(chosen);
    onPlayTrack(chosen, queue);
  };

  const curatedMixes = [
    {
      id: 'mix_soul',
      title: 'Rainy Acoustic Soul',
      subtitle: 'Arijit Singh covers · Darshan Raval edits',
      image: moodArijitSoul,
      onClick: () => {
        if (arijitTracks.length > 0) {
          handlePlayUnified(arijitTracks[0], arijitTracks);
        } else if (playlists[0]) {
          onPlayPlaylist(playlists[0]);
        } else {
          onNavigate('discover');
        }
      },
    },
    {
      id: 'mix_drive',
      title: 'Late Night Drive',
      subtitle: 'Full-length global indie & nocturnal beats',
      image: moodLateDrive,
      onClick: () => {
        if (globalTracks.length > 0) {
          handlePlayUnified(globalTracks[0], globalTracks);
        } else if (playlists[1]) {
          onPlayPlaylist(playlists[1]);
        } else {
          onNavigate('discover');
        }
      },
    },
    {
      id: 'mix_focus',
      title: 'Deep Focus Sessions',
      subtitle: 'Open studio instrumentals · Creative Commons',
      image: moodDeepFocus,
      onClick: () => {
        if (studioTracks.length > 0) {
          handlePlayUnified(studioTracks[0], studioTracks);
        } else if (playlists[2]) {
          onPlayPlaylist(playlists[2]);
        } else {
          onNavigate('discover');
        }
      },
    },
  ];

  const renderTrackSection = (
    heading: string,
    subheading: string,
    items: UnifiedMusicTrack[],
    accentClass: string,
    extraRight?: React.ReactNode
  ) => (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl md:text-2xl font-display font-bold tracking-tight">{heading}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subheading}</p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {extraRight}
          <button
            type="button"
            onClick={() => onNavigate('discover')}
            className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-cyan-500 transition-colors inline-flex items-center gap-1 whitespace-nowrap"
          >
            See all <ArrowRight size={14} weight="bold" />
          </button>
        </div>
      </div>

      {loadingTrending && items.length === 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="rounded-2xl border border-slate-200 dark:border-white/[0.06] bg-white dark:bg-[#11111b] p-3 animate-pulse space-y-3"
            >
              <div className="aspect-square rounded-xl bg-slate-200 dark:bg-white/10" />
              <div className="h-3.5 w-3/4 rounded bg-slate-200 dark:bg-white/10" />
              <div className="h-3 w-1/2 rounded bg-slate-200 dark:bg-white/10" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10101a] p-6 text-sm text-slate-500 dark:text-slate-400 flex items-center gap-2">
          <CircleNotch size={16} weight="bold" className="animate-spin text-cyan-500" />
          Unable to load {heading} right now. Use Search above to find songs instantly.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {items.map((item, idx) => {
            const active = currentTrackId === item.id && isPlaying;
            const liked = favoriteTrackIds.includes(item.id);
            return (
              <div
                key={item.id}
                style={{ animationDelay: `${Math.min(idx * 35, 320)}ms` }}
                className="group sonara-fade-up sonara-glass-card rounded-2xl p-3"
              >
                <div className="relative rounded-xl overflow-hidden mb-3 aspect-square">
                  <ArtworkTile
                    src={item.coverUrl}
                    alt={item.title}
                    gradient={accentClass}
                    className="h-full w-full"
                  />
                  {item.audioUrl && (
                    <button
                      type="button"
                      onClick={() => handlePlayUnified(item, items)}
                      aria-label={active ? `Pause ${item.title}` : `Play ${item.title}`}
                      className={`absolute bottom-2.5 right-2.5 h-11 w-11 rounded-full bg-cyan-400 text-slate-950 shadow-xl flex items-center justify-center transition-all duration-200 hover:scale-105 ${
                        active
                          ? 'opacity-100 translate-y-0'
                          : 'opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0'
                      }`}
                    >
                      {active ? (
                        <Pause size={18} weight="fill" />
                      ) : (
                        <Play size={18} weight="fill" className="ml-0.5" />
                      )}
                    </button>
                  )}
                  {active && (
                    <div
                      aria-hidden="true"
                      className="absolute bottom-3 left-3 flex items-end gap-0.5 h-4 px-1.5 py-1 rounded bg-black/65 backdrop-blur-sm"
                    >
                      <span className="w-0.5 h-full bg-cyan-400 rounded-full sonara-eq-bar" />
                      <span className="w-0.5 h-full bg-cyan-300 rounded-full sonara-eq-bar" style={{ animationDelay: '180ms' }} />
                      <span className="w-0.5 h-full bg-cyan-400 rounded-full sonara-eq-bar" style={{ animationDelay: '360ms' }} />
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => handlePlayUnified(item, items)}
                    className={`block text-sm font-semibold truncate w-full text-left hover:text-cyan-500 transition-colors ${
                      currentTrackId === item.id ? 'text-cyan-600 dark:text-cyan-300' : ''
                    }`}
                  >
                    {item.title}
                  </button>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {item.artist}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-slate-400 truncate">
                      <span className="font-mono tabular-nums">{fmtDur(item.durationSec)}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{shortSourceName(item.source)}</span>
                    </span>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onTrackLoaded?.(unifiedToPlayableTrack(item));
                          onToggleLike(item.id);
                        }}
                        aria-label="Favorite"
                        className={`p-1.5 rounded-lg transition-colors ${
                          liked
                            ? 'text-fuchsia-500'
                            : 'text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Heart size={15} weight={liked ? 'fill' : 'regular'} />
                      </button>
                      {onAddTrackToPlaylist && playlists.length > 0 && (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setPlPickerTrackId((c) => (c === item.id ? null : item.id))}
                            aria-label="Add to playlist"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
                          >
                            <Plus size={15} weight="bold" />
                          </button>
                          {plPickerTrackId === item.id && (
                            <div className="absolute right-0 bottom-8 w-44 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#131320] shadow-xl p-1.5 z-30">
                              {playlists.map((pl) => (
                                <button
                                  key={pl.id}
                                  type="button"
                                  onClick={() => {
                                    onTrackLoaded?.(unifiedToPlayableTrack(item));
                                    onAddTrackToPlaylist(pl.id, item.id);
                                    setPlPickerTrackId(null);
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
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  return (
    <div className="space-y-9 pb-12">
      {/* Editorial Atmospheric Hero */}
      <section className="relative rounded-3xl border border-slate-200/80 dark:border-white/10 bg-[#0b0b13] text-white shadow-2xl">
        <div className="absolute inset-0 overflow-hidden rounded-3xl pointer-events-none">
          <img
            src={homeHeroStudio}
            alt="SONARA studio console"
            className="h-full w-full object-cover object-center opacity-75"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#07070d]/95 via-[#090914]/82 to-[#090914]/45" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#07070d]/90 via-transparent to-[#07070d]/35" />
          <div className="sonara-aurora-orb -top-20 -left-16 h-72 w-72 bg-cyan-500/30" />
          <div className="sonara-aurora-orb -bottom-24 right-10 h-80 w-80 bg-violet-600/30" style={{ animationDelay: '-4s' }} />
        </div>

        <div className="relative z-20 p-6 md:p-9 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
          {/* Left Hero Copy + Actions + Live Search */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-5 min-w-0">
            <div className="space-y-2.5">
              <div className="text-xs font-medium text-amber-300/90 tracking-wide">
                {getGreeting()} · {formatUpdatedClock(lastUpdated)}
              </div>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-display font-bold tracking-tight leading-[1.08] text-balance max-w-2xl">
                Every song you love, streaming in full.
              </h1>
              <p className="text-sm text-slate-300/90 max-w-xl leading-relaxed">
                Stream complete songs across India &amp; worldwide — Bollywood, Punjabi, South, Filmi soundtracks, Pop, Lo-Fi &amp; 24/7 live radio, auto-refreshing every minute.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (featuredItem) {
                    handlePlayUnified(featuredItem, featuredPool);
                  } else {
                    onNavigate('discover');
                  }
                }}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-white text-slate-950 hover:bg-slate-200 text-xs font-semibold transition-all whitespace-nowrap shrink-0 shadow-lg"
              >
                {featuredActive ? (
                  <Pause size={15} weight="fill" />
                ) : (
                  <Play size={15} weight="fill" className="ml-0.5" />
                )}
                {featuredActive ? 'Pause Featured' : 'Play Trending Now'}
              </button>

              <button
                type="button"
                onClick={() => onNavigate('discover')}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-full border border-white/25 bg-white/10 hover:bg-white/20 backdrop-blur-md text-white text-xs font-semibold transition-all whitespace-nowrap shrink-0"
              >
                Explore All Songs
              </button>

              <button
                type="button"
                onClick={() => onNavigate('billing')}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-full border border-white/20 bg-white/10 hover:bg-white/15 backdrop-blur-md text-white text-xs font-semibold transition-all whitespace-nowrap shrink-0"
              >
                <Crown size={15} weight="fill" className="text-amber-300" />
                {isPremium ? 'Premium Active' : 'Go Ad-Free'}
              </button>
            </div>
          </div>

          {/* Right Spotlight Featured Track Card (Desktop) */}
          {featuredItem && (
            <div className="hidden lg:flex lg:col-span-5 xl:col-span-4 justify-end">
              <div className="sonara-float-slow sonara-glass w-full max-w-xs rounded-2xl !bg-black/35 !border-white/20 p-4 space-y-3.5 shadow-2xl">
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span className="font-medium text-amber-300">Featured Release</span>
                  <span className="font-mono tabular-nums">{fmtDur(featuredItem.durationSec)}</span>
                </div>
                <div className="aspect-square rounded-xl overflow-hidden">
                  <ArtworkTile
                    src={featuredItem.coverUrl}
                    alt={featuredItem.title}
                    gradient="from-slate-800 via-indigo-950 to-slate-950"
                    className="h-full w-full"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-base font-display font-semibold truncate">{featuredItem.title}</div>
                  <div className="text-xs text-slate-300/80 truncate mt-0.5">
                    {featuredItem.artist} · {shortSourceName(featuredItem.source)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePlayUnified(featuredItem, featuredPool)}
                    className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-semibold transition-colors"
                  >
                    {featuredActive ? (
                      <Pause size={15} weight="fill" />
                    ) : (
                      <Play size={15} weight="fill" className="ml-0.5" />
                    )}
                    {featuredActive ? 'Pause' : 'Play Full Song'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onTrackLoaded?.(unifiedToPlayableTrack(featuredItem));
                      onToggleLike(featuredItem.id);
                    }}
                    aria-label="Favorite featured song"
                    className={`h-10 w-10 rounded-xl border border-white/15 flex items-center justify-center transition-colors ${
                      featuredLiked
                        ? 'text-fuchsia-400 bg-fuchsia-500/15'
                        : 'text-white/80 hover:bg-white/10'
                    }`}
                  >
                    <Heart size={16} weight={featuredLiked ? 'fill' : 'regular'} />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Curated Editorial Mood Cards */}
      <section className="space-y-4">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="text-xl md:text-2xl font-display font-bold tracking-tight">Curated for Right Now</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tap any mood to start streaming a full-length queue instantly.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {curatedMixes.map((mix) => (
            <button
              key={mix.id}
              type="button"
              onClick={mix.onClick}
              className="group sonara-card-lift relative aspect-[16/10] rounded-2xl overflow-hidden text-left border border-slate-200/80 dark:border-white/10 shadow-md"
            >
              <img
                src={mix.image}
                alt={mix.title}
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
              <div className="relative z-10 h-full p-5 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-lg font-display font-bold text-white leading-tight">
                    {mix.title}
                  </div>
                  <div className="text-xs text-slate-200/85 mt-1 truncate">
                    {mix.subtitle}
                  </div>
                </div>
                <span className="h-11 w-11 rounded-full bg-white text-slate-950 flex items-center justify-center shrink-0 shadow-lg transition-transform duration-200 group-hover:scale-105">
                  <Play size={17} weight="fill" className="ml-0.5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Sponsored Ad Banner (Free tier only) */}
      {!isPremium && activeAd && (
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#121220] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-cyan-600 dark:text-cyan-400">
              Sponsored · {activeAd.sponsor}
            </div>
            <div className="text-sm font-semibold mt-0.5 truncate">{activeAd.title}</div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('billing')}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:opacity-90 text-xs font-semibold whitespace-nowrap shrink-0 transition-opacity"
          >
            <Crown size={14} weight="fill" />
            Go Ad-Free
          </button>
        </section>
      )}

      {/* Offline Ready Strip (Premium) */}
      {isPremium && offlineTrackIds.length > 0 && (
        <section className="flex items-center justify-between rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-5 py-3 text-xs">
          <div className="inline-flex items-center gap-2 font-medium text-emerald-700 dark:text-emerald-300">
            <DownloadSimple size={16} weight="bold" />
            {offlineTrackIds.length} track{offlineTrackIds.length > 1 ? 's' : ''} saved for offline playback
          </div>
          <button
            type="button"
            onClick={() => onNavigate('library')}
            className="text-emerald-700 dark:text-emerald-300 font-medium hover:underline"
          >
            Open Library
          </button>
        </section>
      )}

      {/* Interactive Feed Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {FEED_TABS.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                selected
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                  : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#11111b] text-slate-600 dark:text-slate-300 hover:border-cyan-500/40'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Live Multi-Source Feed Sections */}
      {(activeTab === 'all' || activeTab === 'new') &&
        renderTrackSection(
          'New Releases',
          `${formatUpdatedClock(lastUpdated)} · Auto-syncs newly distributed full-length songs every 1 minute for free.`,
          newReleases,
          'from-emerald-950 via-cyan-950 to-slate-950',
          <button
            type="button"
            onClick={() => void loadCatalogFeeds(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-cyan-400/50 transition-colors whitespace-nowrap"
          >
            <ArrowsClockwise
              size={14}
              weight="bold"
              className={refreshing ? 'animate-spin text-cyan-400' : ''}
            />
            {refreshing ? 'Refreshing' : 'Refresh'}
          </button>
        )}

      {(activeTab === 'all' || activeTab === 'arijit') &&
        renderTrackSection(
          'Trending · Arijit Singh',
          'Complete full-length covers, acoustic renditions & remixes.',
          arijitTracks,
          'from-violet-950 via-blue-950 to-slate-950'
        )}

      {(activeTab === 'all' || activeTab === 'darshan') &&
        renderTrackSection(
          'Trending · Darshan Raval',
          'Complete full-length lo-fi edits, covers & soulful tracks.',
          darshanTracks,
          'from-fuchsia-950 via-indigo-950 to-slate-950'
        )}

      {(activeTab === 'all' || activeTab === 'studio') &&
        renderTrackSection(
          'Open Studio & Lo-Fi',
          'Full-length Electronic, Lo-Fi, Ambient & Soul releases curated from Audius & open creators.',
          studioTracks,
          'from-indigo-950 via-purple-950 to-slate-950'
        )}

      {(activeTab === 'all' || activeTab === 'global') &&
        renderTrackSection(
          'Trending Worldwide',
          'Top weekly independent releases streaming in full length from Audius.',
          globalTracks,
          'from-cyan-950 via-blue-950 to-slate-950'
        )}

      {/* Endless Load More Full Songs */}
      {extraCatalog.length > 0 &&
        renderTrackSection(
          `More Free Full-Length Songs (${extraCatalog.length} loaded)`,
          'Keep tapping Load More below to explore all-time popular songs from every genre.',
          extraCatalog,
          'from-blue-950 via-slate-900 to-slate-950'
        )}

      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => void handleLoadMoreSongs()}
          disabled={loadingMore}
          className="inline-flex items-center gap-2 min-h-[44px] px-6 py-2.5 rounded-full border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-200 text-xs font-semibold transition-all disabled:opacity-60"
        >
          {loadingMore ? (
            <CircleNotch size={15} weight="bold" className="animate-spin" />
          ) : (
            <ArrowsClockwise size={15} weight="bold" />
          )}
          {loadingMore ? 'Loading more full songs...' : 'Load More Full Songs'}
        </button>
      </div>

      {/* Live 24/7 Worldwide Radio & Ad-Free SomaFM */}
      <GlobalRadioPanel
        currentTrackId={currentTrackId}
        isPlaying={isPlaying}
        onPlayTrack={onPlayTrack}
        onTrackLoaded={onTrackLoaded}
        limit={12}
      />

      {/* Recently Played */}
      {recentlyPlayed.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-end justify-between">
            <h2 className="text-xl font-display font-bold tracking-tight">Recently Played</h2>
            <button
              type="button"
              onClick={() => onNavigate('library')}
              className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
            >
              View History
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {recentlyPlayed.slice(0, 5).map((trk) => (
              <button
                key={trk.id}
                type="button"
                onClick={() => onPlayTrack(trk, recentlyPlayed)}
                className="group rounded-2xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#11111b] p-2.5 text-left hover:bg-slate-50 dark:hover:bg-[#181826] transition-colors"
              >
                <div className="relative rounded-xl overflow-hidden mb-2 aspect-square">
                  <ArtworkTile
                    src={trk.coverUrl}
                    alt={trk.title}
                    gradient={trk.accentGradient}
                    className="h-full w-full"
                  />
                </div>
                <div className="text-xs font-semibold truncate">{trk.title}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {trk.artistName}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Original Editorial Music Guides & FAQ (Rich Publisher Content) */}
      <section className="sonara-glass rounded-2xl p-6 md:p-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-xl md:text-2xl font-display font-bold tracking-tight">
              Music Guides &amp; Listening Insights
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Original articles on free legal streaming, Indian &amp; global radio, licensing, and focus playlists.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onNavigate('guides');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="text-xs font-semibold text-cyan-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
          >
            Read all {EDITORIAL_GUIDES.length} guides <ArrowRight size={14} weight="bold" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {EDITORIAL_GUIDES.slice(0, 3).map((guide) => (
            <article
              key={guide.id}
              className="sonara-glass-card rounded-xl p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-cyan-600 dark:text-cyan-400">
                  {guide.category} · {guide.readTime}
                </div>
                <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white leading-snug">
                  {guide.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {guide.summary}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onNavigate('guides');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="self-start text-xs font-semibold text-cyan-600 dark:text-cyan-400 hover:underline"
              >
                Read article →
              </button>
            </article>
          ))}
        </div>

        <div className="pt-5 border-t border-slate-200/70 dark:border-white/10 space-y-3">
          <h3 className="text-base font-display font-bold tracking-tight">
            Quick Answers About SONARA AI
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {EDITORIAL_FAQS.slice(0, 4).map((faq) => (
              <div
                key={faq.question}
                className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-white/40 dark:bg-white/[0.03] p-4 space-y-1.5"
              >
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                  {faq.question}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {faq.answer}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
