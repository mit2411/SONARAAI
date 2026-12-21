import type { MusicSourceId, UnifiedMusicTrack, YouTubeVideoResult } from '../types/sonara';

const AUDIUS_API_BASE = 'https://api.audius.co/v1';
const AUDIUS_APP_NAME = 'SONARA_AI';

interface SearchResponse {
  tracks: UnifiedMusicTrack[];
  relatedUsed?: boolean;
  directClient?: boolean;
}

interface YouTubeResponse {
  configured: boolean;
  videos: YouTubeVideoResult[];
  query: string;
  externalSearchUrl: string;
  embedSearchUrl: string;
}

let cachedBackendAvailable: boolean | null = null;

function isJsonResponse(res: Response): boolean {
  const ct = res.headers.get('content-type') || '';
  return res.ok && ct.toLowerCase().includes('application/json');
}

function decodeHtml(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

const searchCache = new Map<string, { at: number; data: SearchResponse }>();
const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;

export function buildYouTubeSearchEmbedUrl(query: string): string {
  const clean = query.trim() || 'top music videos';
  return `https://www.youtube-nocookie.com/embed?listType=search&list=${encodeURIComponent(clean)}&rel=0&modestbranding=1&playsinline=1`;
}

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\s]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function scoreTrackRelevance(track: UnifiedMusicTrack, rawQuery: string): number {
  const q = normalizeText(rawQuery);
  if (!q) return 0;
  const title = normalizeText(track.title);
  const artist = normalizeText(track.artist);
  const haystack = `${title} ${artist}`;
  const tokens = q.split(' ').filter((w) => w.length >= 2);

  let score = 0;
  if (title === q) score += 120;
  else if (title.startsWith(q)) score += 90;
  else if (title.includes(q)) score += 70;
  if (artist === q) score += 85;
  else if (artist.includes(q)) score += 55;

  if (tokens.length > 0) {
    let matched = 0;
    for (const token of tokens) {
      if (title.includes(token)) {
        score += 20;
        matched++;
      } else if (artist.includes(token)) {
        score += 14;
        matched++;
      } else if (haystack.includes(token)) {
        score += 8;
        matched++;
      }
    }
    if (matched === tokens.length) score += 35;
  }

  // Slight boost to full-length free streams when relevance is close
  if (track.isFullTrack) score += 12;
  if (track.coverUrl) score += 4;
  if (/\bringtone\b/i.test(track.title)) score -= 80;
  return score;
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch(() => {
        clearTimeout(timer);
        resolve(fallback);
      });
  });
}

export function buildYouTubeMusicUrl(query: string): string {
  return `https://music.youtube.com/search?q=${encodeURIComponent(query.trim() || 'music')}`;
}

interface AudiusTrack {
  id: string;
  title?: string;
  genre?: string;
  duration?: number;
  release_date?: string;
  artwork?: { '150x150'?: string; '480x480'?: string; '1000x1000'?: string };
  user?: { name?: string; handle?: string };
  permalink?: string;
  is_streamable?: boolean;
}

function mapAudiusTrack(t: AudiusTrack): UnifiedMusicTrack | null {
  if (!t?.id || !t.title || t.is_streamable === false) return null;
  const cover =
    t.artwork?.['480x480'] || t.artwork?.['1000x1000'] || t.artwork?.['150x150'] || '';
  const year = t.release_date ? String(t.release_date).slice(0, 4) : '';
  return {
    id: `au_${t.id}`,
    source: 'audius',
    sourceTrackId: t.id,
    title: decodeHtml(t.title),
    artist: decodeHtml(t.user?.name || t.user?.handle || 'Independent Artist'),
    album: 'Audius Release',
    coverUrl: cover,
    durationSec: Number.isFinite(t.duration) && (t.duration || 0) > 0 ? Math.round(t.duration!) : 180,
    audioUrl: `${AUDIUS_API_BASE}/tracks/${encodeURIComponent(t.id)}/stream?app_name=${AUDIUS_APP_NAME}`,
    isFullTrack: true,
    genre: t.genre || 'Music',
    year,
    releaseDate: t.release_date ? String(t.release_date).slice(0, 10) : undefined,
    licenseLabel: 'Audius Free Full Stream',
    externalUrl: t.permalink ? `https://audius.co${t.permalink}` : 'https://audius.co',
  };
}

