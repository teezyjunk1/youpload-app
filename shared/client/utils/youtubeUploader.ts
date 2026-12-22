import { getYouTubeAccessToken } from '@app/utils/youtubeAuth';
import type { Visibility } from '@app/types';

export interface UploadMetadata {
  title: string;
  description: string;
  tags: string[];
  visibility: Visibility;
  /** Release moment as a full ISO date with its offset. */
  scheduledDate?: string;
}

export function parseYouTubeError(err: unknown, metadata?: UploadMetadata): string {
  if (!err) return 'YouTube upload failed';
  const errorObj = (err as { error?: any }).error || err;
  const mainMsg =
    typeof errorObj === 'string'
      ? errorObj
      : typeof errorObj?.message === 'string'
      ? errorObj.message
      : 'YouTube upload rejected';

  const fieldIssues: string[] = [];

  const friendlyField = (field: string) => {
    if (!field) return '';
    const f = field.toLowerCase();
    if (f.includes('title')) return 'Title';
    if (f.includes('desc')) return 'Description';
    if (f.includes('tag')) return 'Tags';
    if (f.includes('publish') || f.includes('status')) return 'Publish Date';
    return field;
  };

  // 1. Check Google RPC BadRequest field violations (details -> fieldViolations)
  if (Array.isArray(errorObj?.details)) {
    for (const d of errorObj.details) {
      if (Array.isArray(d?.fieldViolations)) {
        for (const fv of d.fieldViolations) {
          const field = friendlyField(fv.field || '');
          const desc = fv.description || 'Invalid value';
          fieldIssues.push(field ? `${field}: ${desc}` : desc);
        }
      }
    }
  }

  // 2. Check standard errors array
  if (Array.isArray(errorObj?.errors)) {
    for (const e of errorObj.errors) {
      const field = friendlyField(e.location || '');
      const reason = e.reason || '';
      let msg = e.message || '';

      if (msg === mainMsg) msg = '';

      if (reason === 'uploadLimitExceeded') {
        fieldIssues.push('Daily upload limit exceeded for this channel on YouTube (uploadLimitExceeded)');
      } else if (reason === 'quotaExceeded') {
        fieldIssues.push('YouTube API quota exceeded');
      } else if (reason === 'invalidPublishAt') {
        fieldIssues.push('Publish Date: The scheduled date/time cannot be in the past');
      } else if (msg || (reason && reason !== 'invalidValue')) {
        const item = [field, msg, reason && reason !== 'invalidValue' ? `(${reason})` : ''].filter(Boolean).join(': ');
        if (item && !fieldIssues.includes(item)) {
          fieldIssues.push(item);
        }
      } else if (field && !fieldIssues.includes(field)) {
        fieldIssues.push(field);
      }
    }
  }

  // 3. Diagnostic checks against metadata sent to YouTube
  if (metadata) {
    const titleHasAngle = metadata.title && /[<>]/.test(metadata.title);
    const descHasAngle = metadata.description && /[<>]/.test(metadata.description);
    const badTags = (metadata.tags || []).filter((t) => /[<>]/.test(t));
    const combinedTagsLen = (metadata.tags || []).join(',').length;

    if (titleHasAngle) {
      const idx = fieldIssues.indexOf('Title');
      const diag = "Title contains '<' or '>', which YouTube strictly forbids";
      if (idx >= 0) fieldIssues[idx] = diag;
      else if (!fieldIssues.includes(diag)) fieldIssues.push(diag);
    }
    if (descHasAngle) {
      const idx = fieldIssues.indexOf('Description');
      const diag = "Description contains '<' or '>', which YouTube strictly forbids";
      if (idx >= 0) fieldIssues[idx] = diag;
      else if (!fieldIssues.includes(diag)) fieldIssues.push(diag);
    }
    if (badTags.length > 0) {
      const idx = fieldIssues.indexOf('Tags');
      const diag = `Tags contain '<' or '>' (e.g. "${badTags.slice(0, 3).join(', ')}"), which YouTube strictly forbids`;
      if (idx >= 0) fieldIssues[idx] = diag;
      else if (!fieldIssues.includes(diag)) fieldIssues.push(diag);
    }
    if (combinedTagsLen > 500) {
      const idx = fieldIssues.indexOf('Tags');
      const diag = `Tags total length is ${combinedTagsLen} characters (YouTube max is 500)`;
      if (idx >= 0) fieldIssues[idx] = diag;
      else if (!fieldIssues.includes(diag)) fieldIssues.push(diag);
    }
    if (metadata.description && metadata.description.length > 5000) {
      fieldIssues.push(`Description length (${metadata.description.length} chars) exceeds YouTube limit of 5000`);
    }
    if (metadata.visibility === 'scheduled' && metadata.scheduledDate) {
      const scheduledTime = new Date(metadata.scheduledDate).getTime();
      if (!Number.isNaN(scheduledTime) && scheduledTime <= Date.now()) {
        fieldIssues.push('Publish date/time is in the past — YouTube requires a future date');
      }
    }
  }

  if (fieldIssues.length > 0) {
    return `${mainMsg} — ${fieldIssues.join(' | ')}`;
  }

  return mainMsg;
}

