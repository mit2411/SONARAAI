export type MovieCategory =
  | 'all'
  | 'feature_films'
  | 'classic_tv'
  | 'animation'
  | 'scifi'
  | 'indian'
  | 'documentary';

export interface FreeMovieItem {
  id: string;
  identifier: string;
  title: string;
  creator: string;
  year: string;
  description: string;
  category: string;
  downloads: number;
  posterUrl: string;
  archiveUrl: string;
  licenseLabel: string;
}

export interface MovieEpisode {
  id: string;
  title: string;
  videoUrl: string;
  durationSec: number;
  format: string;
}

const cache = new Map<string, { at: number; items: FreeMovieItem[] }>();
const episodeCache = new Map<string, { at: number; episodes: MovieEpisode[] }>();
const TTL_MS = 5 * 60 * 1000;

function firstString(v: unknown, fallback = ''): string {
  if (typeof v === 'string') return v.trim();
  if (Array.isArray(v) && typeof v[0] === 'string') return v[0].trim();
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return fallback;
}

function stripHtml(raw: string): string {
  return raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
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
  const n = Number(str);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

function buildQuery(category: MovieCategory, search: string): string {
  const clean = search.replace(/["()\\/:*?]/g, ' ').trim();
  const clauses: string[] = ['mediatype:movies', 'format:(MPEG4)'];

  if (category === 'feature_films') {
    clauses.push('collection:(feature_films)');
  } else if (category === 'classic_tv') {
    clauses.push('collection:(classic_tv OR television)');
  } else if (category === 'animation') {
    clauses.push('collection:(animationandcartoons OR blender_foundation)');
  } else if (category === 'scifi') {
    clauses.push('collection:(SciFi_Horror OR feature_films) AND (subject:(sci-fi OR horror OR fantasy) OR title:(space OR night OR alien))');
  } else if (category === 'indian') {
    clauses.push('(title:(hindi OR india OR bollywood OR indian) OR subject:(india OR hindi OR bollywood OR classic india))');
  } else if (category === 'documentary') {
    clauses.push('collection:(documentary OR prelinger)');
  } else {
    clauses.push('collection:(feature_films OR classic_tv OR animationandcartoons)');
  }

  if (clean) {
    clauses.push(`(title:(${clean}) OR creator:(${clean}) OR subject:(${clean}) OR "${clean}")`);
  }

  return clauses.join(' AND ');
}

function categoryDisplayName(cat: MovieCategory): string {
  switch (cat) {
    case 'feature_films':
      return 'Feature Film';
    case 'classic_tv':
      return 'Classic Series';
    case 'animation':
      return 'Animation';
    case 'scifi':
      return 'Sci-Fi & Horror';
    case 'indian':
      return 'Indian Classic';
    case 'documentary':
      return 'Documentary';
    default:
      return 'Free Classic';
  }
}

export async function searchFreeMovies(options: {
  category?: MovieCategory;
  query?: string;
  limit?: number;
}): Promise<FreeMovieItem[]> {
  const category = options.category || 'all';
  const query = (options.query || '').trim();
  const limit = Math.min(24, Math.max(6, options.limit || 18));

  const key = `${category}|${query.toLowerCase()}|${limit}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.items;

  const params = new URLSearchParams({
    q: buildQuery(category, query),
    output: 'json',
    rows: String(limit),
    page: '1',
    'sort[]': 'downloads desc',
  });
  ['identifier', 'title', 'creator', 'year', 'description', 'downloads', 'licenseurl'].forEach((f) =>
    params.append('fl[]', f)
  );

  const res = await fetch(`https://archive.org/advancedsearch.php?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`Unable to load free movies (${res.status}).`);
  }

  const data = (await res.json()) as {
    response?: {
      docs?: Array<{
        identifier?: string;
        title?: string | string[];
        creator?: string | string[];
        year?: string | number;
        description?: string | string[];
        downloads?: number;
        licenseurl?: string | string[];
      }>;
    };
  };

  const items: FreeMovieItem[] = (data.response?.docs || [])
    .filter((d) => typeof d.identifier === 'string' && d.identifier.length > 0)
    .map((d) => {
      const id = d.identifier!;
      const licRaw = firstString(d.licenseurl).toLowerCase();
      const licenseLabel = licRaw.includes('zero')
        ? 'CC0 Public Domain'
        : licRaw.includes('creativecommons')
          ? 'Creative Commons'
          : 'Public Domain';
      return {
        id: `mov_${id}`,
        identifier: id,
        title: firstString(d.title, id),
        creator: firstString(d.creator, 'Internet Archive Cinema'),
        year: firstString(d.year).slice(0, 4),
        description: stripHtml(firstString(d.description)).slice(0, 260),
        category: categoryDisplayName(category),
        downloads: Number(d.downloads || 0),
        posterUrl: `https://archive.org/services/img/${encodeURIComponent(id)}`,
        archiveUrl: `https://archive.org/details/${encodeURIComponent(id)}`,
        licenseLabel,
      };
    });

  if (items.length > 0) {
    cache.set(key, { at: Date.now(), items });
  }
  return items;
}

export async function fetchMovieEpisodes(identifier: string): Promise<MovieEpisode[]> {
  const hit = episodeCache.get(identifier);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.episodes;

  const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}`);
  if (!res.ok) return [];

  const data = (await res.json()) as {
    files?: Array<{
      name?: string;
      format?: string;
      title?: string;
      length?: string | number;
      size?: string;
    }>;
  };

  const mp4s = (data.files || []).filter((f) => {
    const n = (f.name || '').toLowerCase();
    return n.endsWith('.mp4') && !n.startsWith('_') && !n.includes('/_');
  });

  // Sort to prioritize clean standard MP4s (e.g. non-_512kb if full is available, or keep episodes)
  const episodes: MovieEpisode[] = mp4s.slice(0, 30).map((f, idx) => {
    const encodedPath = f.name!
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    const baseName = (f.name!.split('/').pop() || f.name!)
      .replace(/\.mp4$/i, '')
      .replace(/[_]+/g, ' ')
      .trim();
    return {
      id: `${identifier}_ep_${idx}`,
      title: f.title?.trim() || baseName || `Part ${idx + 1}`,
      videoUrl: `https://archive.org/download/${encodeURIComponent(identifier)}/${encodedPath}`,
      durationSec: parseLengthSec(f.length),
      format: f.format || 'MP4',
    };
  });

  if (episodes.length > 0) {
    episodeCache.set(identifier, { at: Date.now(), episodes });
  }
  return episodes;
}
