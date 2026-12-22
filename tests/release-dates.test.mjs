import { describe, it, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './helpers/load-ts.mjs';

const { wallTimeToMs, toWallTime, toInstantIso, dayKeyInZone, addDays, tomorrowWallTime } =
  await loadTs('shared/client/utils/zonedTime.ts');
const { getNextAvailableDates } = await loadTs('shared/client/utils/dateUtils.ts');
const { buildBulkScheduleDates, formatScheduleDate } =
  await loadTs('shared/client/components/Upload/BulkReport.ts');

const iso = (wall, tz) => new Date(wallTimeToMs(wall, tz)).toISOString();

describe('Release times follow the timezone from Settings', () => {
  it('turns a wall time into the right instant in summer and winter', () => {
    assert.equal(iso('2026-07-01T16:00', 'America/New_York'), '2026-07-01T20:00:00.000Z');
    assert.equal(iso('2026-12-01T16:00', 'America/New_York'), '2026-12-01T21:00:00.000Z');
    assert.equal(iso('2026-12-01T16:00', 'Europe/Kyiv'), '2026-12-01T14:00:00.000Z');
    assert.equal(iso('2026-12-01T16:00', 'Asia/Kolkata'), '2026-12-01T10:30:00.000Z');
    assert.equal(iso('2026-12-01T00:30', 'Pacific/Auckland'), '2026-11-30T11:30:00.000Z');
  });

  it('handles the hours around a clock change', () => {
    // New York, 2026-03-08: 02:00 → 03:00.
    assert.equal(iso('2026-03-08T01:30', 'America/New_York'), '2026-03-08T06:30:00.000Z');
    assert.equal(iso('2026-03-08T03:30', 'America/New_York'), '2026-03-08T07:30:00.000Z');
    assert.equal(iso('2026-03-08T02:30', 'America/New_York'), '2026-03-08T07:30:00.000Z', 'a skipped time moves past the gap');
    // Berlin, 2026-03-29: 02:00 → 03:00.
    assert.equal(iso('2026-03-29T02:30', 'Europe/Berlin'), '2026-03-29T01:30:00.000Z');
    // New York, 2026-11-01: 01:30 happens twice; either one is fine.
    assert.ok(['2026-11-01T05:30:00.000Z', '2026-11-01T06:30:00.000Z'].includes(iso('2026-11-01T01:30', 'America/New_York')));
    assert.equal(iso('2026-11-01T03:00', 'America/New_York'), '2026-11-01T08:00:00.000Z');
  });

  it('round-trips wall times and passes ISO dates through', () => {
    for (const tz of ['America/Los_Angeles', 'Europe/London', 'Asia/Tokyo', 'UTC']) {
      for (const wall of ['2026-01-15T09:05', '2026-06-30T23:59', '2026-12-31T00:00']) {
        assert.equal(toWallTime(wallTimeToMs(wall, tz), tz), wall);
      }
    }
    assert.equal(toInstantIso('2026-06-01T10:00:00.000Z', 'Asia/Tokyo'), '2026-06-01T10:00:00.000Z');
    assert.equal(toInstantIso('', 'Asia/Tokyo'), null);
    assert.equal(toInstantIso('soon', 'Asia/Tokyo'), null);
    assert.equal(dayKeyInZone('2026-06-01T20:00:00.000Z', 'Asia/Tokyo'), '2026-06-02');
    assert.equal(addDays('2026-12-30', 3), '2027-01-02');
  });

  it('shows a release time exactly as entered', () => {
    assert.match(formatScheduleDate('2026-12-24T16:00'), /Dec 24.*04:00 PM/);
  });

  it('keeps the same time of day across a clock change in a custom schedule', () => {
    assert.deepEqual(buildBulkScheduleDates('2026-03-07', '02:30', 1, 3), ['2026-03-07T02:30', '2026-03-08T02:30', '2026-03-09T02:30']);
  });
});

describe('Next free release dates', () => {
  before(() => mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-15T20:00:00.000Z') }));
  after(() => mock.timers.reset());

  it('counts days and "already past" in the chosen timezone', () => {
    // 20:00 UTC is 05:00 on the 16th in Tokyo and 15:00 on the 15th in New York.
    assert.deepEqual(getNextAvailableDates(1, null, 2, 16, 0, [], 'Asia/Tokyo'), ['2026-12-16T16:00', '2026-12-17T16:00']);
    assert.deepEqual(getNextAvailableDates(1, null, 2, 16, 0, [], 'America/New_York'), ['2026-12-15T16:00', '2026-12-16T16:00']);
    assert.deepEqual(getNextAvailableDates(1, null, 1, 14, 0, [], 'America/New_York'), ['2026-12-16T14:00']);
  });

  it('skips days already taken on YouTube, as seen in that timezone', () => {
    const taken = ['2026-12-17T01:00:00.000Z']; // still the 16th in New York
    assert.deepEqual(getNextAvailableDates(1, null, 3, 16, 0, taken, 'America/New_York'), ['2026-12-15T16:00', '2026-12-17T16:00', '2026-12-18T16:00']);
  });

  it('continues from the last upload with the chosen frequency', () => {
    assert.deepEqual(getNextAvailableDates(3, '2026-12-20T21:00:00.000Z', 2, 16, 0, [], 'America/New_York'), ['2026-12-23T16:00', '2026-12-26T16:00']);
    // Older versions stored the wall time itself.
    assert.deepEqual(getNextAvailableDates(1, '2026-12-20T16:00', 1, 16, 0, [], 'America/New_York'), ['2026-12-21T16:00']);
  });

  it('suggests tomorrow in the chosen timezone', () => {
    assert.equal(tomorrowWallTime('Asia/Tokyo'), '2026-12-17T05:00');
  });
});
