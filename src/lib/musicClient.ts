import type { MusicSourceId, UnifiedMusicTrack } from '../types/sonara';

const AUDIUS_API_HOSTS = [
  'https://api.audius.co/v1',
  'https://discoveryprovider.audius.co/v1',
];
const RADIO_BROWSER_HOSTS = [
  'https://all.api.radio-browser.info',
  'https://de1.api.radio-browser.info',
];
const AUDIUS_APP_NAME = 'SONARA_AI';

interface SearchResponse {
  tracks: UnifiedMusicTrack[];
  relatedUsed?: boolean;
  directClient?: boolean;
}

let cachedBackendAvailable: boolean | null = null;
let audiusHostCursor = 0;

function getAudiusBase(offset = 0): string {
  return AUDIUS_API_HOSTS[(audiusHostCursor + offset) % AUDIUS_API_HOSTS.length];
}

function isFullPlayableTrack(track: UnifiedMusicTrack | null | undefined): track is UnifiedMusicTrack {
  if (!track || !track.audioUrl || !track.isFullTrack || track.source === 'itunes') return false;
  if (track.source === 'radio') return track.audioUrl.startsWith('https://');
  return track.durationSec <= 0 || track.durationSec >= 40;
}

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

  if (track.isFullTrack) score += 12;
  if (track.coverUrl) score += 4;
  if (/\b(ringtone|snippet|teaser|preview|short clip)\b/i.test(track.title)) score -= 90;
  if (track.durationSec >= 120 && track.durationSec <= 600) score += 8;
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

function mapAudiusTrack(t: AudiusTrack, baseUrl: string): UnifiedMusicTrack | null {
  if (!t?.id || !t.title || t.is_streamable === false) return null;
  const durationSec = Number.isFinite(t.duration) && (t.duration || 0) > 0 ? Math.round(t.duration!) : 180;
  // Filter out tiny ringtone/preview clips (< 40s) and podcast/talk-show clutter
  if (durationSec < 40) return null;
  if (/\b(ringtone|snippet|30\s*sec|podcast|radio\s*#|talk\s+show|episode\s*#?\d*|interview|the\s+\w+\s+show|audiobook|chapter\s+\d+)\b/i.test(t.title)) {
    return null;
  }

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
    durationSec,
    audioUrl: `${baseUrl}/tracks/${encodeURIComponent(t.id)}/stream?app_name=${AUDIUS_APP_NAME}`,
    isFullTrack: true,
    genre: t.genre || 'Music',
    year,
    releaseDate: t.release_date ? String(t.release_date).slice(0, 10) : undefined,
    licenseLabel: 'Audius Full-Length Stream',
    externalUrl: t.permalink ? `https://audius.co${t.permalink}` : 'https://audius.co',
  };
}

async function fetchAudiusJson(
  pathAndQuery: string,
  signal?: AbortSignal
): Promise<{ data?: AudiusTrack[]; baseUrl: string } | null> {
  for (let i = 0; i < AUDIUS_API_HOSTS.length; i++) {
    const baseUrl = getAudiusBase(i);
    try {
      const res = await fetch(`${baseUrl}${pathAndQuery}`, { signal });
      if (!res.ok) continue;
      const data = (await res.json()) as { data?: AudiusTrack[] };
      if (i > 0) audiusHostCursor = (audiusHostCursor + i) % AUDIUS_API_HOSTS.length;
      return { data: data.data || [], baseUrl };
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') throw err;
    }
  }
  return null;
}

async function fetchAudiusSearch(
  query: string,
  limit: number,
  signal?: AbortSignal,
  sortMethod?: 'relevant' | 'recent' | 'popular',
  offset = 0
): Promise<UnifiedMusicTrack[]> {
  try {
    const sortParam = sortMethod ? `&sort_method=${sortMethod}` : '';
    const offsetParam = offset > 0 ? `&offset=${offset}` : '';
    const result = await fetchAudiusJson(
      `/tracks/search?query=${encodeURIComponent(query)}&limit=${limit}${sortParam}${offsetParam}&app_name=${AUDIUS_APP_NAME}`,
      signal
    );
    if (!result?.data) return [];
    return result.data
      .map((t) => mapAudiusTrack(t, result.baseUrl))
      .filter((t): t is UnifiedMusicTrack => Boolean(t));
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') throw err;
    return [];
  }
}

