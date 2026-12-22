import type { ArchiveTrack } from '../types/sonara';

let cachedArchiveBackendAvailable: boolean | null = null;

const ARCHIVE_ID_REGEX = /^[a-zA-Z0-9._-]+$/;
const searchCache = new Map<string, { at: number; tracks: ArchiveTrack[] }>();
const itemCache = new Map<string, { at: number; tracks: ArchiveTrack[] }>();
const CACHE_TTL_MS = 5 * 60 * 1000;

export interface ArchiveSearchOptions {
  q?: string;
  artist?: string;
  genre?: string;
  license?: 'all' | 'publicdomain' | 'cc';
  sort?: 'downloads' | 'rating' | 'date';
  limit?: number;
}

interface ArchiveFileMeta {
  name?: string;
  format?: string;
  title?: string;
  track?: string;
  length?: string | number;
  artist?: string;
  creator?: string;
}

interface ArchiveMetadataResponse {
  metadata?: {
    title?: string | string[];
    creator?: string | string[];
    licenseurl?: string | string[];
    year?: string | number;
    downloads?: number;
  };
  files?: ArchiveFileMeta[];
}

function isJsonResponse(res: Response): boolean {
  const ct = res.headers.get('content-type') || '';
  return res.ok && ct.toLowerCase().includes('application/json');
}

function firstString(val: unknown, fallback = ''): string {
  if (typeof val === 'string') return val.trim();
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0].trim();
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  return fallback;
}

function normalizeLicenseUrl(val: unknown): string {
  const raw = firstString(val);
  if (!raw) return '';
  return raw.replace(/^http:\/\//i, 'https://').trim();
}

function isLegalLicenseUrl(url: string): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  return (
    lower.includes('creativecommons.org/licenses/') ||
    lower.includes('creativecommons.org/publicdomain/') ||
    lower.includes('publicdomain') ||
    lower.includes('/zero/')
  );
}

function licenseLabelFromUrl(url: string): string {
  const lower = url.toLowerCase();
  if (lower.includes('publicdomain/zero') || lower.includes('/zero/')) return 'CC0 Public Domain';
  if (lower.includes('publicdomain')) return 'Public Domain';
  if (lower.includes('by-nc-nd')) return 'CC BY-NC-ND';
  if (lower.includes('by-nc-sa')) return 'CC BY-NC-SA';
  if (lower.includes('by-nc')) return 'CC BY-NC';
  if (lower.includes('by-nd')) return 'CC BY-ND';
  if (lower.includes('by-sa')) return 'CC BY-SA';
  if (lower.includes('creativecommons.org/licenses/by')) return 'CC BY';
  return 'Creative Commons';
}

function parseLengthSec(val: string | number | undefined): number {
  if (val === undefined || val === null) return 0;
  if (typeof val === 'number' && Number.isFinite(val)) return Math.round(val);
  const str = String(val).trim();
  if (!str) return 0;
  if (str.includes(':')) {
    const parts = str.split(':').map((p) => Number(p));
    if (parts.every((n) => Number.isFinite(n))) {
      return parts.reduce((acc, n) => acc * 60 + n, 0);
    }
  }
  const num = Number(str);
  return Number.isFinite(num) && num > 0 ? Math.round(num) : 0;
}

function cleanTrackTitle(fileName: string, rawTitle?: string): string {
  if (rawTitle && rawTitle.trim()) return rawTitle.trim();
  const base = fileName.split('/').pop() || fileName;
  return base
    .replace(/\.(mp3|ogg|flac|m4a|wav)$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/^\d+[\s.-]+/, '')
    .trim();
}

function filterPlayableFiles(files: ArchiveFileMeta[]): ArchiveFileMeta[] {
  const mp3s = files.filter((f) => {
    const name = (f.name || '').toLowerCase();
    if (!name || name.startsWith('_') || name.includes('/_')) return false;
    return name.endsWith('.mp3');
  });
  if (mp3s.length > 0) return mp3s;
  return files.filter((f) => {
    const name = (f.name || '').toLowerCase();
    if (!name || name.startsWith('_') || name.includes('/_')) return false;
    return name.endsWith('.ogg') || name.endsWith('.m4a');
  });
}

function buildDownloadUrl(identifier: string, fileName: string): string {
  const encodedPath = fileName
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return `https://archive.org/download/${encodeURIComponent(identifier)}/${encodedPath}`;
}

