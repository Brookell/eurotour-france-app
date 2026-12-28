// Everything Been There keeps in this browser sits in localStorage under "eurotour:" keys.
// Writes go through writeLocal so the backup hears about every change.

const prefix = "eurotour:";

// About this device rather than the person using it: never backed up, moved or replaced.
const deviceKeys = new Set(["eurotour:last-visit", "eurotour:install-guide", "eurotour:backup", "eurotour:backup-ask", "eurotour:cleared", "eurotour:stats-view"]);

const listeners = new Set<() => void>();

// Throws when storage is full or blocked, like localStorage itself.
export function writeLocal(key: string, value: string) {
  window.localStorage.setItem(key, value);
  if (!deviceKeys.has(key)) listeners.forEach((listener) => listener());
}

export function onLocalChange(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function ownKeys() {
  const keys: string[] = [];
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (key?.startsWith(prefix)) keys.push(key);
  }
  return keys;
}

export function collectLocalData() {
  const data: Record<string, string> = {};
  for (const key of ownKeys()) if (!deviceKeys.has(key)) data[key] = window.localStorage.getItem(key) ?? "";
  return data;
}

// All or nothing: if the new data doesn't fit, what was there is put back.
export function replaceLocalData(data: Record<string, string>) {
  const before = collectLocalData();
  const swap = (from: Record<string, string>, to: Record<string, string>) => {
    Object.keys(from).forEach((key) => window.localStorage.removeItem(key));
    Object.entries(to).forEach(([key, value]) => {
      if (key.startsWith(prefix) && !deviceKeys.has(key)) window.localStorage.setItem(key, value);
    });
  };
  try {
    swap(before, data);
  } catch (error) {
    swap(data, before);
    throw error;
  }
}

export function clearLocalData() {
  ownKeys().forEach((key) => window.localStorage.removeItem(key));
}

// How many things someone has kept here: what they'd miss if it were gone.
export function countRecords() {
  const read = (key: string): unknown => {
    try {
      return JSON.parse(window.localStorage.getItem(key) ?? "null");
    } catch {
      return null;
    }
  };
  const size = (value: unknown) => (Array.isArray(value) ? value.length : 0);
  const state = (read("eurotour:v1") ?? {}) as Record<string, unknown>;
  const lists = (state.savedLists ?? {}) as Record<string, unknown>;
  return (
    Object.values(lists).reduce((sum: number, list) => sum + size(list), 0) +
    size(state.visited) +
    size(state.trips) +
    size(state.visitedCountries) +
    size(read("eurotour:private-places"))
  );
}
