import { useState } from 'react';
import { BarChart3, CheckCircle2, Play, Upload, Wallet } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { GENRES } from '../data/catalog';
import type { PayoutRequest, Track } from '../types/sonara';

interface CreatorViewProps {
  tracks: Track[];
  artistRegistered: boolean;
  artistName: string;
  payoutRequests: PayoutRequest[];
  onRegisterArtist: (name: string, handle: string, bio: string) => void;
  onUploadTrack: (track: Track) => void;
  onPlayTrack: (track: Track) => void;
  onRequestPayout: (amountInr: number, method: string) => void;
}

const STREAM_DEMO_TREND = [
  { day: 'Mon', streams: 0 },
  { day: 'Tue', streams: 0 },
  { day: 'Wed', streams: 0 },
  { day: 'Thu', streams: 0 },
  { day: 'Fri', streams: 0 },
  { day: 'Sat', streams: 0 },
  { day: 'Sun', streams: 0 },
];

export function CreatorView({
  tracks,
  artistRegistered,
  artistName,
  payoutRequests,
  onRegisterArtist,
  onUploadTrack,
  onPlayTrack,
  onRequestPayout,
}: CreatorViewProps) {
  const [regName, setRegName] = useState(artistName || '');
  const [regHandle, setRegHandle] = useState('');
  const [regBio, setRegBio] = useState('');

  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState(GENRES[0]);
  const [mood, setMood] = useState('Nocturnal');
  const [bpm, setBpm] = useState(110);
  const [region, setRegion] = useState<Track['region']>('India');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [uploadNotice, setUploadNotice] = useState('');

  const [payoutMethod, setPayoutMethod] = useState('UPI / Indian Bank Transfer');
  const [payoutAmount, setPayoutAmount] = useState('0');

  const creatorTracks = tracks.filter((t) => t.sourceType === 'uploaded_authorized');
  const totalRealPlays = creatorTracks.reduce((sum, t) => sum + t.plays, 0);

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName.trim() || !regHandle.trim()) return;
    onRegisterArtist(regName.trim(), regHandle.trim(), regBio.trim());
  };

  const handleUpload = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !rightsConfirmed) return;

    let objectUrl: string | undefined;
    if (audioFile) {
      objectUrl = URL.createObjectURL(audioFile);
    }

    const newTrack: Track = {
      id: `trk_upload_${Date.now()}`,
      title: title.trim(),
      artistId: 'creator_self',
      artistName: artistName || regName || 'Independent Creator',
      albumTitle: 'Singles & Uploads',
      coverUrl: '',
      accentGradient: 'from-blue-900 via-violet-900 to-slate-950',
      genre,
      mood,
      region,
      durationSec: 180,
      bpm,
      plays: 0,
      likes: 0,
      releaseDate: new Date().toISOString().slice(0, 10),
      sourceType: 'uploaded_authorized',
      audioUrl: objectUrl,
      approvalStatus: 'pending',
    };

    onUploadTrack(newTrack);
    setTitle('');
    setAudioFile(null);
    setRightsConfirmed(false);
    setUploadNotice('Track submitted with pending admin approval. You can preview playback immediately.');
    setTimeout(() => setUploadNotice(''), 5000);
  };

  return (
    <div className="space-y-8 pb-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">Creator Studio & Dashboard</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Register as an artist, publish original authorized recordings, track engagement, and manage payouts.
        </p>
      </div>

      {!artistRegistered && (
        <form
          onSubmit={handleRegister}
          className="rounded-xl border border-blue-500/30 bg-blue-50/40 dark:bg-blue-950/20 p-6 space-y-4"
        >
          <h2 className="text-base font-semibold">Artist Registration</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              type="text"
              required
              value={regName}
              onChange={(e) => setRegName(e.target.value)}
              placeholder="Artist or project name"
              className="rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-[#090910] px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              value={regHandle}
              onChange={(e) => setRegHandle(e.target.value)}
              placeholder="@handle"
              className="rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-[#090910] px-3 py-2 text-sm"
            />
          </div>
          <textarea
            rows={2}
            value={regBio}
            onChange={(e) => setRegBio(e.target.value)}
            placeholder="Short artist biography..."
            className="w-full rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-[#090910] p-3 text-sm"
          />
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium"
          >
            Register Creator Profile
          </button>
        </form>
      )}

      {/* KPI Strip — honest real values, never fake earnings */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="sonara-card-lift sonara-fade-up rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-4">
          <div className="text-xs text-slate-500">Published Uploads</div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1">{creatorTracks.length}</div>
        </div>
        <div className="sonara-card-lift sonara-fade-up rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-4" style={{ animationDelay: '60ms' }}>
          <div className="text-xs text-slate-500">Verified Streams</div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1">{totalRealPlays}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-4">
          <div className="text-xs text-slate-500">Verified Earnings</div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1">₹0.00</div>
          <div className="text-[11px] text-slate-400 mt-0.5">No monetized streams yet</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-4">
          <div className="text-xs text-slate-500">Payout Requests</div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1">{payoutRequests.length}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Upload Form */}
        <form
          onSubmit={handleUpload}
          className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-5 md:p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-blue-500" />
            <h2 className="text-sm font-semibold">Upload Original Authorized Track</h2>
          </div>

          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Track title"
            className="w-full rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#090910] px-3 py-2 text-sm"
          />

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <select
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#090910] px-3 py-2 text-xs"
            >
              {GENRES.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value as Track['region'])}
              className="rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#090910] px-3 py-2 text-xs"
            >
              <option>India</option>
              <option>Global</option>
              <option>Europe</option>
              <option>East Asia</option>
              <option>Americas</option>
            </select>
            <input
              type="number"
              min={50}
              max={220}
              value={bpm}
              onChange={(e) => setBpm(Number(e.target.value))}
              className="rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#090910] px-3 py-2 text-xs font-mono"
              placeholder="BPM"
            />
          </div>

          <input
            type="text"
            value={mood}
            onChange={(e) => setMood(e.target.value)}
            placeholder="Mood (e.g. Reflective, Energetic)"
            className="w-full rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#090910] px-3 py-2 text-xs"
          />

          <label className="block rounded-lg border border-dashed border-slate-300 dark:border-white/20 p-4 text-center cursor-pointer hover:border-blue-500 transition-colors">
            <input
              type="file"
              accept="audio/mpeg,audio/wav,audio/mp4,audio/ogg"
              onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
              className="hidden"
            />
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {audioFile ? `Selected: ${audioFile.name}` : 'Select MP3 / WAV / OGG audio file (optional preview)'}
            </span>
          </label>

          <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              required
              checked={rightsConfirmed}
              onChange={(e) => setRightsConfirmed(e.target.checked)}
              className="mt-0.5"
            />
            I confirm that I own or hold legal distribution rights to this recording.
          </label>

          <button
            type="submit"
            className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors"
          >
            Submit for Catalogue Review
          </button>

          {uploadNotice && (
            <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {uploadNotice}
            </div>
          )}
        </form>

        {/* Analytics & Payout */}
        <div className="lg:col-span-6 space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-5">
            <div className="flex items-center gap-2 mb-3">
              <BarChart3 className="h-4 w-4 text-violet-500" />
              <h2 className="text-sm font-semibold">Audience Stream Trend (Live Ledger)</h2>
            </div>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={STREAM_DEMO_TREND}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="streams" stroke="#3b82f6" fill="rgba(59,130,246,0.2)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-blue-500" />
              <h2 className="text-sm font-semibold">Payout Request</h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Available verified balance: <span className="font-mono">₹0.00</span>. Payouts require verified Razorpay settlement.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="number"
                min={0}
                value={payoutAmount}
                onChange={(e) => setPayoutAmount(e.target.value)}
                className="sm:w-28 rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#090910] px-3 py-2 text-xs font-mono"
                placeholder="₹ Amount"
              />
              <select
                value={payoutMethod}
                onChange={(e) => setPayoutMethod(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#090910] px-3 py-2 text-xs"
              >
                <option>UPI / Indian Bank Transfer</option>
                <option>IMPS / NEFT</option>
              </select>
              <button
                type="button"
                onClick={() => onRequestPayout(Number(payoutAmount) || 0, payoutMethod)}
                disabled={(Number(payoutAmount) || 0) <= 0}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium disabled:opacity-40"
              >
                Request
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Uploaded Tracks Table */}
      <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-white/10 text-sm font-semibold">
          Your Uploaded Tracks
        </div>
        {creatorTracks.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No uploaded recordings yet. Submit your first original track above.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-white/10">
            {creatorTracks.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-4 px-5 py-3 text-sm">
                <div className="min-w-0">
                  <div className="font-medium truncate">{t.title}</div>
                  <div className="text-xs text-slate-500">
                    {t.genre} · {t.bpm} BPM · Status: {t.approvalStatus}
                  </div>
                </div>
                <button
                  onClick={() => onPlayTrack(t)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium shrink-0"
                >
                  <Play className="h-3 w-3 fill-current" />
                  Preview
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
