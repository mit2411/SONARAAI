import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteSpotifySession,
  getRedirectUri,
  getSpotifySession,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveSpotifySession,
} from './server/oauthHelpers.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Lazy shared Gemini clients (server-side only)
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getMediaBetaClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      timeout: 300_000,
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

function extractApiError(err: unknown): { status: number; message: string } {
  if (err && typeof err === 'object') {
    const anyErr = err as { status?: number; code?: number; message?: string };
    const status =
      typeof anyErr.status === 'number' && anyErr.status >= 400 && anyErr.status < 600
        ? anyErr.status
        : typeof anyErr.code === 'number' && anyErr.code >= 400 && anyErr.code < 600
          ? anyErr.code
          : 500;
    const rawMsg = typeof anyErr.message === 'string' ? anyErr.message : 'Upstream API error.';
    if (status === 403 || rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('PERMISSION_DENIED')) {
      return {
        status: 403,
        message: 'API key is missing or unauthorized. Please check Settings > Secrets.',
      };
    }
    if (status === 429 || rawMsg.includes('RESOURCE_EXHAUSTED')) {
      return {
        status: 429,
        message: 'API quota reached for this key tier. Upgrade or select a billing-enabled key in Settings > Secrets.',
      };
    }
    return { status, message: rawMsg.slice(0, 320) };
  }
  return { status: 500, message: 'Unexpected server error.' };
}

function safeHttpsUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

// Spotify Web API Client Credentials token cache (server-side only)
let cachedSpotifyToken: { value: string; expiresAt: number } | null = null;

async function getSpotifyAccessToken(): Promise<string> {
  const clientId = process.env.SPOTIFY_CLIENT_ID?.trim();
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error('SPOTIFY_NOT_CONFIGURED');
  }

  if (cachedSpotifyToken && Date.now() < cachedSpotifyToken.expiresAt - 60_000) {
    return cachedSpotifyToken.value;
  }

  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ grant_type: 'client_credentials' }),
  });

  if (!tokenRes.ok) {
    const body = await tokenRes.text();
    throw new Error(`Spotify authentication failed (${tokenRes.status}): ${body.slice(0, 160)}`);
  }

  const data = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new Error('Spotify token response did not include an access token.');
  }

  cachedSpotifyToken = {
    value: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
  };
  return data.access_token;
}

function parseJsonSafe<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw.trim()) as T;
  } catch {
    const match = raw.match(/```json\s*([\s\S]*?)\s*```/) || raw.match(/([\{\[][\s\S]*[\}\]])/);
    if (match?.[1]) {
      try {
        return JSON.parse(match[1]) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

// Configurable pricing table (INR paise, authoritative server-side)
const PLAN_PRICING_INR: Record<string, { label: string; amountPaise: number; credits: number }> = {
  premium_monthly: { label: 'SONARA Premium (Monthly)', amountPaise: 19900, credits: 25 },
  premium_yearly: { label: 'SONARA Premium (Yearly)', amountPaise: 199900, credits: 300 },
  creator_monthly: { label: 'SONARA Creator Pro (Monthly)', amountPaise: 59900, credits: 100 },
  creator_yearly: { label: 'SONARA Creator Pro (Yearly)', amountPaise: 599900, credits: 1200 },
  credits_50: { label: '50 AI Studio Credits Pack', amountPaise: 24900, credits: 50 },
};

// Track catalog summary sent from client (bounded & sanitized)
const catalogItemSchema = z.object({
  id: z.string().max(80),
  title: z.string().max(120),
  artist: z.string().max(120),
  genre: z.string().max(60),
  mood: z.string().max(60),
  region: z.string().max(60).optional(),
  bpm: z.number().min(40).max(240).optional(),
});

// Zod schemas
const discoverSchema = z.object({
  query: z.string().min(1).max(300),
  mood: z.string().max(60).optional(),
  activity: z.string().max(60).optional(),
  region: z.string().max(60).optional(),
  catalog: z.array(catalogItemSchema).max(40),
});

const djChatSchema = z.object({
  message: z.string().min(1).max(800),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(1500),
      })
    )
    .max(12)
    .optional(),
  catalog: z.array(catalogItemSchema).max(40),
});

const playlistMagicSchema = z.object({
  prompt: z.string().min(2).max(400),
  mood: z.string().max(60).optional(),
  catalog: z.array(catalogItemSchema).max(40),
});

const lyricsSchema = z.object({
  topic: z.string().min(2).max(300),
  genre: z.string().max(60),
  mood: z.string().max(60),
  tempo: z.string().max(40),
  language: z.string().max(40).default('English'),
  structure: z.string().max(100).optional(),
});

const musicDnaSchema = z.object({
  favoriteGenres: z.array(z.string().max(50)).max(12),
  recentTracks: z.array(z.string().max(120)).max(20),
  topMoods: z.array(z.string().max(50)).max(10),
  totalMinutes: z.number().min(0).max(1_000_000),
});

const musicGenerateSchema = z.object({
  prompt: z.string().min(5).max(500),
  genre: z.string().max(60),
  mood: z.string().max(60),
  tempoBpm: z.number().min(50).max(200),
  instruments: z.array(z.string().max(40)).max(8),
  durationSeconds: z.number().min(30).max(120).optional(),
});

const razorpayOrderSchema = z.object({
  planId: z.enum(['premium_monthly', 'premium_yearly', 'creator_monthly', 'creator_yearly', 'credits_50']),
  userId: z.string().min(1).max(128),
});