async function fetchMetadataDirect(identifier: string): Promise<ArchiveMetadataResponse | null> {
  try {
    const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}`);
    if (!res.ok) return null;
    return (await res.json()) as ArchiveMetadataResponse;
  } catch {
    return null;
  }
}

export async function searchArchiveCatalog(options: ArchiveSearchOptions): Promise<ArchiveTrack[]> {
  const q = (options.q || '').trim();
  const artist = (options.artist || '').trim();
  const genre = (options.genre || '').trim();
  const license = options.license || 'all';
  const sort = options.sort || 'downloads';
  const limit = Math.min(20, Math.max(4, options.limit || 12));

  const cacheKey = `${q}|${artist}|${genre}|${license}|${sort}|${limit}`.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.tracks;
  }

  // 1) Try backend Express API when available (skip instantly on static hosts)
  if (cachedArchiveBackendAvailable !== false) {
    try {
      const params = new URLSearchParams({
        q,
        artist,
        genre: genre === 'All' ? '' : genre,
        license,
        sort,
        limit: String(limit),
      });
      const res = await fetch(`/api/archive/search?${params.toString()}`);
      if (isJsonResponse(res)) {
        cachedArchiveBackendAvailable = true;
        const data = (await res.json()) as { tracks?: ArchiveTrack[] };
        const tracks = data.tracks || [];
        if (tracks.length > 0) {
          searchCache.set(cacheKey, { at: Date.now(), tracks });
          return tracks;
        }
      } else if (
        res.status === 404 ||
        (res.headers.get('content-type') || '').toLowerCase().includes('text/html')
      ) {
        cachedArchiveBackendAvailable = false;
      }
    } catch {
      // fall through to direct browser CORS Internet Archive search
    }
  }

  // 2) Direct browser CORS search (100% free — works on GitHub Pages & any static host)
  const cleanTerm = (v: string) => v.replace(/["()\\/:*?]/g, ' ').trim();
  const clauses: string[] = [
    'mediatype:audio',
    '-collection:(librivoxaudio OR podcasts OR radio OR spokenword OR oldtimeradio)',
  ];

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
    clauses.push(
      `(title:(${safeQuery}) OR creator:(${safeQuery}) OR subject:(${safeQuery}) OR "${safeQuery}")`
    );
  }
  if (!safeArtist && !safeQuery && (!safeGenre || safeGenre.toLowerCase() === 'all')) {
    clauses.push('(subject:(music OR jazz OR classical OR instrumental OR ambient OR blues OR song))');
  }

  const sortField =
    sort === 'rating' ? 'avg_rating desc' : sort === 'date' ? 'publicdate desc' : 'downloads desc';

  const fetchRows = Math.min(28, limit + 12);
  const params = new URLSearchParams({
    q: clauses.join(' AND '),
    output: 'json',
    rows: String(fetchRows),
    page: '1',
    'sort[]': sortField,
  });
  ['identifier', 'title', 'creator', 'downloads', 'year', 'licenseurl'].forEach((f) =>
    params.append('fl[]', f)
  );

  const searchRes = await fetch(`https://archive.org/advancedsearch.php?${params.toString()}`);
  if (!searchRes.ok) {
    throw new Error(`Internet Archive is temporarily unavailable (${searchRes.status}).`);
  }

  const data = (await searchRes.json()) as {
    response?: {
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
    if (
      license === 'publicdomain' &&
      !normLic.toLowerCase().includes('publicdomain') &&
      !normLic.toLowerCase().includes('zero')
    ) {
      return false;
    }
    return true;
  });

  const settled = await Promise.allSettled(
    docs.slice(0, limit + 8).map(async (doc): Promise<ArchiveTrack | null> => {
      const id = doc.identifier!;
      const meta = await fetchMetadataDirect(id);
      if (!meta || !meta.files) return null;

      const licUrl =
        normalizeLicenseUrl(meta.metadata?.licenseurl) || normalizeLicenseUrl(doc.licenseurl);
      if (!isLegalLicenseUrl(licUrl)) return null;

      const playable = filterPlayableFiles(meta.files);
      if (playable.length === 0) return null;

      // Pick the first substantive full-length audio file (>= 40s preferred)
      const mainFile =
        playable.find((f) => parseLengthSec(f.length) >= 40) ||
        playable.find((f) => parseLengthSec(f.length) >= 15) ||
        playable[0];
      if (!mainFile?.name) return null;

      const durationSec = parseLengthSec(mainFile.length) || 210;
      const title =
        firstString(meta.metadata?.title) ||
        firstString(doc.title) ||
        cleanTrackTitle(mainFile.name, mainFile.title);
      const creator =
        firstString(meta.metadata?.creator) ||
        firstString(doc.creator) ||
        firstString(mainFile.creator) ||
        firstString(mainFile.artist) ||
        'Internet Archive Artist';

      return {
        id: `ia_${id}`,
        identifier: id,
        title,
        creator,
        album: firstString(meta.metadata?.title) || 'Internet Archive',
        durationSec,
        audioUrl: buildDownloadUrl(id, mainFile.name),
        coverUrl: `https://archive.org/services/img/${encodeURIComponent(id)}`,
        licenseUrl: licUrl,
        licenseLabel: licenseLabelFromUrl(licUrl),
        format: (mainFile.format || mainFile.name.split('.').pop() || 'MP3').toUpperCase(),
        downloads: Number(doc.downloads || meta.metadata?.downloads || 0),
        year: firstString(doc.year || meta.metadata?.year).slice(0, 4),
        archiveUrl: `https://archive.org/details/${encodeURIComponent(id)}`,
        trackCount: playable.length,
      };
    })
  );

  const tracks = settled
    .filter((r): r is PromiseFulfilledResult<ArchiveTrack | null> => r.status === 'fulfilled')
    .map((r) => r.value)
    .filter((t): t is ArchiveTrack => Boolean(t))
    .slice(0, limit);

  if (tracks.length > 0) {
    searchCache.set(cacheKey, { at: Date.now(), tracks });
  }
  return tracks;
}

