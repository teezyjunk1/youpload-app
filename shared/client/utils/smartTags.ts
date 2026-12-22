import type { SmartTagsConfig, NicknameAtOption, TextCasingOption } from '@app/types';

export const DEFAULT_SMART_TAGS_CONFIG: SmartTagsConfig = {
  pattern: '{beatname} {bpm} {key} {yourname} {coprod1}',
  defaultProducerName: '',
  atSignOption: 'original',
  casingOption: 'original',
  collaboratorSeparator: ' x ',
  fallbackKey: '',
  fallbackBpm: '',
  fallbackDetune: '',
};

export interface TagInfo {
  tag: string;
  name: string;
  example: string;
  description: string;
}

export const SUPPORTED_SMART_TAGS: TagInfo[] = [
  {
    tag: '{beatname}',
    name: 'Beat Name',
    example: 'EUPHORIA, midnight, Neon Nights',
    description: 'Primary title or beat name extracted from the start of the filename.',
  },
  {
    tag: '{bpm}',
    name: 'Tempo / BPM',
    example: '140, 155, 128',
    description: 'Numeric track tempo in beats per minute.',
  },
  {
    tag: '{key}',
    name: 'Musical Key',
    example: 'd#m, C# Minor, Am, F#',
    description: 'Musical scale and root key of the beat.',
  },
  {
    tag: '{detune}',
    name: 'Detune / Tuning',
    example: '+50c, -24cents, 452hz',
    description: 'Pitch detune deviation in cents (+/-c, +/-cents) or master tuning in Hertz (hz, hertz).',
  },
  {
    tag: '{yourname}',
    name: 'Your Name / Producer',
    example: 'APEX, @prodbyapex',
    description: 'Your producer alias extracted from the filename or your default handle.',
  },
  {
    tag: '{coprod1}',
    name: 'Co-Producer 1',
    example: 'SKYE, @skye',
    description: 'First co-producer or featured artist handle.',
  },
  {
    tag: '{coprod2}',
    name: 'Co-Producer 2',
    example: 'METRO, @metro',
    description: 'Second co-producer handle.',
  },
  {
    tag: '{producers}',
    name: 'All Producers (You + Coprods)',
    example: 'APEX x SKYE',
    description: 'Full production credits: your name followed by all collaborators.',
  },
  {
    tag: '{filename}',
    name: 'Full Filename',
    example: 'HYPERPOP 145 KAI CASH BLAZE',
    description: 'Original file name without the audio file extension.',
  },
];

export interface SmartTagPreset {
  id: string;
  title: string;
  pattern: string;
  sampleFilename: string;
  description: string;
}

export const SMART_TAG_PRESETS: SmartTagPreset[] = [
  {
    id: 'space_bpm_collabs',
    title: 'Space Separated + 2 Coprods',
    pattern: '{beatname} {bpm} {yourname} {coprod1} {coprod2}',
    sampleFilename: 'EUPHORIA 145 APEX SKYE BLAZE.wav',
    description: 'Beat name, BPM, your name, and two co-producer handles',
  },
  {
    id: 'space_bpm_key_handles',
    title: 'Key & @Handles',
    pattern: '{beatname} {bpm} {key} {yourname} {coprod1}',
    sampleFilename: 'midnight 132 f#m @prodbyapex @skye.mp3',
    description: 'Beat name, BPM, musical key, and handles with @',
  },
  {
    id: 'space_bpm_key_detune',
    title: 'BPM, Key & Detune',
    pattern: '{beatname} {bpm} {key} {detune} {yourname} {coprod1}',
    sampleFilename: 'EUPHORIA 140 d#m +50c @prodbyapex @skye.wav',
    description: 'Beat name, tempo, musical key, detune cents/Hz, and producers',
  },
  {
    id: 'hyphen_separated',
    title: 'Hyphens & BPM Tag',
    pattern: '{beatname} - {bpm} - {key} - {yourname} x {coprod1}',
    sampleFilename: 'CHOPPA - 160BPM - E Minor - 808KID x METRO.mp3',
    description: 'Hyphen-separated format with tempo and musical key',
  },
  {
    id: 'simple_solo',
    title: 'Solo Producer',
    pattern: '{beatname} {bpm} {yourname}',
    sampleFilename: 'SUNSET VIBES 140 APEX.mp3',
    description: 'Quick solo beat pattern with beat name, BPM, and handle',
  },
  {
    id: 'underscore_format',
    title: 'Underscore Delimited',
    pattern: '{beatname}_{bpm}_{key}_{yourname}_{coprod1}',
    sampleFilename: 'Tokyo_130_Am_Apex_Skye.wav',
    description: 'Underscore format commonly used in DAW export presets',
  },
];

