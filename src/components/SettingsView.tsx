import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowSquareOut,
  CheckCircle,
  CircleNotch,
  Crown,
  FileText,
  GearSix,
  LinkSimple,
  Moon,
  MusicNotes,
  ShieldCheck,
  SignOut,
  SpeakerHigh,
  SpotifyLogo,
  Sun,
  Trash,
  UserCircle,
  YoutubeLogo,
} from '@phosphor-icons/react';
import type { AudioQuality, NavRoute, SubscriptionTier } from '../types/sonara';

const LINKED_APPS_STORAGE_KEY = 'sonara_linked_apps_v1';

interface ExternalAppConfig {
  id: string;
  name: string;
  subtitle: string;
  url: string;
  accent: string;
}

const OTHER_MUSIC_APPS: ExternalAppConfig[] = [
  {
    id: 'youtube_music',
    name: 'YouTube Music',
    subtitle: 'Official videos, live sessions & covers',
    url: 'https://music.youtube.com',
    accent: 'text-red-500',
  },
  {
    id: 'apple_music',
    name: 'Apple Music',
    subtitle: 'Lossless label catalog & spatial audio',
    url: 'https://music.apple.com',
    accent: 'text-pink-500',
  },
  {
    id: 'soundcloud',
    name: 'SoundCloud',
    subtitle: 'Remixes, indie creators & DJ sets',
    url: 'https://soundcloud.com',
    accent: 'text-orange-500',
  },
  {
    id: 'jiosaavn',
    name: 'JioSaavn',
    subtitle: 'Bollywood, Punjabi & regional India hits',
    url: 'https://www.jiosaavn.com',
    accent: 'text-emerald-500',
  },
  {
    id: 'gaana',
    name: 'Gaana',
    subtitle: 'Hindi playlists, classics & podcasts',
    url: 'https://gaana.com',
    accent: 'text-rose-500',
  },
];

interface SpotifyStatus {
  configured: boolean;
  connected: boolean;
  profile?: {
    displayName: string;
    email: string;
    product: string;
    imageUrl: string;
    profileUrl: string;
  };
}

interface SettingsViewProps {
  user: User | null;
  tier: SubscriptionTier;
  isAdmin: boolean;
  isPremium: boolean;
  dark: boolean;
  audioQuality: AudioQuality;
  offlineCount: number;
  onToggleTheme: () => void;
  onChangeQuality: (q: AudioQuality) => void;
  onClearOffline: () => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onNavigate: (route: NavRoute) => void;
  showToast: (msg: string) => void;
}

function loadLinkedApps(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(LINKED_APPS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, boolean>;
  } catch {
    return {};
  }
}

