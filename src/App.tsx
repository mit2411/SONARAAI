import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Books,
  Broadcast,
  ChartBar,
  CircleNotch,
  Compass,
  CreditCard,
  Crown,
  GearSix,
  Headphones,
  House,
  List,
  MagnifyingGlass,
  MicrophoneStage,
  Moon,
  ShieldCheck,
  SignOut,
  Sun,
  UsersThree,
  X,
} from '@phosphor-icons/react';
import homeHeroStudio from './assets/images/home_hero_studio_1797863753358.jpg';
import {
  DEFAULT_PLAYLISTS,
  INITIAL_ADS,
  SAMPLE_ALBUMS,
  SAMPLE_ARTISTS,
  SAMPLE_POSTS,
  SAMPLE_TRACKS,
  SONARA_LOGO_URL,
} from './data/catalog';
import { audioEngine } from './lib/audioEngine';
import { searchMusicUnified } from './lib/musicClient';
import {
  ADMIN_EMAIL,
  auth,
  db,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from './lib/firebase';
import type {
  AdCampaignItem,
  Artist,
  AudioQuality,
  CommentItem,
  CommunityPost,
  MusicGenerationItem,
  NavRoute,
  PaymentRecord,
  PayoutRequest,
  Playlist,
  ReportItem,
  SubscriptionTier,
  Track,
} from './types/sonara';
import { AdInterstitial } from './components/AdInterstitial';
import { AdminView } from './components/AdminView';
import { AiDjView } from './components/AiDjView';
import { AiStudioView } from './components/AiStudioView';
import { AuthModal } from './components/AuthModal';
import { BillingView, UPI_MERCHANT_ID } from './components/BillingView';
import { CommunityView } from './components/CommunityView';
import { CreatorView } from './components/CreatorView';
import { DiscoverView } from './components/DiscoverView';
import { HomeView } from './components/HomeView';
import { InsightsView } from './components/InsightsView';
import { LegalPageView } from './components/LegalPageView';
import { LibraryView } from './components/LibraryView';
import { LiveSearchBar } from './components/LiveSearchBar';
import { PlayerBar } from './components/PlayerBar';
import { SettingsView } from './components/SettingsView';
import { YouTubeMiniPlayer, type ActiveYouTubeVideo } from './components/YouTubeMiniPlayer';

const MONETIZATION_STORAGE_KEY = 'sonara_monetization_v1';
const MAX_FREE_SKIPS = 6;
const AD_FREQUENCY_SONGS = 2;

interface PersistedMonetization {
  payments: PaymentRecord[];
  adImpressionsTotal: number;
  offlineTrackIds: string[];
  audioQuality: AudioQuality;
  skipsUsed: number;
}

function loadMonetizationState(): PersistedMonetization {
  try {
    const raw = window.localStorage.getItem(MONETIZATION_STORAGE_KEY);
    if (!raw) {
      return {
        payments: [],
        adImpressionsTotal: 0,
        offlineTrackIds: [],
        audioQuality: 'standard',
        skipsUsed: 0,
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedMonetization>;
    return {
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      adImpressionsTotal: typeof parsed.adImpressionsTotal === 'number' ? parsed.adImpressionsTotal : 0,
      offlineTrackIds: Array.isArray(parsed.offlineTrackIds) ? parsed.offlineTrackIds : [],
      audioQuality: parsed.audioQuality === 'high' ? 'high' : 'standard',
      skipsUsed: typeof parsed.skipsUsed === 'number' ? parsed.skipsUsed : 0,
    };
  } catch {
    return {
      payments: [],
      adImpressionsTotal: 0,
      offlineTrackIds: [],
      audioQuality: 'standard',
      skipsUsed: 0,
    };
  }
}

const NAV_ITEMS: Array<{ id: NavRoute; label: string; icon: typeof House; group: 'listen' | 'create' | 'manage' }> = [
  { id: 'home', label: 'Home', icon: House, group: 'listen' },
  { id: 'discover', label: 'Discover', icon: Compass, group: 'listen' },
  { id: 'dj', label: 'AI DJ', icon: Broadcast, group: 'listen' },
  { id: 'library', label: 'Library', icon: Books, group: 'listen' },
  { id: 'studio', label: 'AI Studio', icon: MicrophoneStage, group: 'create' },
  { id: 'insights', label: 'Music DNA', icon: ChartBar, group: 'create' },
  { id: 'community', label: 'Community', icon: UsersThree, group: 'create' },
  { id: 'creator', label: 'Creator', icon: Headphones, group: 'manage' },
  { id: 'billing', label: 'Plans', icon: CreditCard, group: 'manage' },
  { id: 'admin', label: 'Admin', icon: ShieldCheck, group: 'manage' },
];

export default function App() {
  const [route, setRoute] = useState<NavRoute>('home');
  const [dark, setDark] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Auth & User State
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [tier, setTier] = useState<SubscriptionTier>('free');
  const [aiCredits, setAiCredits] = useState(15);
  const [artistRegistered, setArtistRegistered] = useState(false);
  const [artistDisplayName, setArtistDisplayName] = useState('');

  // Platform Data State
  const [tracks, setTracks] = useState<Track[]>(SAMPLE_TRACKS);
  const [artists, setArtists] = useState<Artist[]>(SAMPLE_ARTISTS);
  const [playlists, setPlaylists] = useState<Playlist[]>(DEFAULT_PLAYLISTS);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(['trk_midnight_mumbai']);
  const [followedArtistIds, setFollowedArtistIds] = useState<string[]>(['art_ananya']);
  const [recentTrackIds, setRecentTrackIds] = useState<string[]>([]);
  const [posts, setPosts] = useState<CommunityPost[]>(SAMPLE_POSTS);
  const [comments, setComments] = useState<CommentItem[]>([
    {
      id: 'c_seed_1',
      trackId: 'trk_midnight_mumbai',
      authorId: 'art_kabir',
      authorName: 'Kabir Sen Collective',
      body: 'The reverb tail on those rainy chords blends so naturally.',
      createdAtLabel: '1h ago',
    },
  ]);
  const [generations, setGenerations] = useState<MusicGenerationItem[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [ads, setAds] = useState<AdCampaignItem[]>(INITIAL_ADS);
  const [payoutRequests, setPayoutRequests] = useState<PayoutRequest[]>([]);

  // Audio Player State
  const [queue, setQueue] = useState<Track[]>(SAMPLE_TRACKS);
  const [currentTrack, setCurrentTrack] = useState<Track | null>(SAMPLE_TRACKS[0]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(SAMPLE_TRACKS[0].durationSec);
  const [volume, setVolume] = useState(0.72);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<'off' | 'all' | 'one'>('off');
  const [playbackRate, setPlaybackRate] = useState(1);
  const [sleepMinutesLeft, setSleepMinutesLeft] = useState<number | null>(null);
  const [activeYouTubeVideo, setActiveYouTubeVideo] = useState<ActiveYouTubeVideo | null>(null);

  // Monetization, Ads & Premium Gating State
  const [persistedInit] = useState<PersistedMonetization>(() => loadMonetizationState());
  const [payments, setPayments] = useState<PaymentRecord[]>(persistedInit.payments);
  const [adImpressionsTotal, setAdImpressionsTotal] = useState<number>(persistedInit.adImpressionsTotal);
  const [offlineTrackIds, setOfflineTrackIds] = useState<string[]>(persistedInit.offlineTrackIds);
  const [audioQuality, setAudioQuality] = useState<AudioQuality>(persistedInit.audioQuality);
  const [skipsUsed, setSkipsUsed] = useState<number>(persistedInit.skipsUsed);
  const [songsSinceAd, setSongsSinceAd] = useState<number>(0);
  const [activeInterstitialAd, setActiveInterstitialAd] = useState<AdCampaignItem | null>(null);
  const bannerImpressionTrackedRef = useRef(false);

  const isAdmin = Boolean(user?.email === ADMIN_EMAIL && user?.emailVerified);
  const isPremium = tier === 'premium' || tier === 'creator_pro';
  const skipsRemaining = isPremium ? 999 : Math.max(0, MAX_FREE_SKIPS - skipsUsed);
  const activeBannerAd =
    ads.find((a) => a.placement === 'home_banner' && a.status === 'active') ||
    ads.find((a) => a.status === 'active') ||
    null;

  // Persist monetization records locally so both guest & signed-in sessions keep state
  useEffect(() => {
    try {
      const snapshot: PersistedMonetization = {
        payments,
        adImpressionsTotal,
        offlineTrackIds,
        audioQuality: isPremium ? audioQuality : 'standard',
        skipsUsed,
      };
      window.localStorage.setItem(MONETIZATION_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore storage quota restrictions
    }
  }, [payments, adImpressionsTotal, offlineTrackIds, audioQuality, skipsUsed, isPremium]);

  // Enforce standard audio quality when user is on Free tier
  useEffect(() => {
    if (!isPremium && audioQuality === 'high') {
      setAudioQuality('standard');
    }
  }, [isPremium, audioQuality]);

  // Track one honest banner ad impression when a Free user views Home
  useEffect(() => {
    if (route === 'home' && !isPremium && activeBannerAd && !bannerImpressionTrackedRef.current) {
      bannerImpressionTrackedRef.current = true;
      setAdImpressionsTotal((n) => n + 1);
      setAds((prev) =>
        prev.map((a) => (a.id === activeBannerAd.id ? { ...a, impressions: a.impressions + 1 } : a))
      );
    }
  }, [route, isPremium, activeBannerAd]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  // Theme Sync
  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [dark]);

  // Startup Firestore Connection Check
  useEffect(() => {
    void testFirestoreConnection();
  }, []);

  // Auth Listener & User Sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (!firebaseUser) return;

      // Ensure private user record & public profile exist
      try {
        const userRef = doc(db, 'users', firebaseUser.uid);
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          const providerId = firebaseUser.providerData?.[0]?.providerId || '';
          const authProvider: 'google' | 'email' =
            providerId === 'google.com' ? 'google' : 'email';
          const cleanName = (
            firebaseUser.displayName ||
            firebaseUser.email?.split('@')[0] ||
            'Listener'
          ).slice(0, 120);
          await setDoc(userRef, {
            uid: firebaseUser.uid,
            email: (firebaseUser.email || 'listener@sonara.app').slice(0, 200),
            authProvider,
            displayName: cleanName,
            role: 'listener',
            tier: 'free',
            aiCredits: 15,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await setDoc(doc(db, 'user_profiles', firebaseUser.uid), {
            uid: firebaseUser.uid,
            displayName: cleanName,
            bio: 'Exploring sounds on SONARA AI.',
            role: 'listener',
            updatedAt: serverTimestamp(),
          });
        } else {
          const data = snap.data() as { tier?: SubscriptionTier; aiCredits?: number };
          if (data.tier) setTier(data.tier);
          if (typeof data.aiCredits === 'number') setAiCredits(data.aiCredits);
        }
      } catch (err) {
        console.warn('User profile sync skipped or denied:', err);
      }

      // Load user's saved Firestore playlists (bounded query)
      try {
        const q = query(
          collection(db, 'playlists'),
          where('ownerId', '==', firebaseUser.uid),
          limit(30)
        );
        const res = await getDocs(q);
        if (!res.empty) {
          const remote: Playlist[] = res.docs.map((d) => {
            const raw = d.data() as Omit<Playlist, 'id'>;
            return { id: d.id, ...raw };
          });
          setPlaylists((prev) => {
            const existingIds = new Set(remote.map((r) => r.id));
            return [...remote, ...prev.filter((p) => !existingIds.has(p.id))];
          });
        }
      } catch (err) {
        console.warn('Playlist load skipped:', err);
      }
    });
    return unsub;
  }, []);

  const triggerAudioAdIfNeeded = useCallback(
    (nextCount: number): boolean => {
      if (isPremium) return false;
      if (nextCount < AD_FREQUENCY_SONGS) {
        setSongsSinceAd(nextCount);
        return false;
      }
      const audioAd =
        ads.find((a) => a.placement === 'audio_free_tier' && a.status === 'active') ||
        ads.find((a) => a.status === 'active') ||
        null;
      setSongsSinceAd(0);
      if (!audioAd) return false;
      audioEngine.pause();
      setIsPlaying(false);
      setActiveInterstitialAd(audioAd);
      setAdImpressionsTotal((n) => n + 1);
      setAds((prev) =>
        prev.map((a) => (a.id === audioAd.id ? { ...a, impressions: a.impressions + 1 } : a))
      );
      return true;
    },
    [ads, isPremium]
  );

  // Audio Engine Callbacks
  const advanceToTrack = useCallback(
    (next: Track) => {
      setActiveYouTubeVideo(null);
      setCurrentTrack(next);
      setDuration(next.durationSec);
      setProgress(0);
      setRecentTrackIds((prev) => [next.id, ...prev.filter((id) => id !== next.id)].slice(0, 20));
      const adShown = triggerAudioAdIfNeeded(songsSinceAd + 1);
      if (!adShown) {
        setIsPlaying(true);
        audioEngine.loadAndPlay(next, 0);
      }
    },
    [songsSinceAd, triggerAudioAdIfNeeded]
  );

  const handleNext = useCallback(
    (isManualSkip = false) => {
      if (!currentTrack || queue.length === 0) return;
      if (isManualSkip && !isPremium && skipsUsed >= MAX_FREE_SKIPS) {
        showToast('Free skip limit reached (6/hr). Upgrade to Premium for unlimited skips.');
        setRoute('billing');
        return;
      }
      if (repeatMode === 'one' && !isManualSkip) {
        audioEngine.loadAndPlay(currentTrack, 0);
        setProgress(0);
        setIsPlaying(true);
        return;
      }
      let nextIdx = 0;
      if (shuffle && queue.length > 1) {
        nextIdx = Math.floor(Math.random() * queue.length);
      } else {
        const currIdx = queue.findIndex((t) => t.id === currentTrack.id);
        nextIdx = (currIdx + 1) % queue.length;
        if (currIdx === queue.length - 1 && repeatMode === 'off') {
          audioEngine.pause();
          setIsPlaying(false);
          return;
        }
      }
      if (isManualSkip && !isPremium) {
        setSkipsUsed((s) => s + 1);
      }
      advanceToTrack(queue[nextIdx]);
    },
    [currentTrack, queue, repeatMode, shuffle, isPremium, skipsUsed, showToast, advanceToTrack]
  );

  const handleStreamFallback = useCallback(
    async (failedTrack: Track) => {
      try {
        const cleanQuery = `${failedTrack.title} ${failedTrack.artistName}`.trim().slice(0, 80);
        const data = await searchMusicUnified({
          query: cleanQuery,
          source: 'all',
          limit: 5,
          country: 'IN',
        });
        const alt = (data.tracks || []).find(
          (t) =>
            t.audioUrl &&
            t.isFullTrack &&
            t.source !== 'itunes' &&
            t.id !== failedTrack.id &&
            t.audioUrl !== failedTrack.audioUrl
        );
        if (alt && alt.audioUrl) {
          const replacement: Track = {
            ...failedTrack,
            id: alt.id,
            audioUrl: alt.audioUrl,
            coverUrl: alt.coverUrl || failedTrack.coverUrl,
            durationSec: alt.durationSec > 0 ? alt.durationSec : failedTrack.durationSec,
            sourceType:
              alt.source === 'audius'
                ? 'audius'
                : alt.source === 'openverse'
                  ? 'openverse'
                  : 'internet_archive',
            sourceTrackId: alt.sourceTrackId,
            isFullTrack: true,
            licenseLabel: alt.licenseLabel,
          };
          setCurrentTrack(replacement);
          setDuration(replacement.durationSec);
          setProgress(0);
          setIsPlaying(true);
          audioEngine.loadAndPlay(replacement, 0);
          showToast(`Switched to backup stream (${alt.source.toUpperCase()}).`);
          return;
        }
      } catch {
        // fall through to message
      }
      setIsPlaying(false);
      showToast('This stream is temporarily unavailable. Try another track.');
    },
    [showToast]
  );

  useEffect(() => {
    audioEngine.setCallbacks(
      (time, dur) => {
        setProgress(time);
        setDuration(dur);
      },
      () => handleNext(false),
      (msg) => showToast(msg),
      (failed) => {
        void handleStreamFallback(failed);
      }
    );
  }, [handleNext, showToast, handleStreamFallback]);

  // Sleep timer countdown (pauses playback gently when expired)
  useEffect(() => {
    if (sleepMinutesLeft === null) return;
    if (sleepMinutesLeft <= 0) {
      audioEngine.pause();
      setIsPlaying(false);
      setSleepMinutesLeft(null);
      showToast('Sleep timer ended — playback paused.');
      return;
    }
    const timer = window.setTimeout(() => {
      setSleepMinutesLeft((m) => (m === null ? null : m - 1));
    }, 60_000);
    return () => window.clearTimeout(timer);
  }, [sleepMinutesLeft, showToast]);

  const handlePlayTrack = useCallback(
    (track: Track, list?: Track[]) => {
      if (list && list.length > 0) {
        setQueue(list);
      }
      if (currentTrack?.id === track.id && isPlaying) {
        audioEngine.pause();
        setIsPlaying(false);
        return;
      }
      const isSwitchingSong = currentTrack?.id !== track.id;
      setActiveYouTubeVideo(null);
      setCurrentTrack(track);
      setDuration(track.durationSec);
      setProgress(0);
      setRecentTrackIds((prev) => [track.id, ...prev.filter((id) => id !== track.id)].slice(0, 20));

      const adShown = isSwitchingSong ? triggerAudioAdIfNeeded(songsSinceAd + 1) : false;
      if (!adShown) {
        setIsPlaying(true);
        audioEngine.loadAndPlay(track, 0);
      }

      if (user) {
        const hid = `hist_${Date.now()}`;
        void setDoc(doc(db, 'listening_history', hid), {
          userId: user.uid,
          trackId: track.id,
          trackTitle: track.title.slice(0, 160),
          genre: track.genre.slice(0, 60),
          playedAt: serverTimestamp(),
        }).catch(() => undefined);
      }
    },
    [currentTrack, isPlaying, user, songsSinceAd, triggerAudioAdIfNeeded]
  );

  const handlePlayYouTubeVideo = useCallback((video: ActiveYouTubeVideo) => {
    audioEngine.pause();
    setIsPlaying(false);
    setActiveYouTubeVideo(video);
  }, []);

  const handleTogglePlay = () => {
    if (!currentTrack) return;
    if (isPlaying) {
      audioEngine.pause();
      setIsPlaying(false);
    } else {
      setActiveYouTubeVideo(null);
      audioEngine.resume(currentTrack);
      setIsPlaying(true);
    }
  };

  const handlePrev = () => {
    if (!currentTrack || queue.length === 0) return;
    if (progress > 4) {
      audioEngine.seek(0);
      setProgress(0);
      return;
    }
    const currIdx = queue.findIndex((t) => t.id === currentTrack.id);
    const prevIdx = (currIdx - 1 + queue.length) % queue.length;
    const prevTrack = queue[prevIdx];
    setCurrentTrack(prevTrack);
    setDuration(prevTrack.durationSec);
    setProgress(0);
    setIsPlaying(true);
    audioEngine.loadAndPlay(prevTrack, 0);
  };

  const handleSeek = (sec: number) => {
    audioEngine.seek(sec);
    setProgress(sec);
  };

  const handleVolume = (vol: number) => {
    setVolume(vol);
    audioEngine.setVolume(vol);
  };

  const handleToggleLike = (trackId: string) => {
    const exists = favoriteIds.includes(trackId);
    setFavoriteIds((prev) => (exists ? prev.filter((id) => id !== trackId) : [trackId, ...prev]));
    showToast(exists ? 'Removed from favorites.' : 'Saved to favorites.');

    if (user) {
      const favDocId = `${user.uid}_${trackId}`.replace(/[^a-zA-Z0-9_-]/g, '_');
      if (exists) {
        void deleteDoc(doc(db, 'favorites', favDocId)).catch(() => undefined);
      } else {
        void setDoc(doc(db, 'favorites', favDocId), {
          userId: user.uid,
          trackId,
          createdAt: serverTimestamp(),
        }).catch(() => undefined);
      }
    }
  };

  const handleToggleFollow = (artistId: string) => {
    const exists = followedArtistIds.includes(artistId);
    setFollowedArtistIds((prev) => (exists ? prev.filter((id) => id !== artistId) : [artistId, ...prev]));
    showToast(exists ? 'Unfollowed artist.' : 'Following artist.');
  };

  const handleCreatePlaylist = async (payload: {
    name: string;
    description: string;
    mood: string;
    visibility: 'public' | 'private';
    collaborative: boolean;
    trackIds: string[];
    isAiGenerated: boolean;
  }) => {
    const id = `pl_${Date.now()}`;
    const newPl: Playlist = {
      id,
      ownerId: user?.uid || 'guest_local',
      ownerName: user?.displayName || 'You',
      ...payload,
    };
    setPlaylists((prev) => [newPl, ...prev]);
    showToast(`Playlist "${payload.name}" created.`);

    if (user) {
      try {
        await setDoc(doc(db, 'playlists', id), {
          ownerId: user.uid,
          ownerName: (user.displayName || 'Listener').slice(0, 120),
          name: payload.name.slice(0, 120),
          description: payload.description.slice(0, 500),
          mood: payload.mood.slice(0, 60),
          visibility: payload.visibility,
          collaborative: payload.collaborative,
          isAiGenerated: payload.isAiGenerated,
          trackIds: payload.trackIds.slice(0, 100),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `playlists/${id}`);
      }
    }
  };

  const handleUpdatePlaylist = (id: string, patch: Partial<Playlist>) => {
    setPlaylists((prev) => prev.map((pl) => (pl.id === id ? { ...pl, ...patch } : pl)));
    showToast('Playlist updated.');
    if (user && !id.startsWith('pl_late') && !id.startsWith('pl_india') && !id.startsWith('pl_pulse')) {
      void updateDoc(doc(db, 'playlists', id), {
        ...(patch.name ? { name: patch.name.slice(0, 120) } : {}),
        ...(patch.trackIds ? { trackIds: patch.trackIds.slice(0, 100) } : {}),
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }
  };

  const handleDeletePlaylist = (id: string) => {
    setPlaylists((prev) => prev.filter((pl) => pl.id !== id));
    showToast('Playlist deleted.');
    if (user) {
      void deleteDoc(doc(db, 'playlists', id)).catch(() => undefined);
    }
  };

  const handleAddTrackToPlaylist = (playlistId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((pl) =>
        pl.id === playlistId && !pl.trackIds.includes(trackId)
          ? { ...pl, trackIds: [...pl.trackIds, trackId] }
          : pl
      )
    );
    showToast('Track added to playlist.');
  };

  const handlePlayPlaylist = (pl: Playlist) => {
    const list = pl.trackIds
      .map((id) => tracks.find((t) => t.id === id))
      .filter((t): t is Track => Boolean(t));
    if (list.length === 0) {
      showToast('This playlist has no tracks yet.');
      return;
    }
    handlePlayTrack(list[0], list);
  };

  const handleSaveGeneration = (item: MusicGenerationItem) => {
    setGenerations((prev) => [item, ...prev]);
    setAiCredits((c) => Math.max(0, c - 1));
    showToast('Saved to AI Studio history.');
    if (user) {
      const gid = item.id.replace(/[^a-zA-Z0-9_-]/g, '_');
      void setDoc(doc(db, 'music_generations', gid), {
        ownerId: user.uid,
        prompt: item.prompt.slice(0, 500),
        genre: item.genre.slice(0, 60),
        mood: item.mood.slice(0, 60),
        kind: item.kind,
        title: item.title.slice(0, 160),
        ...(item.lyrics ? { lyrics: item.lyrics.slice(0, 5000) } : {}),
        createdAt: serverTimestamp(),
      }).catch(() => undefined);
    }
  };

  const handleRegisterArtist = (name: string, handle: string, bio: string) => {
    setArtistRegistered(true);
    setArtistDisplayName(name);
    const newArtist: Artist = {
      id: `art_${Date.now()}`,
      name,
      handle: handle.startsWith('@') ? handle : `@${handle}`,
      location: 'Independent',
      genres: ['Independent'],
      gradient: 'from-violet-900 via-blue-950 to-slate-950',
      bio: bio || 'Independent creator on SONARA AI.',
      followers: 0,
      monthlyListeners: 0,
      verified: false,
      isIndependent: true,
    };
    setArtists((prev) => [newArtist, ...prev]);
    showToast(`Creator profile "${name}" registered.`);
  };

  const handleUploadTrack = (track: Track) => {
    setTracks((prev) => [track, ...prev]);
    showToast(`"${track.title}" submitted for review.`);
  };

  const handleCreatePost = (body: string, trackId?: string) => {
    const newPost: CommunityPost = {
      id: `post_${Date.now()}`,
      authorId: user?.uid || 'guest',
      authorName: user?.displayName || 'Listener',
      authorRole: artistRegistered ? 'creator' : isAdmin ? 'admin' : 'listener',
      handle: `@${(user?.displayName || 'listener').toLowerCase().replace(/\s+/g, '')}`,
      body,
      trackId,
      likes: 1,
      createdAtLabel: 'Just now',
    };
    setPosts((prev) => [newPost, ...prev]);
    showToast('Update posted to Community.');
  };

  const handleCreateComment = (trackId: string, body: string) => {
    setComments((prev) => [
      {
        id: `c_${Date.now()}`,
        trackId,
        authorId: user?.uid || 'guest',
        authorName: user?.displayName || 'Listener',
        body,
        createdAtLabel: 'Just now',
      },
      ...prev,
    ]);
    showToast('Comment added.');
  };

  const handleSubmitReport = (report: Omit<ReportItem, 'id' | 'createdAtLabel' | 'status'>) => {
    const item: ReportItem = {
      id: `rep_${Date.now()}`,
      ...report,
      status: 'open',
      createdAtLabel: 'Just now',
    };
    setReports((prev) => [item, ...prev]);
    showToast('Report submitted for moderation review.');
  };

  const handleSubmitUpiPayment = (payload: {
    planId: string;
    planLabel: string;
    tier: SubscriptionTier;
    amountInr: number;
    utrRef: string;
  }) => {
    const record: PaymentRecord = {
      id: `upi_${Date.now()}`,
      userId: user?.uid || 'guest',
      userName: user?.displayName || 'Listener',
      planId: payload.planId,
      planLabel: payload.planLabel,
      tier: payload.tier,
      amountInr: payload.amountInr,
      method: 'upi',
      upiId: UPI_MERCHANT_ID,
      utrRef: payload.utrRef,
      status: 'pending_verification',
      createdAtLabel: 'Just now',
    };
    setPayments((prev) => [record, ...prev]);
    showToast('Payment submitted! Pending verification by admin.');
  };

  const handleVerifyPayment = (paymentId: string, decision: 'verified' | 'rejected') => {
    const target = payments.find((p) => p.id === paymentId);
    setPayments((prev) =>
      prev.map((p) => (p.id === paymentId ? { ...p, status: decision } : p))
    );
    if (decision === 'verified' && target) {
      setTier(target.tier);
      setAiCredits((c) => c + (target.tier === 'creator_pro' ? 200 : 100));
      setSkipsUsed(0);
      showToast(`Verified ₹${target.amountInr} UPI payment and unlocked ${target.planLabel}.`);
    } else {
      showToast('Payment marked rejected.');
    }
  };

  const handleAutoPaymentVerified = (payload: {
    planId: string;
    planLabel: string;
    tier: SubscriptionTier;
    amountInr: number;
    credits: number;
    paymentId: string;
    orderId: string;
  }) => {
    const record: PaymentRecord = {
      id: `rzp_${payload.paymentId}`,
      userId: user?.uid || 'guest',
      userName: user?.displayName || 'Listener',
      planId: payload.planId,
      planLabel: payload.planLabel,
      tier: payload.tier,
      amountInr: payload.amountInr,
      method: 'razorpay',
      upiId: payload.orderId,
      utrRef: payload.paymentId,
      status: 'verified',
      createdAtLabel: 'Just now',
    };
    setPayments((prev) => [record, ...prev]);
    setTier(payload.tier);
    setAiCredits((c) => c + payload.credits);
    setSkipsUsed(0);
    showToast(`Auto-verified ₹${payload.amountInr}! ${payload.planLabel} is now unlocked.`);
  };

  const handleChangeQuality = (q: AudioQuality) => {
    if (q === 'high' && !isPremium) {
      showToast('High-quality 320 kbps audio is available on Premium.');
      setRoute('billing');
      return;
    }
    setAudioQuality(q);
    showToast(q === 'high' ? 'Switched to High Quality (320 kbps).' : 'Switched to Standard (128 kbps).');
  };

  const handleToggleOfflineDownload = (track: Track) => {
    if (!isPremium) {
      showToast('Offline downloads are a Premium feature.');
      setRoute('billing');
      return;
    }
    const exists = offlineTrackIds.includes(track.id);
    setOfflineTrackIds((prev) =>
      exists ? prev.filter((id) => id !== track.id) : [track.id, ...prev]
    );
    showToast(exists ? 'Removed from offline downloads.' : `Saved "${track.title}" for offline playback.`);
  };

  const handleDismissAd = () => {
    setActiveInterstitialAd(null);
    if (currentTrack) {
      audioEngine.loadAndPlay(currentTrack, 0);
      setIsPlaying(true);
    }
  };

  const handleRegisterExternalTrack = useCallback((track: Track) => {
    setTracks((prev) => (prev.some((t) => t.id === track.id) ? prev : [track, ...prev]));
  }, []);

  const seededRef = useRef(false);
  const handleSeedInitialQueue = useCallback((liveTracks: Track[]) => {
    if (seededRef.current || liveTracks.length === 0) return;
    seededRef.current = true;
    setTracks((prev) => {
      const existingIds = new Set(prev.map((p) => p.id));
      return [...liveTracks.filter((t) => !existingIds.has(t.id)), ...prev];
    });
    setCurrentTrack((curr) => {
      if (!curr || curr.sourceType === 'original_synth_demo') {
        setQueue(liveTracks);
        setDuration(liveTracks[0].durationSec);
        return liveTracks[0];
      }
      return curr;
    });
  }, []);

  const handleChangePlaybackRate = (rate: number) => {
    setPlaybackRate(rate);
    audioEngine.setPlaybackRate(rate);
    showToast(`Playback speed: ${rate}x`);
  };

  const handleCycleSleepTimer = () => {
    const steps: Array<number | null> = [null, 15, 30, 60];
    const currentStep =
      sleepMinutesLeft === null
        ? null
        : sleepMinutesLeft <= 15
          ? 15
          : sleepMinutesLeft <= 30
            ? 30
            : 60;
    const next = steps[(steps.indexOf(currentStep) + 1) % steps.length];
    setSleepMinutesLeft(next);
    showToast(next ? `Sleep timer set for ${next} min.` : 'Sleep timer turned off.');
  };

  const handleSignOut = async () => {
    audioEngine.pause();
    setIsPlaying(false);
    await signOut(auth);
    setRoute('home');
    showToast('Signed out.');
  };

  const navTo = (target: NavRoute) => {
    setRoute(target);
    setMobileMenuOpen(false);
  };

  const SidebarContent = ({ onClose }: { onClose?: () => void }) => (
    <div className="flex flex-col h-full py-5 px-3 w-60">
      <div className="px-2 mb-6 flex items-center justify-between gap-2">
        <button
          onClick={() => navTo('home')}
          className="flex items-center gap-2.5 text-left group min-w-0 flex-1"
        >
          <img
            src={SONARA_LOGO_URL}
            alt="SONARA AI"
            className="h-10 w-10 rounded-xl object-cover ring-1 ring-white/15 shrink-0 shadow-md shadow-cyan-500/15"
          />
          <div className="min-w-0">
            <div className="text-base font-display font-bold tracking-tight text-slate-900 dark:text-white leading-none">
              SONARA <span className="text-cyan-500 dark:text-cyan-400">AI</span>
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 truncate">
              Listen · Discover · Create
            </div>
          </div>
        </button>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors shrink-0"
          >
            <X size={16} weight="bold" />
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto">
        {(['listen', 'create', 'manage'] as const).map((group) => (
          <div key={group}>
            <div className="px-3 mb-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500 capitalize">
              {group === 'listen' ? 'Listen' : group === 'create' ? 'Create & Social' : 'Studio & Admin'}
            </div>
            <div className="space-y-0.5">
              {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => navTo(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-blue-600/12 text-blue-600 dark:text-blue-400'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <Icon size={18} weight={active ? 'fill' : 'regular'} className="shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="pt-4 mt-4 border-t border-slate-200 dark:border-white/10 space-y-2 px-1">
        <button
          type="button"
          onClick={() => navTo('settings')}
          className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
            route === 'settings'
              ? 'bg-blue-600/12 text-blue-600 dark:text-blue-400'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.04]'
          }`}
        >
          <GearSix size={17} weight={route === 'settings' ? 'fill' : 'duotone'} />
          <span>Settings</span>
        </button>

        <button
          onClick={() => setDark((d) => !d)}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.04] transition-colors"
        >
          {dark ? <Sun size={17} weight="duotone" /> : <Moon size={17} weight="duotone" />}
          <span>{dark ? 'Light Mode' : 'Dark Mode'}</span>
        </button>

        {user ? (
          <div className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-white/[0.04] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate">{user.displayName || user.email || 'Listener'}</div>
              <div className="text-[11px] text-slate-500 truncate">
                {isAdmin ? 'Admin' : tier === 'creator_pro' ? 'Creator Pro' : tier === 'premium' ? 'Premium' : 'Free'}
              </div>
            </div>
            <button
              onClick={() => void handleSignOut()}
              aria-label="Sign out"
              className="p-1.5 text-slate-500 hover:text-red-500"
            >
              <SignOut size={16} weight="bold" />
            </button>
          </div>
        ) : (
          <button
            onClick={() => setAuthModalOpen(true)}
            className="w-full py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors"
          >
            Sign In / Join
          </button>
        )}
        <div className="flex items-center justify-center gap-3 pt-1 text-[11px] text-slate-400">
          <button
            type="button"
            onClick={() => navTo('privacy')}
            className="hover:text-cyan-400 transition-colors"
          >
            Privacy Policy
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => navTo('terms')}
            className="hover:text-cyan-400 transition-colors"
          >
            Terms
          </button>
        </div>
      </div>
    </div>
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#07070c] text-[#f2f3f7] flex flex-col items-center justify-center gap-4 p-6">
        <img
          src={SONARA_LOGO_URL}
          alt="SONARA AI"
          className="h-14 w-14 rounded-2xl object-cover ring-1 ring-white/15 shadow-lg shadow-cyan-500/20"
        />
        <div className="flex items-center gap-2 text-sm text-slate-300">
          <CircleNotch size={16} weight="bold" className="animate-spin text-cyan-400" />
          <span>Opening SONARA AI...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    if (route === 'privacy' || route === 'terms') {
      return (
        <div className="min-h-screen bg-[#f7f8fc] dark:bg-[#07070c] text-[#0f111a] dark:text-[#f2f3f7] px-4 md:px-8 py-8">
          <LegalPageView
            page={route}
            onSwitchPage={(p) => setRoute(p)}
            onBack={() => setRoute('home')}
          />
        </div>
      );
    }

    return (
      <div className="relative min-h-screen bg-[#07070c] text-[#f2f3f7] overflow-hidden flex items-center justify-center px-4 py-10">
        {/* Studio atmosphere backdrop */}
        <img
          src={homeHeroStudio}
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none fixed inset-0 h-full w-full object-cover opacity-35"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 bg-gradient-to-br from-[#07070c]/95 via-[#07070c]/82 to-[#0e152b]/90"
        />

        <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Editorial Welcome Column */}
          <div className="lg:col-span-6 space-y-6 text-center lg:text-left">
            <div className="inline-flex items-center gap-3">
              <img
                src={SONARA_LOGO_URL}
                alt="SONARA AI"
                className="h-12 w-12 rounded-2xl object-cover ring-1 ring-white/20 shadow-lg shadow-cyan-500/20"
              />
              <div className="text-left">
                <div className="text-2xl font-display font-bold tracking-tight text-white leading-none">
                  SONARA <span className="text-cyan-400">AI</span>
                </div>
                <div className="text-xs text-slate-300 mt-1">
                  Listen · Discover · Create
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-display font-bold tracking-tight leading-[1.08] text-white">
                Every free song &amp; live station in one place.
              </h1>
              <p className="text-sm sm:text-base text-slate-300 max-w-lg mx-auto lg:mx-0 leading-relaxed">
                Stream full-length music from Audius, Internet Archive, Radio Browser (30,000+ live stations), and ad-free SomaFM channels — synced across your devices.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-left">
              <div className="sonara-glass rounded-xl p-3.5">
                <div className="text-sm font-semibold text-white">Free Full Audio</div>
                <div className="text-xs text-slate-400 mt-1">Stream complete open-licensed songs immediately.</div>
              </div>
              <div className="sonara-glass rounded-xl p-3.5">
                <div className="text-sm font-semibold text-white">24/7 Live Radio</div>
                <div className="text-xs text-slate-400 mt-1">Bollywood, Punjabi, Lo-Fi, Pop, Rock &amp; SomaFM nonstop.</div>
              </div>
              <div className="sonara-glass rounded-xl p-3.5">
                <div className="text-sm font-semibold text-white">Cloud Sync</div>
                <div className="text-xs text-slate-400 mt-1">Sign in cleanly with Google or Email.</div>
              </div>
            </div>
          </div>

          {/* Auth Card Column */}
          <div className="lg:col-span-6 flex justify-center lg:justify-end">
            <AuthModal
              inline
              open
              onClose={() => setRoute('home')}
              onOpenLegal={(page) => setRoute(page)}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#f2f5fc] dark:bg-[#05060c] text-[#0f111a] dark:text-[#f2f3f7] flex overflow-x-clip">
      {/* Ambient Living Aurora Backdrop so Frosted Glass Panels Shimmer */}
      <div aria-hidden="true" className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="sonara-aurora-orb -top-32 -left-24 h-[420px] w-[420px] bg-cyan-400/20 dark:bg-cyan-500/18" />
        <div
          className="sonara-aurora-orb top-[32%] -right-28 h-[460px] w-[460px] bg-violet-400/20 dark:bg-violet-600/20"
          style={{ animationDelay: '-4s' }}
        />
        <div
          className="sonara-aurora-orb -bottom-32 left-[28%] h-[380px] w-[380px] bg-fuchsia-400/15 dark:bg-fuchsia-600/16"
          style={{ animationDelay: '-7s' }}
        />
      </div>

      {/* Desktop Collapsible Frosted Glass Sidebar */}
      <aside
        aria-hidden={!sidebarOpen}
        className={`relative z-20 hidden lg:flex shrink-0 flex-col sonara-glass-bar border-r border-slate-200/70 dark:border-white/10 sticky top-0 h-screen overflow-hidden transition-all duration-300 ease-in-out ${
          sidebarOpen ? 'w-60 opacity-100' : 'w-0 opacity-0 border-r-0 pointer-events-none'
        }`}
      >
        <SidebarContent onClose={() => setSidebarOpen(false)} />
      </aside>

      {/* Mobile Slide-In Overlay Drawer */}
      <div
        className={`fixed inset-0 z-50 lg:hidden flex transition-opacity duration-300 ${
          mobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={!mobileMenuOpen}
      >
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300"
          onClick={() => setMobileMenuOpen(false)}
        />
        <aside
          className={`relative w-60 max-w-[82vw] h-full sonara-glass-bar border-r border-slate-200/70 dark:border-white/10 z-10 shadow-2xl transform transition-transform duration-300 ease-in-out ${
            mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <SidebarContent onClose={() => setMobileMenuOpen(false)} />
        </aside>
      </div>

      {/* Main Content Shell */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        {/* Single Unified Frosted Glass Top Header with Global Search Box */}
        <header className="sticky top-0 z-30 min-h-[64px] py-2 px-3 sm:px-4 md:px-8 flex items-center justify-between gap-3 border-b border-slate-200/70 dark:border-white/10 sonara-glass-bar">
          <div className="flex items-center gap-2.5 shrink-0">
            {/* Desktop Sidebar Toggle */}
            <button
              type="button"
              onClick={() => setSidebarOpen((open) => !open)}
              aria-label={sidebarOpen ? 'Collapse sidebar' : 'Open sidebar'}
              className="hidden lg:inline-flex p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/10 transition-colors"
            >
              <List size={20} weight="bold" />
            </button>
            {/* Mobile Drawer Toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-xl hover:bg-white/60 dark:hover:bg-white/10"
            >
              <List size={20} weight="bold" />
            </button>
            <button
              onClick={() => navTo('home')}
              className={`${sidebarOpen ? 'lg:hidden' : 'flex'} flex items-center gap-2 shrink-0`}
            >
              <img
                src={SONARA_LOGO_URL}
                alt="SONARA AI"
                className="h-7 w-7 rounded-lg object-cover ring-1 ring-white/20"
              />
            </button>
            <span className="hidden md:inline text-sm font-medium capitalize text-slate-600 dark:text-slate-300 truncate max-w-[120px]">
              {route === 'settings'
                ? 'Settings'
                : route === 'privacy'
                  ? 'Privacy'
                  : route === 'terms'
                    ? 'Terms'
                    : NAV_ITEMS.find((n) => n.id === route)?.label || 'Home'}
            </span>
          </div>

          {/* SINGLE Global Search Box (hidden on Discover where the expanded search box lives) */}
          {route !== 'discover' ? (
            <div className="flex-1 max-w-xl mx-auto min-w-0">
              <LiveSearchBar
                currentTrackId={currentTrack?.id || null}
                isPlaying={isPlaying}
                favoriteTrackIds={favoriteIds}
                playlists={playlists}
                placeholder="Search any song, singer, Bollywood, Punjabi, Lo-Fi, Radio..."
                onPlayTrack={handlePlayTrack}
                onToggleLike={handleToggleLike}
                onAddTrackToPlaylist={handleAddTrackToPlaylist}
                onTrackLoaded={handleRegisterExternalTrack}
              />
            </div>
          ) : (
            <div className="flex-1" />
          )}

          <div className="flex items-center gap-2.5 shrink-0">
            {!user && authReady && (
              <button
                onClick={() => setAuthModalOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors shadow-lg shadow-blue-600/20"
              >
                Sign In
              </button>
            )}
            {user && (
              <button
                onClick={() => setRoute('billing')}
                className="hidden sm:inline-flex px-3 py-1.5 rounded-xl sonara-glass text-xs font-medium hover:border-cyan-400/40 whitespace-nowrap shrink-0 font-mono tabular-nums"
              >
                {aiCredits} AI credits
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Workspace Viewport */}
        <main className="flex-1 px-4 md:px-8 pt-6 pb-36 lg:pb-28 max-w-[1400px] w-full mx-auto">
          <div key={route} className="sonara-page-enter">
          {route === 'home' && (
            <HomeView
              tracks={tracks.filter((t) => t.approvalStatus === 'approved')}
              artists={artists}
              albums={SAMPLE_ALBUMS}
              playlists={playlists}
              recentTrackIds={recentTrackIds}
              favoriteTrackIds={favoriteIds}
              followedArtistIds={followedArtistIds}
              currentTrackId={currentTrack?.id || null}
              isPlaying={isPlaying}
              isPremium={isPremium}
              activeAd={activeBannerAd}
              offlineTrackIds={offlineTrackIds}
              onPlayTrack={handlePlayTrack}
              onToggleLike={handleToggleLike}
              onToggleFollow={handleToggleFollow}
              onNavigate={navTo}
              onPlayPlaylist={handlePlayPlaylist}
              onAddTrackToPlaylist={handleAddTrackToPlaylist}
              onTrackLoaded={handleRegisterExternalTrack}
              onSeedInitialQueue={handleSeedInitialQueue}
            />
          )}

          {route === 'discover' && (
            <DiscoverView
              tracks={tracks.filter((t) => t.approvalStatus === 'approved')}
              currentTrackId={currentTrack?.id || null}
              isPlaying={isPlaying}
              favoriteTrackIds={favoriteIds}
              playlists={playlists}
              activeYouTubeVideoId={activeYouTubeVideo?.videoId || null}
              onPlayTrack={handlePlayTrack}
              onPlayYouTubeVideo={handlePlayYouTubeVideo}
              onToggleLike={handleToggleLike}
              onAddTrackToPlaylist={handleAddTrackToPlaylist}
              onTrackLoaded={handleRegisterExternalTrack}
            />
          )}

          {route === 'dj' && (
            <AiDjView
              tracks={tracks.filter((t) => t.approvalStatus === 'approved')}
              onPlayTrack={handlePlayTrack}
              onSavePlaylist={(name, trackIds, description) =>
                void handleCreatePlaylist({
                  name,
                  description,
                  mood: 'DJ Session',
                  visibility: 'public',
                  collaborative: false,
                  trackIds,
                  isAiGenerated: true,
                })
              }
            />
          )}

          {route === 'studio' && (
            <AiStudioView
              aiCredits={aiCredits}
              generations={generations}
              onSaveGeneration={handleSaveGeneration}
              onPlayGeneratedTrack={(trk) => handlePlayTrack(trk, [trk, ...tracks])}
            />
          )}

          {route === 'library' && (
            <LibraryView
              tracks={tracks}
              playlists={playlists}
              favoriteTrackIds={favoriteIds}
              recentTrackIds={recentTrackIds}
              onPlayTrack={handlePlayTrack}
              onPlayPlaylist={handlePlayPlaylist}
              onCreatePlaylist={(p) => void handleCreatePlaylist(p)}
              onUpdatePlaylist={handleUpdatePlaylist}
              onDeletePlaylist={handleDeletePlaylist}
              onToggleLike={handleToggleLike}
            />
          )}

          {route === 'community' && (
            <CommunityView
              artists={artists}
              tracks={tracks.filter((t) => t.approvalStatus === 'approved')}
              posts={posts}
              comments={comments}
              followedArtistIds={followedArtistIds}
              currentUserName={user?.displayName || 'Listener'}
              onToggleFollow={handleToggleFollow}
              onPlayTrack={handlePlayTrack}
              onCreatePost={handleCreatePost}
              onCreateComment={handleCreateComment}
              onSubmitReport={handleSubmitReport}
            />
          )}

          {route === 'insights' && (
            <InsightsView
              tracks={tracks}
              recentTrackIds={recentTrackIds}
              favoriteTrackIds={favoriteIds}
            />
          )}

          {route === 'creator' && (
            <CreatorView
              tracks={tracks}
              artistRegistered={artistRegistered}
              artistName={artistDisplayName || user?.displayName || ''}
              payoutRequests={payoutRequests}
              onRegisterArtist={handleRegisterArtist}
              onUploadTrack={handleUploadTrack}
              onPlayTrack={(t) => handlePlayTrack(t, [t, ...tracks])}
              onRequestPayout={(amountInr, method) => {
                setPayoutRequests((prev) => [
                  {
                    id: `pay_${Date.now()}`,
                    artistName: artistDisplayName || user?.displayName || 'Creator',
                    amountInr,
                    status: 'pending',
                    method,
                    requestedAtLabel: 'Just now',
                  },
                  ...prev,
                ]);
                showToast('Payout request recorded for review.');
              }}
            />
          )}

          {route === 'billing' && (
            <BillingView
              currentTier={tier}
              userId={user?.uid || 'guest'}
              userName={user?.displayName || 'Listener'}
              userEmail={user?.email || ''}
              payments={payments}
              onSubmitUpiPayment={handleSubmitUpiPayment}
              onAutoPaymentVerified={handleAutoPaymentVerified}
            />
          )}

          {route === 'admin' && (
            <AdminView
              isAdmin={isAdmin}
              tracks={tracks}
              artists={artists}
              reports={reports}
              ads={ads}
              payments={payments}
              adImpressionsTotal={adImpressionsTotal}
              onVerifyPayment={handleVerifyPayment}
              onApproveTrack={(id, status) => {
                setTracks((prev) => prev.map((t) => (t.id === id ? { ...t, approvalStatus: status } : t)));
                showToast(`Track marked ${status}.`);
              }}
              onToggleArtistVerify={(id) => {
                setArtists((prev) => prev.map((a) => (a.id === id ? { ...a, verified: !a.verified } : a)));
                showToast('Artist verification updated.');
              }}
              onUpdateReportStatus={(id, status) => {
                setReports((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
                showToast(`Report marked ${status}.`);
              }}
              onToggleAdStatus={(id) => {
                setAds((prev) =>
                  prev.map((a) =>
                    a.id === id ? { ...a, status: a.status === 'active' ? 'paused' : 'active' } : a
                  )
                );
                showToast('Campaign status updated.');
              }}
            />
          )}

          {route === 'settings' && (
            <SettingsView
              user={user}
              tier={tier}
              isAdmin={isAdmin}
              isPremium={isPremium}
              dark={dark}
              audioQuality={audioQuality}
              offlineCount={offlineTrackIds.length}
              onToggleTheme={() => setDark((d) => !d)}
              onChangeQuality={handleChangeQuality}
              onClearOffline={() => {
                setOfflineTrackIds([]);
                showToast('Offline markers cleared.');
              }}
              onOpenAuth={() => setAuthModalOpen(true)}
              onSignOut={() => void handleSignOut()}
              onNavigate={navTo}
              showToast={showToast}
            />
          )}

          {(route === 'privacy' || route === 'terms') && (
            <LegalPageView
              page={route}
              onSwitchPage={(p) => navTo(p)}
              onBack={() => navTo('home')}
            />
          )}
          </div>
        </main>
      </div>

      {/* Persistent Audio Player */}
      <PlayerBar
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        progress={progress}
        duration={duration}
        volume={volume}
        shuffle={shuffle}
        repeatMode={repeatMode}
        queue={queue}
        isLiked={Boolean(currentTrack && favoriteIds.includes(currentTrack.id))}
        playlists={playlists}
        isPremium={isPremium}
        audioQuality={audioQuality}
        offlineTrackIds={offlineTrackIds}
        skipsRemaining={skipsRemaining}
        playbackRate={playbackRate}
        sleepTimerLabel={sleepMinutesLeft !== null ? `${sleepMinutesLeft}m` : null}
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrev}
        onNext={() => handleNext(true)}
        onSeek={handleSeek}
        onVolume={handleVolume}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onCycleRepeat={() => setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'))}
        onToggleLike={handleToggleLike}
        onPlayFromQueue={(t) => handlePlayTrack(t, queue)}
        onRemoveFromQueue={(id) => setQueue((prev) => prev.filter((t) => t.id !== id))}
        onAddTrackToPlaylist={handleAddTrackToPlaylist}
        onChangeQuality={handleChangeQuality}
        onToggleOfflineDownload={handleToggleOfflineDownload}
        onOpenUpgrade={() => navTo('billing')}
        onChangePlaybackRate={handleChangePlaybackRate}
        onCycleSleepTimer={handleCycleSleepTimer}
      />

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 h-16 lg:hidden border-t border-slate-200/70 dark:border-white/10 sonara-glass-bar grid grid-cols-5"
      >
        {[
          { id: 'home' as NavRoute, label: 'Home', icon: House },
          { id: 'discover' as NavRoute, label: 'Discover', icon: MagnifyingGlass },
          { id: 'dj' as NavRoute, label: 'AI DJ', icon: Broadcast },
          { id: 'library' as NavRoute, label: 'Library', icon: Books },
          { id: 'billing' as NavRoute, label: 'Premium', icon: Crown },
        ].map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              onClick={() => navTo(item.id)}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                active
                  ? 'text-blue-600 dark:text-white'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon size={21} weight={active ? 'fill' : 'regular'} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Sponsored Audio Ad Break (Free users every 2 songs) */}
      <AdInterstitial
        ad={activeInterstitialAd}
        onDismiss={handleDismissAd}
        onUpgrade={() => {
          handleDismissAd();
          navTo('billing');
        }}
      />

      {/* Compact Visible Official YouTube Mini-Player */}
      <YouTubeMiniPlayer
        video={activeYouTubeVideo}
        onClose={() => setActiveYouTubeVideo(null)}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`sonara-toast-enter sonara-glass fixed right-4 z-50 rounded-xl text-slate-900 dark:text-white px-4 py-2.5 text-xs font-medium shadow-2xl ${
            activeYouTubeVideo ? 'bottom-[404px] lg:bottom-[356px]' : 'bottom-36 lg:bottom-24'
          }`}
        >
          {toast}
        </div>
      )}

      {/* Auth Modal */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onOpenLegal={(page) => navTo(page)}
      />
    </div>
  );
}