export async function fetchMoreAudiusSongs(options: {
  offset?: number;
  limit?: number;
  genre?: string;
  signal?: AbortSignal;
}): Promise<UnifiedMusicTrack[]> {
  const { offset = 0, limit = 16, genre, signal } = options;
  try {
    const genreParam = genre ? `&genre=${encodeURIComponent(genre)}` : '';
    const result = await fetchAudiusJson(
      `/tracks/trending?time=allTime&limit=${limit}&offset=${offset}${genreParam}&app_name=${AUDIUS_APP_NAME}`,
      signal
    );
    if (!result?.data) return [];
    const mapped = result.data
      .map((t) => mapAudiusTrack(t, result.baseUrl))
      .filter((t): t is UnifiedMusicTrack => Boolean(t));
    return dedupeAndRank(mapped, '', limit);
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') throw err;
    return [];
  }
}

interface RadioBrowserStation {
  stationuuid?: string;
  name?: string;
  url_resolved?: string;
  url?: string;
  favicon?: string;
  tags?: string;
  country?: string;
  codec?: string;
  bitrate?: number;
  lastcheckok?: number;
  homepage?: string;
}

function mapRadioStation(s: RadioBrowserStation): UnifiedMusicTrack | null {
  const streamUrl = (s.url_resolved || s.url || '').trim();
  const title = (s.name || '').trim();
  if (!s.stationuuid || !title || !streamUrl.startsWith('https://')) return null;
  if (s.lastcheckok === 0) return null;
  if (/\.(m3u8|pls|asx)(\?|$)/i.test(streamUrl)) return null;
  const codec = (s.codec || '').toUpperCase();
  if (codec && !['MP3', 'AAC', 'AAC+', 'OGG', 'OPUS', 'UNKNOWN', ''].includes(codec)) return null;
  // Clean overly long station titles
  const cleanTitle = decodeHtml(title.split('||')[0].trim().slice(0, 64));
  if (!cleanTitle) return null;
  const tags = (s.tags || '').split(',').map((t) => t.trim()).filter(Boolean);
  const genre = tags[0]
    ? tags[0].charAt(0).toUpperCase() + tags[0].slice(1, 24)
    : 'Live Radio';
  const brLabel = s.bitrate && s.bitrate > 0 ? `${s.bitrate} kbps` : 'Live';
  return {
    id: `rb_${s.stationuuid}`,
    source: 'radio',
    sourceTrackId: s.stationuuid,
    title: cleanTitle,
    artist: s.country ? `${s.country} · ${brLabel}` : `Global Radio · ${brLabel}`,
    album: 'Live 24/7 Stream',
    coverUrl: s.favicon && s.favicon.startsWith('https://') ? s.favicon : '',
    durationSec: 0,
    audioUrl: streamUrl,
    isFullTrack: true,
    genre,
    year: 'LIVE',
    licenseLabel: 'Free Live Broadcast',
    externalUrl: s.homepage && s.homepage.startsWith('https://') ? s.homepage : streamUrl,
  };
}

export async function fetchRadioBrowserStations(
  query: string,
  limit = 16,
  signal?: AbortSignal,
  mode: 'tag' | 'name' = 'tag'
): Promise<UnifiedMusicTrack[]> {
  const clean = query.trim().toLowerCase();
  if (!clean) return [];
  const fetchCount = Math.min(Math.max(limit * 3, 24), 60);
  const qs =
    mode === 'name'
      ? `name=${encodeURIComponent(clean)}`
      : `tag=${encodeURIComponent(clean)}`;

  for (const host of RADIO_BROWSER_HOSTS) {
    try {
      const res = await fetch(
        `${host}/json/stations/search?${qs}&limit=${fetchCount}&order=clickcount&reverse=true&hidebroken=true`,
        { signal }
      );
      if (!res.ok) continue;
      const rows = (await res.json()) as RadioBrowserStation[];
      const mapped = (rows || [])
        .map(mapRadioStation)
        .filter((t): t is UnifiedMusicTrack => Boolean(t));
      return dedupeAndRank(mapped, '', limit);
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') throw err;
    }
  }
  return [];
}

