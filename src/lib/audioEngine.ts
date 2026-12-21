import type { SynthProfile, Track } from '../types/sonara';
import { refreshDirectStreamUrl } from './musicClient';

/**
 * Dual-mode audio engine for SONARA AI:
 * 1) Plays real authorized uploaded/generated audio files via HTMLAudioElement.
 * 2) Plays original, legally safe multi-voice Web Audio API studio compositions
 *    for sample catalog tracks so playback, scrubbing, volume, and mute work immediately.
 */
class SonaraAudioEngine {
  private audioCtx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private htmlAudio: HTMLAudioElement | null = null;
  private intervalId: number | null = null;
  private progressTimerId: number | null = null;

  private currentTrack: Track | null = null;
  private isPlaying = false;
  private volume = 0.72;
  private playbackRate = 1;
  private currentTime = 0;
  private step = 0;
  private startedAtWall = 0;
  private startOffset = 0;
  private retriedTrackIds = new Set<string>();

  private onProgress: ((time: number, duration: number) => void) | null = null;
  private onEnded: (() => void) | null = null;
  private onError: ((message: string) => void) | null = null;
  private onFallbackNeeded: ((track: Track) => void) | null = null;

  setCallbacks(
    onProgress: (time: number, duration: number) => void,
    onEnded: () => void,
    onError?: (message: string) => void,
    onFallbackNeeded?: (track: Track) => void
  ) {
    this.onProgress = onProgress;
    this.onEnded = onEnded;
    this.onError = onError ?? null;
    this.onFallbackNeeded = onFallbackNeeded ?? null;
  }

  setPlaybackRate(rate: number) {
    this.playbackRate = Math.max(0.5, Math.min(2, rate));
    if (this.htmlAudio) {
      this.htmlAudio.playbackRate = this.playbackRate;
    }
  }