interface ItunesResult {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
  primaryGenreName?: string;
  releaseDate?: string;
  trackViewUrl?: string;
}

function mapItunesTrack(t: ItunesResult): UnifiedMusicTrack | null {
  if (!t?.trackId || !t.trackName || !t.previewUrl) return null;
  const cover = (t.artworkUrl100 || '').replace('100x100bb', '600x600bb');
  const year = t.releaseDate ? t.releaseDate.slice(0, 4) : '';
  return {
    id: `it_${t.trackId}`,
    source: 'itunes',
    sourceTrackId: String(t.trackId),
    title: decodeHtml(t.trackName),
    artist: decodeHtml(t.artistName || 'Artist'),
    album: decodeHtml(t.collectionName || 'Single'),
    coverUrl: cover,
    durationSec: 30,
    audioUrl: t.previewUrl,
    isFullTrack: false,
    genre: t.primaryGenreName || 'Music',
    year,
    releaseDate: t.releaseDate ? t.releaseDate.slice(0, 10) : undefined,
    licenseLabel: 'Official 30s Preview (iTunes)',
    externalUrl: t.trackViewUrl || 'https://music.apple.com',
  };
}

async function fetchAudiusSearch(
  query: string,
  limit: number,
  signal?: AbortSignal
): Promise<UnifiedMusicTrack[]> {
  try {
    const res = await fetch(
      `${AUDIUS_API_BASE}/tracks/search?query=${encodeURIComponent(query)}&limit=${limit}&app_name=${AUDIUS_APP_NAME}`,
      { signal }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { data?: AudiusTrack[] };
    return (data.data || [])
      .map(mapAudiusTrack)
      .filter((t): t is UnifiedMusicTrack => Boolean(t));
  } catch {
    return [];
  }
}

async function fetchAudiusTrending(
  limit: number,
  signal?: AbortSignal
): Promise<UnifiedMusicTrack[]> {
  try {
    const res = await fetch(
      `${AUDIUS_API_BASE}/tracks/trending?time=week&limit=${limit}&app_name=${AUDIUS_APP_NAME}`,
      { signal }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { data?: AudiusTrack[] };
    return (data.data || [])
      .map(mapAudiusTrack)
      .filter((t): t is UnifiedMusicTrack => Boolean(t));
  } catch {
    return [];
  }
}

async function fetchItunesSearch(
  query: string,
  limit: number,
  country = 'IN',
  signal?: AbortSignal
): Promise<UnifiedMusicTrack[]> {
  try {
    const res = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&country=${encodeURIComponent(country)}&limit=${limit}`,
      { signal }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: ItunesResult[] };
    return (data.results || [])
      .map(mapItunesTrack)
      .filter((t): t is UnifiedMusicTrack => Boolean(t));
  } catch {
    return [];
  }
}

interface ArchiveDoc {
  identifier?: string;
  title?: string | string[];
  creator?: string | string[];
  year?: string | number;
  subject?: string | string[];
}

async function resolveArchiveAudioUrl(
  identifier: string,
  signal?: AbortSignal
): Promise<string | null> {
  try {
    const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}`, {
      signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      files?: Array<{ name?: string; format?: string }>;
    };
    const mp3 = (data.files || []).find(
      (f) => f.name && f.name.toLowerCase().endsWith('.mp3') && !f.name.startsWith('_')
    );
    if (!mp3?.name) return null;
    return `https://archive.org/download/${encodeURIComponent(identifier)}/${encodeURIComponent(mp3.name).replace(/%2F/g, '/')}`;
  } catch {
    return null;
  }
}

async function fetchArchiveSearch(
  query: string,
  limit: number,
  signal?: AbortSignal
): Promise<UnifiedMusicTrack[]> {
  try {
    const clean = query.replace(/["'()]/g, ' ').trim();
    if (!clean) return [];
    const q = `mediatype:audio AND (title:(${clean}) OR creator:(${clean}))`;
    const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=year&fl[]=subject&rows=${Math.min(limit, 8)}&output=json`;
    const res = await fetch(url, { signal });
    if (!res.ok) return [];
    const data = (await res.json()) as { response?: { docs?: ArchiveDoc[] } };
    const docs = (data.response?.docs || []).filter((d) => Boolean(d.identifier));
    const resolved = await Promise.all(
      docs.slice(0, 5).map(async (d): Promise<UnifiedMusicTrack | null> => {
        const id = d.identifier!;
        const audioUrl = await resolveArchiveAudioUrl(id, signal);
        if (!audioUrl) return null;
        const titleRaw = Array.isArray(d.title) ? d.title[0] : d.title;
        const creatorRaw = Array.isArray(d.creator) ? d.creator[0] : d.creator;
        const genreRaw = Array.isArray(d.subject) ? d.subject[0] : d.subject;
        return {
          id: `ia_${id}`,
          source: 'archive',
          sourceTrackId: id,
          title: decodeHtml(String(titleRaw || id)),
          artist: decodeHtml(String(creatorRaw || 'Archive Artist')),
          album: 'Internet Archive',
          coverUrl: `https://archive.org/services/img/${encodeURIComponent(id)}`,
          durationSec: 210,
          audioUrl,
          isFullTrack: true,
          genre: genreRaw ? String(genreRaw).slice(0, 32) : 'Public Domain',
          year: d.year ? String(d.year).slice(0, 4) : '',
          licenseLabel: 'Internet Archive PD/CC',
          externalUrl: `https://archive.org/details/${encodeURIComponent(id)}`,
        };
      })
    );
    return resolved.filter((t): t is UnifiedMusicTrack => Boolean(t));
  } catch {
    return [];
  }
}

