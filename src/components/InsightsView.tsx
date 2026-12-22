import { useState } from 'react';
import { AlertCircle, Loader2, Compass } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Track } from '../types/sonara';

interface InsightsViewProps {
  tracks: Track[];
  recentTrackIds: string[];
  favoriteTrackIds: string[];
}

interface MusicDnaProfile {
  archetype: string;
  tagline: string;
  narrative: string;
  sonicTraits: string[];
  nextFrontiers: string[];
  dailyJourneyNote: string;
}

export function InsightsView({ tracks, recentTrackIds, favoriteTrackIds }: InsightsViewProps) {
  const [dna, setDna] = useState<MusicDnaProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const interactedIds = [...new Set([...recentTrackIds, ...favoriteTrackIds])];
  const interactedTracks =
    interactedIds.length > 0
      ? interactedIds.map((id) => tracks.find((t) => t.id === id)).filter((t): t is Track => Boolean(t))
      : tracks.slice(0, 4);

  const genreMap = new Map<string, number>();
  const moodMap = new Map<string, number>();
  let totalMinutes = 0;

  interactedTracks.forEach((t) => {
    genreMap.set(t.genre, (genreMap.get(t.genre) || 0) + 1);
    moodMap.set(t.mood, (moodMap.get(t.mood) || 0) + 1);
    totalMinutes += Math.round(t.durationSec / 60);
  });

  const genreData = Array.from(genreMap.entries()).map(([genre, count]) => ({ genre, plays: count }));
  const moodData = Array.from(moodMap.entries()).map(([mood, count]) => ({ mood, count }));

  const buildLocalDna = (): MusicDnaProfile => {
    const sortedGenres = Array.from(genreMap.entries()).sort((a, b) => b[1] - a[1]);
    const sortedMoods = Array.from(moodMap.entries()).sort((a, b) => b[1] - a[1]);
    const topGenre = sortedGenres[0]?.[0] || 'Eclectic';
    const topMood = sortedMoods[0]?.[0] || 'Balanced';
    const secondGenre = sortedGenres[1]?.[0] || 'Indie Fusion';
    const avgBpm =
      interactedTracks.length > 0
        ? Math.round(interactedTracks.reduce((sum, t) => sum + (t.bpm || 100), 0) / interactedTracks.length)
        : 100;
    const regions = Array.from(new Set(interactedTracks.map((t) => t.region).filter(Boolean)));
    const allFrontierOptions = ['Ambient Electronic', 'Acoustic Lo-Fi', 'Indian Classical Fusion', 'Deep House', 'Indie Folk', 'Jazz Hop'];
    const nextFrontiers = allFrontierOptions
      .filter((f) => !genreMap.has(f))
      .slice(0, 3);

    return {
      archetype: avgBpm >= 115 ? `${topGenre} Momentum Seeker` : `${topMood} ${topGenre} Explorer`,
      tagline: `Grounded in ${sortedGenres.length} distinct genre${sortedGenres.length === 1 ? '' : 's'} with an average pace of ${avgBpm} BPM.`,
      narrative: `Across ${interactedTracks.length} explored tracks (${totalMinutes} session minutes), your rotation gravitates strongly toward ${topGenre} blended with ${secondGenre}. ${
        regions.length > 1
          ? `You actively move between ${regions.join(', ')} soundscapes, showing wide-ranging curiosity.`
          : `Your recent plays share a cohesive ${topMood.toLowerCase()} atmosphere well-suited for uninterrupted sessions.`
      }`,
      sonicTraits: [
        `Primary texture: ${topGenre}`,
        `Dominant mood: ${topMood}`,
        `Average groove tempo: ${avgBpm} BPM`,
      ],
      nextFrontiers,
      dailyJourneyNote:
        avgBpm >= 115
          ? 'Open with your fastest tracks during peak focus, then wind down with acoustic or ambient full-length cuts.'
          : 'Pair your calm afternoon picks with a mid-tempo indie release to keep evening listening fresh.',
    };
  };

  const generateDna = async () => {
    setLoading(true);
    setError('');
    try {
      let profile: MusicDnaProfile | null = null;
      try {
        const res = await fetch('/api/ai/music-dna', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            favoriteGenres: Array.from(genreMap.keys()),
            topMoods: Array.from(moodMap.keys()),
            recentTracks: interactedTracks.map((t) => `${t.title} by ${t.artistName}`),
            totalMinutes,
          }),
        });
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (res.ok && ct.includes('application/json')) {
          const data = (await res.json()) as MusicDnaProfile;
          if (data?.archetype) profile = data;
        }
      } catch {
        profile = null;
      }

      setDna(profile || buildLocalDna());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Music DNA request failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">Music DNA & Insights</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Listening personality generated from your actual session history and favorites.
          </p>
        </div>
        <button
          onClick={() => void generateDna()}
          disabled={loading}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Compass className="h-4 w-4" />}
          {dna ? 'Refresh Music DNA' : 'Generate Music DNA'}
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="sonara-card-lift sonara-fade-up rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Tracks Explored</div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1">{interactedTracks.length}</div>
        </div>
        <div className="sonara-card-lift sonara-fade-up rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-4" style={{ animationDelay: '60ms' }}>
          <div className="text-xs text-slate-500 dark:text-slate-400">Session Minutes</div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1">{totalMinutes}</div>
        </div>
        <div className="sonara-card-lift sonara-fade-up rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-4" style={{ animationDelay: '120ms' }}>
          <div className="text-xs text-slate-500 dark:text-slate-400">Saved Favorites</div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1">{favoriteTrackIds.length}</div>
        </div>
        <div className="sonara-card-lift sonara-fade-up rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-4" style={{ animationDelay: '180ms' }}>
          <div className="text-xs text-slate-500 dark:text-slate-400">Distinct Genres</div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1">{genreData.length}</div>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-700 dark:text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Music DNA Card */}
      {dna && (
        <section className="sonara-fade-up rounded-xl border border-violet-500/30 bg-gradient-to-br from-violet-950/30 via-indigo-950/20 to-transparent p-6 md:p-8 space-y-5">
          <div>
            <div className="text-xs font-medium text-violet-600 dark:text-violet-400">Your Listening Archetype</div>
            <h2 className="text-2xl md:text-3xl font-semibold mt-1">{dna.archetype}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{dna.tagline}</p>
          </div>
          <p className="text-sm leading-relaxed max-w-3xl text-slate-700 dark:text-slate-200">{dna.narrative}</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
            <div>
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">Sonic Traits</h3>
              <ul className="space-y-1 text-sm">
                {dna.sonicTraits.map((t, i) => (
                  <li key={i}>· {t}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">Next Frontiers</h3>
              <ul className="space-y-1 text-sm">
                {dna.nextFrontiers.map((t, i) => (
                  <li key={i}>· {t}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">Daily Journey Note</h3>
              <p className="text-sm text-slate-700 dark:text-slate-300">{dna.dailyJourneyNote}</p>
            </div>
          </div>
        </section>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-5">
          <h2 className="text-sm font-semibold mb-4">Genre Distribution</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={genreData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                <XAxis dataKey="genre" tick={{ fontSize: 11 }} interval={0} angle={-15} textAnchor="end" height={50} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    background: '#0f0f18',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: 8,
                    color: '#f8fafc',
                  }}
                />
                <Bar dataKey="plays" fill="#3b82f6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-5">
          <h2 className="text-sm font-semibold mb-4">Mood Balance</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={moodData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                <XAxis dataKey="mood" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    background: '#0f0f18',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: 8,
                    color: '#f8fafc',
                  }}
                />
                <Bar dataKey="count" fill="#7c3aed" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