interface SomaFmChannel {
  id?: string;
  title?: string;
  description?: string;
  genre?: string;
  image?: string;
  xlimage?: string;
  largeimage?: string;
  dj?: string;
}

let cachedSomaFm: { at: number; channels: UnifiedMusicTrack[] } | null = null;

export async function fetchSomaFmChannels(
  limit = 24,
  signal?: AbortSignal
): Promise<UnifiedMusicTrack[]> {
  if (cachedSomaFm && Date.now() - cachedSomaFm.at < 30 * 60 * 1000) {
    return cachedSomaFm.channels.slice(0, limit);
  }
  try {
    const res = await fetch('https://somafm.com/channels.json', { signal });
    if (!res.ok) return [];
    const data = (await res.json()) as { channels?: SomaFmChannel[] };
    const mapped: UnifiedMusicTrack[] = (data.channels || [])
      .filter((c) => Boolean(c.id && c.title))
      .map((c) => ({
        id: `sf_${c.id}`,
        source: 'radio' as const,
        sourceTrackId: c.id!,
        title: decodeHtml(c.title!),
        artist: c.dj ? `SomaFM · ${decodeHtml(c.dj)}` : 'SomaFM Ad-Free',
        album: c.description ? decodeHtml(c.description).slice(0, 72) : 'SomaFM 24/7 Channel',
        coverUrl: c.xlimage || c.largeimage || c.image || '',
        durationSec: 0,
        audioUrl: `https://ice1.somafm.com/${encodeURIComponent(c.id!)}-128-mp3`,
        isFullTrack: true,
        genre: c.genre ? c.genre.split('|')[0].trim() : 'Electronic',
        year: 'LIVE',
        licenseLabel: 'SomaFM Ad-Free 24/7',
        externalUrl: `https://somafm.com/${encodeURIComponent(c.id!)}/`,
      }));
    if (mapped.length > 0) {
      cachedSomaFm = { at: Date.now(), channels: mapped };
    }
    return mapped.slice(0, limit);
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') throw err;
    return [];
  }
}

export type LiveRadioCategoryId =
  | 'hindi'
  | 'filmi'
  | 'punjabi'
  | 'south'
  | 'lofi'
  | 'pop'
  | 'hiphop'
  | 'edm'
  | 'rock'
  | 'kpop'
  | 'jazz'
  | 'somafm';