/**
 * Remove audio file extension
 */
export function stripAudioExtension(filename: string): string {
  return filename.replace(/\.(mp3|wav|flac|m4a|aac|ogg|aiff|wma|opus)$/i, '').trim();
}

/**
 * Format nickname according to @ settings and casing
 */
export function formatNickname(
  rawName: string,
  atOption: NicknameAtOption = 'original',
  casingOption: TextCasingOption = 'original'
): string {
  if (!rawName || !rawName.trim()) return '';
  const trimmed = rawName.trim();
  const hadAt = trimmed.startsWith('@');
  const baseName = hadAt ? trimmed.slice(1).trim() : trimmed;

  if (!baseName) return '';

  let casedName = baseName;
  if (casingOption === 'uppercase') {
    casedName = baseName.toUpperCase();
  } else if (casingOption === 'lowercase') {
    casedName = baseName.toLowerCase();
  } else if (casingOption === 'titlecase') {
    casedName = baseName.replace(/\b\w+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  }

  if (atOption === 'add') {
    return `@${casedName}`;
  }
  if (atOption === 'remove') {
    return casedName;
  }
  // 'original'
  return hadAt ? `@${casedName}` : casedName;
}

/**
 * Format general text according to casing settings
 */
export function formatText(text: string, casingOption: TextCasingOption = 'original'): string {
  if (!text || !text.trim()) return '';
  const trimmed = text.trim();
  if (casingOption === 'uppercase') {
    return trimmed.toUpperCase();
  }
  if (casingOption === 'lowercase') {
    return trimmed.toLowerCase();
  }
  if (casingOption === 'titlecase') {
    return trimmed.replace(/\b\w+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  }
  return trimmed;
}

/**
 * Format musical key
 */
export function formatKey(key: string, casingOption: TextCasingOption = 'original'): string {
  if (!key || !key.trim()) return '';
  const trimmed = key.trim();
  if (casingOption === 'uppercase') {
    return trimmed.toUpperCase();
  }
  if (casingOption === 'lowercase') {
    return trimmed.toLowerCase();
  }
  if (casingOption === 'titlecase') {
    return trimmed
      .replace(/^([a-gA-G])([bB#]?)/, (_, note, acc) => note.toUpperCase() + (acc ? acc : ''))
      .replace(/\b(minor|major|min|maj)\b/gi, (m) => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase());
  }
  return trimmed;
}

/**
 * Test whether a token looks like a BPM value (e.g. "157", "130", "140bpm", "160BPM")
 */
export function isBpmToken(token: string): boolean {
  return /^\d{2,3}(?:bpm)?$/i.test(token.trim());
}

/**
 * Test whether a token looks like a musical key (e.g. "d#m", "Am", "C#m", "F#", "Fm", "Cmin")
 */
export function isKeyToken(token: string): boolean {
  const t = token.replace(/[()]/g, '').trim();
  if (/^[0-9]/.test(t)) return false;
  return /^(?:[a-gA-G][b#]?(?:\s*(?:m|maj|min|major|minor|maj7|min7))?)$/i.test(t) && t !== 'AM' && t !== 'A';
}

export interface GluedBpmKey {
  bpm: string;
  key: string;
  order: 'bpm-key' | 'key-bpm';
  sep: string;
}

/**
 * Split a glued BPM+Key token like "132f#m", "140bpmC#m", "150_Am", "f#m132"
 */
export function splitBpmAndKey(token: string): GluedBpmKey | null {
  const clean = token.replace(/[()[\]]/g, '').trim();
  // BPM then Key e.g. "132f#m", "140bpmC#m", "150_Am", "145-Fm"
  const m1 = clean.match(/^(\d{2,3})(?:bpm)?[_\-\s]*([a-gA-G][bB#]?(?:\s*(?:m|maj|min|major|minor|maj7|min7))?)$/i);
  if (m1) {
    let sep = '';
    if (clean.includes('_')) sep = '_';
    else if (clean.includes('-')) sep = '-';
    return { bpm: m1[1], key: m1[2], order: 'bpm-key', sep };
  }
  // Key then BPM e.g. "f#m132", "c#m_140", "Am150bpm"
  const m2 = clean.match(/^([a-gA-G][bB#]?(?:\s*(?:m|maj|min|major|minor|maj7|min7))?)[_\-\s]*(\d{2,3})(?:bpm)?$/i);
  if (m2) {
    let sep = '';
    if (clean.includes('_')) sep = '_';
    else if (clean.includes('-')) sep = '-';
    return { bpm: m2[2], key: m2[1], order: 'key-bpm', sep };
  }
  return null;
}

/**
 * Test whether a token looks like a Detune / Tuning value (e.g. "+50c", "-24cents", "452hz", "432hertz")
 * Supports +/-*c, +/-*cents, *hz, *hertz, and signed integers
 */
export function isDetuneToken(token: string): boolean {
  const t = token.replace(/[()[\]]/g, '').trim();
  // cents: e.g. +50c, -24cents, 50c, +100cents, -50c, +50 c
  if (/^[+\-&]?\d{1,4}\s*(?:c|cents?)$/i.test(t)) return true;
  // hertz: e.g. 452hz, 432Hz, 440hz, 452hertz, 432 hertz
  if (/^[+\-&]?\d{2,4}\s*(?:hz|hertz)$/i.test(t)) return true;
  // explicit signed cents without unit e.g. +50, -25
  if (/^[+-]\d{1,3}$/.test(t)) return true;
  return false;
}

/**
 * Automatically detect a Smart Tags pattern based on an audio filename
 */
export function autoDetectPattern(filename: string): string {
  const clean = stripAudioExtension(filename);
  if (!clean) return '{beatname} {bpm} {key} {yourname} {coprod1}';

  // Detect delimiter
  let delimiter = ' ';
  if (clean.includes(' - ')) {
    delimiter = ' - ';
  } else if (clean.includes(' _ ')) {
    delimiter = ' _ ';
  } else if (clean.includes('_') && !clean.includes(' ')) {
    delimiter = '_';
  }

  const rawTokens = clean.split(delimiter).map((t) => t.trim()).filter(Boolean);
  if (rawTokens.length <= 1) {
    const singleGlued = splitBpmAndKey(rawTokens[0] || '');
    if (singleGlued) {
      return singleGlued.order === 'bpm-key'
        ? `{bpm}${singleGlued.sep}{key}`
        : `{key}${singleGlued.sep}{bpm}`;
    }
    return '{beatname}';
  }

  // Pre-normalize compound tokens (e.g. "130" + "bpm" or "C#" + "minor" or "prod." + "name" or "+50" + "c")
  const tokens: string[] = [];
  for (let i = 0; i < rawTokens.length; i++) {
    const cur = rawTokens[i];
    const next = rawTokens[i + 1];
    if (/^\d{2,3}$/.test(cur) && next && /^bpm$/i.test(next)) {
      tokens.push(`${cur} ${next}`);
      i++;
    } else if (/^[a-gA-G][b#]?$/.test(cur) && next && /^(?:minor|major|min|maj)$/i.test(next)) {
      tokens.push(`${cur} ${next}`);
      i++;
    } else if (/^\(?prod\.?$/i.test(cur) && next) {
      tokens.push(`${cur} ${next}`);
      i++;
    } else if (/^[+\-&]?\d{1,4}$/.test(cur) && next && /^(?:c|cents?|hz|hertz)$/i.test(next)) {
      tokens.push(`${cur}${next}`);
      i++;
    } else {
      tokens.push(cur);
    }
  }

  // Find index of glued BPM+Key, or separate BPM / Key / Detune
  const gluedIdx = tokens.findIndex((t) => splitBpmAndKey(t) !== null);
  const bpmIdx = tokens.findIndex((t) => isBpmToken(t));
  const keyIdx = tokens.findIndex((t, idx) => idx !== bpmIdx && isKeyToken(t));
  const detuneIdx = tokens.findIndex((t) => isDetuneToken(t));
  const handleIdx = tokens.findIndex((t) => t.startsWith('@') || /^\(?prod/i.test(t));

  const metaIndices = [gluedIdx, bpmIdx, keyIdx, detuneIdx, handleIdx].filter((i) => i > 0);
  const firstMetaIdx = metaIndices.length > 0 ? Math.min(...metaIndices) : -1;

  if (firstMetaIdx <= 0 && gluedIdx === -1 && bpmIdx === -1 && keyIdx === -1 && detuneIdx === -1 && handleIdx === -1) {
    return '{beatname}';
  }

  const patternParts: string[] = [];
  let foundBeatname = false;
  let foundBpm = false;
  let foundKey = false;
  let foundDetune = false;
  let foundYourname = false;
  let collabCount = 0;

  if (firstMetaIdx > 0) {
    patternParts.push('{beatname}');
    foundBeatname = true;

    for (let i = firstMetaIdx; i < tokens.length; i++) {
      const curToken = tokens[i];
      const glued = splitBpmAndKey(curToken);

      if (glued && (!foundBpm || !foundKey)) {
        if (glued.order === 'bpm-key') {
          patternParts.push(`{bpm}${glued.sep}{key}`);
        } else {
          patternParts.push(`{key}${glued.sep}{bpm}`);
        }
        foundBpm = true;
        foundKey = true;
      } else if (i === bpmIdx) {
        patternParts.push('{bpm}');
        foundBpm = true;
      } else if (i === keyIdx) {
        patternParts.push('{key}');
        foundKey = true;
      } else if (i === detuneIdx) {
        patternParts.push('{detune}');
        foundDetune = true;
      } else if (curToken.startsWith('@') || /^\(?prod/i.test(curToken)) {
        if (!foundYourname) {
          patternParts.push('{yourname}');
          foundYourname = true;
        } else {
          collabCount++;
          patternParts.push(`{coprod${collabCount}}`);
        }
      } else {
        if (!foundYourname) {
          patternParts.push('{yourname}');
          foundYourname = true;
        } else {
          collabCount++;
          patternParts.push(`{coprod${collabCount}}`);
        }
      }
    }
  } else {
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      const glued = splitBpmAndKey(t);
      if (!foundBeatname) {
        patternParts.push('{beatname}');
        foundBeatname = true;
      } else if (glued && (!foundBpm || !foundKey)) {
        if (glued.order === 'bpm-key') {
          patternParts.push(`{bpm}${glued.sep}{key}`);
        } else {
          patternParts.push(`{key}${glued.sep}{bpm}`);
        }
        foundBpm = true;
        foundKey = true;
      } else if (!foundBpm && isBpmToken(t)) {
        patternParts.push('{bpm}');
        foundBpm = true;
      } else if (!foundKey && isKeyToken(t)) {
        patternParts.push('{key}');
        foundKey = true;
      } else if (!foundDetune && isDetuneToken(t)) {
        patternParts.push('{detune}');
        foundDetune = true;
      } else if (!foundYourname) {
        patternParts.push('{yourname}');
        foundYourname = true;
      } else {
        collabCount++;
        patternParts.push(`{coprod${collabCount}}`);
      }
    }
  }

  return patternParts.join(delimiter);
}

export interface ParsedSmartTags {
  beatname: string;
  bpm: string;
  key: string;
  detune: string;
  yourname: string;
  coprod1: string;
  coprod2: string;
  coprod3: string;
  coprods: string;
  collaborator1: string;
  collaborator2: string;
  collaborator3: string;
  collaborators: string;
  producers: string;
  filename: string;
  [key: string]: string;
}

/**
 * Parse an audio filename using the user's pattern and settings
 */
export function parseFilename(filename: string, userConfig?: Partial<SmartTagsConfig>): ParsedSmartTags {
  const config: SmartTagsConfig = { ...DEFAULT_SMART_TAGS_CONFIG, ...(userConfig || {}) };
  const cleanFilename = stripAudioExtension(filename);

  if (!cleanFilename) {
    const formattedDefault = formatNickname(config.defaultProducerName, config.atSignOption, config.casingOption);
    return {
      beatname: '',
      bpm: config.fallbackBpm || '',
      key: config.fallbackKey || '',
      detune: config.fallbackDetune || '',
      yourname: formattedDefault,
      coprod1: '',
      coprod2: '',
      coprod3: '',
      coprods: '',
      collaborator1: '',
      collaborator2: '',
      collaborator3: '',
      collaborators: '',
      producers: formattedDefault,
      filename: '',
    };
  }

  const pattern = (config.pattern || DEFAULT_SMART_TAGS_CONFIG.pattern).trim();
  const tagMatches = Array.from(pattern.matchAll(/\{([a-zA-Z0-9_-]+)\}/g));
  const patternTags = tagMatches.map((m) => m[1].toLowerCase());

  const extractedRaw: Record<string, string> = {};
  let parsedSuccessfully = false;

  // Strategy 1: Build dynamic regex from pattern if valid
  if (patternTags.length > 0) {
    try {
      const regexParts: string[] = [];
      let lastIndex = 0;

      for (let i = 0; i < tagMatches.length; i++) {
        const match = tagMatches[i];
        const matchIndex = match.index ?? 0;
        const literalBefore = pattern.substring(lastIndex, matchIndex);

        const prevTag = i > 0 ? patternTags[i - 1] : '';
        const curTag = patternTags[i];
        const isBpmKeyBoundary =
          (prevTag === 'bpm' && curTag === 'key') ||
          (prevTag === 'key' && curTag === 'bpm');

        if (literalBefore) {
          let escaped = literalBefore
            .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
            .replace(/\s+/g, '\\s+')
            .replace(/-/g, '[\\s\\-_]+');
          if (isBpmKeyBoundary) {
            escaped = '[\\s\\-_]*';
          }
          regexParts.push(escaped);
        } else if (isBpmKeyBoundary) {
          regexParts.push('[\\s\\-_]*');
        }

        const tagName = match[1].toLowerCase();
        if (tagName === 'bpm') {
          regexParts.push('(\\d{2,3}(?:\\s*bpm)?)');
        } else if (tagName === 'key') {
          regexParts.push('([a-gA-G][bB#]?(?:\\s*(?:m|maj|min|major|minor|maj7|min7))?)');
        } else if (tagName === 'detune') {
          regexParts.push('([+\\-&]?\\d{1,4}(?:\\s*(?:c|cents?|hz|hertz))?)');
        } else if (tagName === 'beatname') {
          regexParts.push(i === tagMatches.length - 1 ? '(.+)' : '(.+?)');
        } else {
          regexParts.push(i === tagMatches.length - 1 ? '(@?\\S+(?:\\s+@?\\S+)*)' : '(@?\\S+)');
        }

        lastIndex = matchIndex + match[0].length;
      }

      const literalAfter = pattern.substring(lastIndex);
      if (literalAfter) {
        regexParts.push(literalAfter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'));
      }

      const fullRegex = new RegExp(`^${regexParts.join('')}$`, 'i');
      const execResult = fullRegex.exec(cleanFilename);

      if (execResult && execResult.length === patternTags.length + 1) {
        for (let i = 0; i < patternTags.length; i++) {
          extractedRaw[patternTags[i]] = execResult[i + 1]?.trim() || '';
        }
        parsedSuccessfully = true;
      }
    } catch {
      parsedSuccessfully = false;
    }
  }

  // Strategy 2: Intelligent token-based alignment fallback
  if (!parsedSuccessfully) {
    const rawTokens = cleanFilename
      .replace(/[_-]/g, ' ')
      .split(/\s+/)
      .map((t) => t.trim())
      .filter(Boolean);

    // Expand glued BPM+Key tokens (e.g. "132f#m" -> "132", "f#m")
    const tokens: string[] = [];
    for (const t of rawTokens) {
      const glued = splitBpmAndKey(t);
      if (glued) {
        if (glued.order === 'bpm-key') {
          tokens.push(glued.bpm, glued.key);
        } else {
          tokens.push(glued.key, glued.bpm);
        }
      } else {
        tokens.push(t);
      }
    }

    if (tokens.length === patternTags.length && patternTags.length > 0) {
      for (let i = 0; i < patternTags.length; i++) {
        extractedRaw[patternTags[i]] = tokens[i];
      }
      parsedSuccessfully = true;
    } else if (patternTags.includes('bpm')) {
      const bpmIndex = tokens.findIndex((t) => isBpmToken(t));

      if (bpmIndex !== -1) {
        extractedRaw['bpm'] = tokens[bpmIndex].replace(/bpm$/i, '').trim();

        const beatTokens = tokens.slice(0, bpmIndex);
        if (beatTokens.length > 0) {
          extractedRaw['beatname'] = beatTokens.join(' ');
        }

        let remaining = tokens.slice(bpmIndex + 1);

        if (
          remaining.length >= 2 &&
          /^[a-gA-G][bB#]?$/.test(remaining[0]) &&
          /^(?:minor|major|min|maj|maj7|min7)$/i.test(remaining[1])
        ) {
          extractedRaw['key'] = `${remaining[0]} ${remaining[1]}`;
          remaining = remaining.slice(2);
        } else if (remaining.length > 0 && isKeyToken(remaining[0])) {
          extractedRaw['key'] = remaining[0];
          remaining = remaining.slice(1);
        }

        // Extract detune if next or present in remaining tokens
        const detuneIndex = remaining.findIndex((t) => isDetuneToken(t));
        if (detuneIndex !== -1) {
          extractedRaw['detune'] = remaining[detuneIndex];
          remaining = remaining.filter((_, idx) => idx !== detuneIndex);
        }

        const remainingPatternTags = patternTags.filter((t) => t !== 'beatname' && t !== 'bpm' && t !== 'key' && t !== 'detune');
        for (let i = 0; i < remainingPatternTags.length; i++) {
          if (i < remaining.length) {
            extractedRaw[remainingPatternTags[i]] = remaining[i];
          }
        }
        parsedSuccessfully = true;
      }
    }

    if (!parsedSuccessfully && tokens.length > 0) {
      for (let i = 0; i < patternTags.length; i++) {
        if (i < tokens.length) {
          extractedRaw[patternTags[i]] = tokens[i];
        }
      }
    }
  }

  if (extractedRaw['bpm']) {
    extractedRaw['bpm'] = extractedRaw['bpm'].replace(/bpm$/i, '').trim();
  }

  // Detune & Key safeguards:
  // If yourname accidentally caught a detune token (e.g. "+50c", "452hz", "-24cents")
  if (extractedRaw['yourname'] && isDetuneToken(extractedRaw['yourname']) && !extractedRaw['detune']) {
    extractedRaw['detune'] = extractedRaw['yourname'];
    extractedRaw['yourname'] = extractedRaw['coprod1'] || extractedRaw['collaborator1'] || config.defaultProducerName || '';
    extractedRaw['coprod1'] = extractedRaw['coprod2'] || extractedRaw['collaborator2'] || '';
    extractedRaw['coprod2'] = extractedRaw['coprod3'] || extractedRaw['collaborator3'] || '';
    extractedRaw['coprod3'] = '';
    extractedRaw['collaborator1'] = extractedRaw['coprod1'];
    extractedRaw['collaborator2'] = extractedRaw['coprod2'];
    extractedRaw['collaborator3'] = '';
  }

  // If yourname accidentally caught a musical key token (e.g. "f#m", "C#m", "Am")
  // and no key was explicitly extracted, shift it to key and shift collaborators.
  if (extractedRaw['yourname'] && isKeyToken(extractedRaw['yourname']) && !extractedRaw['key']) {
    extractedRaw['key'] = extractedRaw['yourname'];
    extractedRaw['yourname'] = extractedRaw['coprod1'] || extractedRaw['collaborator1'] || config.defaultProducerName || '';
    extractedRaw['coprod1'] = extractedRaw['coprod2'] || extractedRaw['collaborator2'] || '';
    extractedRaw['coprod2'] = extractedRaw['coprod3'] || extractedRaw['collaborator3'] || '';
    extractedRaw['coprod3'] = '';
    extractedRaw['collaborator1'] = extractedRaw['coprod1'];
    extractedRaw['collaborator2'] = extractedRaw['coprod2'];
    extractedRaw['collaborator3'] = '';
  }

  if (extractedRaw['key'] && isDetuneToken(extractedRaw['key']) && !extractedRaw['detune']) {
    extractedRaw['detune'] = extractedRaw['key'];
    extractedRaw['key'] = '';
  }

  const rawBeatname = extractedRaw['beatname'] || extractedRaw['title'] || extractedRaw['beat'] || cleanFilename;
  const rawBpm = extractedRaw['bpm'] || config.fallbackBpm || '';
  const rawKey = extractedRaw['key'] || config.fallbackKey || '';
  const rawDetune = extractedRaw['detune'] || config.fallbackDetune || '';
  const rawYourName = extractedRaw['yourname'] || extractedRaw['producer'] || config.defaultProducerName || '';
  const rawCoprod1 = extractedRaw['coprod1'] || extractedRaw['coprod'] || extractedRaw['collaborator1'] || extractedRaw['collab1'] || extractedRaw['collaborator'] || '';
  const rawCoprod2 = extractedRaw['coprod2'] || extractedRaw['collaborator2'] || extractedRaw['collab2'] || '';
  const rawCoprod3 = extractedRaw['coprod3'] || extractedRaw['collaborator3'] || extractedRaw['collab3'] || '';

  const beatname = formatText(rawBeatname, config.casingOption);
  const bpm = rawBpm.trim();
  const key = formatKey(rawKey, config.casingOption);
  const detune = formatText(rawDetune, config.casingOption);
  const yourname = formatNickname(rawYourName, config.atSignOption, config.casingOption);
  const coprod1 = formatNickname(rawCoprod1, config.atSignOption, config.casingOption);
  const coprod2 = formatNickname(rawCoprod2, config.atSignOption, config.casingOption);
  const coprod3 = formatNickname(rawCoprod3, config.atSignOption, config.casingOption);

  const coprodsList = [coprod1, coprod2, coprod3].filter(Boolean);
  const separator = config.collaboratorSeparator || ' x ';
  const coprods = coprodsList.join(separator);
  const collaborators = coprods;

  const allProds = [yourname, ...coprodsList].filter(Boolean);
  const producers = allProds.join(separator);

  const result: ParsedSmartTags = {
    beatname,
    bpm,
    key,
    detune,
    yourname,
    coprod1,
    coprod2,
    coprod3,
    coprods,
    collaborator1: coprod1,
    collaborator2: coprod2,
    collaborator3: coprod3,
    collaborators,
    producers,
    filename: cleanFilename,
  };

  for (const [k, v] of Object.entries(extractedRaw)) {
    if (!(k in result)) {
      result[k] = formatText(v, config.casingOption);
    }
  }

  return result;
}

/**
 * Replaces all {tag} placeholders in a string with parsed values
 */
export function applySmartTags(templateText: string, tags: ParsedSmartTags): string {
  if (!templateText) return '';

  let replaced = templateText;

  for (const [key, val] of Object.entries(tags)) {
    const regex = new RegExp(`\\{${key}\\}`, 'gi');
    replaced = replaced.replace(regex, () => val);
  }

  replaced = replaced.replace(/\{beat\}/gi, () => tags.beatname || '');
  replaced = replaced.replace(/\{title\}/gi, () => tags.beatname || '');
  replaced = replaced.replace(/\{producer\}/gi, () => tags.yourname || '');
  replaced = replaced.replace(/\{tuning\}/gi, () => tags.detune || '');
  replaced = replaced.replace(/\{coprod\}/gi, () => tags.coprod1 || tags.collaborator1 || '');
  replaced = replaced.replace(/\{collaborator\}/gi, () => tags.coprod1 || tags.collaborator1 || '');
  replaced = replaced.replace(/\{collab1\}/gi, () => tags.coprod1 || tags.collaborator1 || '');
  replaced = replaced.replace(/\{collab2\}/gi, () => tags.coprod2 || tags.collaborator2 || '');
  replaced = replaced.replace(/\{collab3\}/gi, () => tags.coprod3 || tags.collaborator3 || '');
  replaced = replaced.replace(/\{collaborator1\}/gi, () => tags.coprod1 || tags.collaborator1 || '');
  replaced = replaced.replace(/\{collaborator2\}/gi, () => tags.coprod2 || tags.collaborator2 || '');
  replaced = replaced.replace(/\{collaborator3\}/gi, () => tags.coprod3 || tags.collaborator3 || '');
  replaced = replaced.replace(/\{coprods\}/gi, () => tags.coprods || tags.collaborators || '');
  replaced = replaced.replace(/\{collaborators\}/gi, () => tags.coprods || tags.collaborators || '');

  // Clean up any trailing separators caused by empty tags (e.g. "prod. APEX x " -> "prod. APEX")
  replaced = replaced.replace(/\s+(?:x|&|\+|,)\s*(?=[)\]-]|$|\n)/g, ' ');

  replaced = replaced
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n');

  return replaced;
}

/**
 * Replaces smart tags in an array of tags (e.g. for YouTube video tags)
 */
export function applySmartTagsToTags(templateTags: string[], tags: ParsedSmartTags): string[] {
  if (!Array.isArray(templateTags)) return [];

  const results: string[] = [];
  const seen = new Set<string>();

  for (const rawTag of templateTags) {
    if (!rawTag) continue;
    const resolved = applySmartTags(rawTag, tags).trim();
    if (resolved && !seen.has(resolved.toLowerCase())) {
      seen.add(resolved.toLowerCase());
      results.push(resolved);
    }
  }

  return results;
}
