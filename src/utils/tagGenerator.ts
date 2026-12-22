export const MAX_TAGS_LENGTH = 450;

export function isCleanEnglishTag(str: string): boolean {
  if (!str || typeof str !== 'string') return false;
  const t = str.trim();
  // Reject any Cyrillic characters (Russian / Ukrainian: а-я, А-Я, і, ї, є, ґ, etc.)
  if (/[\u0400-\u04FF\u0500-\u052F]/.test(t)) return false;
  // Reject any non-ASCII or non-printable characters
  if (/[^\x20-\x7E]/.test(t)) return false;
  // Must contain at least one English alphanumeric character
  if (!/[a-zA-Z0-9]/.test(t)) return false;
  // Avoid angle brackets or braces
  if (/[<>{}[\]\\^`~|]/.test(t)) return false;
  return true;
}

export const GENERIC_STANDALONE_BLACKLIST = new Set([
  'type beat',
  'type beats',
  'free type beat',
  'free type beats',
  'type beat 2026',
  'type beat 2025',
  'free for profit',
  'free for profit type beat',
  'for profit type beat',
  'rap beat',
  'rap beats',
  'trap beat',
  'trap beats',
  'trap type beat',
  'rap type beat',
  'hip hop beat',
  'hip hop type beat',
  'instrumental',
  'instrumentals',
  'beat',
  'beats',
  'beat 2026',
  'beat 2025',
  'free beat',
  'free beats',
  'hard beat',
  'hard beats',
  'producer',
  'prod',
  'fl studio',
  'tutorial',
]);

export function extractCoreQueryTerms(query: string): string[] {
  const clean = query
    .toLowerCase()
    .replace(/[+&,]/g, ' ')
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const stopWords = new Set([
    'type', 'beat', 'beats', 'free', 'prod', 'produced', 'producer',
    'instrumental', 'instrumentals', 'remake', 'tutorial', 'for', 'profit',
    'and', 'with', 'the', '2025', '2026', 'bpm', 'fl', 'studio', 'mp3', 'wav'
  ]);
  const words = clean.split(' ').filter((w) => w.length >= 2 && !stopWords.has(w));
  return words;
}

export async function fetchTagPool(query: string): Promise<string[]> {
  const clean = query.trim().toLowerCase();
  if (!clean || !isCleanEnglishTag(clean)) return [];

  // Attempt to call desktop Electron API
  if (typeof window !== 'undefined' && window.electronAPI?.suggestTags) {
    try {
      const res = await window.electronAPI.suggestTags(clean);
      if (res && res.success && Array.isArray(res.tags) && res.tags.length > 0) {
        // Enforce English-only and generic-blacklist on tags received from API
        const filtered = res.tags.filter(
          (t) => isCleanEnglishTag(t) && !GENERIC_STANDALONE_BLACKLIST.has(t.trim().toLowerCase())
        );
        if (filtered.length > 0) return filtered;
      }
    } catch (e) {
      console.warn('[tagGenerator] Failed to fetch via electronAPI, using fallback:', e);
    }
  }

  // Fallback synthesizer if running outside Electron or if offline
  return fallbackSynthesizePool(clean);
}

export function fallbackSynthesizePool(query: string): string[] {
  const pool = new Set<string>();
  const clean = query.trim().toLowerCase();
  if (!isCleanEnglishTag(clean)) return [];

  if (!GENERIC_STANDALONE_BLACKLIST.has(clean)) {
    pool.add(clean);
  }

  const spaceClean = clean.replace(/[+&,]/g, ' ').replace(/\s+/g, ' ').trim();
  if (spaceClean && spaceClean !== clean && !GENERIC_STANDALONE_BLACKLIST.has(spaceClean)) {
    pool.add(spaceClean);
  }

  const artists = extractCoreQueryTerms(clean);

  for (const a of artists) {
    pool.add(`${a} type beat`);
    pool.add(`free ${a} type beat`);
    pool.add(`${a} type beat free`);
    pool.add(`hard ${a} type beat`);
    pool.add(`${a} type beat 2026`);
    pool.add(`${a} instrumental`);
    pool.add(`${a} beat`);
    pool.add(`dark ${a} type beat`);
    pool.add(`melodic ${a} type beat`);
    pool.add(`${a} type beat hard`);
    pool.add(`free ${a} instrumental`);
    pool.add(`${a} drum kit`);
    pool.add(`${a} flp`);
    pool.add(`${a} sample pack`);
    pool.add(`aggressive ${a} type beat`);
    pool.add(`chill ${a} type beat`);
    pool.add(`${a} 808`);
  }

  if (artists.length >= 2) {
    pool.add(`${artists[0]} x ${artists[1]} type beat`);
    pool.add(`${artists[1]} x ${artists[0]} type beat`);
    pool.add(`${artists[0]} + ${artists[1]} type beat`);
    pool.add(`free ${artists[0]} x ${artists[1]} type beat`);
    pool.add(`hard ${artists[0]} x ${artists[1]} type beat`);
    pool.add(`${artists[0]} x ${artists[1]} instrumental`);
    pool.add(`${artists[0]} x ${artists[1]} type beat 2026`);
    pool.add(`free ${artists[0]} x ${artists[1]} instrumental`);
    pool.add(`${artists[0]} and ${artists[1]} type beat`);
    pool.add(`${artists[0]} ${artists[1]} beat`);
    pool.add(`dark ${artists[0]} x ${artists[1]} type beat`);
    pool.add(`melodic ${artists[0]} x ${artists[1]} type beat`);
  }

  return Array.from(pool);
}

export function buildGenerationFromPool(
  pool: string[],
  seed = 0,
  maxLength = MAX_TAGS_LENGTH
): string[] {
  if (!pool || !pool.length) return [];

  // Filter pool: English only and no generic standalone tags
  const cleanPool = pool.filter(
    (t) => isCleanEnglishTag(t) && !GENERIC_STANDALONE_BLACKLIST.has(t.trim().toLowerCase())
  );
  if (!cleanPool.length) return [];

  const candidates = [...cleanPool];

  if (seed === 0) {
    // Generation 1: Top direct query matches + core type beat variations
    candidates.sort((a, b) => {
      const aIsCore = /x|\+|type beat/.test(a) ? 1 : 0;
      const bIsCore = /x|\+|type beat/.test(b) ? 1 : 0;
      if (bIsCore !== aIsCore) return bIsCore - aIsCore;
      return a.length - b.length;
    });
  } else if (seed === 1) {
    // Generation 2: Beatmaker/Producer variations (free, hard, instrumental, drum kit, flp, collab)
    candidates.sort((a, b) => {
      const aScore =
        (/hard|free|instrumental|kit|flp|sample/.test(a) ? 15 : 0) +
        (/x|\+/.test(a) ? 10 : 0);
      const bScore =
        (/hard|free|instrumental|kit|flp|sample/.test(b) ? 15 : 0) +
        (/x|\+/.test(b) ? 10 : 0);
      if (bScore !== aScore) return bScore - aScore;
      return b.length - a.length;
    });
  } else if (seed === 2) {
    // Generation 3: Vibe, Mood & Stylistic variations (dark, melodic, aggressive, 2026, 808, chill)
    candidates.sort((a, b) => {
      const aScore =
        (/dark|melodic|aggressive|2026|808|chill|sad|fast/.test(a) ? 20 : 0) +
        (/instrumental/.test(a) ? 5 : 0);
      const bScore =
        (/dark|melodic|aggressive|2026|808|chill|sad|fast/.test(b) ? 20 : 0) +
        (/instrumental/.test(b) ? 5 : 0);
      if (bScore !== aScore) return bScore - aScore;
      return a.localeCompare(b);
    });
  } else {
    // Fallback seed shuffle
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.abs(Math.sin(seed * 7919 + i) * 10000)) % (i + 1);
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
  }

  const selected: string[] = [];
  let currentLen = 0;

  for (const raw of candidates) {
    const tag = raw.trim().toLowerCase().replace(/[<>]/g, '').replace(/\s+/g, ' ');
    if (!tag || selected.includes(tag) || GENERIC_STANDALONE_BLACKLIST.has(tag)) continue;
    if (!isCleanEnglishTag(tag)) continue;

    const addedLen = selected.length === 0 ? tag.length : tag.length + 1; // + comma
    if (currentLen + addedLen <= maxLength) {
      selected.push(tag);
      currentLen += addedLen;
    }
  }

  return selected;
}