export async function fetchLiveRadioByCategory(
  category: LiveRadioCategoryId,
  limit = 12,
  signal?: AbortSignal
): Promise<UnifiedMusicTrack[]> {
  if (category === 'somafm') {
    return fetchSomaFmChannels(limit, signal);
  }
  if (category === 'hindi') {
    const [bollywood, hindi, arijit, kumar] = await Promise.all([
      withTimeout(fetchRadioBrowserStations('bollywood', limit, signal, 'tag'), 4000, []),
      withTimeout(fetchRadioBrowserStations('hindi', limit, signal, 'tag'), 4000, []),
      withTimeout(fetchRadioBrowserStations('arijit', 4, signal, 'name'), 3500, []),
      withTimeout(fetchRadioBrowserStations('kumar sanu', 4, signal, 'name'), 3500, []),
    ]);
    return dedupeAndRank([...arijit, ...kumar, ...bollywood, ...hindi], '', limit);
  }
  if (category === 'filmi') {
    const [soundtrack, retro, filmi] = await Promise.all([
      withTimeout(fetchRadioBrowserStations('soundtrack', Math.ceil(limit / 2), signal, 'tag'), 4000, []),
      withTimeout(fetchRadioBrowserStations('90s', 6, signal, 'tag'), 3500, []),
      withTimeout(fetchRadioBrowserStations('bollywood', limit, signal, 'name'), 4000, []),
    ]);
    return dedupeAndRank([...filmi, ...soundtrack, ...retro], '', limit);
  }
  if (category === 'south') {
    const [tamil, telugu, malayalam] = await Promise.all([
      withTimeout(fetchRadioBrowserStations('tamil', Math.ceil(limit / 2), signal, 'tag'), 4000, []),
      withTimeout(fetchRadioBrowserStations('telugu', 6, signal, 'tag'), 3500, []),
      withTimeout(fetchRadioBrowserStations('malayalam', 6, signal, 'tag'), 3500, []),
    ]);
    return dedupeAndRank([...tamil, ...telugu, ...malayalam], '', limit);
  }
  if (category === 'punjabi') {
    const [byTag, byName] = await Promise.all([
      withTimeout(fetchRadioBrowserStations('punjabi', limit, signal, 'tag'), 4000, []),
      withTimeout(fetchRadioBrowserStations('punjabi', 8, signal, 'name'), 4000, []),
    ]);
    return dedupeAndRank([...byTag, ...byName], '', limit);
  }
  if (category === 'lofi') {
    const [lofi, chill] = await Promise.all([
      withTimeout(fetchRadioBrowserStations('lofi', limit, signal, 'tag'), 4000, []),
      withTimeout(fetchRadioBrowserStations('chillout', 8, signal, 'tag'), 3500, []),
    ]);
    return dedupeAndRank([...lofi, ...chill], '', limit);
  }
  if (category === 'edm') {
    return fetchRadioBrowserStations('electronic', limit, signal, 'tag');
  }
  if (category === 'hiphop') {
    return fetchRadioBrowserStations('hiphop', limit, signal, 'tag');
  }
  if (category === 'rock') {
    return fetchRadioBrowserStations('rock', limit, signal, 'tag');
  }
  if (category === 'kpop') {
    return fetchRadioBrowserStations('kpop', limit, signal, 'tag');
  }
  if (category === 'jazz') {
    const [jazz, classical] = await Promise.all([
      withTimeout(fetchRadioBrowserStations('jazz', Math.ceil(limit / 2), signal, 'tag'), 4000, []),
      withTimeout(fetchRadioBrowserStations('classical', Math.ceil(limit / 2), signal, 'tag'), 4000, []),
    ]);
    return dedupeAndRank([...jazz, ...classical], '', limit);
  }
  return fetchRadioBrowserStations('pop', limit, signal, 'tag');
}

async function fetchAudiusUndergroundTrending(
  limit: number,
  signal?: AbortSignal
): Promise<UnifiedMusicTrack[]> {
  try {
    const result = await fetchAudiusJson(
      `/tracks/trending/underground?limit=${limit}&app_name=${AUDIUS_APP_NAME}`,
      signal
    );
    if (!result?.data) return [];
    return result.data
      .map((t) => mapAudiusTrack(t, result.baseUrl))
      .filter((t): t is UnifiedMusicTrack => Boolean(t));
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') throw err;
    return [];
  }
}

