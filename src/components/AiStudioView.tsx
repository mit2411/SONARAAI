import { useState } from 'react';
import { AlertCircle, Download, Loader2, Music4, PenLine, Play, Save } from 'lucide-react';
import { GENRES, INSTRUMENTS } from '../data/catalog';
import type { MusicGenerationItem, Track } from '../types/sonara';

interface AiStudioViewProps {
  aiCredits: number;
  generations: MusicGenerationItem[];
  onSaveGeneration: (item: MusicGenerationItem) => void;
  onPlayGeneratedTrack: (track: Track) => void;
}

type StudioTab = 'audio' | 'lyrics' | 'history';

export function AiStudioView({
  aiCredits,
  generations,
  onSaveGeneration,
  onPlayGeneratedTrack,
}: AiStudioViewProps) {
  const [tab, setTab] = useState<StudioTab>('audio');
  const [prompt, setPrompt] = useState('A meditative nocturnal ambient track blending warm analog synth pads with soft sitar phrases');
  const [genre, setGenre] = useState(GENRES[0]);
  const [mood, setMood] = useState('Nocturnal');
  const [tempo, setTempo] = useState(96);
  const [selectedInstruments, setSelectedInstruments] = useState<string[]>([
    'Analog Synth Pads',
    'Acoustic Sitar',
  ]);
  const [language, setLanguage] = useState('English');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [latestLyric, setLatestLyric] = useState<MusicGenerationItem | null>(null);
  const [latestAudio, setLatestAudio] = useState<MusicGenerationItem | null>(null);

  const toggleInstrument = (inst: string) => {
    setSelectedInstruments((prev) =>
      prev.includes(inst) ? prev.filter((i) => i !== inst) : [...prev, inst].slice(0, 6)
    );
  };

  const generateAudio = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setLatestAudio(null);
    try {
      const res = await fetch('/api/ai/music-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          genre,
          mood,
          tempoBpm: tempo,
          instruments: selectedInstruments,
        }),
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('application/json')) {
        throw new Error(
          'Server-side AI audio synthesis is only available on the full backend server. On static hosting (like Netlify), please run the app with the Express server enabled.'
        );
      }
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        lyrics?: string;
        error?: string;
      };
      if (!res.ok || !data.audioBase64) {
        throw new Error(
          data.error || 'Real AI music generation is unavailable with the current API key configuration.'
        );
      }

      const mime = data.mimeType || 'audio/mpeg';
      const byteChars = atob(data.audioBase64);
      const byteArray = new Uint8Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) {
        byteArray[i] = byteChars.charCodeAt(i);
      }
      const blob = new Blob([byteArray], { type: mime });
      const blobUrl = URL.createObjectURL(blob);

      const genItem: MusicGenerationItem = {
        id: `gen_${Date.now()}`,
        ownerId: 'local_user',
        prompt,
        genre,
        mood,
        tempoBpm: tempo,
        instruments: selectedInstruments,
        kind: 'audio_lyria',
        title: `${mood} ${genre} Session`,
        lyrics: data.lyrics,
        audioUrl: blobUrl,
        mimeType: mime,
        createdAtLabel: 'Just now',
      };
      setLatestAudio(genItem);
      onSaveGeneration(genItem);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Music generation request failed.');
    } finally {
      setBusy(false);
    }
  };

  const generateLyrics = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/ai/lyrics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: prompt,
          genre,
          mood,
          tempo: `${tempo} BPM`,
          language,
        }),
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('application/json')) {
        throw new Error(
          'Server-side AI lyric generation is only available on the full backend server. On static hosting (like Netlify), please run the app with the Express server enabled.'
        );
      }
      const data = (await res.json()) as {
        title?: string;
        keySignature?: string;
        chordProgression?: string;
        lyrics?: string;
        productionNotes?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Lyric generation failed.');

      const genItem: MusicGenerationItem = {
        id: `lyr_${Date.now()}`,
        ownerId: 'local_user',
        prompt,
        genre,
        mood,
        tempoBpm: tempo,
        instruments: selectedInstruments,
        kind: 'lyrics_gemini',
        title: data.title || 'Untitled Lyric Draft',
        lyrics: data.lyrics || '',
        keySignature: data.keySignature,
        chordProgression: data.chordProgression,
        productionNotes: data.productionNotes,
        createdAtLabel: 'Just now',
      };
      setLatestLyric(genItem);
      onSaveGeneration(genItem);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate lyrics right now.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">AI Music Studio</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Compose original studio audio or draft lyrics, keys, and chords inside AI Lyric Lab.
          </p>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          Available studio credits: <span className="text-slate-900 dark:text-white font-semibold">{aiCredits}</span>
        </div>
      </div>

      {/* Studio Mode Switcher */}
      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-white/[0.06]">
        {(
          [
            { id: 'audio', label: 'Text to Music' },
            { id: 'lyrics', label: 'AI Lyric Lab' },
            { id: 'history', label: `History (${generations.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            onClick={() => {
              setTab(item.id);
              setError('');
            }}
            className={`px-4 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === item.id
                ? 'bg-white dark:bg-[#171724] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <div className="font-medium">API notice</div>
            <p className="text-xs mt-1 leading-relaxed">{error}</p>
          </div>
        </div>
      )}

      {tab === 'history' ? (
        <div className="space-y-3">
          {generations.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-10 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No studio generations saved yet. Create lyrics or compose a track to see it here.
              </p>
            </div>
          ) : (
            generations.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold">{item.title}</h3>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {item.kind === 'audio_lyria' ? 'Studio Audio' : 'AI Lyric Lab'}
                      <span className="mx-2" aria-hidden="true">·</span>
                      {item.genre}
                      <span className="mx-2" aria-hidden="true">·</span>
                      {item.mood}
                      <span className="mx-2" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{item.tempoBpm} BPM</span>
                    </div>
                  </div>
                  {item.audioUrl && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() =>
                          onPlayGeneratedTrack({
                            id: item.id,
                            title: item.title,
                            artistId: 'studio',
                            artistName: 'SONARA AI Studio',
                            albumTitle: 'Studio Masters',
                            coverUrl: '',
                            accentGradient: 'from-violet-900 via-blue-900 to-slate-950',
                            genre: item.genre,
                            mood: item.mood,
                            region: 'Global',
                            durationSec: 60,
                            bpm: item.tempoBpm,
                            plays: 0,
                            likes: 0,
                            releaseDate: new Date().toISOString().slice(0, 10),
                            sourceType: 'ai_generated',
                            audioUrl: item.audioUrl,
                            approvalStatus: 'approved',
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        Play
                      </button>
                      <a
                        href={item.audioUrl}
                        download={`${item.title.replace(/\s+/g, '_')}.mp3`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-medium"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </a>
                    </div>
                  )}
                </div>
                {item.lyrics && (
                  <pre className="mt-3 whitespace-pre-wrap font-sans text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-white/[0.03] rounded-lg p-3.5 border border-slate-200 dark:border-white/10 leading-relaxed">
                    {item.lyrics}
                  </pre>
                )}
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={tab === 'audio' ? generateAudio : generateLyrics}
            className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-5 md:p-6 space-y-5"
          >
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                {tab === 'audio' ? 'Music generation prompt' : 'Song concept or emotional theme'}
              </label>
              <textarea
                rows={3}
                required
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#090910] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Genre</label>
                <select
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#090910] px-3 py-2 text-sm"
                >
                  {GENRES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Mood</label>
                <select
                  value={mood}
                  onChange={(e) => setMood(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#090910] px-3 py-2 text-sm"
                >
                  {['Nocturnal', 'Reflective', 'Euphoric', 'Calm', 'Energetic', 'Melancholic'].map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Tempo: <span className="font-mono tabular-nums">{tempo} BPM</span>
                </label>
                <input
                  type="range"
                  min={60}
                  max={170}
                  value={tempo}
                  onChange={(e) => setTempo(Number(e.target.value))}
                  className="w-full mt-2 accent-blue-600"
                />
              </div>
            </div>

            {tab === 'lyrics' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Language
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full sm:w-48 rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#090910] px-3 py-2 text-sm"
                >
                  <option>English</option>
                  <option>Hindi</option>
                  <option>Hinglish</option>
                  <option>Punjabi</option>
                  <option>Spanish</option>
                  <option>Japanese</option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
                Instruments & arrangement ({selectedInstruments.length}/6)
              </label>
              <div className="flex flex-wrap gap-2">
                {INSTRUMENTS.map((inst) => {
                  const active = selectedInstruments.includes(inst);
                  return (
                    <button
                      type="button"
                      key={inst}
                      onClick={() => toggleInstrument(inst)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                        active
                          ? 'bg-violet-600 text-white'
                          : 'bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'
                      }`}
                    >
                      {inst}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : tab === 'audio' ? (
                <Music4 className="h-4 w-4" />
              ) : (
                <PenLine className="h-4 w-4" />
              )}
              {tab === 'audio' ? 'Generate Audio Track' : 'Write Original Lyrics'}
            </button>

            {tab === 'audio' && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Requires a billing-enabled server key for studio audio synthesis; if unavailable, SONARA displays the live error instead of substituting demo audio.
              </p>
            )}
          </form>

          {/* Output Panel */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-5 md:p-6 flex flex-col">
            <h2 className="text-sm font-semibold mb-4">
              {tab === 'audio' ? 'Studio Master Output' : 'Songwriting Sheet'}
            </h2>

            {tab === 'audio' && latestAudio?.audioUrl ? (
              <div className="space-y-4">
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10">
                  <div className="text-sm font-semibold">{latestAudio.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {latestAudio.genre} · {latestAudio.tempoBpm} BPM · {latestAudio.mimeType}
                  </div>
                  <audio controls src={latestAudio.audioUrl} className="w-full mt-4" />
                </div>
                <div className="flex gap-2">
                  <a
                    href={latestAudio.audioUrl}
                    download={`${latestAudio.title.replace(/\s+/g, '_')}.mp3`}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-medium"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Audio
                  </a>
                </div>
              </div>
            ) : tab === 'lyrics' && latestLyric ? (
              <div className="space-y-4 overflow-y-auto max-h-[480px] pr-1">
                <div>
                  <h3 className="text-lg font-semibold">{latestLyric.title}</h3>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Key: {latestLyric.keySignature} · Chords: {latestLyric.chordProgression}
                  </div>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  {latestLyric.lyrics}
                </pre>
                {latestLyric.productionNotes && (
                  <div className="text-xs text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-white/10 pt-3">
                    Production note: {latestLyric.productionNotes}
                  </div>
                )}
                <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400">
                  <Save className="h-3.5 w-3.5" />
                  Saved to studio history
                </div>
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center text-center p-6 text-xs text-slate-500 dark:text-slate-400">
                {busy
                  ? 'Working on your composition...'
                  : tab === 'audio'
                    ? 'Configure genre, mood, tempo, and instruments, then generate an original studio audio file.'
                    : 'Enter a theme and generate complete original lyrics with key signatures and chord progressions.'}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
