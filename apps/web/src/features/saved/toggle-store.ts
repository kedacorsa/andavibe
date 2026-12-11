import { api } from '../../lib/browser-api';

export type ToggleState = 'unknown' | 'on' | 'off';

/** What every button of one target shows. Replaced, never mutated, on each change. */
export interface ToggleSnapshot {
  state: ToggleState;
  /** The visitor's last change that went through, for the screen reader announcement. */
  changed: 'on' | 'off' | null;
  failed: boolean;
}

interface Entry {
  snapshot: ToggleSnapshot;
  loading: boolean;
  listeners: Set<() => void>;
}

const INITIAL: ToggleSnapshot = { state: 'unknown', changed: null, failed: false };

/**
 * One state per user and target, shared by every button that shows it: the place page draws
 * its actions twice (phone and desktop), and both read the API once and change together.
 */
const entries = new Map<string, Entry>();

function entryOf(key: string): Entry {
  let entry = entries.get(key);
  if (!entry) {
    entry = { snapshot: INITIAL, loading: false, listeners: new Set() };
    entries.set(key, entry);
  }
  return entry;
}

function update(key: string, change: Partial<ToggleSnapshot>): void {
  const entry = entryOf(key);
  entry.snapshot = { ...entry.snapshot, ...change };
  for (const listener of entry.listeners) listener();
}

export function subscribe(key: string, listener: () => void): () => void {
  const entry = entryOf(key);
  entry.listeners.add(listener);
  return () => {
    entry.listeners.delete(listener);
  };
}

export function snapshotOf(key: string): ToggleSnapshot {
  return entries.get(key)?.snapshot ?? INITIAL;
}

/** Asks the API once per key, however many buttons ask. */
export async function load(key: string, path: string, field: 'saved' | 'visited'): Promise<void> {
  const entry = entryOf(key);
  if (entry.loading || entry.snapshot.state !== 'unknown') return;
  entry.loading = true;
  try {
    const { data } = await api.get<{ data: Partial<Record<'saved' | 'visited', boolean>> }>(path);
    update(key, { state: data[field] === true ? 'on' : 'off' });
  } catch {
    update(key, { state: 'off' });
  } finally {
    entry.loading = false;
  }
}

/** Shows the change at once and goes back if the API refuses it. */
export async function toggle(key: string, path: string): Promise<void> {
  const next = snapshotOf(key).state === 'on' ? 'off' : 'on';
  update(key, { state: next, changed: null, failed: false });
  try {
    if (next === 'on') await api.put(path, {});
    else await api.delete(path);
    update(key, { changed: next });
  } catch {
    update(key, { state: next === 'on' ? 'off' : 'on', failed: true });
  }
}
