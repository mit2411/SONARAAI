import { useCallback, useEffect, useState } from 'react';
import { Broadcast, CircleNotch, Pause, Play } from '@phosphor-icons/react';
import type { Track, UnifiedMusicTrack } from '../types/sonara';
import { ArtworkTile } from './ArtworkTile';
import { unifiedToPlayableTrack } from './LiveSearchBar';
import { fetchLiveRadioByCategory, type LiveRadioCategoryId } from '../lib/musicClient';

interface GlobalRadioPanelProps {
  currentTrackId: string | null;
  isPlaying: boolean;
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onTrackLoaded?: (track: Track) => void;
  limit?: number;
}

const RADIO_TABS: Array<{ id: LiveRadioCategoryId; label: string }> = [
  { id: 'hindi', label: 'Hindi & Bollywood' },
  { id: 'filmi', label: 'Filmi & OST' },
  { id: 'punjabi', label: 'Punjabi' },
  { id: 'south', label: 'Tamil & South' },
  { id: 'lofi', label: 'Lo-Fi & Chill' },
  { id: 'pop', label: 'Pop & Hits' },
  { id: 'kpop', label: 'K-Pop & Asia' },
  { id: 'hiphop', label: 'Hip-Hop' },
  { id: 'edm', label: 'EDM' },
  { id: 'rock', label: 'Rock' },
  { id: 'jazz', label: 'Jazz & Classical' },
  { id: 'somafm', label: 'SomaFM Ad-Free' },
];

export function GlobalRadioPanel({
  currentTrackId,
  isPlaying,
  onPlayTrack,
  onTrackLoaded,
  limit = 12,
}: GlobalRadioPanelProps) {
  const [category, setCategory] = useState<LiveRadioCategoryId>('hindi');
  const [stations, setStations] = useState<UnifiedMusicTrack[]>([]);
  const [loading, setLoading] = useState(true);

  const loadStations = useCallback(
    async (cat: LiveRadioCategoryId) => {
      setLoading(true);
      try {
        const rows = await fetchLiveRadioByCategory(cat, limit);
        setStations(rows);
      } catch {
        setStations([]);
      } finally {
        setLoading(false);
      }
    },
    [limit]
  );

  useEffect(() => {
    void loadStations(category);
  }, [category, loadStations]);

  const handlePlay = (item: UnifiedMusicTrack) => {
    if (!item.audioUrl) return;
    const queue = stations.filter((s) => Boolean(s.audioUrl)).map(unifiedToPlayableTrack);
    const chosen = queue.find((t) => t.id === item.id) || unifiedToPlayableTrack(item);
    onTrackLoaded?.(chosen);
    onPlayTrack(chosen, queue);
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400 mb-1">
            <Broadcast size={15} weight="duotone" />
            24/7 Non-Stop Audio · Radio Browser &amp; SomaFM
          </div>
          <h2 className="text-xl md:text-2xl font-display font-bold tracking-tight">
            Live Worldwide Music Channels
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Thousands of free legal music stations streaming non-stop full songs in HTTPS audio quality.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {RADIO_TABS.map((tab) => {
          const selected = category === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                selected
                  ? 'bg-amber-500 text-slate-950'
                  : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#11111b] text-slate-600 dark:text-slate-300 hover:border-amber-400/50'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="rounded-2xl border border-slate-200 dark:border-white/[0.06] bg-white dark:bg-[#11111b] p-3 animate-pulse flex items-center gap-3"
            >
              <div className="h-12 w-12 rounded-xl bg-slate-200 dark:bg-white/10 shrink-0" />
              <div className="space-y-2 flex-1">
                <div className="h-3 w-3/4 rounded bg-slate-200 dark:bg-white/10" />
                <div className="h-2.5 w-1/2 rounded bg-slate-200 dark:bg-white/10" />
              </div>
            </div>
          ))}
        </div>
      ) : stations.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10101a] p-6 text-sm text-slate-500 dark:text-slate-400 flex items-center gap-2">
          <CircleNotch size={16} weight="bold" className="animate-spin text-amber-500" />
          No live stations responded for this category. Try another tab above.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {stations.map((st, idx) => {
            const active = currentTrackId === st.id && isPlaying;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => handlePlay(st)}
                style={{ animationDelay: `${Math.min(idx * 30, 260)}ms` }}
                className={`group sonara-fade-up sonara-glass-card rounded-2xl p-3 text-left flex items-center gap-3 ${
                  currentTrackId === st.id
                    ? '!border-amber-400/70 !bg-amber-500/15'
                    : ''
                }`}
              >
                <div className="relative shrink-0 rounded-xl overflow-hidden">
                  <ArtworkTile
                    src={st.coverUrl}
                    alt={st.title}
                    gradient="from-amber-950 via-orange-950 to-slate-950"
                    className="h-12 w-12"
                  />
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 bg-black/50 flex items-center justify-center gap-0.5"
                    >
                      <span className="w-0.5 h-3 bg-amber-300 rounded-full sonara-eq-bar" />
                      <span className="w-0.5 h-4 bg-white rounded-full sonara-eq-bar" style={{ animationDelay: '160ms' }} />
                      <span className="w-0.5 h-3 bg-amber-300 rounded-full sonara-eq-bar" style={{ animationDelay: '320ms' }} />
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div
                    className={`text-sm font-semibold truncate ${
                      currentTrackId === st.id ? 'text-amber-600 dark:text-amber-300' : ''
                    }`}
                  >
                    {st.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {st.artist} · {st.genre}
                  </div>
                </div>
                <span className="h-8 w-8 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-950 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
                  {active ? (
                    <Pause size={13} weight="fill" />
                  ) : (
                    <Play size={13} weight="fill" className="ml-0.5" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