export async function searchMusicUnified(options: {
  query: string;
  source?: MusicSourceId;
  limit?: number;
  country?: string;
  signal?: AbortSignal;
}): Promise<SearchResponse> {
  const { query, source = 'all', limit = 18, country = 'IN', signal } = options;
  const trimmed = query.trim();
  if (!trimmed) return { tracks: [] };

  // Instant 0ms cache hit for repeated or backspaced queries
  const cacheKey = `${source}|${country}|${limit}|${trimmed.toLowerCase()}`;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.at < SEARCH_CACHE_TTL_MS) {
    return cached.data;
  }

  // 1) Try backend Express API when available (skip immediately if previously 404 on static host)
  if (cachedBackendAvailable !== false) {
    try {
      const params = new URLSearchParams({
        q: trimmed,
        source,
        limit: String(limit),
        country,
      });
      const res = await withTimeout(
        fetch(`/api/music/search?${params.toString()}`, { signal }),
        3500,
        null as unknown as Response
      );
      if (res && isJsonResponse(res)) {
        cachedBackendAvailable = true;
        const data = (await res.json()) as SearchResponse;
        if (Array.isArray(data.tracks) && data.tracks.length > 0) {
          const ranked = [...data.tracks].sort(
            (a, b) => scoreTrackRelevance(b, trimmed) - scoreTrackRelevance(a, trimmed)
          );
          const payload = { ...data, tracks: ranked };
          searchCache.set(cacheKey, { at: Date.now(), data: payload });
          return payload;
        }
      } else if (
        res &&
        (res.status === 404 || (res.headers.get('content-type') || '').includes('text/html'))
      ) {
        cachedBackendAvailable = false;
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') throw err;
    }
  }

  // 2) Direct fast browser CORS music search (works 100% on GitHub Pages & any static host)
  const wantsAudius = source === 'all' || source === 'audius' || source === 'openverse';
  const wantsArchive = source === 'all' || source === 'archive';
  const wantsItunes = source === 'all' || source === 'itunes';

  const [audius, itunes, archive] = await Promise.all([
    wantsAudius
      ? withTimeout(fetchAudiusSearch(trimmed, Math.min(limit, 16), signal), 3200, [])
      : Promise.resolve([]),
    wantsItunes
      ? withTimeout(fetchItunesSearch(trimmed, Math.min(limit, 16), country, signal), 3200, [])
      : Promise.resolve([]),
    wantsArchive
      ? withTimeout(
          fetchArchiveSearch(trimmed, source === 'archive' ? Math.min(limit, 10) : 5, signal),
          source === 'archive' ? 3500 : 1800,
          []
        )
      : Promise.resolve([]),
  ]);

  let relatedUsed = false;
  let extraAudius: UnifiedMusicTrack[] = [];
  let extraItunes: UnifiedMusicTrack[] = [];

  // Multi-word / typo fallback: if fewer than 4 matches came back, retry using core keyword
  if (audius.length + itunes.length + archive.length < 4) {
    const words = normalizeText(trimmed)
      .split(' ')
      .filter((w) => w.length >= 3);
    const fallbackQuery = words.length > 1 ? words[0] : '';
    if (fallbackQuery) {
      relatedUsed = true;
      [extraAudius, extraItunes] = await Promise.all([
        wantsAudius ? withTimeout(fetchAudiusSearch(fallbackQuery, 8, signal), 2500, []) : Promise.resolve([]),
        wantsItunes ? withTimeout(fetchItunesSearch(fallbackQuery, 8, country, signal), 2500, []) : Promise.resolve([]),
      ]);
    }
  }

  // Deduplicate identical titles (prevents duplicate Audius re-uploads) and rank by relevance
  const seen = new Set<string>();
  const allCandidates: UnifiedMusicTrack[] = [];
  for (const item of [...itunes, ...audius, ...archive, ...extraAudius, ...extraItunes]) {
    const normTitle = normalizeText(item.title);
    const key = item.source === 'itunes' ? `it__${normTitle}__${normalizeText(item.artist)}` : `t__${normTitle}`;
    if (!normTitle || seen.has(key)) continue;
    seen.add(key);
    allCandidates.push(item);
  }

  allCandidates.sort((a, b) => scoreTrackRelevance(b, trimmed) - scoreTrackRelevance(a, trimmed));

  const payload: SearchResponse = {
    tracks: allCandidates.slice(0, limit),
    relatedUsed: relatedUsed || (allCandidates.length > 0 && audius.length === 0 && archive.length === 0),
    directClient: true,
  };

  if (payload.tracks.length > 0) {
    searchCache.set(cacheKey, { at: Date.now(), data: payload });
  }
  return payload;
}