export async function fetchArchiveItemTracks(identifier: string): Promise<ArchiveTrack[]> {
  if (!ARCHIVE_ID_REGEX.test(identifier)) return [];

  const cached = itemCache.get(identifier);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.tracks;
  }

  // 1) Try backend Express endpoint when available
  if (cachedArchiveBackendAvailable !== false) {
    try {
      const res = await fetch(`/api/archive/item/${encodeURIComponent(identifier)}`);
      if (isJsonResponse(res)) {
        cachedArchiveBackendAvailable = true;
        const data = (await res.json()) as { tracks?: ArchiveTrack[] };
        const tracks = data.tracks || [];
        if (tracks.length > 0) {
          itemCache.set(identifier, { at: Date.now(), tracks });
          return tracks;
        }
      } else if (
        res.status === 404 ||
        (res.headers.get('content-type') || '').toLowerCase().includes('text/html')
      ) {
        cachedArchiveBackendAvailable = false;
      }
    } catch {
      // fall through to direct browser CORS metadata call
    }
  }

  // 2) Direct browser CORS Internet Archive metadata fetch
  const meta = await fetchMetadataDirect(identifier);
  if (!meta?.files) return [];

  const licUrl = normalizeLicenseUrl(meta.metadata?.licenseurl);
  if (!isLegalLicenseUrl(licUrl)) return [];

  const albumTitle = firstString(meta.metadata?.title) || identifier;
  const albumCreator = firstString(meta.metadata?.creator) || 'Internet Archive Artist';
  const year = firstString(meta.metadata?.year).slice(0, 4);
  const coverUrl = `https://archive.org/services/img/${encodeURIComponent(identifier)}`;
  const archiveUrl = `https://archive.org/details/${encodeURIComponent(identifier)}`;
  const licenseLabel = licenseLabelFromUrl(licUrl);

  const playable = filterPlayableFiles(meta.files).slice(0, 40);
  const tracks: ArchiveTrack[] = playable
    .filter((f) => Boolean(f.name))
    .map((f, idx) => ({
      id: `ia_${identifier}_${idx}`,
      identifier,
      title: cleanTrackTitle(f.name!, f.title),
      creator: firstString(f.creator || f.artist) || albumCreator,
      album: albumTitle,
      durationSec: parseLengthSec(f.length) || 180,
      audioUrl: buildDownloadUrl(identifier, f.name!),
      coverUrl,
      licenseUrl: licUrl,
      licenseLabel,
      format: (f.format || f.name!.split('.').pop() || 'MP3').toUpperCase(),
      downloads: Number(meta.metadata?.downloads || 0),
      year,
      archiveUrl,
      trackCount: 1,
    }));

  if (tracks.length > 0) {
    itemCache.set(identifier, { at: Date.now(), tracks });
  }
  return tracks;
}
