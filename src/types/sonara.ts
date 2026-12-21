export type UserRole = 'listener' | 'creator' | 'admin';
export type SubscriptionTier = 'free' | 'premium' | 'creator_pro';
export type NavRoute =
  | 'home'
  | 'discover'
  | 'dj'
  | 'studio'
  | 'library'
  | 'community'
  | 'insights'
  | 'creator'
  | 'billing'
  | 'admin'
  | 'settings'
  | 'privacy'
  | 'terms';

export interface SynthProfile {
  rootFreq: number;
  scale: number[]; // semitone offsets
  bpm: number;
  waveform: OscillatorType;
  bassWaveform: OscillatorType;
  filterFreq: number;
  arpeggioPattern: number[];
  drumStyle: 'none' | 'minimal' | 'pulse' | 'raga';
}

export interface Track {
  id: string;
  title: string;
  artistId: string;
  artistName: string;
  albumTitle: string;
  coverUrl: string;
  accentGradient: string;
  genre: string;
  mood: string;
  region: 'India' | 'Global' | 'Europe' | 'East Asia' | 'Americas';
  durationSec: number;
  bpm: number;
  plays: number;
  likes: number;
  releaseDate: string;
  sourceType:
    | 'original_synth_demo'
    | 'uploaded_authorized'
    | 'ai_generated'
    | 'internet_archive'
    | 'audius'
    | 'openverse'
    | 'itunes';
  sourceTrackId?: string;
  isFullTrack?: boolean;
  externalUrl?: string;
  audioUrl?: string; // Object URL or HTTPS URL for real audio files
  licenseLabel?: string;
  licenseUrl?: string;
  archiveUrl?: string;
  synthProfile?: SynthProfile;
  approvalStatus: 'approved' | 'pending' | 'rejected';
  isTrendingGlobal?: boolean;
  isTrendingIndia?: boolean;
  isNewRelease?: boolean;
  lyricsSnippet?: string;
}

export interface Artist {
  id: string;
  name: string;
  handle: string;
  location: string;
  genres: string[];
  avatarUrl?: string;
  gradient: string;
  bio: string;
  followers: number;
  monthlyListeners: number;
  verified: boolean;
  isIndependent: boolean;
}

export interface Album {
  id: string;
  title: string;
  artistName: string;
  coverUrl: string;
  gradient: string;
  year: number;
  genre: string;
  trackCount: number;
  trackIds: string[];
}

export interface Playlist {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  description: string;
  mood: string;
  trackIds: string[];
  visibility: 'public' | 'private';
  collaborative: boolean;
  isAiGenerated: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CommentItem {
  id: string;
  trackId: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAtLabel: string;
}

export interface CommunityPost {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  handle: string;
  body: string;
  trackId?: string;
  likes: number;
  createdAtLabel: string;
}

export interface MusicGenerationItem {
  id: string;
  ownerId: string;
  prompt: string;
  genre: string;
  mood: string;
  tempoBpm: number;
  instruments: string[];
  kind: 'audio_lyria' | 'lyrics_gemini';
  title: string;
  lyrics?: string;
  chordProgression?: string;
  keySignature?: string;
  productionNotes?: string;
  audioUrl?: string;
  mimeType?: string;
  createdAtLabel: string;
}

export interface DjMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  recommendedTrackIds?: string[];
  playlistTitle?: string;
}

export interface ReportItem {
  id: string;
  reporterId: string;
  targetType: 'track' | 'comment' | 'user' | 'copyright';
  targetId: string;
  targetTitle: string;
  reason: string;
  status: 'open' | 'reviewing' | 'resolved';
  createdAtLabel: string;
}

export interface AdCampaignItem {
  id: string;
  title: string;
  sponsor: string;
  placement: 'home_banner' | 'audio_free_tier' | 'discover_card';
  status: 'active' | 'paused' | 'draft';
  impressions: number;
}

export interface PayoutRequest {
  id: string;
  artistName: string;
  amountInr: number;
  status: 'pending' | 'approved' | 'paid';
  method: string;
  requestedAtLabel: string;
}

export interface SpotifyTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  albumArt: string;
  durationMs: number;
  durationSec: number;
  previewUrl: string | null;
  spotifyUrl: string;
  externalUrl?: string;
  source?: 'spotify' | 'itunes';
  releaseDate: string;
  popularity: number;
}

export interface ArchiveTrack {
  id: string;
  identifier: string;
  title: string;
  creator: string;
  album: string;
  durationSec: number;
  audioUrl: string;
  coverUrl: string;
  licenseUrl: string;
  licenseLabel: string;
  format: string;
  downloads: number;
  year: string;
  archiveUrl: string;
  trackCount?: number;
}

export type MusicSourceId = 'all' | 'audius' | 'openverse' | 'archive' | 'itunes';

export interface UnifiedMusicTrack {
  id: string;
  source: 'audius' | 'openverse' | 'itunes' | 'archive';
  sourceTrackId: string;
  title: string;
  artist: string;
  album: string;
  coverUrl: string;
  durationSec: number;
  audioUrl: string | null;
  isFullTrack: boolean;
  genre: string;
  year: string;
  releaseDate?: string;
  licenseLabel: string;
  externalUrl: string;
}

export interface YouTubeVideoResult {
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  publishedAt: string;
  watchUrl: string;
  embedUrl: string;
}

export type AudioQuality = 'standard' | 'high';

export interface PaymentRecord {
  id: string;
  userId: string;
  userName: string;
  planId: string;
  planLabel: string;
  tier: SubscriptionTier;
  amountInr: number;
  method: 'upi';
  upiId: string;
  utrRef: string;
  status: 'pending_verification' | 'verified' | 'rejected';
  createdAtLabel: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  role: UserRole;
  tier: SubscriptionTier;
  aiCredits: number;
  bio: string;
  favoriteTrackIds: string[];
  followedArtistIds: string[];
}