async function fetchAudiusTrending(
  limit: number,
  signal?: AbortSignal,
  genre?: string,
  time: 'week' | 'month' | 'allTime' = 'week'
): Promise<UnifiedMusicTrack[]> {
  try {
    const genreParam = genre ? `&genre=${encodeURIComponent(genre)}` : '';
    const result = await fetchAudiusJson(
      `/tracks/trending?time=${time}&limit=${limit}${genreParam}&app_name=${AUDIUS_APP_NAME}`,
      signal
    );
    if (!result?.data) return [];
    return result.data
      .map((t) => mapAudiusTrack(t, result.baseUrl))
      .filter((t): t is UnifiedMusicTrack => Boolean(t));
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') throw err;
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

function parseArchiveLengthSec(val: string | number | undefined): number {
  if (val === undefined || val === null) return 210;
  if (typeof val === 'number' && Number.isFinite(val)) return Math.round(val);
  const str = String(val).trim();
  if (!str) return 210;
  if (str.includes(':')) {
    const parts = str.split(':').map((p) => Number(p));
    if (parts.every((n) => Number.isFinite(n))) {
      return parts.reduce((acc, n) => acc * 60 + n, 0);
    }
  }
  const num = Number(str);
  return Number.isFinite(num) && num > 0 ? Math.round(num) : 210;
}

async function resolveArchiveAudio(
  identifier: string,
  signal?: AbortSignal
): Promise<{ audioUrl: string; durationSec: number } | null> {
  try {
    const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}`, {
      signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      files?: Array<{ name?: string; format?: string; length?: string | number }>;
    };
    const mp3 = (data.files || []).find(
      (f) => f.name && f.name.toLowerCase().endsWith('.mp3') && !f.name.startsWith('_')
    );
    if (!mp3?.name) return null;
    const durationSec = parseArchiveLengthSec(mp3.length);
    if (durationSec < 40) return null;
    return {
      audioUrl: `https://archive.org/download/${encodeURIComponent(identifier)}/${encodeURIComponent(mp3.name).replace(/%2F/g, '/')}`,
      durationSec,
    };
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
    const rows = Math.min(Math.max(limit, 4), 10);
    const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=year&fl[]=subject&rows=${rows}&output=json`;
    const res = await fetch(url, { signal });
    if (!res.ok) return [];
    const data = (await res.json()) as { response?: { docs?: ArchiveDoc[] } };
    const docs = (data.response?.docs || []).filter((d) => Boolean(d.identifier));
    const resolved = await Promise.all(
      docs.slice(0, Math.min(limit, 8)).map(async (d): Promise<UnifiedMusicTrack | null> => {
        const id = d.identifier!;
        const meta = await resolveArchiveAudio(id, signal);
        if (!meta) return null;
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
          durationSec: meta.durationSec,
          audioUrl: meta.audioUrl,
          isFullTrack: true,
          genre: genreRaw ? String(genreRaw).slice(0, 32) : 'Public Domain',
          year: d.year ? String(d.year).slice(0, 4) : '',
          licenseLabel: 'Internet Archive Full PD/CC',
          externalUrl: `https://archive.org/details/${encodeURIComponent(id)}`,
        };
      })
    );
    return resolved.filter((t): t is UnifiedMusicTrack => Boolean(t));
  } catch {
    return [];
  }
}

function dedupeAndRank(
  items: UnifiedMusicTrack[],
  rawQuery: string,
  limit: number
): UnifiedMusicTrack[] {
  const seen = new Set<string>();
  const unique: UnifiedMusicTrack[] = [];
  for (const item of items) {
    if (!isFullPlayableTrack(item)) continue;
    const normTitle = normalizeText(item.title);
    const key = normTitle ? `${item.source}__${normTitle}` : item.id;
    const titleKey = normTitle ? `t__${normTitle}` : item.id;
    if (seen.has(key) || seen.has(titleKey)) continue;
    seen.add(key);
    seen.add(titleKey);
    unique.push(item);
  }
  if (rawQuery.trim()) {
    unique.sort((a, b) => scoreTrackRelevance(b, rawQuery) - scoreTrackRelevance(a, rawQuery));
  }
  return unique.slice(0, limit);
}

