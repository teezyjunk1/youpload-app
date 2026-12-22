import type { PersistedSettings } from '../utils/userSettingsApi';

/** Settings the user edits here; the channel's name comes from the session. */
const EDITABLE = [
  'resolution',
  'frequency',
  'smartTagsConfig',
  'lastUploadDate',
  'scheduledHour',
  'scheduledMinute',
  'timezone',
  'quality',
  'audioQuality',
] as const;

type Template = PersistedSettings['templates'][number];

/** JSON with sorted keys, so two copies compare equal whatever order their fields came in. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) =>
    inner && typeof inner === 'object' && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => (a < b ? -1 : 1)))
      : inner,
  ) ?? 'null';
}

const same = (a: unknown, b: unknown) => canonical(a) === canonical(b);

function mergeTemplates(base: Template[], local: Template[], remote: Template[]): Template[] {
  const baseById = new Map(base.map((template) => [template.id, template]));
  const remoteById = new Map(remote.map((template) => [template.id, template]));
  const localIds = new Set(local.map((template) => template.id));
  const merged: Template[] = [];

  for (const template of local) {
    const before = baseById.get(template.id);
    if (!before || !same(before, template)) {
      merged.push(template); // added or edited here
    } else {
      const theirs = remoteById.get(template.id);
      if (theirs) merged.push(theirs); // untouched here: take their version, or their deletion
    }
  }
  for (const template of remote) {
    if (localIds.has(template.id)) continue;
    const before = baseById.get(template.id);
    // Deleted here, unless it is new or was edited on the other device since.
    if (!before || !same(before, template)) merged.push(template);
  }
  return merged;
}

/**
 * Combines this device's settings with the server's. `base` is the copy both
 * last agreed on: whatever differs from it here was changed here and has not
 * reached the server yet.
 */
export function mergeSettings(
  base: PersistedSettings,
  local: PersistedSettings,
  remote: PersistedSettings,
): PersistedSettings {
  const merged: PersistedSettings = { ...remote };
  const target = merged as unknown as Record<string, unknown>;
  for (const key of EDITABLE) if (!same(local[key], base[key])) target[key] = local[key];
  // Without local changes the server's order counts as well.
  merged.templates = same(local.templates, base.templates)
    ? remote.templates
    : mergeTemplates(base.templates, local.templates, remote.templates);
  return merged;
}

/** True when the user-editable part of both copies is the same. */
export function sameSettings(a: PersistedSettings, b: PersistedSettings): boolean {
  return same(a.templates, b.templates) && EDITABLE.every((key) => same(a[key], b[key]));
}
