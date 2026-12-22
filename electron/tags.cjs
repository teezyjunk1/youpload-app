// Tag suggestions from YouTube search and autocomplete.
const { ipcMain } = require('electron');
const https = require('https');

function isCleanEnglishTag(str) {
  if (!str || typeof str !== 'string') return false;
  const t = str.trim();
  // Reject any Cyrillic characters (Russian / Ukrainian: а-я, А-Я, і, ї, є, ґ, etc.)
  if (/[\u0400-\u04FF\u0500-\u052F]/.test(t)) return false;
  // Reject any non-ASCII or non-printable characters
  if (/[^\x20-\x7E]/.test(t)) return false;
  // Must contain at least one English alphanumeric character
  if (!/[a-zA-Z0-9]/.test(t)) return false;
  // Avoid dangerous characters
  if (/[<>{}[\]\\^`~|]/.test(t)) return false;
  return true;
}

const GENERIC_STANDALONE_BLACKLIST = new Set([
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

function fetchYoutubeSearchVideoIds(q) {
  return new Promise((resolve) => {
    if (!q || typeof q !== 'string') return resolve([]);
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(q.trim())}`;
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        timeout: 4500,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          const ids = [];
          const regex = /"videoId":"([a-zA-Z0-9_-]{11})"/g;
          let match;
          while ((match = regex.exec(data)) !== null) {
            if (!ids.includes(match[1])) ids.push(match[1]);
          }
          resolve(ids.slice(0, 8));
        });
      }
    );
    req.on('error', () => resolve([]));
    req.on('timeout', () => {
      req.destroy();
      resolve([]);
    });
  });
}

function fetchVideoKeywords(videoId) {
  return new Promise((resolve) => {
    if (!videoId) return resolve([]);
    const url = `https://www.youtube.com/watch?v=${videoId}`;
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        timeout: 3500,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          const m = data.match(/<meta name="keywords" content="([^"]+)"/);
          if (m) {
            const defaultYT = new Set([
              'video', 'sharing', 'camera phone', 'video phone', 'free', 'upload',
              'відео', 'поділитися', 'камерофон', 'відеотелефон', 'безкоштовно', 'завантажити',
              'видео', 'поделиться', 'телефон с камерой', 'видеотелефон', 'бесплатно', 'загрузить'
            ]);
            const tags = m[1]
              .split(',')
              .map((s) => s.trim().toLowerCase().replace(/[<>]/g, ''))
              .filter((s) => s && !defaultYT.has(s) && isCleanEnglishTag(s) && !GENERIC_STANDALONE_BLACKLIST.has(s));
            resolve(tags);
          } else {
            resolve([]);
          }
        });
      }
    );
    req.on('error', () => resolve([]));
    req.on('timeout', () => {
      req.destroy();
      resolve([]);
    });
  });
}

function fetchYoutubeSuggestions(query) {
  return new Promise((resolve) => {
    if (!query || typeof query !== 'string') return resolve([]);
    // Force English and US region so suggestions are always in English
    const url = `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(query.trim())}&hl=en&gl=us`;
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'application/json, text/javascript, */*; q=0.01',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        timeout: 4000,
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && Array.isArray(parsed[1])) {
              return resolve(parsed[1]);
            }
          } catch {}
          resolve([]);
        });
      }
    );
    req.on('error', () => resolve([]));
    req.on('timeout', () => {
      req.destroy();
      resolve([]);
    });
  });
}