/**
 * Thrown when an upload fails. `sessionUrl` is set once YouTube has accepted the
 * upload session: from then on the video may exist (or finish) on YouTube, so
 * the caller must resume with that URL instead of starting a second upload.
 */
export class YouTubeUploadError extends Error {
  readonly sessionUrl: string | null;
  constructor(message: string, sessionUrl: string | null) {
    super(message);
    this.name = 'YouTubeUploadError';
    this.sessionUrl = sessionUrl;
  }
}

type SessionState =
  | { kind: 'done'; videoUrl: string }
  | { kind: 'partial'; nextByte: number }
  | { kind: 'expired' };

interface XhrResult {
  status: number;
  body: string;
  range: string | null;
}

/** Statuses after which the same session can simply be resumed. */
function isRetryableStatus(status: number): boolean {
  return status === 0 || status === 408 || status === 429 || status >= 500;
}

function videoUrlFromBody(body: string): string {
  const result = JSON.parse(body) as { id?: string };
  if (!result.id) throw new Error('YouTube did not return a video id');
  return `https://www.youtube.com/watch?v=${result.id}`;
}

/** An upload that moves no bytes for this long is treated as a dropped connection. */
const STALL_TIMEOUT_MS = 2 * 60 * 1000;

function xhrPut(
  uploadUrl: string,
  body: Blob | null,
  headers: Record<string, string>,
  onUploaded?: (loaded: number) => void,
): Promise<XhrResult> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    let stallTimer = 0;
    // A large video may take hours on a slow line, so only silence counts.
    const restartStallTimer = () => {
      window.clearTimeout(stallTimer);
      stallTimer = window.setTimeout(() => xhr.abort(), STALL_TIMEOUT_MS);
    };
    const finish = (result: XhrResult) => {
      window.clearTimeout(stallTimer);
      resolve(result);
    };
    // Network failures and stalls surface as status 0 so the caller can resume.
    const fail = () => finish({ status: 0, body: '', range: null });
    xhr.upload.onprogress = (e) => {
      restartStallTimer();
      if (e.lengthComputable) onUploaded?.(e.loaded);
    };
    xhr.onload = () => finish({ status: xhr.status, body: xhr.responseText, range: xhr.getResponseHeader('Range') });
    xhr.onerror = fail;
    xhr.onabort = fail;
    xhr.open('PUT', uploadUrl);
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    restartStallTimer();
    xhr.send(body);
  });
}

/** Asks YouTube how much of the file it already has (resumable upload status check). */
async function querySession(uploadUrl: string, size: number): Promise<SessionState> {
  const res = await xhrPut(uploadUrl, null, { 'Content-Range': `bytes */${size}` });
  if (res.status === 200 || res.status === 201) return { kind: 'done', videoUrl: videoUrlFromBody(res.body) };
  if (res.status === 308) {
    const match = res.range?.match(/bytes=0-(\d+)/);
    return { kind: 'partial', nextByte: match ? Number(match[1]) + 1 : 0 };
  }
  if (res.status === 404 || res.status === 410) return { kind: 'expired' };
  throw new Error(`Could not check the upload status (HTTP ${res.status || 'network error'})`);
}

/** Failures in a row, without any new bytes arriving in between, before giving up. */
const MAX_FAILURES = 6;

/**
 * Sends the file to an existing session, resuming from whatever YouTube already
 * has after network drops or 5xx answers, so one session never yields two videos.
 */
async function sendToSession(
  uploadUrl: string,
  videoBlob: Blob,
  metadata: UploadMetadata,
  onProgress: ((progress: number) => void) | undefined,
  startByte: number,
): Promise<string> {
  const size = videoBlob.size;
  const contentType = videoBlob.type || 'video/mp4';
  const report = (sent: number) => onProgress?.(Math.round((sent / Math.max(size, 1)) * 80) + 10);
  let nextByte = startByte;
  let failures = 0;

  for (;;) {
    let problem = 'YouTube is still processing the upload';
    // With every byte delivered only the confirmation is missing: ask for it below.
    if (nextByte < size || size === 0) {
      const headers: Record<string, string> = { 'Content-Type': contentType };
      if (nextByte > 0) headers['Content-Range'] = `bytes ${nextByte}-${size - 1}/${size}`;
      const res = await xhrPut(uploadUrl, nextByte > 0 ? videoBlob.slice(nextByte) : videoBlob, headers, (loaded) =>
        report(nextByte + loaded),
      );

      if (res.status === 200 || res.status === 201) {
        onProgress?.(95);
        return videoUrlFromBody(res.body);
      }
      if (res.status !== 308 && !isRetryableStatus(res.status)) {
        let errJson: unknown = null;
        try {
          errJson = JSON.parse(res.body);
        } catch {
          /* not JSON */
        }
        throw new Error(parseYouTubeError(errJson || `HTTP ${res.status}`, metadata));
      }
      problem = res.status === 0 ? 'Network error during upload' : `YouTube upload interrupted (HTTP ${res.status})`;
    }

    // Find out where to continue. The connection may stay down for a while.
    let state: SessionState | null = null;
    while (!state) {
      failures += 1;
      if (failures >= MAX_FAILURES) throw new Error(problem);
      await new Promise((r) => setTimeout(r, Math.min(30_000, 1000 * 2 ** failures)));
      state = await querySession(uploadUrl, size).catch(() => null);
    }
    if (state.kind === 'done') return state.videoUrl;
    if (state.kind === 'expired') throw new Error('The upload session expired before YouTube received the whole video');
    if (state.nextByte > nextByte) failures = 0;
    nextByte = state.nextByte;
  }
}

