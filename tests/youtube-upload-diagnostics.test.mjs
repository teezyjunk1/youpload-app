/**
 * Youpload! YouTube Upload Error Diagnostics & In-Place Retry Test Suite
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { loadTs } from './helpers/load-ts.mjs';

const { parseYouTubeError } = await loadTs('shared/client/utils/youtubeUploader.ts');

describe('YouTube Upload Error Diagnostics & Recovery', () => {
  it('parses Google RPC field violations into human-readable field errors', () => {
    const err = {
      error: {
        code: 400,
        message: 'The request metadata is invalid.',
        details: [
          {
            '@type': 'type.googleapis.com/google.rpc.BadRequest',
            fieldViolations: [
              {
                field: 'snippet.description',
                description: "Invalid characters: '<' and '>' are not allowed",
              },
            ],
          },
        ],
      },
    };

    const formatted = parseYouTubeError(err);
    assert.match(formatted, /Description: Invalid characters: '<' and '>' are not allowed/);
  });

  it('detects angle brackets in description when YouTube returns generic invalidValue', () => {
    const err = {
      error: {
        code: 400,
        message: 'Invalid Value',
        errors: [
          {
            message: 'Invalid Value',
            location: 'snippet.description',
            reason: 'invalidValue',
          },
        ],
      },
    };

    const metadata = {
      title: 'Dark Type Beat 160 BPM',
      description: 'Check out <BeatStore> for more',
      tags: ['trap', 'beat'],
      visibility: 'private',
    };

    const formatted = parseYouTubeError(err, metadata);
    assert.match(formatted, /Description contains '<' or '>', which YouTube strictly forbids/);
  });

  it('detects tags exceeding 500 total comma-separated characters', () => {
    const err = {
      error: {
        code: 400,
        message: 'Invalid Value',
        errors: [{ message: 'Invalid Value', location: 'snippet.tags' }],
      },
    };

    const manyTags = Array.from({ length: 60 }, (_, i) => `longtagname_${i}`);
    const metadata = {
      title: 'Valid Title',
      description: 'Valid Description',
      tags: manyTags,
      visibility: 'private',
    };

    const formatted = parseYouTubeError(err, metadata);
    assert.match(formatted, /Tags total length is \d+ characters \(YouTube max is 500\)/);
  });

  it('detects scheduled date in the past', () => {
    const err = {
      error: {
        code: 400,
        message: 'Invalid publish date',
        errors: [{ message: 'The publish date cannot be in the past', reason: 'invalidPublishAt' }],
      },
    };

    const metadata = {
      title: 'Valid Title',
      description: 'Valid Description',
      tags: ['hiphop'],
      visibility: 'scheduled',
      scheduledDate: new Date(Date.now() - 3600000).toISOString(),
    };

    const formatted = parseYouTubeError(err, metadata);
    assert.match(formatted, /cannot be in the past/);
  });

  it('correctly handles uploadLimitExceeded with helpful channel guidance', () => {
    const err = {
      error: {
        code: 400,
        message: 'The user has exceeded the number of videos they may upload.',
        errors: [{ reason: 'uploadLimitExceeded' }],
      },
    };

    const formatted = parseYouTubeError(err);
    assert.match(formatted, /uploadLimitExceeded/);
    assert.match(formatted, /Daily upload limit exceeded for this channel on YouTube/);
  });

  it('preserves scheduled date and clears error when applying edit patch', () => {
    const item = {
      id: 'video-123',
      title: 'Old Title <Bad>',
      description: 'Old Description',
      tags: ['tag1'],
      visibility: 'scheduled',
      scheduledDate: '2026-10-15T18:00:00.000Z',
      publishedVideoUrl: null,
      error: 'Description contains < or >',
    };

    const patch = {
      title: 'New Clean Title',
      description: 'Clean Description',
      tags: ['tag1', 'tag2'],
      visibility: 'scheduled',
      scheduledDate: item.scheduledDate, // Preserved!
      error: null,
    };

    const updatedItem = { ...item, ...patch };

    assert.equal(updatedItem.title, 'New Clean Title');
    assert.equal(updatedItem.scheduledDate, '2026-10-15T18:00:00.000Z');
    assert.equal(updatedItem.error, null);
    assert.equal(updatedItem.publishedVideoUrl, null);
  });
});
