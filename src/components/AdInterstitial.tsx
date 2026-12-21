import { useEffect, useState } from 'react';
import { Crown, Volume2, VolumeX, X } from 'lucide-react';
import type { AdCampaignItem } from '../types/sonara';

interface AdInterstitialProps {
  ad: AdCampaignItem | null;
  onDismiss: () => void;
  onUpgrade: () => void;
}

export function AdInterstitial({ ad, onDismiss, onUpgrade }: AdInterstitialProps) {
  const [secondsLeft, setSecondsLeft] = useState(5);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    if (!ad) return;
    setSecondsLeft(5);

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [ad]);

  // Play a very gentle, non-intrusive 1-second sponsor chime when ad starts (if unmuted)
  useEffect(() => {
    if (!ad || muted) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.18);
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.04, ctx.currentTime + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.42);
      const cleanup = window.setTimeout(() => void ctx.close(), 600);
      return () => window.clearTimeout(cleanup);
    } catch {
      // Ignore audio policy blocks
    }
  }, [ad, muted]);

  if (!ad) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Sponsored message"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-gradient-to-b from-[#161625] to-[#0c0c14] text-white p-6 md:p-7 shadow-2xl space-y-5">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Sponsored Audio Break · Free Plan</span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Unmute ad' : 'Mute ad'}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 transition-colors"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
            <button
              disabled={secondsLeft > 0}
              onClick={onDismiss}
              aria-label="Continue listening"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium disabled:opacity-40 transition-colors"
            >
              {secondsLeft > 0 ? (
                <span className="font-mono tabular-nums">Skip in {secondsLeft}s</span>
              ) : (
                <>
                  Continue <X className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-gradient-to-br from-violet-900/40 via-indigo-900/30 to-blue-900/30 p-5 space-y-2">
          <div className="text-xs font-medium text-blue-300">{ad.sponsor}</div>
          <h2 className="text-xl font-semibold tracking-tight">{ad.title}</h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            Supporting free music streaming for everyone. Switch to SONARA Premium for uninterrupted, ad-free listening, 320 kbps audio, offline downloads, and unlimited skips.
          </p>
        </div>

        {/* Countdown progress track */}
        <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-violet-500 to-blue-500 transition-all duration-1000 linear"
            style={{ width: `${((5 - secondsLeft) / 5) * 100}%` }}
          />
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            onClick={onUpgrade}
            className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors"
          >
            <Crown className="h-4 w-4" />
            Upgrade to Premium
          </button>
          <button
            disabled={secondsLeft > 0}
            onClick={onDismiss}
            className="py-2.5 px-4 rounded-xl border border-white/15 text-sm text-slate-200 hover:bg-white/5 disabled:opacity-40 transition-colors"
          >
            {secondsLeft > 0 ? `${secondsLeft}s` : 'Resume Song'}
          </button>
        </div>
      </div>
    </div>
  );
}