ipcMain.handle('desktop:suggest-tags', async (_event, query) => {
  try {
    if (!query || typeof query !== 'string') {
      return { success: false, tags: [], error: 'Query is empty' };
    }
    const clean = query.trim().toLowerCase();
    if (!isCleanEnglishTag(clean)) {
      return { success: false, tags: [], error: 'Please enter query using English characters only.' };
    }

    const querySet = new Set();
    querySet.add(clean);

    // Normalize separators like +, x, &, vs, commas
    const spaceClean = clean.replace(/[+&,]/g, ' ').replace(/\s+/g, ' ').trim();
    if (spaceClean) querySet.add(spaceClean);

    // Identify artists / key phrases
    const stopWords = new Set([
      'type', 'beat', 'beats', 'free', 'prod', 'produced', 'producer',
      'instrumental', 'instrumentals', 'remake', 'tutorial', 'for', 'profit',
      'and', 'with', 'the', '2025', '2026', 'bpm', 'fl', 'studio', 'mp3', 'wav'
    ]);
    const coreArtists = spaceClean
      .split(/\s+/)
      .filter((w) => w.length > 1 && !stopWords.has(w));

    // Targeted searches with artists
    if (coreArtists.length >= 2) {
      querySet.add(`${coreArtists[0]} x ${coreArtists[1]} type beat`);
      querySet.add(`${coreArtists[0]} type beat`);
      querySet.add(`${coreArtists[1]} type beat`);
      querySet.add(`free ${coreArtists[0]} x ${coreArtists[1]} type beat`);
      querySet.add(`${coreArtists[0]} x ${coreArtists[1]} instrumental`);
    } else if (coreArtists.length === 1) {
      querySet.add(`${coreArtists[0]} type beat`);
      querySet.add(`free ${coreArtists[0]} type beat`);
      querySet.add(`${coreArtists[0]} type beat hard`);
      querySet.add(`${coreArtists[0]} instrumental`);
    }

    // Concurrently fetch:
    // 1) Real ranking YouTube video IDs for this exact search query
    // 2) Autocomplete suggestions from YouTube
    const queries = Array.from(querySet).slice(0, 8);
    const videoIdsPromise = fetchYoutubeSearchVideoIds(clean);
    const suggestPromise = Promise.all(queries.map((q) => fetchYoutubeSuggestions(q)));

    const [videoIds, suggestResults] = await Promise.all([videoIdsPromise, suggestPromise]);

    // 3) Scrape actual tags from top ranking videos
    const scrapedTagLists = await Promise.all(videoIds.map((id) => fetchVideoKeywords(id)));

    const pool = new Set();
    if (isCleanEnglishTag(clean) && !GENERIC_STANDALONE_BLACKLIST.has(clean)) {
      pool.add(clean);
    }
    if (spaceClean && spaceClean !== clean && isCleanEnglishTag(spaceClean) && !GENERIC_STANDALONE_BLACKLIST.has(spaceClean)) {
      pool.add(spaceClean);
    }

    // 4) Add real tags scraped directly from top-ranking YouTube videos (where real scene artists live!)
    const discoveredRelatedArtists = new Set();
    for (const tagList of scrapedTagLists) {
      for (const t of tagList) {
        if (t && isCleanEnglishTag(t) && !GENERIC_STANDALONE_BLACKLIST.has(t)) {
          pool.add(t);

          // Extract discovered artist names from "artist type beat"
          const m = t.match(/^([a-z0-9_\-\s]{2,24})\s+(?:type\s+beat|beat|instrumental)$/i);
          if (m) {
            const rawArtist = m[1].replace(/^(?:free|hard|dark|melodic)\s+/i, '').trim();
            if (rawArtist && rawArtist.length >= 2 && !stopWords.has(rawArtist) && !coreArtists.includes(rawArtist)) {
              discoveredRelatedArtists.add(rawArtist);
            }
          }
        }
      }
    }

    // 5) Add YouTube autocomplete suggestions
    for (const list of suggestResults) {
      for (const item of list) {
        if (typeof item === 'string') {
          const t = item.trim().toLowerCase().replace(/[<>]/g, '').replace(/\s+/g, ' ');
          if (
            t &&
            t.length <= 80 &&
            isCleanEnglishTag(t) &&
            !GENERIC_STANDALONE_BLACKLIST.has(t)
          ) {
            pool.add(t);
          }
        }
      }
    }

    // 6) Synthesize core artist type beats
    for (const a of coreArtists) {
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
    }

    if (coreArtists.length >= 2) {
      pool.add(`${coreArtists[0]} x ${coreArtists[1]} type beat`);
      pool.add(`${coreArtists[1]} x ${coreArtists[0]} type beat`);
      pool.add(`${coreArtists[0]} + ${coreArtists[1]} type beat`);
      pool.add(`free ${coreArtists[0]} x ${coreArtists[1]} type beat`);
      pool.add(`hard ${coreArtists[0]} x ${coreArtists[1]} type beat`);
      pool.add(`${coreArtists[0]} x ${coreArtists[1]} instrumental`);
      pool.add(`${coreArtists[0]} x ${coreArtists[1]} type beat 2026`);
      pool.add(`free ${coreArtists[0]} x ${coreArtists[1]} instrumental`);
    }

    // 7) For discovered related scene artists, add their type beats too!
    for (const rel of Array.from(discoveredRelatedArtists).slice(0, 10)) {
      pool.add(`${rel} type beat`);
      pool.add(`free ${rel} type beat`);
      if (coreArtists.length > 0) {
        pool.add(`${coreArtists[0]} x ${rel} type beat`);
      }
    }

    return {
      success: true,
      tags: Array.from(pool),
    };
  } catch (err) {
    console.error('[Youpload] Error suggesting tags:', err);
    return { success: false, tags: [], error: err.message };
  }
});