const razorpayVerifySchema = z.object({
  planId: z.enum(['premium_monthly', 'premium_yearly', 'creator_monthly', 'creator_yearly', 'credits_50']),
  razorpay_order_id: z.string().min(1).max(120),
  razorpay_payment_id: z.string().min(1).max(120),
  razorpay_signature: z.string().min(1).max(256),
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Basic security headers (no X-Frame-Options to preserve AI Studio preview iframe)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please slow down and try again in a moment.' },
  });

  const aiHeavyLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'AI Studio rate limit reached. Please wait a minute before generating again.' },
  });

  app.use('/api', apiLimiter);

  // Health & capability status endpoint (never exposes secrets)
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
      spotifyConfigured: Boolean(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET),
      youtubeConfigured: Boolean(process.env.YOUTUBE_API_KEY),
      razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
    });
  });

  // ---- Spotify 3P OAuth 2.0 Popup Flow (Authorization Code, server-side secret & session) ----
  const OAUTH_SESSION_COOKIE = {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: '/',
  };
  const OAUTH_STATE_COOKIE = {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: '/auth/callback',
  };

  app.get('/api/auth/spotify/url', (_req: Request, res: Response) => {
    const clientId = process.env['SPOTIFY_CLIENT_ID']?.trim();
    const clientSecret = process.env['SPOTIFY_CLIENT_SECRET']?.trim();
    if (!clientId || !clientSecret) {
      res.status(400).json({
        error: 'Spotify OAuth is not configured yet. Add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in Settings > Secrets.',
      });
      return;
    }
    const { state, nonce } = createOAuthState();
    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...OAUTH_STATE_COOKIE,
      maxAge: 10 * 60 * 1000,
    });
    const params = new URLSearchParams({
      client_id: clientId,
      response_type: 'code',
      redirect_uri: getRedirectUri('/auth/callback'),
      scope: 'user-read-private user-read-email playlist-read-private user-library-read',
      state,
      show_dialog: 'true',
    });
    res.json({ url: `https://accounts.spotify.com/authorize?${params.toString()}` });
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req: Request, res: Response) => {
    const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
    const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

    res.clearCookie(STATE_COOKIE_NAME, OAUTH_STATE_COOKIE);

    if (error || !code || !consumeOAuthState(state, stateNonce)) {
      res.status(400).type('html').send(renderOAuthCallbackHtml(false, error || 'Invalid OAuth state'));
      return;
    }

    try {
      const clientId = process.env['SPOTIFY_CLIENT_ID']?.trim() || '';
      const clientSecret = process.env['SPOTIFY_CLIENT_SECRET']?.trim() || '';
      const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

      const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: getRedirectUri('/auth/callback'),
        }),
      });

      const tokenData = (await tokenRes.json()) as {
        access_token?: string;
        refresh_token?: string;
        error?: string;
        error_description?: string;
      };
      if (!tokenRes.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed');
      }

      const sessionId = crypto.randomBytes(32).toString('hex');
      saveSpotifySession(sessionId, tokenData.access_token, tokenData.refresh_token);
      res.cookie(SESSION_COOKIE_NAME, sessionId, {
        ...OAUTH_SESSION_COOKIE,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      res.type('html').send(renderOAuthCallbackHtml(true));
    } catch (err) {
      console.error('Spotify OAuth callback error:', err);
      // Avoid 502/503/504 so reverse proxy does not replace HTML callback
      res.status(500).type('html').send(renderOAuthCallbackHtml(false, 'Spotify token exchange failed'));
    }
  });

  app.get('/api/auth/spotify/status', async (req: Request, res: Response) => {
    const configured = Boolean(
      process.env['SPOTIFY_CLIENT_ID']?.trim() && process.env['SPOTIFY_CLIENT_SECRET']?.trim()
    );
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const session = getSpotifySession(sid);
    if (!session) {
      res.json({ configured, connected: false });
      return;
    }

    try {
      const meRes = await fetch('https://api.spotify.com/v1/me', {
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      if (!meRes.ok) {
        if (meRes.status === 401) {
          deleteSpotifySession(sid);
          res.clearCookie(SESSION_COOKIE_NAME, OAUTH_SESSION_COOKIE);
          res.json({ configured, connected: false });
          return;
        }
        res.json({ configured, connected: true });
        return;
      }
      const me = (await meRes.json()) as {
        display_name?: string;
        email?: string;
        product?: string;
        images?: Array<{ url?: string }>;
        external_urls?: { spotify?: string };
      };
      res.json({
        configured,
        connected: true,
        profile: {
          displayName: me.display_name || 'Spotify User',
          email: me.email || '',
          product: me.product || 'free',
          imageUrl: safeHttpsUrl(me.images?.[0]?.url) || '',
          profileUrl: safeHttpsUrl(me.external_urls?.spotify) || 'https://open.spotify.com',
        },
      });
    } catch {
      res.json({ configured, connected: true });
    }
  });

  app.post('/api/auth/spotify/logout', (req: Request, res: Response) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    deleteSpotifySession(sid);
    res.clearCookie(SESSION_COOKIE_NAME, OAUTH_SESSION_COOKIE);
    res.json({ ok: true });
  });

  // ---- Official YouTube Data API v3 Search & Embed (optional YOUTUBE_API_KEY in Secrets) ----
  const youtubeSearchSchema = z.object({
    q: z.string().trim().min(1).max(120),
    limit: z.coerce.number().int().min(1).max(24).optional().default(18),
    variant: z.enum(['all', 'official', 'lyrics', 'live', 'remix']).optional().default('all'),
  });

  app.get('/api/youtube/search', async (req: Request, res: Response) => {
    const parsed = youtubeSearchSchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid song or artist name.' });
      return;
    }
    const { q, limit, variant } = parsed.data;
    const apiKey = process.env['YOUTUBE_API_KEY']?.trim();
    const externalSearchUrl = `https://music.youtube.com/search?q=${encodeURIComponent(q)}`;
    if (!apiKey) {
      res.json({
        configured: false,
        videos: [],
        query: q,
        variant,
        externalSearchUrl,
      });
      return;
    }

    const searchQuery =
      variant === 'all'
        ? q
        : variant === 'official'
          ? `${q} official video`
          : variant === 'lyrics'
            ? `${q} lyrics`
            : variant === 'live'
              ? `${q} live performance`
              : `${q} remix`;

    try {
      const params = new URLSearchParams({
        part: 'snippet',
        type: 'video',
        videoCategoryId: '10', // Music category
        videoEmbeddable: 'true',
        safeSearch: 'moderate',
        maxResults: String(limit),
        q: searchQuery,
        key: apiKey,
      });
      const ytRes = await fetch(`https://www.googleapis.com/youtube/v3/search?${params.toString()}`);
      if (!ytRes.ok) {
        res.status(502).json({
          configured: true,
          error: `YouTube API returned ${ytRes.status}. Check your YOUTUBE_API_KEY quota.`,
          videos: [],
          query: q,
          variant,
          externalSearchUrl,
        });
        return;
      }
      const payload = (await ytRes.json()) as {
        items?: Array<{
          id?: { videoId?: string };
          snippet?: {
            title?: string;
            channelTitle?: string;
            publishedAt?: string;
            thumbnails?: {
              high?: { url?: string };
              medium?: { url?: string };
              default?: { url?: string };
            };
          };
        }>;
      };
      const videos = (payload.items || [])
        .filter((it) => typeof it.id?.videoId === 'string' && /^[a-zA-Z0-9_-]{6,20}$/.test(it.id.videoId))
        .map((it) => {
          const vid = it.id!.videoId!;
          const thumb =
            safeHttpsUrl(it.snippet?.thumbnails?.high?.url) ||
            safeHttpsUrl(it.snippet?.thumbnails?.medium?.url) ||
            safeHttpsUrl(it.snippet?.thumbnails?.default?.url) ||
            '';
          return {
            videoId: vid,
            title: cleanTrackTitle(String(it.snippet?.title || 'Untitled Video')),
            channelTitle: cleanTrackTitle(String(it.snippet?.channelTitle || 'YouTube Music')),
            thumbnailUrl: thumb,
            publishedAt: it.snippet?.publishedAt ? String(it.snippet.publishedAt).slice(0, 10) : '',
            watchUrl: `https://music.youtube.com/watch?v=${encodeURIComponent(vid)}`,
            embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(vid)}?autoplay=1&rel=0`,
          };
        });
      res.json({
        configured: true,
        videos,
        query: q,
        variant,
        externalSearchUrl,
      });
    } catch (err) {
      console.error('YouTube search error:', err);
      res.status(502).json({
        configured: true,
        error: 'Unable to reach YouTube Data API right now.',
        videos: [],
        query: q,
        variant,
        externalSearchUrl,
      });
    }
  });

  // ---- Internet Archive Free & Legal (Public Domain / Creative Commons) Audio API ----
  const ARCHIVE_ID_REGEX = /^[a-zA-Z0-9._-]{2,120}$/;

  function parseArchiveDuration(raw: unknown): number {
    if (typeof raw === 'number' && Number.isFinite(raw)) return Math.max(0, Math.round(raw));
    if (typeof raw !== 'string') return 0;
    const trimmed = raw.trim();
    if (!trimmed) return 0;
    if (trimmed.includes(':')) {
      const parts = trimmed.split(':').map((p) => Number(p));
      if (parts.every((n) => Number.isFinite(n))) {
        if (parts.length === 3) return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
        if (parts.length === 2) return Math.round(parts[0] * 60 + parts[1]);
      }
      return 0;
    }
    const asNum = Number(trimmed);
    return Number.isFinite(asNum) ? Math.max(0, Math.round(asNum)) : 0;
  }

  function isLegalLicenseUrl(raw: unknown): boolean {
    if (typeof raw !== 'string' || !raw.trim()) return false;
    const lower = raw.toLowerCase();
    return (
      lower.includes('creativecommons.org') ||
      lower.includes('publicdomain') ||
      lower.includes('/pdm') ||
      lower.includes('/zero/')
    );
  }

  function formatLicenseLabel(url: string): string {
    const lower = url.toLowerCase();
    if (lower.includes('publicdomain') || lower.includes('/pdm') || lower.includes('zero/1.0')) {
      return 'Public Domain';
    }
    if (lower.includes('by-nc-sa')) return 'CC BY-NC-SA';
    if (lower.includes('by-nc-nd')) return 'CC BY-NC-ND';
    if (lower.includes('by-nc')) return 'CC BY-NC';
    if (lower.includes('by-sa')) return 'CC BY-SA';
    if (lower.includes('by-nd')) return 'CC BY-ND';
    if (lower.includes('by/')) return 'CC BY';
    return 'Creative Commons';
  }

  function pickArchiveString(val: unknown, fallback = ''): string {
    if (typeof val === 'string') return val.trim();
    if (Array.isArray(val) && val.length > 0 && typeof val[0] === 'string') return val[0].trim();
    return fallback;
  }

  function buildArchiveDownloadUrl(identifier: string, filename: string): string {
    const encodedPath = filename.split('/').map((seg) => encodeURIComponent(seg)).join('/');
    return `https://archive.org/download/${encodeURIComponent(identifier)}/${encodedPath}`;
  }

  interface ArchiveFileEntry {
    name?: string;
    format?: string;
    length?: string | number;
    title?: string;
    creator?: string;
    artist?: string;
    album?: string;
    source?: string;
  }

  function filterPlayableArchiveFiles(files: ArchiveFileEntry[]): ArchiveFileEntry[] {
    const candidates = files.filter((f) => {
      if (!f.name || typeof f.name !== 'string') return false;
      const lower = f.name.toLowerCase();
      if (lower.includes('_spectrogram') || lower.includes('_vbr.m3u') || lower.endsWith('.afpk') || lower.endsWith('.png')) {
        return false;
      }
      if (lower.endsWith('.mp3') || lower.endsWith('.m4a') || lower.endsWith('.ogg')) {
        // Avoid tiny 64kb preview duplicates when full files exist
        return true;
      }
      return false;
    });

    // Prefer original full MP3s over derivative 64kb MP3s / OGGs
    const mp3Full = candidates.filter(
      (f) => f.name!.toLowerCase().endsWith('.mp3') && !f.name!.toLowerCase().includes('_64kb')
    );
    if (mp3Full.length > 0) return mp3Full;
    const anyMp3 = candidates.filter((f) => f.name!.toLowerCase().endsWith('.mp3'));
    if (anyMp3.length > 0) return anyMp3;
    return candidates;
  }

  async function fetchArchiveMetadata(identifier: string, timeoutMs = 4500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}`, {
        signal: controller.signal,
      });
      if (!res.ok) return null;
      return (await res.json()) as {
        metadata?: Record<string, unknown>;
        files?: ArchiveFileEntry[];
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  function normalizeLicenseUrl(raw: unknown): string {
    const val = pickArchiveString(raw);
    if (!val) return '';
    try {
      const parsed = new URL(val);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        parsed.protocol = 'https:';
        return parsed.toString();
      }
      return '';
    } catch {
      return '';
    }
  }

  const archiveSearchSchema = z.object({
    q: z.string().trim().max(120).optional().default(''),
    artist: z.string().trim().max(80).optional().default(''),
    genre: z.string().trim().max(50).optional().default(''),
    license: z.enum(['all', 'publicdomain', 'cc']).optional().default('all'),
    sort: z.enum(['downloads', 'rating', 'date']).optional().default('downloads'),
    limit: z.coerce.number().int().min(1).max(20).optional().default(12),
  });

  app.get('/api/archive/search', async (req: Request, res: Response) => {
    const parsed = archiveSearchSchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid search parameters.' });
      return;
    }

    const { q, artist, genre, license, sort, limit } = parsed.data;
    const cleanTerm = (v: string) => v.replace(/["()\\/:*?]/g, ' ').trim();

    const clauses: string[] = [
      'mediatype:audio',
      '-collection:(librivoxaudio OR podcasts OR radio OR spokenword OR oldtimeradio)',
    ];

    // Strict Public Domain / Creative Commons licensing filter (valid Internet Archive Solr syntax)
    if (license === 'publicdomain') {
      clauses.push('(licenseurl:*publicdomain* OR licenseurl:*zero*)');
    } else if (license === 'cc') {
      clauses.push('licenseurl:*creativecommons*');
    } else {
      clauses.push('(licenseurl:*creativecommons* OR licenseurl:*publicdomain* OR licenseurl:*zero*)');
    }

    const safeArtist = cleanTerm(artist);
    const safeQuery = cleanTerm(q);
    const safeGenre = cleanTerm(genre);

    if (safeArtist) {
      clauses.push(`(creator:("${safeArtist}") OR title:("${safeArtist}"))`);
    }
    if (safeGenre && safeGenre.toLowerCase() !== 'all') {
      clauses.push(`(subject:("${safeGenre}") OR title:("${safeGenre}"))`);
    }
    if (safeQuery) {
      clauses.push(`(title:(${safeQuery}) OR creator:(${safeQuery}) OR subject:(${safeQuery}) OR "${safeQuery}")`);
    }
    if (!safeArtist && !safeQuery && (!safeGenre || safeGenre.toLowerCase() === 'all')) {
      clauses.push('(subject:(music OR jazz OR classical OR instrumental OR ambient OR blues OR song))');
    }

    const sortField =
      sort === 'rating' ? 'avg_rating desc' : sort === 'date' ? 'publicdate desc' : 'downloads desc';

    // Fetch extra rows so after strict metadata & MP3 checks we fill limit cleanly
    const fetchRows = Math.min(30, limit + 14);
    const searchParams = new URLSearchParams({
      q: clauses.join(' AND '),
      output: 'json',
      rows: String(fetchRows),
      page: '1',
      'sort[]': sortField,
    });
    ['identifier', 'title', 'creator', 'downloads', 'year', 'licenseurl'].forEach((f) =>
      searchParams.append('fl[]', f)
    );

    try {
      const searchRes = await fetch(`https://archive.org/advancedsearch.php?${searchParams.toString()}`);
      if (!searchRes.ok) {
        res.status(502).json({ error: `Internet Archive search failed (${searchRes.status}).` });
        return;
      }

      const data = (await searchRes.json()) as {
        response?: {
          numFound?: number;
          docs?: Array<{
            identifier?: string;
            title?: string | string[];
            creator?: string | string[];
            downloads?: number;
            year?: string | number;
            licenseurl?: string | string[];
          }>;
        };
      };

      const docs = (data.response?.docs || []).filter((d) => {
        if (typeof d.identifier !== 'string' || !ARCHIVE_ID_REGEX.test(d.identifier)) return false;
        const normLic = normalizeLicenseUrl(d.licenseurl);
        if (!isLegalLicenseUrl(normLic)) return false;
        if (license === 'cc' && !normLic.toLowerCase().includes('/licenses/')) return false;
        if (license === 'publicdomain' && !normLic.toLowerCase().includes('publicdomain') && !normLic.toLowerCase().includes('zero')) return false;
        return true;
      });

      // Resolve metadata in parallel for direct full-song streaming URLs
      const settled = await Promise.allSettled(
        docs.slice(0, limit + 10).map(async (doc) => {
          const id = doc.identifier!;
          const meta = await fetchArchiveMetadata(id);
          if (!meta || !meta.files) return null;

          const licUrl =
            normalizeLicenseUrl(meta.metadata?.licenseurl) ||
            normalizeLicenseUrl(doc.licenseurl);
          if (!isLegalLicenseUrl(licUrl)) return null;

          const playable = filterPlayableArchiveFiles(meta.files);
          if (playable.length === 0) return null;

          // Pick the best track with valid length >= 15s (preferring first substantive song)
          const mainFile =
            playable.find((f) => parseArchiveDuration(f.length) >= 20) || playable[0];
          const filename = mainFile.name!;
          const rawTitle =
            pickArchiveString(meta.metadata?.title) ||
            pickArchiveString(doc.title) ||
            mainFile.title ||
            filename.replace(/\.(mp3|ogg|m4a)$/i, '');
          const creator =
            pickArchiveString(meta.metadata?.creator) ||
            pickArchiveString(doc.creator) ||
            mainFile.creator ||
            mainFile.artist ||
            'Public Archive Artist';

          const yearRaw = meta.metadata?.year ?? doc.year ?? '';
          return {
            id: `ia_${id}`,
            identifier: id,
            title: rawTitle.slice(0, 140),
            creator: creator.slice(0, 100),
            album: (mainFile.album || rawTitle).slice(0, 100),
            durationSec: parseArchiveDuration(mainFile.length) || 180,
            audioUrl: buildArchiveDownloadUrl(id, filename),
            coverUrl: `https://archive.org/services/img/${encodeURIComponent(id)}`,
            licenseUrl: licUrl,
            licenseLabel: formatLicenseLabel(licUrl),
            format: (mainFile.format || filename.split('.').pop() || 'MP3').toUpperCase(),
            downloads: typeof doc.downloads === 'number' ? doc.downloads : 0,
            year: yearRaw ? String(yearRaw).slice(0, 10) : '',
            archiveUrl: `https://archive.org/details/${encodeURIComponent(id)}`,
            trackCount: playable.length,
          };
        })
      );

      const tracks = settled
        .filter((r): r is PromiseFulfilledResult<NonNullable<typeof r extends PromiseFulfilledResult<infer T> ? T : never>> => r.status === 'fulfilled' && r.value !== null)
        .map((r) => r.value)
        .slice(0, limit);

      res.json({
        tracks,
        total: data.response?.numFound ?? tracks.length,
        source: 'internet_archive',
      });
    } catch (err) {
      console.error('Internet Archive search error:', err);
      res.status(502).json({ error: 'Unable to reach Internet Archive right now. Please try again.' });
    }
  });

  app.get('/api/archive/item/:identifier', async (req: Request, res: Response) => {
    const identifier = String(req.params.identifier || '').trim();
    if (!ARCHIVE_ID_REGEX.test(identifier)) {
      res.status(400).json({ error: 'Invalid archive item identifier.' });
      return;
    }
    const meta = await fetchArchiveMetadata(identifier, 6000);
    if (!meta || !meta.files) {
      res.status(404).json({ error: 'Item not found on Internet Archive.' });
      return;
    }
    const licUrl = normalizeLicenseUrl(meta.metadata?.licenseurl);
    if (!isLegalLicenseUrl(licUrl)) {
      res.status(403).json({ error: 'This item does not carry a Public Domain or Creative Commons license.' });
      return;
    }
    const albumTitle = pickArchiveString(meta.metadata?.title, identifier);
    const defaultCreator = pickArchiveString(meta.metadata?.creator, 'Archive Artist');
    const coverUrl = `https://archive.org/services/img/${encodeURIComponent(identifier)}`;
    const licenseLabel = formatLicenseLabel(licUrl);

    const playable = filterPlayableArchiveFiles(meta.files).slice(0, 40);
    const tracks = playable.map((f, idx) => {
      const name = f.name!;
      const fallbackTitle = name
        .split('/')
        .pop()!
        .replace(/\.(mp3|ogg|m4a)$/i, '')
        .replace(/[_-]+/g, ' ')
        .trim();
      return {
        id: `ia_${identifier}_${idx}`,
        identifier,
        title: (f.title || fallbackTitle || albumTitle).slice(0, 140),
        creator: (f.artist || f.creator || defaultCreator).slice(0, 100),
        album: albumTitle.slice(0, 100),
        durationSec: parseArchiveDuration(f.length) || 180,
        audioUrl: buildArchiveDownloadUrl(identifier, name),
        coverUrl,
        licenseUrl: licUrl,
        licenseLabel,
        format: (f.format || name.split('.').pop() || 'MP3').toUpperCase(),
        downloads: 0,
        year: '',
        archiveUrl: `https://archive.org/details/${encodeURIComponent(identifier)}`,
      };
    });

    res.json({ tracks, albumTitle, creator: defaultCreator, licenseLabel, licenseUrl: licUrl });
  });

  async function searchItunesCatalog(query: string, limit: number) {
    const params = new URLSearchParams({
      term: query,
      entity: 'song',
      limit: String(limit),
    });
    const itRes = await fetch(`https://itunes.apple.com/search?${params.toString()}`);
    if (!itRes.ok) {
      throw new Error(`Open music search failed (${itRes.status}).`);
    }
    const payload = (await itRes.json()) as {
      resultCount?: number;
      results?: Array<{
        trackId?: number;
        trackName?: string;
        artistName?: string;
        collectionName?: string;
        artworkUrl100?: string;
        trackTimeMillis?: number;
        previewUrl?: string;
        trackViewUrl?: string;
        releaseDate?: string;
      }>;
    };

    const tracks = (payload.results || [])
      .filter((item) => item.trackId && item.trackName)
      .map((item) => {
        const hiResArt = item.artworkUrl100
          ? item.artworkUrl100.replace(/100x100bb/i, '600x600bb')
          : '';
        const viewUrl = safeHttpsUrl(item.trackViewUrl) || '';
        return {
          id: `it_${item.trackId}`,
          title: item.trackName || 'Untitled',
          artist: item.artistName || 'Unknown Artist',
          album: item.collectionName || 'Single',
          albumArt: safeHttpsUrl(hiResArt) || safeHttpsUrl(item.artworkUrl100) || '',
          durationMs: item.trackTimeMillis || 0,
          durationSec: Math.round((item.trackTimeMillis || 0) / 1000),
          previewUrl: safeHttpsUrl(item.previewUrl),
          spotifyUrl: '',
          externalUrl: viewUrl,
          source: 'itunes' as const,
          releaseDate: item.releaseDate ? item.releaseDate.slice(0, 10) : '',
          popularity: 75,
        };
      });

    return { tracks, total: payload.resultCount ?? tracks.length };
  }

  // ---- Unified Multi-Source Legal Music API (Audius Full + iTunes Official Previews + Internet Archive PD/CC) ----
  const AUDIUS_ID_REGEX = /^[a-zA-Z0-9]{2,32}$/;

  function cleanTrackTitle(raw: string): string {
    return raw
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#0*39;|&#x27;|&apos;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/\[[^\]]*tuberipper[^\]]*\]/gi, '')
      .replace(/\(mp3[_\s-]*\d+k?\)/gi, '')
      .replace(/\b\d{2,3}\s*kbps\b/gi, '')
      .replace(/_/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .replace(/[\s\-|]+$/, '')
      .trim()
      .slice(0, 120);
  }

  function mapAudiusItem(item: {
    id?: string;
    title?: string;
    duration?: number;
    genre?: string;
    release_date?: string;
    permalink?: string;
    is_streamable?: boolean;
    artwork?: { '150x150'?: string; '480x480'?: string; '1000x1000'?: string };
    user?: { name?: string };
  }) {
    const art =
      safeHttpsUrl(item.artwork?.['480x480']) ||
      safeHttpsUrl(item.artwork?.['1000x1000']) ||
      safeHttpsUrl(item.artwork?.['150x150']) ||
      '';
    const permalink = item.permalink ? `https://audius.co${item.permalink}` : 'https://audius.co';
    return {
      id: `au_${item.id}`,
      source: 'audius' as const,
      sourceTrackId: item.id!,
      title: cleanTrackTitle(String(item.title || 'Untitled')) || 'Untitled',
      artist: String(item.user?.name || 'Independent Artist').replace(/_/g, ' ').slice(0, 100),
      album: String(item.genre || 'Full Stream').slice(0, 80),
      coverUrl: art,
      durationSec: Math.round(item.duration || 180),
      audioUrl: `https://api.audius.co/v1/tracks/${encodeURIComponent(item.id!)}/stream?app_name=sonara_ai`,
      isFullTrack: true,
      genre: String(item.genre || 'Music').slice(0, 50),
      year: item.release_date ? String(item.release_date).slice(0, 4) : '',
      releaseDate: item.release_date ? String(item.release_date).slice(0, 10) : '',
      licenseLabel: 'Full Song · Audius',
      externalUrl: safeHttpsUrl(permalink) || 'https://audius.co',
    };
  }

  async function searchAudiusCatalog(query: string, limit: number) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const fetchCount = Math.min(25, limit + 8);
      const params = new URLSearchParams({
        query,
        app_name: 'sonara_ai',
        limit: String(fetchCount),
      });
      const res = await fetch(`https://api.audius.co/v1/tracks/search?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!res.ok) return [];
      const payload = (await res.json()) as {
        data?: Array<{
          id?: string;
          title?: string;
          duration?: number;
          genre?: string;
          release_date?: string;
          permalink?: string;
          is_streamable?: boolean;
          artwork?: { '150x150'?: string; '480x480'?: string; '1000x1000'?: string };
          user?: { name?: string };
        }>;
      };
      const seenTitles = new Set<string>();
      const out: ReturnType<typeof mapAudiusItem>[] = [];
      for (const item of payload.data || []) {
        if (!item.id || !item.title || item.is_streamable === false) continue;
        // Strictly full songs only (skip short < 45s clips/teasers)
        if (typeof item.duration === 'number' && item.duration < 45) continue;
        const mapped = mapAudiusItem(item);
        const normKey = mapped.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 28);
        if (normKey && seenTitles.has(normKey)) continue;
        if (normKey) seenTitles.add(normKey);
        out.push(mapped);
        if (out.length >= limit) break;
      }
      return out;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchAudiusTrending(limit: number, time: 'week' | 'month' | 'allTime' = 'week', genre?: string) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const params = new URLSearchParams({
        app_name: 'sonara_ai',
        time,
        limit: String(Math.min(20, limit + 6)),
      });
      if (genre) params.set('genre', genre);
      const res = await fetch(`https://api.audius.co/v1/tracks/trending?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!res.ok) return [];
      const payload = (await res.json()) as {
        data?: Array<{
          id?: string;
          title?: string;
          duration?: number;
          genre?: string;
          release_date?: string;
          permalink?: string;
          is_streamable?: boolean;
          artwork?: { '150x150'?: string; '480x480'?: string; '1000x1000'?: string };
          user?: { name?: string };
        }>;
      };
      return (payload.data || [])
        .filter((item) => item.id && item.title && item.is_streamable !== false && (item.duration ?? 0) >= 60)
        .slice(0, limit)
        .map(mapAudiusItem);
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  async function searchOpenverseJamendo(query: string, limit: number) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const params = new URLSearchParams({
        q: query,
        source: 'jamendo',
        page_size: String(Math.min(20, limit + 6)),
      });
      const res = await fetch(`https://api.openverse.org/v1/audio/?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!res.ok) return [];
      const payload = (await res.json()) as {
        results?: Array<{
          id?: string;
          title?: string;
          creator?: string;
          duration?: number;
          url?: string;
          thumbnail?: string;
          license?: string;
          license_url?: string;
          foreign_landing_url?: string;
          indexed_on?: string;
          genres?: string[];
          category?: string;
        }>;
      };
      const seen = new Set<string>();
      const out: Array<Record<string, unknown>> = [];
      for (const item of payload.results || []) {
        const audioUrl = safeHttpsUrl(item.url);
        if (!item.id || !item.title || !audioUrl) continue;
        const durSec = Math.round((item.duration || 0) / 1000);
        if (durSec > 0 && durSec < 45) continue;
        const title = cleanTrackTitle(item.title) || item.title.slice(0, 120);
        const normKey = title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 28);
        if (normKey && seen.has(normKey)) continue;
        if (normKey) seen.add(normKey);
        const licShort = item.license ? `CC ${item.license.toUpperCase()}` : 'CC Licensed';
        const thumbUrl = safeHttpsUrl(item.thumbnail) || `https://api.openverse.org/v1/audio/${encodeURIComponent(item.id)}/thumb/`;
        out.push({
          id: `ov_${item.id}`,
          source: 'openverse' as const,
          sourceTrackId: item.id,
          title,
          artist: String(item.creator || 'Independent Artist').slice(0, 100),
          album: String(item.genres?.[0] || item.category || 'Open Studio Release').slice(0, 80),
          coverUrl: thumbUrl,
          durationSec: durSec || 180,
          audioUrl,
          isFullTrack: true,
          genre: String(item.genres?.[0] || 'Creative Commons').slice(0, 50),
          year: item.indexed_on ? String(item.indexed_on).slice(0, 4) : '',
          releaseDate: item.indexed_on ? String(item.indexed_on).slice(0, 10) : '',
          licenseLabel: `Full Song · ${licShort}`,
          externalUrl: safeHttpsUrl(item.foreign_landing_url) || 'https://openverse.org',
        });
        if (out.length >= limit) break;
      }
      return out;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  async function searchItunesUnified(query: string, limit: number, country = 'IN') {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const params = new URLSearchParams({
        term: query,
        entity: 'song',
        country,
        limit: String(Math.min(20, limit)),
      });
      const res = await fetch(`https://itunes.apple.com/search?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!res.ok) return [];
      const payload = (await res.json()) as {
        results?: Array<{
          trackId?: number;
          trackName?: string;
          artistName?: string;
          collectionName?: string;
          artworkUrl100?: string;
          trackTimeMillis?: number;
          previewUrl?: string;
          trackViewUrl?: string;
          releaseDate?: string;
          primaryGenreName?: string;
        }>;
      };
      return (payload.results || [])
        .filter((item) => item.trackId && item.trackName)
        .map((item) => {
          const hiRes = item.artworkUrl100
            ? item.artworkUrl100.replace(/100x100bb/i, '600x600bb')
            : '';
          return {
            id: `it_${item.trackId}`,
            source: 'itunes' as const,
            sourceTrackId: String(item.trackId),
            title: String(item.trackName).slice(0, 140),
            artist: String(item.artistName || 'Artist').slice(0, 100),
            album: String(item.collectionName || 'Single').slice(0, 100),
            coverUrl: safeHttpsUrl(hiRes) || safeHttpsUrl(item.artworkUrl100) || '',
            durationSec: Math.round((item.trackTimeMillis || 0) / 1000) || 180,
            audioUrl: safeHttpsUrl(item.previewUrl),
            isFullTrack: false,
            genre: String(item.primaryGenreName || 'Bollywood / Pop').slice(0, 50),
            year: item.releaseDate ? String(item.releaseDate).slice(0, 4) : '',
            licenseLabel: 'Official 30s Preview',
            externalUrl: safeHttpsUrl(item.trackViewUrl) || 'https://music.apple.com',
          };
        });
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  async function searchArchiveQuick(query: string, limit: number, sortField: 'downloads desc' | 'publicdate desc' = 'downloads desc') {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const cleanQ = query.replace(/["()\\/:*?]/g, ' ').trim();
      const qClause = cleanQ
        ? `(title:(${cleanQ}) OR creator:(${cleanQ}) OR "${cleanQ}")`
        : '(subject:(music OR song OR pop OR electronic OR indie OR acoustic OR jazz))';
      const params = new URLSearchParams({
        q: `mediatype:audio AND -collection:(librivoxaudio OR podcasts OR radio OR spokenword) AND (licenseurl:*creativecommons* OR licenseurl:*publicdomain* OR licenseurl:*zero*) AND ${qClause}`,
        output: 'json',
        rows: String(Math.min(12, limit + 5)),
        page: '1',
        'sort[]': sortField,
      });
      ['identifier', 'title', 'creator', 'year', 'publicdate', 'licenseurl'].forEach((f) => params.append('fl[]', f));
      const res = await fetch(`https://archive.org/advancedsearch.php?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!res.ok) return [];
      const data = (await res.json()) as {
        response?: {
          docs?: Array<{
            identifier?: string;
            title?: string | string[];
            creator?: string | string[];
            year?: string | number;
            publicdate?: string;
            licenseurl?: string | string[];
          }>;
        };
      };
      const docs = (data.response?.docs || []).filter(
        (d) => d.identifier && ARCHIVE_ID_REGEX.test(d.identifier) && isLegalLicenseUrl(normalizeLicenseUrl(d.licenseurl))
      );
      const settled = await Promise.allSettled(
        docs.slice(0, Math.min(8, limit)).map(async (doc) => {
          const id = doc.identifier!;
          const meta = await fetchArchiveMetadata(id, 3200);
          if (!meta || !meta.files) return null;
          const licUrl = normalizeLicenseUrl(meta.metadata?.licenseurl) || normalizeLicenseUrl(doc.licenseurl);
          if (!isLegalLicenseUrl(licUrl)) return null;
          const playable = filterPlayableArchiveFiles(meta.files);
          if (playable.length === 0) return null;
          const file = playable.find((f) => parseArchiveDuration(f.length) >= 45) || playable[0];
          const dur = parseArchiveDuration(file.length);
          if (dur > 0 && dur < 45) return null;
          const title = pickArchiveString(meta.metadata?.title) || pickArchiveString(doc.title) || file.title || id;
          return {
            id: `ia_${id}`,
            source: 'archive' as const,
            sourceTrackId: id,
            title: cleanTrackTitle(title) || title.slice(0, 140),
            artist: (pickArchiveString(meta.metadata?.creator) || pickArchiveString(doc.creator) || 'Archive Artist').slice(0, 100),
            album: title.slice(0, 100),
            coverUrl: `https://archive.org/services/img/${encodeURIComponent(id)}`,
            durationSec: dur || 180,
            audioUrl: buildArchiveDownloadUrl(id, file.name!),
            isFullTrack: true,
            genre: formatLicenseLabel(licUrl),
            year: doc.year ? String(doc.year).slice(0, 4) : (doc.publicdate ? String(doc.publicdate).slice(0, 4) : ''),
            releaseDate: doc.publicdate ? String(doc.publicdate).slice(0, 10) : '',
            licenseLabel: `Full Song · ${formatLicenseLabel(licUrl)}`,
            externalUrl: `https://archive.org/details/${encodeURIComponent(id)}`,
          };
        })
      );
      return settled
        .filter((r): r is PromiseFulfilledResult<NonNullable<typeof r extends PromiseFulfilledResult<infer T> ? T : never>> => r.status === 'fulfilled' && r.value !== null)
        .map((r) => r.value);
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  const RELATED_QUERY_HINTS: Record<string, string[]> = {
    sad: ['melancholy', 'acoustic'],
    love: ['romantic', 'heart'],
    hindi: ['bollywood', 'indian'],
    bollywood: ['hindi', 'indian'],
    punjabi: ['desi', 'bhangra'],
    party: ['dance', 'electronic'],
    dj: ['remix', 'club'],
    study: ['lofi', 'chill'],
    sleep: ['ambient', 'calm'],
    gym: ['workout', 'bass'],
    workout: ['energy', 'electronic'],
    rain: ['lofi', 'piano'],
    night: ['chill', 'ambient'],
    romantic: ['love', 'acoustic'],
    bhajan: ['devotional', 'mantra'],
    rap: ['hip hop', 'beats'],
    arijit: ['arijit singh', 'bollywood'],
    darshan: ['darshan raval', 'hindi'],
  };

  function expandRelatedTerms(raw: string): string[] {
    const clean = raw.toLowerCase().trim();
    const out: string[] = [];
    for (const [key, hints] of Object.entries(RELATED_QUERY_HINTS)) {
      if (clean.includes(key) || key.startsWith(clean) && clean.length >= 3) {
        out.push(...hints);
      }
    }
    const parts = clean.split(/\s+/).filter((p) => p.length >= 2);
    if (parts.length > 1) {
      out.push(parts[0], parts[parts.length - 1]);
    }
    return Array.from(new Set(out)).filter((t) => t !== clean).slice(0, 2);
  }

  function scoreTrackMatch(track: Record<string, unknown>, query: string): number {
    const q = query.toLowerCase().trim();
    const title = String(track.title || '').toLowerCase();
    const artist = String(track.artist || '').toLowerCase();
    const genre = String(track.genre || '').toLowerCase();
    let score = 0;
    if (title === q) score += 100;
    else if (title.startsWith(q)) score += 70;
    else if (title.includes(q)) score += 50;
    if (artist.includes(q)) score += 40;
    if (genre.includes(q)) score += 20;
    for (const tok of q.split(/\s+/).filter((t) => t.length >= 2)) {
      if (title.includes(tok)) score += 15;
      if (artist.includes(tok)) score += 10;
    }
    return score;
  }

  const unifiedSearchSchema = z.object({
    q: z.string().trim().min(1).max(120),
    source: z.enum(['all', 'audius', 'openverse', 'itunes', 'archive']).optional().default('all'),
    limit: z.coerce.number().int().min(1).max(30).optional().default(20),
    country: z.string().trim().max(4).optional().default('IN'),
  });

  app.get('/api/music/search', async (req: Request, res: Response) => {
    const parsed = unifiedSearchSchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter at least 1 character to search songs.' });
      return;
    }
    const { q, source, limit, country } = parsed.data;

    const tasks: Array<Promise<Array<Record<string, unknown>>>> = [];
    const sourcesUsed: string[] = [];

    // Default ('all') aggregates 3 free, legal FULL-SONG catalogs:
    // Audius (full streams) + Openverse/Jamendo (CC studio MP3s) + Internet Archive (PD/CC full MP3s).
    // Official 30s clips are strictly opt-in under source=itunes.
    if (source === 'all' || source === 'audius') {
      sourcesUsed.push('audius');
      tasks.push(searchAudiusCatalog(q, source === 'all' ? Math.ceil(limit * 0.65) : limit));
    }
    if (source === 'all' || source === 'openverse') {
      sourcesUsed.push('openverse');
      tasks.push(searchOpenverseJamendo(q, source === 'all' ? Math.max(6, Math.ceil(limit * 0.5)) : limit));
    }
    if (source === 'all' || source === 'archive') {
      sourcesUsed.push('archive');
      tasks.push(searchArchiveQuick(q, source === 'all' ? Math.max(4, Math.floor(limit / 3)) : limit));
    }
    if (source === 'itunes') {
      sourcesUsed.push('itunes');
      tasks.push(searchItunesUnified(q, limit, country.toUpperCase()));
    }

    const settled = await Promise.allSettled(tasks);
    const groups = settled.map((s) => (s.status === 'fulfilled' ? s.value : []));

    // Interleave full-song sources so users get rich variety across global open catalogs
    const merged: Array<Record<string, unknown>> = [];
    const seen = new Set<string>();
    const addUnique = (items: Array<Record<string, unknown>>) => {
      for (const track of items) {
        if (merged.length >= limit) break;
        const id = String(track.id || '');
        if (id && !seen.has(id)) {
          seen.add(id);
          merged.push(track);
        }
      }
    };

    const maxLen = Math.max(0, ...groups.map((g) => g.length));
    for (let i = 0; i < maxLen && merged.length < limit; i++) {
      for (const grp of groups) {
        const track = grp[i];
        if (!track || merged.length >= limit) continue;
        const id = String(track.id || '');
        if (id && !seen.has(id)) {
          seen.add(id);
          merged.push(track);
        }
      }
    }

    // Broad related-song expansion so even partial/loose queries return rich results
    let relatedUsed = false;
    if (source !== 'itunes' && merged.length < Math.min(limit, 12)) {
      const hints = expandRelatedTerms(q);
      const fallbackTerms = hints.length > 0 ? hints : [q.slice(0, Math.max(2, q.length - 1))];
      const extraTasks: Array<Promise<Array<Record<string, unknown>>>> = [];
      for (const term of fallbackTerms.slice(0, 2)) {
        if (term.length < 2) continue;
        relatedUsed = true;
        extraTasks.push(searchAudiusCatalog(term, 10));
        extraTasks.push(searchOpenverseJamendo(term, 6));
      }
      if (extraTasks.length > 0) {
        const extraSettled = await Promise.allSettled(extraTasks);
        for (const s of extraSettled) {
          if (s.status === 'fulfilled') addUnique(s.value);
        }
      }
    }

    // Sort by relevance so exact/partial matches always lead related tracks
    merged.sort((a, b) => scoreTrackMatch(b, q) - scoreTrackMatch(a, q));

    res.json({ tracks: merged.slice(0, limit), query: q, sourcesUsed, relatedUsed });
  });

  // Auto-updating New Releases cache (refreshes every 5 minutes or on ?force=1)
  const NEW_RELEASES_TTL_MS = 60 * 1000;
  let newReleasesCache: {
    tracks: Array<Record<string, unknown>>;
    lastUpdated: string;
    expiresAt: number;
    sources: string[];
  } | null = null;

  app.get('/api/music/new-releases', async (req: Request, res: Response) => {
    const force = req.query.force === '1';
    const limit = Math.min(24, Math.max(4, Number(req.query.limit) || 12));

    if (!force && newReleasesCache && Date.now() < newReleasesCache.expiresAt) {
      res.json({
        tracks: newReleasesCache.tracks.slice(0, limit),
        lastUpdated: newReleasesCache.lastUpdated,
        nextRefreshInSec: Math.max(0, Math.round((newReleasesCache.expiresAt - Date.now()) / 1000)),
        sources: newReleasesCache.sources,
      });
      return;
    }

    const [globalWeek, popWeek, electronicWeek, archiveRecent, openverseFresh] = await Promise.allSettled([
      fetchAudiusTrending(8, 'week'),
      fetchAudiusTrending(6, 'week', 'Pop'),
      fetchAudiusTrending(6, 'week', 'Electronic'),
      searchArchiveQuick('', 6, 'publicdate desc'),
      searchOpenverseJamendo('pop', 8),
    ]);

    // Sort Audius & Archive newest-first individually, then interleave all 3 sources so row 1 shows fresh variety
    const sortNewest = (arr: Array<Record<string, unknown>>) =>
      [...arr].sort((a, b) => String(b.releaseDate || '').localeCompare(String(a.releaseDate || '')));

    const buckets = [
      sortNewest(globalWeek.status === 'fulfilled' ? globalWeek.value : []),
      sortNewest(popWeek.status === 'fulfilled' ? popWeek.value : []),
      openverseFresh.status === 'fulfilled' ? openverseFresh.value : [],
      sortNewest(archiveRecent.status === 'fulfilled' ? archiveRecent.value : []),
      sortNewest(electronicWeek.status === 'fulfilled' ? electronicWeek.value : []),
    ];

    const seen = new Set<string>();
    const combined: Array<Record<string, unknown>> = [];
    const maxLen = Math.max(0, ...buckets.map((b) => b.length));
    for (let i = 0; i < maxLen && combined.length < 24; i++) {
      for (const b of buckets) {
        const t = b[i];
        if (!t) continue;
        const id = String(t.id || '');
        const normTitle = String(t.title || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 26);
        if (seen.has(id) || (normTitle && seen.has(normTitle))) continue;
        seen.add(id);
        if (normTitle) seen.add(normTitle);
        combined.push(t);
        if (combined.length >= 24) break;
      }
    }

    const now = new Date();
    const sources = ['audius', 'openverse', 'archive'];
    newReleasesCache = {
      tracks: combined,
      lastUpdated: now.toISOString(),
      expiresAt: now.getTime() + NEW_RELEASES_TTL_MS,
      sources,
    };

    res.json({
      tracks: combined.slice(0, limit),
      lastUpdated: newReleasesCache.lastUpdated,
      nextRefreshInSec: Math.round(NEW_RELEASES_TTL_MS / 1000),
      sources,
    });
  });

  app.get('/api/music/trending', async (req: Request, res: Response) => {
    const artist = String(req.query.artist || '').trim().slice(0, 80);
    const limit = Math.min(12, Math.max(2, Number(req.query.limit) || 8));

    if (!artist || artist.toLowerCase() === 'global' || artist.toLowerCase() === 'worldwide') {
      const globalFull = await fetchAudiusTrending(limit, 'week');
      res.json({ artist: 'Worldwide', tracks: globalFull });
      return;
    }

    if (artist.toLowerCase() === 'openverse' || artist.toLowerCase() === 'studio') {
      const studioFull = await searchOpenverseJamendo('chill', limit);
      res.json({ artist: 'Open Studio CC', tracks: studioFull });
      return;
    }

    // Strictly FULL-LENGTH songs (Audius + Openverse + Internet Archive fallback) — zero 30s previews
    const audiusFull = await searchAudiusCatalog(artist, limit);
    if (audiusFull.length >= limit) {
      res.json({ artist, tracks: audiusFull });
      return;
    }
    const [ovExtra, iaExtra] = await Promise.all([
      searchOpenverseJamendo(artist, Math.max(3, limit - audiusFull.length)),
      searchArchiveQuick(artist, Math.max(3, limit - audiusFull.length)),
    ]);
    const seen = new Set<string>(audiusFull.map((t) => t.id));
    const merged: Array<Record<string, unknown>> = [...audiusFull];
    for (const item of [...ovExtra, ...iaExtra]) {
      const id = String(item.id || '');
      if (id && !seen.has(id) && merged.length < limit) {
        seen.add(id);
        merged.push(item);
      }
    }
    res.json({ artist, tracks: merged.slice(0, limit) });
  });

  app.get('/api/music/stream/:source/:id', async (req: Request, res: Response) => {
    const source = String(req.params.source || '');
    const id = String(req.params.id || '').trim();

    if (source === 'audius') {
      if (!AUDIUS_ID_REGEX.test(id)) {
        res.status(400).json({ error: 'Invalid track id.' });
        return;
      }
      const streamUrl = `https://api.audius.co/v1/tracks/${encodeURIComponent(id)}/stream?app_name=sonara_ai`;
      res.json({ audioUrl: `${streamUrl}&_t=${Date.now()}`, source: 'audius', isFullTrack: true });
      return;
    }

    if (source === 'archive') {
      if (!ARCHIVE_ID_REGEX.test(id)) {
        res.status(400).json({ error: 'Invalid archive id.' });
        return;
      }
      const meta = await fetchArchiveMetadata(id, 4500);
      if (!meta?.files || !isLegalLicenseUrl(normalizeLicenseUrl(meta.metadata?.licenseurl))) {
        res.status(404).json({ error: 'Stream unavailable.' });
        return;
      }
      const playable = filterPlayableArchiveFiles(meta.files);
      if (playable.length === 0) {
        res.status(404).json({ error: 'No audio file found.' });
        return;
      }
      const file = playable.find((f) => parseArchiveDuration(f.length) >= 20) || playable[0];
      res.json({
        audioUrl: buildArchiveDownloadUrl(id, file.name!),
        source: 'archive',
        isFullTrack: true,
      });
      return;
    }

    res.status(400).json({ error: 'Unsupported refresh source.' });
  });

  // 0. Live Song Search (Spotify Web API primary, automatic iTunes public catalog fallback on 403/unconfigured)
  const spotifyQuerySchema = z.object({
    q: z.string().trim().min(1).max(120),
    limit: z.coerce.number().int().min(1).max(20).optional().default(12),
  });

  app.get('/api/spotify/search', async (req: Request, res: Response) => {
    const parsed = spotifyQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid song, artist, or album name.' });
      return;
    }

    let spotifyUnavailableReason = '';

    try {
      const token = await getSpotifyAccessToken();
      const params = new URLSearchParams({
        q: parsed.data.q,
        type: 'track',
        limit: String(parsed.data.limit),
      });

      const spRes = await fetch(`https://api.spotify.com/v1/search?${params.toString()}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (spRes.ok) {
        const payload = (await spRes.json()) as {
          tracks?: {
            total?: number;
            items?: Array<{
              id: string;
              name: string;
              duration_ms: number;
              popularity?: number;
              preview_url?: string | null;
              external_urls?: { spotify?: string };
              artists?: Array<{ name: string }>;
              album?: {
                name?: string;
                release_date?: string;
                images?: Array<{ url: string }>;
              };
            }>;
          };
        };

        const tracks = (payload.tracks?.items || []).map((item) => {
          const spUrl = safeHttpsUrl(item.external_urls?.spotify) || '';
          return {
            id: item.id,
            title: item.name,
            artist: (item.artists || []).map((a) => a.name).join(', ') || 'Unknown Artist',
            album: item.album?.name || 'Single',
            albumArt: safeHttpsUrl(item.album?.images?.[1]?.url ?? item.album?.images?.[0]?.url) || '',
            durationMs: item.duration_ms || 0,
            durationSec: Math.round((item.duration_ms || 0) / 1000),
            previewUrl: safeHttpsUrl(item.preview_url),
            spotifyUrl: spUrl,
            externalUrl: spUrl,
            source: 'spotify' as const,
            releaseDate: item.album?.release_date || '',
            popularity: item.popularity || 0,
          };
        });

        res.json({ tracks, total: payload.tracks?.total ?? tracks.length, source: 'spotify' });
        return;
      }

      if (spRes.status === 401) {
        cachedSpotifyToken = null;
      }

      const errText = await spRes.text();
      if (spRes.status === 403 && errText.toLowerCase().includes('premium')) {
        spotifyUnavailableReason =
          'Showing live catalog results with playable 30s previews. Spotify requires an active Premium plan on the app owner account for direct Spotify API searches.';
      } else {
        console.warn(`Spotify search returned ${spRes.status}: ${errText.slice(0, 140)}`);
        spotifyUnavailableReason =
          'Showing live catalog results with playable 30s previews while direct Spotify search is unavailable.';
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'SPOTIFY_NOT_CONFIGURED') {
        spotifyUnavailableReason =
          'Showing live catalog results with playable 30s previews.';
      } else {
        console.warn('Spotify search error, falling back to open catalog:', err);
        spotifyUnavailableReason =
          'Showing live catalog results with playable 30s previews while direct Spotify search is unavailable.';
      }
    }

    // Fallback to open iTunes Search API (free, no auth, real 30s audio previews)
    try {
      const fallback = await searchItunesCatalog(parsed.data.q, parsed.data.limit);
      res.json({
        tracks: fallback.tracks,
        total: fallback.total,
        source: 'itunes',
        notice: spotifyUnavailableReason || undefined,
      });
    } catch (fallbackErr) {
      console.error('Fallback music search error:', fallbackErr);
      res.status(502).json({
        error: fallbackErr instanceof Error ? fallbackErr.message : 'Unable to search songs right now.',
      });
    }
  });

  // 1. AI Music Discovery (Natural Language Search, Mood Match, Activity, Genre Radar)
  app.post('/api/ai/discover', async (req: Request, res: Response) => {
    const parsed = discoverSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid discovery request.', details: parsed.error.flatten() });
      return;
    }
    const { query, mood, activity, region, catalog } = parsed.data;
    try {
      const ai = getGeminiClient();
      const catalogText = catalog
        .map((t) => `${t.id} | "${t.title}" by ${t.artist} | Genre: ${t.genre} | Mood: ${t.mood} | Region: ${t.region || 'Global'} | ${t.bpm || 110} BPM`)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are the music curation engine for SONARA AI. Match the listener request against the provided catalog IDs only. Return concise, thoughtful music recommendations plus 3 genre discovery ideas. Never invent track IDs not in the catalog.',
        input: `Listener query: ${query}\nMood filter: ${mood || 'Any'}\nActivity: ${activity || 'Any'}\nRegion focus: ${region || 'Global'}\n\nAvailable Catalog:\n${catalogText}`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              matchedTrackIds: { type: 'array', items: { type: 'string' } },
              suggestedMood: { type: 'string' },
              genreDiscoveries: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    genre: { type: 'string' },
                    why: { type: 'string' },
                    vibeKeywords: { type: 'string' },
                  },
                  required: ['genre', 'why', 'vibeKeywords'],
                },
              },
            },
            required: ['summary', 'matchedTrackIds', 'suggestedMood', 'genreDiscoveries'],
          },
        },
      });

      const allowedIds = new Set(catalog.map((t) => t.id));
      const data = parseJsonSafe<{
        summary: string;
        matchedTrackIds: string[];
        suggestedMood: string;
        genreDiscoveries: Array<{ genre: string; why: string; vibeKeywords: string }>;
      }>(interaction.output_text, {
        summary: 'Curated tracks matching your query.',
        matchedTrackIds: [],
        suggestedMood: mood || 'Atmospheric',
        genreDiscoveries: [],
      });

      data.matchedTrackIds = data.matchedTrackIds.filter((id) => allowedIds.has(id));
      res.json(data);
    } catch (err) {
      const apiErr = extractApiError(err);
      res.status(apiErr.status).json({ error: apiErr.message });
    }
  });

  // 2. SONARA AI DJ (Multi-turn conversational assistant)
  app.post('/api/ai/dj', async (req: Request, res: Response) => {
    const parsed = djChatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid DJ chat message.' });
      return;
    }
    const { message, history = [], catalog } = parsed.data;
    try {
      const ai = getGeminiClient();
      const catalogText = catalog
        .map((t) => `${t.id}: "${t.title}" — ${t.artist} (${t.genre}, ${t.mood}, ${t.bpm || 110} BPM)`)
        .join('\n');

      const transcript = history
        .map((m) => `${m.role === 'user' ? 'Listener' : 'SONARA DJ'}: ${m.content}`)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are SONARA AI DJ, a refined, knowledgeable music curator and sonic host. Respond warmly and concisely in 2-4 sentences. Suggest specific tracks ONLY from the provided catalog IDs when recommending music. When the user asks for a playlist, set playlistTitle to a crisp evocative name.',
        input: `${transcript ? `Recent chat:\n${transcript}\n\n` : ''}Listener says: ${message}\n\nCatalog:\n${catalogText}`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reply: { type: 'string' },
              recommendedTrackIds: { type: 'array', items: { type: 'string' } },
              playlistTitle: { type: 'string' },
            },
            required: ['reply', 'recommendedTrackIds'],
          },
        },
      });

      const allowedIds = new Set(catalog.map((t) => t.id));
      const data = parseJsonSafe<{
        reply: string;
        recommendedTrackIds: string[];
        playlistTitle?: string;
      }>(interaction.output_text, {
        reply: 'Here is a sonic direction tailored to your mood.',
        recommendedTrackIds: [],
      });
      data.recommendedTrackIds = (data.recommendedTrackIds || []).filter((id) => allowedIds.has(id));
      res.json(data);
    } catch (err) {
      const apiErr = extractApiError(err);
      res.status(apiErr.status).json({ error: apiErr.message });
    }
  });

  // 3. AI Playlist Magic
  app.post('/api/ai/playlist', async (req: Request, res: Response) => {
    const parsed = playlistMagicSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid playlist prompt.' });
      return;
    }
    const { prompt, mood, catalog } = parsed.data;
    try {
      const ai = getGeminiClient();
      const catalogText = catalog
        .map((t) => `${t.id}: "${t.title}" — ${t.artist} (${t.genre}, ${t.mood}, ${t.bpm || 110} BPM)`)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You create cohesive playlists from the provided SONARA AI catalog. Select 4 to 8 tracks ONLY from the catalog IDs that flow well together in energy and mood.',
        input: `Playlist prompt: ${prompt}\nPreferred mood: ${mood || 'Match prompt'}\n\nCatalog:\n${catalogText}`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              description: { type: 'string' },
              mood: { type: 'string' },
              trackIds: { type: 'array', items: { type: 'string' } },
              flowNote: { type: 'string' },
            },
            required: ['name', 'description', 'mood', 'trackIds', 'flowNote'],
          },
        },
      });

      const allowedIds = new Set(catalog.map((t) => t.id));
      const data = parseJsonSafe<{
        name: string;
        description: string;
        mood: string;
        trackIds: string[];
        flowNote: string;
      }>(interaction.output_text, {
        name: 'SONARA Session',
        description: prompt,
        mood: mood || 'Atmospheric',
        trackIds: catalog.slice(0, 4).map((t) => t.id),
        flowNote: 'Balanced tempo progression.',
      });
      data.trackIds = (data.trackIds || []).filter((id) => allowedIds.has(id));
      res.json(data);
    } catch (err) {
      const apiErr = extractApiError(err);
      res.status(apiErr.status).json({ error: apiErr.message });
    }
  });

  // 4. AI Lyric Lab & Songwriting
  app.post('/api/ai/lyrics', async (req: Request, res: Response) => {
    const parsed = lyricsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid songwriting input.' });
      return;
    }
    const { topic, genre, mood, tempo, language, structure } = parsed.data;
    try {
      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are an accomplished international songwriter and lyricist. Write completely original, evocative lyrics with strong rhythm, natural phrasing, chord progression suggestions, and production notes.',
        input: `Write an original song.\nTheme/Topic: ${topic}\nGenre: ${genre}\nMood: ${mood}\nTempo: ${tempo}\nLanguage: ${language}\nStructure: ${structure || 'Verse 1, Chorus, Verse 2, Chorus, Bridge, Outro'}`,
        generation_config: { thinking_level: 'medium' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              keySignature: { type: 'string' },
              chordProgression: { type: 'string' },
              lyrics: { type: 'string' },
              productionNotes: { type: 'string' },
            },
            required: ['title', 'keySignature', 'chordProgression', 'lyrics', 'productionNotes'],
          },
        },
      });

      const data = parseJsonSafe(interaction.output_text, {
        title: 'Untitled Session',
        keySignature: 'A Minor',
        chordProgression: 'Am - F - C - G',
        lyrics: interaction.output_text || '',
        productionNotes: 'Layer soft reverb pads beneath the vocal lead.',
      });
      res.json(data);
    } catch (err) {
      const apiErr = extractApiError(err);
      res.status(apiErr.status).json({ error: apiErr.message });
    }
  });

  // 5. Music DNA Listening Personality Profile
  app.post('/api/ai/music-dna', async (req: Request, res: Response) => {
    const parsed = musicDnaSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid listening profile input.' });
      return;
    }
    const { favoriteGenres, recentTracks, topMoods, totalMinutes } = parsed.data;
    try {
      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You create insightful, editorial Music DNA listening personality profiles based on real listener history. Avoid generic fluff and numeric hype scores; use grounded musical language.',
        input: `Genres: ${favoriteGenres.join(', ') || 'Eclectic'}\nMoods: ${topMoods.join(', ') || 'Reflective'}\nRecent tracks: ${recentTracks.join('; ') || 'Exploring catalog'}\nMinutes listened: ${totalMinutes}`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              archetype: { type: 'string' },
              tagline: { type: 'string' },
              narrative: { type: 'string' },
              sonicTraits: { type: 'array', items: { type: 'string' } },
              nextFrontiers: { type: 'array', items: { type: 'string' } },
              dailyJourneyNote: { type: 'string' },
            },
            required: ['archetype', 'tagline', 'narrative', 'sonicTraits', 'nextFrontiers', 'dailyJourneyNote'],
          },
        },
      });
      res.json(
        parseJsonSafe(interaction.output_text, {
          archetype: 'Nocturnal Architect',
          tagline: 'Drawn to spacious textures and rhythmic restraint.',
          narrative: 'Your listening gravitates toward atmospheric arrangements that balance warmth and precision.',
          sonicTraits: ['Harmonic depth', 'Mid-tempo pulse', 'Textural layering'],
          nextFrontiers: ['Neo-classical electronics', 'Ambient Indian fusion', 'Minimalist dub'],
          dailyJourneyNote: 'Start with ambient acoustic textures before shifting to percussive electronica.',
        })
      );
    } catch (err) {
      const apiErr = extractApiError(err);
      res.status(apiErr.status).json({ error: apiErr.message });
    }
  });

  // 6. Real AI Music Generation via Lyria 4 (NEVER fakes output if API unavailable)
  app.post('/api/ai/music-generate', aiHeavyLimiter, async (req: Request, res: Response) => {
    const parsed = musicGenerateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid music generation prompt.', details: parsed.error.flatten() });
      return;
    }
    const { prompt, genre, mood, tempoBpm, instruments } = parsed.data;
    try {
      const mediaAi = getMediaBetaClient();
      const fullPrompt = `${prompt}. Style: ${genre}. Mood: ${mood}. Tempo: approximately ${tempoBpm} BPM. Featured instruments: ${instruments.join(', ') || 'synth pads, drums, bass'}. Clean studio master.`;

      const interaction = await mediaAi.interactions.create({
        model: 'lyria-4',
        input: fullPrompt,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({
          error: `Music model returned no audio payload (status: ${interaction.status ?? 'unknown'}).`,
        });
        return;
      }

      const mimeType = audio.mime_type || 'audio/mpeg';
      // Compact MP3 can be returned directly; larger WAVs are returned as raw base64 for client Blob conversion
      res.json({
        interactionId: interaction.id ?? '',
        mimeType,
        audioBase64: audio.data,
        lyrics: interaction.output_text ?? '',
        model: 'lyria-4',
      });
    } catch (err) {
      const apiErr = extractApiError(err);
      const hint =
        apiErr.status === 403 || apiErr.status === 404 || apiErr.status === 429
          ? ' Studio audio generation requires a billing-enabled API key.'
          : '';
      res.status(apiErr.status).json({
        error: `${apiErr.message}${hint}`,
        code: 'STUDIO_AUDIO_UNAVAILABLE',
      });
    }
  });

  // 6b. Payment Gateway Auto-Detection Status
  app.get('/api/payments/status', (_req: Request, res: Response) => {
    const keyId = process.env.RAZORPAY_KEY_ID?.trim() || '';
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
    const configured = Boolean(keyId && keySecret);
    res.json({
      configured,
      mode: configured
        ? keyId.startsWith('rzp_test_')
          ? 'razorpay_test'
          : 'razorpay_live'
        : 'upi_manual',
      keyId: configured ? keyId : undefined,
    });
  });

  // 7. Razorpay Sandbox Order Creation (Authoritative server-side pricing)
  app.post('/api/payments/razorpay/create-order', async (req: Request, res: Response) => {
    const parsed = razorpayOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid subscription plan selection.' });
      return;
    }

    const keyId = process.env.RAZORPAY_KEY_ID?.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!keyId || !keySecret) {
      res.status(503).json({
        error:
          'Razorpay Sandbox is not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Settings > Secrets to enable live test checkout. No payment was processed.',
        configured: false,
      });
      return;
    }

    const plan = PLAN_PRICING_INR[parsed.data.planId];
    const receipt = `sonara_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    try {
      const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: plan.amountPaise,
          currency: 'INR',
          receipt,
          notes: {
            planId: parsed.data.planId,
            userId: parsed.data.userId,
          },
        }),
      });

      if (!rzpRes.ok) {
        const errBody = await rzpRes.text();
        res.status(rzpRes.status).json({
          error: `Razorpay rejected order creation: ${errBody.slice(0, 200)}`,
        });
        return;
      }

      const order = (await rzpRes.json()) as { id: string; amount: number; currency: string };
      res.json({
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        keyId,
        planLabel: plan.label,
        credits: plan.credits,
        sandbox: keyId.startsWith('rzp_test_'),
      });
    } catch (err) {
      console.error('Razorpay order error:', err);
      res.status(502).json({ error: 'Unable to reach Razorpay API right now.' });
    }
  });

  // 8. Razorpay Server-Side Signature Verification (HMAC-SHA256 + timingSafeEqual)
  app.post('/api/payments/razorpay/verify', (req: Request, res: Response) => {
    const parsed = razorpayVerifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid payment verification payload.' });
      return;
    }

    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!keySecret) {
      res.status(503).json({ error: 'Razorpay verification secret is not configured.' });
      return;
    }

    const { planId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = parsed.data;
    const expected = crypto
      .createHmac('sha256', keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const expectedBuf = Buffer.from(expected, 'utf8');
    const actualBuf = Buffer.from(razorpay_signature, 'utf8');
    const valid = expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);

    if (!valid) {
      res.status(400).json({ verified: false, error: 'Invalid Razorpay payment signature.' });
      return;
    }

    const plan = PLAN_PRICING_INR[planId];
    res.json({
      verified: true,
      planId,
      planLabel: plan.label,
      amountInr: plan.amountPaise / 100,
      credits: plan.credits,
      paymentId: razorpay_payment_id,
      orderId: razorpay_order_id,
    });
  });

  // Google Search Console SEO files (dynamic host-aware robots.txt & sitemap.xml)
  const resolveSiteBaseUrl = (req: Request): string => {
    const configured = process.env.APP_URL?.trim();
    if (configured) return configured.replace(/\/+$/, '');
    const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'https';
    const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.get('host') || 'mit2411.github.io/SONARAAI';
    return `${proto}://${host}`;
  };

  app.get('/robots.txt', (req: Request, res: Response) => {
    const base = resolveSiteBaseUrl(req);
    res
      .type('text/plain')
      .send(`User-agent: *\nAllow: /\n\nSitemap: ${base}/sitemap.xml\n`);
  });

  app.get('/sitemap.xml', (req: Request, res: Response) => {
    const base = resolveSiteBaseUrl(req);
    const today = new Date().toISOString().slice(0, 10);
    res.type('application/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
        `  <url>\n` +
        `    <loc>${base}/</loc>\n` +
        `    <lastmod>${today}</lastmod>\n` +
        `    <changefreq>hourly</changefreq>\n` +
        `    <priority>1.0</priority>\n` +
        `  </url>\n` +
        `</urlset>\n`
    );
  });

  // Mount Vite dev middleware or production static assets
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SONARA AI server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