async function createSession(token: string, videoBlob: Blob, metadata: UploadMetadata): Promise<string> {
  const body: Record<string, Record<string, unknown>> = {
    snippet: {
      title: metadata.title.substring(0, 100),
      description: metadata.description,
      tags: metadata.tags,
      categoryId: '10',
    },
    status: {
      privacyStatus: metadata.visibility === 'scheduled' ? 'private' : metadata.visibility,
      selfDeclaredMadeForKids: false,
    },
  };
  if (metadata.visibility === 'scheduled' && metadata.scheduledDate) {
    body.status.publishAt = new Date(metadata.scheduledDate).toISOString();
  }

  const initRes = await fetch(
    'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'X-Upload-Content-Type': videoBlob.type || 'video/mp4',
        'X-Upload-Content-Length': String(videoBlob.size),
      },
      body: JSON.stringify(body),
    }
  );
  if (!initRes.ok) {
    const err = await initRes.json().catch(() => ({}));
    throw new Error(parseYouTubeError(err, metadata));
  }
  const uploadUrl = initRes.headers.get('Location');
  if (!uploadUrl) throw new Error('No upload URL returned');
  return uploadUrl;
}

export interface UploadOptions {
  /** Session from an earlier attempt of the same item; resumed instead of starting over. */
  sessionUrl?: string | null;
  /**
   * Set when the details or the video changed since that session was opened.
   * YouTube keeps what a session was opened with, so an unfinished one is
   * dropped and a new one started. `size` is the file size it was opened for.
   */
  outdatedSession?: { size: number } | null;
  /** The earlier attempt turned out to be complete, with its old details. */
  onAlreadyUploaded?: () => void;
  /** Called as soon as YouTube opens a session, so the caller can keep it for a retry. */
  onSession?: (sessionUrl: string) => void;
}

export async function uploadToYouTube(
  videoBlob: Blob,
  metadata: UploadMetadata,
  onProgress?: (progress: number) => void,
  options: UploadOptions = {},
): Promise<string> {
  const token = await getYouTubeAccessToken();
  if (!token) throw new Error('Not authenticated with YouTube');

  // Simulated upload progress in dev mode for seamless end-to-end testing
  if (token === 'dev-mock-access-token') {
    for (let p = 15; p <= 90; p += 25) {
      onProgress?.(p);
      await new Promise((r) => setTimeout(r, 200));
    }
    onProgress?.(100);
    return `https://www.youtube.com/watch?v=mock-dev-${Date.now()}`;
  }

  onProgress?.(5);
  let sessionUrl = options.sessionUrl || null;

  let startByte = 0;

  if (sessionUrl) {
    // A previous attempt reached YouTube: never open a second session while
    // the first one can still finish (or already finished) as a video.
    try {
      const size = options.outdatedSession?.size ?? videoBlob.size;
      const state = await querySession(sessionUrl, size);
      if (state.kind === 'done') {
        if (options.outdatedSession) options.onAlreadyUploaded?.();
        onProgress?.(100);
        return state.videoUrl;
      }
      if (state.kind === 'expired') {
        sessionUrl = null;
      } else if (options.outdatedSession) {
        if (state.nextByte >= size) throw new Error('YouTube is still processing the earlier upload. Try again in a few minutes');
        // An incomplete session never becomes a video.
        sessionUrl = null;
      } else {
        startByte = state.nextByte;
      }
    } catch (err) {
      throw new YouTubeUploadError(err instanceof Error ? err.message : 'Upload status check failed', sessionUrl);
    }
  }

  if (!sessionUrl) {
    sessionUrl = await createSession(token, videoBlob, metadata);
    options.onSession?.(sessionUrl);
  }

  onProgress?.(10);
  try {
    const result = await sendToSession(sessionUrl, videoBlob, metadata, onProgress, startByte);
    onProgress?.(100);
    return result;
  } catch (err) {
    throw new YouTubeUploadError(err instanceof Error ? err.message : 'YouTube upload failed', sessionUrl);
  }
}