export async function fetchTrendingFeed(
  artist: string,
  limit = 8,
  signal?: AbortSignal
): Promise<UnifiedMusicTrack[]> {
  if (cachedBackendAvailable !== false) {
    try {
      const res = await fetch(
        `/api/music/trending?artist=${encodeURIComponent(artist)}&limit=${limit}`,
        { signal }
      );
      if (isJsonResponse(res)) {
        cachedBackendAvailable = true;
        const data = (await res.json()) as { tracks?: UnifiedMusicTrack[] };
        if (Array.isArray(data.tracks) && data.tracks.length > 0) {
          return data.tracks;
        }
      } else if (res.status === 404 || (res.headers.get('content-type') || '').includes('text/html')) {
        cachedBackendAvailable = false;
      }
    } catch {
      // fall through to direct browser CORS
    }
  }

  const key = artist.toLowerCase();
  if (key === 'worldwide' || key === 'openverse') {
    const trend = await fetchAudiusTrending(limit + 4, signal);
    return key === 'openverse' ? trend.slice(Math.min(4, trend.length)) : trend.slice(0, limit);
  }
  const [audius, itunes] = await Promise.all([
    fetchAudiusSearch(artist, 4, signal),
    fetchItunesSearch(artist, limit, 'IN', signal),
  ]);
  return [...audius, ...itunes].slice(0, limit);
}