export async function searchMusicUnified(options: {
  query: string;
  source?: MusicSourceId;
  limit?: number;
  country?: string;
  signal?: AbortSignal;
}): Promise<SearchResponse> {
  const { query, source = 'all', limit = 40, country = 'IN', signal } = options;
  const trimmed = query.trim();
  if (!trimmed) return { tracks: [] };

  const effectiveSource: MusicSourceId = source === 'itunes' ? 'all' : source;

  // Instant 0ms cache hit for repeated or backspaced queries
  const cacheKey = `${effectiveSource}|${country}|${limit}|${trimmed.toLowerCase()}`;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.at < SEARCH_CACHE_TTL_MS) {
    return cached.data;
  }

  // 1) Try backend Express API when available (skip immediately if static host returned 404 or searching radio directly)
  if (effectiveSource !== 'radio' && cachedBackendAvailable !== false) {
    try {
      const params = new URLSearchParams({
        q: trimmed,
        source: effectiveSource,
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
        const fullOnly = (data.tracks || []).filter(isFullPlayableTrack);
        if (fullOnly.length > 0 && effectiveSource !== 'all') {
          const ranked = dedupeAndRank(fullOnly, trimmed, limit);
          const payload: SearchResponse = { ...data, tracks: ranked };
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

  // 2) Direct browser CORS full-length music + live 24/7 radio search (works 100% on Netlify & static hosts)
  const wantsAudius =
    effectiveSource === 'all' || effectiveSource === 'audius' || effectiveSource === 'openverse';
  const wantsArchive = effectiveSource === 'all' || effectiveSource === 'archive';
  const wantsRadio = effectiveSource === 'all' || effectiveSource === 'radio';

  const [audius, archive, radioByName, radioByTag, somaAll] = await Promise.all([
    wantsAudius
      ? withTimeout(fetchAudiusSearch(trimmed, Math.min(Math.max(limit, 24), 40), signal), 4000, [])
      : Promise.resolve([]),
    wantsArchive
      ? withTimeout(
          fetchArchiveSearch(trimmed, effectiveSource === 'archive' ? Math.min(limit, 10) : 8, signal),
          effectiveSource === 'archive' ? 4000 : 2500,
          []
        )
      : Promise.resolve([]),
    wantsRadio
      ? withTimeout(fetchRadioBrowserStations(trimmed, effectiveSource === 'radio' ? 18 : 6, signal, 'name'), 3200, [])
      : Promise.resolve([]),
    wantsRadio
      ? withTimeout(fetchRadioBrowserStations(trimmed, effectiveSource === 'radio' ? 16 : 6, signal, 'tag'), 3200, [])
      : Promise.resolve([]),
    wantsRadio
      ? withTimeout(fetchSomaFmChannels(51, signal), 2500, [])
      : Promise.resolve([]),
  ]);

  const qLower = trimmed.toLowerCase();
  const somaMatched = somaAll.filter(
    (c) =>
      c.title.toLowerCase().includes(qLower) ||
      c.genre.toLowerCase().includes(qLower) ||
      c.album.toLowerCase().includes(qLower)
  );
  const radio = [...radioByName, ...radioByTag, ...somaMatched];

  let relatedUsed = false;
  let extraAudius: UnifiedMusicTrack[] = [];
  let extraArchive: UnifiedMusicTrack[] = [];

  // Multi-word / partial keyword fallback so users always get rich full-length results
  if (audius.length + archive.length + radio.length < 8) {
    const words = normalizeText(trimmed)
      .split(' ')
      .filter((w) => w.length >= 3);
    const firstWord = words.length > 1 ? words[0] : '';
    const lastDistinct =
      words.length > 1 ? [...words].reverse().find((w) => w !== firstWord) || '' : '';
    const longestWord =
      words.length > 1 ? [...words].sort((a, b) => b.length - a.length)[0] : '';
    const fallbackTerms = Array.from(
      new Set([firstWord, lastDistinct, longestWord].filter(Boolean))
    ).slice(0, 2);

    if (fallbackTerms.length > 0) {
      relatedUsed = true;
      const extraLists = await Promise.all(
        fallbackTerms.flatMap((term) => [
          wantsAudius ? withTimeout(fetchAudiusSearch(term, 18, signal), 3200, []) : Promise.resolve([]),
          wantsArchive ? withTimeout(fetchArchiveSearch(term, 5, signal), 2500, []) : Promise.resolve([]),
        ])
      );
      extraLists.forEach((list, idx) => {
        if (idx % 2 === 0) extraAudius.push(...list);
        else extraArchive.push(...list);
      });
    }
  }

  const ranked = dedupeAndRank(
    effectiveSource === 'radio'
      ? radio
      : [...audius, ...archive, ...radio, ...extraAudius, ...extraArchive],
    trimmed,
    limit
  );

  const payload: SearchResponse = {
    tracks: ranked,
    relatedUsed,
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
        const fullOnly = (data.tracks || []).filter(isFullPlayableTrack);
        if (fullOnly.length > 0) {
          return dedupeAndRank(fullOnly, artist === 'worldwide' || artist === 'openverse' ? '' : artist, limit);
        }
      } else if (res.status === 404 || (res.headers.get('content-type') || '').includes('text/html')) {
        cachedBackendAvailable = false;
      }
    } catch {
      // fall through to direct browser CORS
    }
  }

  const key = artist.toLowerCase();
  if (key === 'worldwide') {
    const [trendWeek, popTrend, hipHopTrend] = await Promise.all([
      withTimeout(fetchAudiusTrending(limit + 12, signal, undefined, 'week'), 4000, []),
      withTimeout(fetchAudiusTrending(8, signal, 'Pop', 'month'), 3500, []),
      withTimeout(fetchAudiusTrending(8, signal, 'Hip-Hop/Rap', 'month'), 3500, []),
    ]);
    return dedupeAndRank([...trendWeek, ...popTrend, ...hipHopTrend], '', limit);
  }
  if (key === 'openverse') {
    const [electronic, lofi, ambient, rnb] = await Promise.all([
      withTimeout(fetchAudiusTrending(10, signal, 'Electronic', 'month'), 3800, []),
      withTimeout(fetchAudiusSearch('lofi chill instrumental', 10, signal), 3800, []),
      withTimeout(fetchAudiusTrending(10, signal, 'Ambient', 'month'), 3800, []),
      withTimeout(fetchAudiusTrending(8, signal, 'R&B/Soul', 'month'), 3500, []),
    ]);
    const interleaved: UnifiedMusicTrack[] = [];
    const buckets = [lofi, electronic, ambient, rnb];
    const maxLen = Math.max(0, ...buckets.map((b) => b.length));
    for (let i = 0; i < maxLen; i++) {
      for (const b of buckets) {
        if (b[i]) interleaved.push(b[i]);
      }
    }
    return dedupeAndRank(interleaved, '', limit);
  }

  const [audius, archive] = await Promise.all([
    withTimeout(fetchAudiusSearch(artist, limit + 8, signal), 3800, []),
    withTimeout(fetchArchiveSearch(artist, 4, signal), 2500, []),
  ]);
  return dedupeAndRank([...audius, ...archive], artist, limit);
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
        const fullOnly = (data.tracks || []).filter(isFullPlayableTrack);
        if (fullOnly.length > 0) {
          return {
            tracks: dedupeAndRank(fullOnly, '', limit),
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

  const currentYear = String(new Date().getFullYear());
  const [recentYear, underground, trend, hindiFull, punjabiFull, soundtrackFull] = await Promise.all([
    withTimeout(fetchAudiusSearch(currentYear, limit + 12, signal, 'recent'), 4000, []),
    withTimeout(fetchAudiusUndergroundTrending(limit + 8, signal), 4000, []),
    withTimeout(fetchAudiusTrending(limit + 6, signal), 4000, []),
    withTimeout(fetchAudiusSearch('hindi bollywood', limit + 8, signal), 4000, []),
    withTimeout(fetchAudiusSearch('punjabi song', limit + 6, signal), 4000, []),
    withTimeout(fetchAudiusSearch('soundtrack theme', limit + 6, signal), 4000, []),
  ]);

  // Prefer normal full-length songs (40s to 15m) over 1-hour radio/podcast shows in New Releases
  const onlySongs = (list: UnifiedMusicTrack[]) =>
    list.filter((t) => t.durationSec >= 40 && t.durationSec <= 900);

  const sortNewest = (list: UnifiedMusicTrack[]) =>
    [...list].sort((a, b) => String(b.releaseDate || '').localeCompare(String(a.releaseDate || '')));

  const buckets = [
    sortNewest(onlySongs(recentYear)),
    sortNewest(onlySongs(underground)),
    sortNewest(onlySongs(hindiFull)),
    sortNewest(onlySongs(soundtrackFull)),
    sortNewest(onlySongs(punjabiFull)),
    sortNewest(onlySongs(trend)),
  ];

  const interleaved: UnifiedMusicTrack[] = [];
  const maxLen = Math.max(0, ...buckets.map((b) => b.length));
  for (let i = 0; i < maxLen; i++) {
    for (const bucket of buckets) {
      if (bucket[i]) interleaved.push(bucket[i]);
    }
  }

  const mixed = dedupeAndRank(interleaved, '', limit);
  return { tracks: mixed, lastUpdated: new Date().toISOString() };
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
    // Rotate to alternate discovery host on retry for higher stream reliability
    audiusHostCursor = (audiusHostCursor + 1) % AUDIUS_API_HOSTS.length;
    return `${getAudiusBase(0)}/tracks/${encodeURIComponent(rawId)}/stream?app_name=${AUDIUS_APP_NAME}`;
  }
  const meta = await resolveArchiveAudio(rawId);
  return meta?.audioUrl || null;
}