  private ensureContext() {
    if (!this.audioCtx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new AudioCtx();
      this.masterGain = this.audioCtx.createGain();
      this.masterGain.gain.value = this.volume * 0.35;
      this.masterGain.connect(this.audioCtx.destination);
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
  }

  private stopSynth() {
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
    if (this.progressTimerId !== null) {
      window.clearInterval(this.progressTimerId);
      this.progressTimerId = null;
    }
  }

  private stopHtmlAudio() {
    if (this.htmlAudio) {
      this.htmlAudio.pause();
    }
  }

  setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.audioCtx) {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.35, this.audioCtx.currentTime, 0.05);
    }
    if (this.htmlAudio) {
      this.htmlAudio.volume = this.volume;
    }
  }

  loadAndPlay(track: Track, startFromSec = 0) {
    this.stopSynth();
    this.stopHtmlAudio();
    this.currentTrack = track;
    this.currentTime = startFromSec;
    this.startOffset = startFromSec;
    this.startedAtWall = performance.now();
    this.isPlaying = true;
    this.retriedTrackIds.delete(track.id);

    if (track.audioUrl) {
      this.playRealAudio(track.audioUrl, startFromSec, track.durationSec);
    } else {
      this.playSynthTrack(track, startFromSec);
    }
  }

  private async tryRefreshStream(track: Track): Promise<boolean> {
    if (this.retriedTrackIds.has(track.id)) return false;
    const source =
      track.sourceType === 'audius'
        ? 'audius'
        : track.sourceType === 'internet_archive'
          ? 'archive'
          : null;
    const rawId =
      track.sourceTrackId ||
      (track.id.startsWith('au_')
        ? track.id.slice(3)
        : track.id.startsWith('ia_')
          ? track.id.slice(3)
          : '');
    if (!source || !rawId) return false;

    this.retriedTrackIds.add(track.id);
    try {
      const nextUrl = await refreshDirectStreamUrl(source, rawId);
      if (!nextUrl) return false;
      track.audioUrl = nextUrl;
      if (this.currentTrack?.id === track.id && this.htmlAudio) {
        this.htmlAudio.src = nextUrl;
        this.htmlAudio.volume = this.volume;
        this.htmlAudio.playbackRate = this.playbackRate;
        this.isPlaying = true;
        await this.htmlAudio.play();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  private playRealAudio(url: string, startFromSec: number, fallbackDuration: number) {
    if (!this.htmlAudio) {
      this.htmlAudio = new Audio();
      this.htmlAudio.preload = 'metadata';
      this.htmlAudio.addEventListener('loadedmetadata', () => {
        if (!this.htmlAudio || !this.currentTrack) return;
        if (Number.isFinite(this.htmlAudio.duration) && this.htmlAudio.duration > 0) {
          this.onProgress?.(this.htmlAudio.currentTime, this.htmlAudio.duration);
        }
      });
      this.htmlAudio.addEventListener('timeupdate', () => {
        if (!this.htmlAudio || !this.currentTrack) return;
        const dur =
          Number.isFinite(this.htmlAudio.duration) && this.htmlAudio.duration > 0
            ? this.htmlAudio.duration
            : this.currentTrack.durationSec || fallbackDuration;
        this.currentTime = this.htmlAudio.currentTime;
        this.onProgress?.(this.currentTime, dur);
      });
      this.htmlAudio.addEventListener('ended', () => {
        this.isPlaying = false;
        this.onEnded?.();
      });
      this.htmlAudio.addEventListener('error', () => {
        const failed = this.currentTrack;
        if (!failed) return;
        void this.tryRefreshStream(failed).then((recovered) => {
          if (recovered) return;
          this.isPlaying = false;
          if (this.onFallbackNeeded) {
            this.onFallbackNeeded(failed);
          } else {
            this.onError?.('Stream unavailable — trying backup source.');
          }
        });
      });
    }
    if (this.htmlAudio.src !== url) {
      this.htmlAudio.src = url;
    }
    this.htmlAudio.volume = this.volume;
    this.htmlAudio.playbackRate = this.playbackRate;
    if (startFromSec > 0) {
      this.htmlAudio.currentTime = startFromSec;
    }
    void this.htmlAudio.play().catch((err: unknown) => {
      const name = (err as { name?: string })?.name;
      if (name === 'AbortError') return;
      console.error('Playback blocked or audio invalid:', err);
      this.isPlaying = false;
      this.onError?.('Tap Play again to start streaming this track.');
    });
  }

  private playSynthTrack(track: Track, _startFromSec: number) {
    this.ensureContext();
    const profile: SynthProfile = track.synthProfile ?? {
      rootFreq: 130.81,
      scale: [0, 3, 5, 7, 10, 12],
      bpm: track.bpm || 96,
      waveform: 'triangle',
      bassWaveform: 'sine',
      filterFreq: 1100,
      arpeggioPattern: [0, 2, 4, 3, 5, 2, 1, 4],
      drumStyle: 'minimal',
    };

    const beatMs = (60 / Math.max(60, profile.bpm)) * 1000;
    const eighthMs = beatMs / 2;
    this.step = 0;

    // Trigger first chord immediately
    this.triggerStep(profile, this.step++);

    this.intervalId = window.setInterval(() => {
      if (!this.isPlaying) return;
      this.triggerStep(profile, this.step++);
    }, eighthMs);

    this.progressTimerId = window.setInterval(() => {
      if (!this.isPlaying || !this.currentTrack) return;
      const elapsed = this.startOffset + (performance.now() - this.startedAtWall) / 1000;
      this.currentTime = Math.min(elapsed, this.currentTrack.durationSec);
      this.onProgress?.(this.currentTime, this.currentTrack.durationSec);
      if (this.currentTime >= this.currentTrack.durationSec) {
        this.stopSynth();
        this.isPlaying = false;
        this.onEnded?.();
      }
    }, 250);
  }

  private triggerStep(profile: SynthProfile, stepIndex: number) {
    if (!this.audioCtx || !this.masterGain) return;
    const now = this.audioCtx.currentTime;
    const beatPos = stepIndex % 8;
    const barIndex = Math.floor(stepIndex / 8) % 4;

    const rootShifts = [0, -3, -5, -2];
    const barRoot = profile.rootFreq * Math.pow(2, rootShifts[barIndex] / 12);

    if (beatPos === 0) {
      [0, 2, 4].forEach((degree) => {
        const semi = profile.scale[degree % profile.scale.length] || 0;
        const freq = barRoot * Math.pow(2, semi / 12);
        const osc = this.audioCtx!.createOscillator();
        const filter = this.audioCtx!.createBiquadFilter();
        const gain = this.audioCtx!.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(profile.filterFreq * 0.8, now);

        const barDur = (60 / profile.bpm) * 4;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.09, now + barDur * 0.25);
        gain.gain.exponentialRampToValueAtTime(0.001, now + barDur);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(now);
        osc.stop(now + barDur + 0.05);
      });
    }

    if (beatPos === 0 || (profile.drumStyle === 'pulse' && beatPos === 4)) {
      const bassOsc = this.audioCtx.createOscillator();
      const bassGain = this.audioCtx.createGain();
      bassOsc.type = profile.bassWaveform;
      bassOsc.frequency.setValueAtTime(barRoot / 2, now);
      bassGain.gain.setValueAtTime(0.001, now);
      bassGain.gain.exponentialRampToValueAtTime(0.22, now + 0.03);
      bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
      bassOsc.connect(bassGain);
      bassGain.connect(this.masterGain);
      bassOsc.start(now);
      bassOsc.stop(now + 0.8);
    }

    const arpDegree = profile.arpeggioPattern[beatPos % profile.arpeggioPattern.length];
    const semi = profile.scale[arpDegree % profile.scale.length] || 0;
    const freq = barRoot * 2 * Math.pow(2, semi / 12);

    const osc = this.audioCtx.createOscillator();
    const filter = this.audioCtx.createBiquadFilter();
    const env = this.audioCtx.createGain();
    osc.type = profile.waveform;
    osc.frequency.setValueAtTime(freq, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(profile.filterFreq, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.35);

    const vel = beatPos % 2 === 0 ? 0.14 : 0.08;
    env.gain.setValueAtTime(0.001, now);
    env.gain.exponentialRampToValueAtTime(vel, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.4);

    const triggerKick =
      (profile.drumStyle === 'minimal' && (beatPos === 0 || beatPos === 5)) ||
      (profile.drumStyle === 'pulse' && beatPos % 2 === 0) ||
      (profile.drumStyle === 'raga' && (beatPos === 0 || beatPos === 3 || beatPos === 6));

    if (triggerKick) {
      const kickOsc = this.audioCtx.createOscillator();
      const kickGain = this.audioCtx.createGain();
      kickOsc.type = 'sine';
      kickOsc.frequency.setValueAtTime(115, now);
      kickOsc.frequency.exponentialRampToValueAtTime(42, now + 0.12);
      kickGain.gain.setValueAtTime(0.28, now);
      kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      kickOsc.connect(kickGain);
      kickGain.connect(this.masterGain);
      kickOsc.start(now);
      kickOsc.stop(now + 0.2);
    }
  }

  pause() {
    this.isPlaying = false;
    this.stopSynth();
    this.stopHtmlAudio();
  }

  resume(fallbackTrack?: Track) {
    const target = this.currentTrack || fallbackTrack;
    if (!target) return;
    if (!this.currentTrack || this.currentTrack.id !== target.id) {
      this.loadAndPlay(target, 0);
      return;
    }
    if (target.audioUrl && this.htmlAudio) {
      this.isPlaying = true;
      void this.htmlAudio.play().catch(() => {
        this.isPlaying = false;
      });
    } else {
      this.loadAndPlay(target, this.currentTime);
    }
  }

  seek(sec: number) {
    if (!this.currentTrack) return;
    const realDuration =
      this.currentTrack.audioUrl && this.htmlAudio && Number.isFinite(this.htmlAudio.duration) && this.htmlAudio.duration > 0
        ? this.htmlAudio.duration
        : this.currentTrack.durationSec;
    const clamped = Math.max(0, Math.min(sec, realDuration || 1));
    this.currentTime = clamped;
    if (this.currentTrack.audioUrl && this.htmlAudio) {
      this.htmlAudio.currentTime = clamped;
    } else if (this.isPlaying) {
      this.startOffset = clamped;
      this.startedAtWall = performance.now();
    }
    this.onProgress?.(clamped, realDuration);
  }
}

export const audioEngine = new SonaraAudioEngine();