export async function fetchNewReleasesFeed(
  limit = 8,
  force = false,
  signal?: AbortSignal
): Promise<{ tracks: UnifiedMusicTrack[]; lastUpdated: string }> {
  if (cachedBackendAvailable !== false) {
    try {
      const url = `/api/music/new-releases?limit=${limit}${force ? '&force=1' : ''}`;
      const res = await fetch(url, { signal });
      if (isJsonResponse(res)) {
        cachedBackendAvailable = true;
        const data = (await res.json()) as { tracks?: UnifiedMusicTrack[]; lastUpdated?: string };
        if (Array.isArray(data.tracks) && data.tracks.length > 0) {
          return {
            tracks: data.tracks,
            lastUpdated: data.lastUpdated || new Date().toISOString(),
          };
        }
      } else if (res.status === 404 || (res.headers.get('content-type') || '').includes('text/html')) {
        cachedBackendAvailable = false;
      }
    } catch {
      // fall through to direct browser CORS
    }
  }

  const [trend, bollywood] = await Promise.all([
    fetchAudiusTrending(Math.ceil(limit / 2) + 2, signal),
    fetchItunesSearch('latest hindi songs 2025', Math.ceil(limit / 2) + 2, 'IN', signal),
  ]);
  const mixed = [...trend.slice(0, 4), ...bollywood.slice(0, 4)].slice(0, limit);
  return { tracks: mixed, lastUpdated: new Date().toISOString() };
}

export async function searchYouTubeUnified(
  query: string,
  limit = 6,
  signal?: AbortSignal
): Promise<YouTubeResponse> {
  const clean = query.trim();
  const externalSearchUrl = buildYouTubeMusicUrl(clean);
  const embedSearchUrl = buildYouTubeSearchEmbedUrl(clean);

  if (!clean) {
    return {
      configured: false,
      videos: [],
      query: '',
      externalSearchUrl,
      embedSearchUrl,
    };
  }

  if (cachedBackendAvailable !== false) {
    try {
      const res = await fetch(
        `/api/youtube/search?q=${encodeURIComponent(clean)}&limit=${limit}`,
        { signal }
      );
      if (isJsonResponse(res)) {
        cachedBackendAvailable = true;
        const data = (await res.json()) as {
          configured?: boolean;
          videos?: YouTubeVideoResult[];
          externalSearchUrl?: string;
        };
        if (data.configured && Array.isArray(data.videos) && data.videos.length > 0) {
          return {
            configured: true,
            videos: data.videos,
            query: clean,
            externalSearchUrl: data.externalSearchUrl || externalSearchUrl,
            embedSearchUrl,
          };
        }
      } else if (res.status === 404 || (res.headers.get('content-type') || '').includes('text/html')) {
        cachedBackendAvailable = false;
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') throw err;
    }
  }

  return {
    configured: false,
    videos: [],
    query: clean,
    externalSearchUrl,
    embedSearchUrl,
  };
}

export async function refreshDirectStreamUrl(
  source: 'audius' | 'archive',
  rawId: string
): Promise<string | null> {
  if (cachedBackendAvailable !== false) {
    try {
      const res = await fetch(`/api/music/stream/${source}/${encodeURIComponent(rawId)}`);
      if (isJsonResponse(res)) {
        const data = (await res.json()) as { audioUrl?: string };
        if (data.audioUrl) return data.audioUrl;
      }
    } catch {
      // fall through
    }
  }
  if (source === 'audius') {
    return `${AUDIUS_API_BASE}/tracks/${encodeURIComponent(rawId)}/stream?app_name=${AUDIUS_APP_NAME}`;
  }
  return resolveArchiveAudioUrl(rawId);
}