export function SettingsView({
  user,
  tier,
  isAdmin,
  isPremium,
  dark,
  audioQuality,
  offlineCount,
  onToggleTheme,
  onChangeQuality,
  onClearOffline,
  onOpenAuth,
  onSignOut,
  onNavigate,
  showToast,
}: SettingsViewProps) {
  const [spotifyStatus, setSpotifyStatus] = useState<SpotifyStatus | null>(null);
  const [spotifyLoading, setSpotifyLoading] = useState(true);
  const [spotifyBusy, setSpotifyBusy] = useState(false);
  const [spotifyError, setSpotifyError] = useState<string | null>(null);
  const [linkedApps, setLinkedApps] = useState<Record<string, boolean>>(() => loadLinkedApps());

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const fetchSpotifyStatus = useCallback(async () => {
    setSpotifyLoading(true);
    try {
      const res = await fetch('/api/auth/spotify/status', { credentials: 'include' });
      if (!res.ok) throw new Error('Unable to check Spotify status.');
      const data = (await res.json()) as SpotifyStatus;
      setSpotifyStatus(data);
    } catch {
      setSpotifyStatus({ configured: false, connected: false });
    } finally {
      setSpotifyLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchSpotifyStatus();
  }, [fetchSpotifyStatus]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (popupRef.current && event.source !== popupRef.current) return;
      const data = event.data as { type?: string; provider?: string; error?: string } | null;
      if (!data || data.provider !== 'spotify') return;

      if (pollTimerRef.current) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      popupRef.current = null;
      setSpotifyBusy(false);

      if (data.type === 'OAUTH_AUTH_SUCCESS') {
        setSpotifyError(null);
        showToast('Spotify connected successfully.');
        void fetchSpotifyStatus();
      } else if (data.type === 'OAUTH_AUTH_ERROR') {
        setSpotifyError(data.error || 'Spotify authorization was cancelled.');
        showToast('Spotify connection cancelled.');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
    };
  }, [fetchSpotifyStatus, showToast]);

  const handleConnectSpotify = async () => {
    setSpotifyError(null);
    setSpotifyBusy(true);
    try {
      const res = await fetch('/api/auth/spotify/url', { credentials: 'include' });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setSpotifyError(data.error || 'Spotify OAuth is not configured yet.');
        setSpotifyBusy(false);
        return;
      }

      const width = 520;
      const height = 680;
      const left = Math.max(0, window.screenX + (window.outerWidth - width) / 2);
      const top = Math.max(0, window.screenY + (window.outerHeight - height) / 2);
      const popup = window.open(
        data.url,
        'sonara_spotify_oauth',
        `width=${width},height=${height},left=${left},top=${top},noopener=no`
      );
      if (!popup) {
        setSpotifyError('Popup blocked by browser. Allow popups to connect Spotify.');
        setSpotifyBusy(false);
        return;
      }
      popupRef.current = popup;
      pollTimerRef.current = window.setInterval(() => {
        if (!popupRef.current || popupRef.current.closed) {
          if (pollTimerRef.current) {
            window.clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
          }
          popupRef.current = null;
          setSpotifyBusy(false);
        }
      }, 600);
    } catch {
      setSpotifyError('Could not start Spotify sign-in right now.');
      setSpotifyBusy(false);
    }
  };

  const handleDisconnectSpotify = async () => {
    setSpotifyBusy(true);
    setSpotifyError(null);
    try {
      await fetch('/api/auth/spotify/logout', {
        method: 'POST',
        credentials: 'include',
      });
      setSpotifyStatus((prev) => ({
        configured: prev?.configured ?? false,
        connected: false,
      }));
      showToast('Spotify disconnected.');
    } catch {
      setSpotifyError('Unable to disconnect Spotify right now.');
    } finally {
      setSpotifyBusy(false);
    }
  };

  const toggleLinkedApp = (appId: string, appName: string) => {
    const nextValue = !linkedApps[appId];
    const next = { ...linkedApps, [appId]: nextValue };
    setLinkedApps(next);
    try {
      window.localStorage.setItem(LINKED_APPS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
    showToast(nextValue ? `${appName} added to your quick links.` : `${appName} removed.`);
  };

  const tierLabel = isAdmin
    ? 'Admin'
    : tier === 'creator_pro'
      ? 'Creator Pro'
      : tier === 'premium'
        ? 'Premium'
        : 'Free';

  const callbackUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : '/auth/callback';

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-10">
      <div>
        <div className="flex items-center gap-2 text-cyan-600 dark:text-cyan-400 text-xs font-semibold mb-1">
          <GearSix size={16} weight="duotone" />
          App Preferences
        </div>
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Settings & Connected Apps</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Manage your account, log out, connect Spotify or other music apps, and customize playback.
        </p>
      </div>

      {/* Account & Log Out */}
      <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0e0e18] p-5 md:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <UserCircle size={20} weight="duotone" className="text-blue-500" />
          <h2 className="text-base font-semibold">Account</h2>
        </div>

        {user ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
            <div className="flex items-center gap-3.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Profile'}
                  className="h-12 w-12 rounded-full object-cover ring-1 ring-white/15 shrink-0"
                />
              ) : (
                <div className="h-12 w-12 rounded-full bg-gradient-to-br from-blue-600 to-cyan-500 flex items-center justify-center text-white font-bold text-lg shrink-0">
                  {(user.displayName || user.email || 'L').slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate">{user.displayName || user.phoneNumber || 'Listener'}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{user.email || user.phoneNumber || 'Connected account'}</div>
                <div className="text-[11px] font-medium text-cyan-600 dark:text-cyan-400 mt-0.5">
                  Plan: {tierLabel}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!isPremium && (
                <button
                  type="button"
                  onClick={() => onNavigate('billing')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors"
                >
                  <Crown size={14} weight="fill" />
                  Upgrade
                </button>
              )}
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 text-xs font-medium transition-colors"
              >
                <SignOut size={15} weight="bold" />
                Log Out
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
            <div>
              <div className="text-sm font-medium">Browsing as Guest</div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Sign in to save playlists, liked songs, and manage your subscription across devices.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors shrink-0"
            >
              Sign In / Join
            </button>
          </div>
        )}
      </section>

      {/* Connected Music Apps */}
      <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0e0e18] p-5 md:p-6 space-y-5">
        <div>
          <div className="flex items-center gap-2">
            <LinkSimple size={20} weight="duotone" className="text-cyan-500" />
            <h2 className="text-base font-semibold">Connect Music Apps</h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Link your Spotify account via secure sign-in, or bookmark your favorite music services for one-tap access.
          </p>
        </div>

        {/* Real Spotify 3P OAuth Card */}
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.04] p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-[#1DB954]/15 flex items-center justify-center shrink-0">
                <SpotifyLogo size={24} weight="fill" className="text-[#1DB954]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold">Spotify</span>
                  {spotifyStatus?.connected && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                      <CheckCircle size={13} weight="fill" />
                      Connected
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {spotifyLoading
                    ? 'Checking connection...'
                    : spotifyStatus?.connected
                      ? spotifyStatus.profile
                        ? `${spotifyStatus.profile.displayName} (${spotifyStatus.profile.product})`
                        : 'Account connected'
                      : spotifyStatus?.configured
                        ? 'Connect via Spotify OAuth to sync your profile and playlists.'
                        : 'Ready to connect once SPOTIFY_CLIENT_ID & SPOTIFY_CLIENT_SECRET are added.'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {spotifyStatus?.connected ? (
                <>
                  {spotifyStatus.profile?.profileUrl && (
                    <a
                      href={spotifyStatus.profile.profileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium hover:bg-slate-100 dark:hover:bg-white/5"
                    >
                      Open
                      <ArrowSquareOut size={13} />
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={spotifyBusy}
                    onClick={() => void handleDisconnectSpotify()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 text-xs font-medium disabled:opacity-60"
                  >
                    {spotifyBusy && <CircleNotch size={13} className="animate-spin" />}
                    Disconnect
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={spotifyLoading || spotifyBusy || !spotifyStatus?.configured}
                  onClick={() => void handleConnectSpotify()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1DB954] hover:bg-[#1ed760] text-slate-950 text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {spotifyBusy ? (
                    <CircleNotch size={14} className="animate-spin" />
                  ) : (
                    <SpotifyLogo size={15} weight="fill" />
                  )}
                  Connect Spotify
                </button>
              )}
            </div>
          </div>

          {spotifyError && (
            <p className="text-xs text-red-500 dark:text-red-400">{spotifyError}</p>
          )}

          {!spotifyLoading && !spotifyStatus?.configured && (
            <div className="rounded-lg bg-black/5 dark:bg-white/[0.04] px-3 py-2 text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
              <div className="font-medium text-slate-700 dark:text-slate-300">
                Callback URL for your Spotify Developer app:
              </div>
              <div className="font-mono break-all select-all text-cyan-700 dark:text-cyan-300">
                {callbackUrl}
              </div>
            </div>
          )}
        </div>

        {/* Other Music App Quick Links */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {OTHER_MUSIC_APPS.map((item) => {
            const connected = Boolean(linkedApps[item.id]);
            return (
              <div
                key={item.id}
                className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 transition-colors ${
                  connected
                    ? 'border-cyan-500/40 bg-cyan-500/[0.05]'
                    : 'border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.02]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-9 w-9 rounded-lg bg-slate-200/70 dark:bg-white/[0.06] flex items-center justify-center shrink-0">
                    {item.id === 'youtube_music' ? (
                      <YoutubeLogo size={20} weight="fill" className={item.accent} />
                    ) : (
                      <MusicNotes size={18} weight="duotone" className={item.accent} />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{item.name}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.subtitle}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleLinkedApp(item.id, item.name)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                      connected
                        ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                        : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-cyan-500/40'
                    }`}
                  >
                    {connected ? 'Linked' : 'Link'}
                  </button>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${item.name}`}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 hover:text-cyan-500"
                  >
                    <ArrowSquareOut size={14} />
                  </a>
                </div>
              </div>
            );
          })}
        </div>

        {/* Built-in Active Open Engines */}
        <div className="pt-2 border-t border-slate-200 dark:border-white/10">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            Built-in Free Full-Song Engines (Always Active)
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-700 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle size={14} weight="fill" className="text-emerald-500" />
              Audius Open Streaming
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle size={14} weight="fill" className="text-emerald-500" />
              Jamendo Creative Commons (Openverse)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle size={14} weight="fill" className="text-emerald-500" />
              Internet Archive (PD / CC)
            </span>
          </div>
        </div>
      </section>

      {/* Appearance, Audio Quality & Storage */}
      <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0e0e18] p-5 md:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <SpeakerHigh size={20} weight="duotone" className="text-violet-500" />
          <h2 className="text-base font-semibold">Playback & Appearance</h2>
        </div>

        <div className="divide-y divide-slate-200/70 dark:divide-white/5">
          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium">Theme</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Switch between dark and light interface modes.
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium hover:bg-slate-100 dark:hover:bg-white/5"
            >
              {dark ? <Sun size={15} weight="duotone" /> : <Moon size={15} weight="duotone" />}
              {dark ? 'Switch to Light' : 'Switch to Dark'}
            </button>
          </div>

          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium">Audio Streaming Quality</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                High quality (320 kbps) is unlocked on Premium plans.
              </div>
            </div>
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/10 p-1">
              <button
                type="button"
                onClick={() => onChangeQuality('standard')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  audioQuality === 'standard'
                    ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                128k
              </button>
              <button
                type="button"
                onClick={() => onChangeQuality('high')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  audioQuality === 'high'
                    ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                320k
              </button>
            </div>
          </div>

          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium">Offline Library Markers</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {offlineCount} track{offlineCount === 1 ? '' : 's'} currently marked for offline listening.
              </div>
            </div>
            <button
              type="button"
              disabled={offlineCount === 0}
              onClick={onClearOffline}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-500 hover:border-red-500/30 disabled:opacity-40"
            >
              <Trash size={14} />
              Clear
            </button>
          </div>
        </div>
      </section>

      {/* Legal & About */}
      <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0e0e18] p-5 md:p-6 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-500 dark:text-slate-400">
          Review our policies and terms anytime.
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('privacy')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium hover:border-cyan-500/40"
          >
            <ShieldCheck size={14} weight="duotone" className="text-cyan-500" />
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => onNavigate('terms')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium hover:border-cyan-500/40"
          >
            <FileText size={14} weight="duotone" className="text-cyan-500" />
            Terms & Conditions
          </button>
        </div>
      </section>
    </div>
  );
}
