// The automatic backup. This phone encrypts what it keeps with a 12-letter recovery code that
// only its owner has, and saves it a few seconds after every change. Typing the code on
// another phone brings everything back. The server holds unreadable data (see /api/backup).
import { collectLocalData, onLocalChange, replaceLocalData } from "./local-data";

const metaKey = "eurotour:backup";
const clearedKey = "eurotour:cleared";
const codeAlphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I/L
export const codeLength = 12;
const chunkLength = 900_000;
const saveDelay = 5000;
const retryDelay = 60_000;
const freshFor = 30 * 24 * 60 * 60 * 1000;

type SavedFile = { print: string; parts: string[] };
type Meta = {
  on: boolean;
  code: string;
  writer: string;
  files: Record<string, SavedFile>;
  // When the last backup finished (ms), 0 before the first.
  savedAt: number;
  // The code has been on screen, so there's no need to bring it up again.
  seen: boolean;
  // The code this phone used before another phone took that backup over.
  previous?: string;
};
export type BackupStatus = { on: boolean; code: string; savedAt: number; seen: boolean; problem: "" | "offline" | "full" };
export class BackupError extends Error {}

export const backupSupported = () => typeof window !== "undefined" && Boolean(window.crypto?.subtle);

// ---- What this phone remembers about its backup

function readMeta(): Meta | null {
  try {
    const meta = JSON.parse(window.localStorage.getItem(metaKey) ?? "null") as Meta | null;
    return meta && typeof meta.code === "string" && meta.code.length === codeLength ? meta : null;
  } catch {
    return null;
  }
}

let problem: BackupStatus["problem"] = "";
let status: BackupStatus | null = null;
const watchers = new Set<() => void>();

function announce() {
  status = null;
  watchers.forEach((watcher) => watcher());
}

function writeMeta(meta: Meta) {
  window.localStorage.setItem(metaKey, JSON.stringify(meta));
  announce();
}

export function backupStatus(): BackupStatus {
  if (!status) {
    const meta = readMeta();
    status = { on: meta?.on === true, code: meta?.code ?? "", savedAt: meta?.savedAt ?? 0, seen: meta?.seen === true, problem };
  }
  return status;
}

export function watchBackup(watcher: () => void) {
  watchers.add(watcher);
  return () => {
    watchers.delete(watcher);
  };
}

// ---- Codes and encryption

const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const randomHex = (length: number) => hex(crypto.getRandomValues(new Uint8Array(length)));

function newCode() {
  let code = "";
  while (code.length < codeLength) {
    // Bytes past the last whole multiple are dropped, so every letter is equally likely.
    for (const byte of crypto.getRandomValues(new Uint8Array(32))) {
      if (byte < 256 - (256 % codeAlphabet.length) && code.length < codeLength) code += codeAlphabet[byte % codeAlphabet.length];
    }
  }
  return code;
}

export const showCode = (code: string) => code.match(/.{1,4}/g)?.join("-") ?? "";

// Accepts a code typed with or without dashes, or a whole note it was pasted with.
export function readCode(text: string) {
  const upper = text.toUpperCase();
  const dashed = upper.match(/[A-Z0-9]{4}(?:-[A-Z0-9]{4}){1,2}(?![A-Z0-9-])/)?.[0];
  return (dashed ?? upper).replace(/[^A-Z0-9]/g, "").slice(0, codeLength);
}

const opened = new Map<string, Promise<{ id: string; key: CryptoKey }>>();
function unlock(code: string) {
  let keys = opened.get(code);
  if (!keys) {
    keys = (async () => {
      const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(code), "PBKDF2", false, ["deriveBits"]);
      const bits = new Uint8Array(
        await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode("been-there-backup-v1"), iterations: 200_000 }, base, 384),
      );
      const key = await crypto.subtle.importKey("raw", bits.slice(0, 32), "AES-GCM", false, ["encrypt", "decrypt"]);
      return { id: hex(bits.slice(32)), key };
    })();
    opened.set(code, keys);
  }
  return keys;
}

async function fingerprint(text: string) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))).slice(0, 32);
}

async function pipe(bytes: Uint8Array<ArrayBuffer>, through: CompressionStream | DecompressionStream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(through)).arrayBuffer());
}

function toBase64(bytes: Uint8Array) {
  let binary = "";
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
}

function fromBase64(text: string) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let at = 0; at < binary.length; at += 1) bytes[at] = binary.charCodeAt(at);
  return bytes;
}

// Compressed where the browser can, then encrypted. The first byte says which.
async function seal(key: CryptoKey, text: string) {
  const raw = new TextEncoder().encode(text);
  const squeezed = typeof CompressionStream !== "undefined";
  const body = squeezed ? await pipe(raw, new CompressionStream("gzip")) : raw;
  const plain = new Uint8Array(body.length + 1);
  plain[0] = squeezed ? 1 : 0;
  plain.set(body, 1);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const secret = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain));
  const out = new Uint8Array(iv.length + secret.length);
  out.set(iv);
  out.set(secret, iv.length);
  return toBase64(out);
}

async function unseal(key: CryptoKey, sealed: string) {
  const bytes = fromBase64(sealed);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, key, bytes.slice(12)));
  if (plain[0] === 0) return new TextDecoder().decode(plain.slice(1));
  if (typeof DecompressionStream === "undefined") throw new BackupError("old_browser");
  return new TextDecoder().decode(await pipe(plain.slice(1), new DecompressionStream("gzip")));
}

// ---- Talking to the server

async function call(input: string, init: RequestInit) {
  let response: Response;
  try {
    response = await fetch(input, { cache: "no-store", ...init });
  } catch {
    throw new BackupError("offline");
  }
  if (response.ok) return response;
  const { error } = (await response.json().catch(() => ({}))) as { error?: string };
  throw new BackupError(error ?? "failed");
}

const post = (url: string, body: unknown) => call(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

// A cookie only our server can read. Safari empties this storage after a week without a
// visit, and the cookie is what lets the app bring everything back by itself (see recover).
const remember = (code: string) => post("/api/backup/key", { code });
const forget = () => call("/api/backup/key", { method: "DELETE" });

async function rememberedCode() {
  // Cleared on purpose, but offline at the time: the cookie still has to go.
  if (window.localStorage.getItem(clearedKey)) {
    await forget();
    window.localStorage.removeItem(clearedKey);
    return "";
  }
  const { code } = (await (await call("/api/backup/key", {})).json()) as { code?: string };
  return code ?? "";
}

// ---- Saving

function freshMeta(seen = false): Meta {
  return { on: true, code: newCode(), writer: randomHex(16), files: {}, savedAt: 0, seen };
}

async function save(again = false): Promise<void> {
  const meta = readMeta();
  if (!meta?.on) return;
  const data = collectLocalData();
  const prints: Record<string, string> = {};
  for (const [name, text] of Object.entries(data)) prints[name] = await fingerprint(text);
  const changed = Object.keys(data).filter((name) => meta.files[name]?.print !== prints[name]);
  const removed = Object.keys(meta.files).some((name) => !(name in data));
  // Nothing new. Still checks in now and then, as backups nobody opens for two years go.
  if (meta.savedAt && changed.length === 0 && !removed && Date.now() - meta.savedAt < freshFor) return;

  const { id, key } = await unlock(meta.code);
  const { writer } = meta;
  try {
    if (!meta.savedAt) {
      // An older backup is still waiting in the cookie (bringing it back on opening didn't
      // work out). Get that first, rather than starting over on top of it.
      const left = await rememberedCode();
      if (left && left !== meta.code && left !== meta.previous && (await bringBack(left))) {
        window.location.reload();
        return;
      }
      await post("/api/backup", { action: "start", id, writer });
      await remember(meta.code);
    }
    const files: Record<string, SavedFile> = {};
    for (const name of Object.keys(data)) {
      if (!changed.includes(name)) {
        files[name] = meta.files[name];
        continue;
      }
      const sealed = await seal(key, data[name]);
      const parts: string[] = [];
      for (let at = 0; at < sealed.length; at += chunkLength) {
        const part = randomHex(12);
        await call(`/api/backup?part=${part}`, { method: "PUT", headers: { "x-backup-id": id, "x-backup-writer": writer }, body: sealed.slice(at, at + chunkLength) });
        parts.push(part);
      }
      files[name] = { print: prints[name], parts };
    }
    const manifest = await seal(key, JSON.stringify(Object.fromEntries(Object.entries(files).map(([name, file]) => [name, file.parts]))));
    await post("/api/backup", { action: "commit", id, writer, manifest, parts: Object.values(files).flatMap((file) => file.parts) });
    // Switched off or cleared while this was on its way: leave that decision alone.
    const now = readMeta();
    if (now?.on && now.code === meta.code) writeMeta({ ...now, files, savedAt: Date.now() });
  } catch (error) {
    const reason = error instanceof BackupError ? error.message : "failed";
    if (!again && reason === "taken") {
      // Someone restored this backup on another phone, which saves there now. This phone
      // keeps what it has, under a code of its own.
      writeMeta({ ...freshMeta(), previous: meta.code });
      return save(true);
    }
    if (!again && (reason === "not_found" || reason === "missing_parts")) {
      writeMeta({ ...meta, files: {}, savedAt: 0 });
      return save(true);
    }
    throw error;
  }
}

let timer = 0;
let running: Promise<boolean> | null = null;
// Something changed since the last save began.
let changed = true;

// One save at a time, across tabs too. Resolves to whether everything is now backed up.
export function backUpNow(): Promise<boolean> {
  window.clearTimeout(timer);
  running ??= (async () => {
    changed = false;
    try {
      if (navigator.locks) {
        await navigator.locks.request("been-there-backup", { ifAvailable: true }, (lock) => (lock ? save() : Promise.reject(new BackupError("busy"))));
      } else await save();
      problem = "";
      return true;
    } catch (error) {
      const reason = error instanceof BackupError ? error.message : "failed";
      if (reason !== "busy") problem = ["full", "too_big"].includes(reason) ? "full" : "offline";
      schedule(retryDelay);
      return false;
    } finally {
      running = null;
      if (changed) schedule();
      announce();
    }
  })();
  return running;
}

// The same, but sure to include what changed a moment ago.
export async function finishBackup() {
  await running;
  return backUpNow();
}

function schedule(delay = saveDelay) {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void backUpNow(), delay);
}

// Saves a few seconds after each change, and right away when the app goes to the background.
export function keepBackedUp() {
  if (!backupSupported()) return () => {};
  const stop = onLocalChange(() => {
    changed = true;
    if (readMeta()?.on) schedule();
  });
  const flush = () => {
    if (document.visibilityState === "hidden" && changed && readMeta()?.on) void backUpNow();
  };
  const online = () => readMeta()?.on && schedule(1000);
  document.addEventListener("visibilitychange", flush);
  window.addEventListener("online", online);
  // Whatever last time didn't get to finish.
  if (readMeta()?.on) schedule(4000);
  return () => {
    stop();
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", flush);
    window.removeEventListener("online", online);
  };
}

// ---- Turning it on and off

export function turnOnBackup() {
  if (!backupSupported()) return;
  const meta = readMeta();
  try {
    writeMeta(meta ? { ...meta, on: true } : freshMeta());
  } catch {
    return; // No storage, nothing to back up.
  }
  // Just after whatever is being written right now.
  schedule(300);
}

// Takes the copy off the server as well. The code stays on this phone, so switching it back
// on doesn't make a written-down code useless.
export async function turnOffBackup() {
  const meta = readMeta();
  if (!meta) return;
  await running;
  if (meta.savedAt || readMeta()?.savedAt) {
    const { id } = await unlock(meta.code);
    await post("/api/backup", { action: "delete", id, writer: meta.writer }).catch((error: BackupError) => {
      // Already gone, or now another phone's: nothing of ours left there.
      if (!["not_found", "taken"].includes(error.message)) throw error;
    });
  }
  await forget();
  problem = "";
  writeMeta({ ...meta, on: false, files: {}, savedAt: 0 });
}

export function markCodeSeen() {
  const meta = readMeta();
  if (meta && !meta.seen) writeMeta({ ...meta, seen: true });
}

// ---- Bringing it back

async function fetchBackup(code: string) {
  const { id, key } = await unlock(code);
  const headers = { "x-backup-id": id };
  const { manifest } = (await (await call("/api/backup", { headers })).json()) as { manifest: string };
  const names = JSON.parse(await unseal(key, manifest)) as Record<string, string[]>;
  const data: Record<string, string> = {};
  const files: Record<string, SavedFile> = {};
  for (const [name, parts] of Object.entries(names)) {
    const chunks = await Promise.all(parts.map(async (part) => (await call(`/api/backup?part=${part}`, { headers })).text()));
    data[name] = await unseal(key, chunks.join(""));
    files[name] = { print: await fingerprint(data[name]), parts };
  }
  // Everything is here and readable, so this phone can take over saving.
  const writer = randomHex(16);
  await post("/api/backup", { action: "claim", id, writer });
  replaceLocalData(data);
  writeMeta({ on: true, code, writer, files, savedAt: Date.now(), seen: true });
  await remember(code).catch(() => {});
}

export async function restoreBackup(code: string) {
  await running;
  window.clearTimeout(timer);
  await fetchBackup(code);
}

// The same for a code found in the cookie: false when there's no such backup any more.
async function bringBack(code: string) {
  try {
    await fetchBackup(code);
    return true;
  } catch (error) {
    if (error instanceof BackupError && error.message === "not_found") return false;
    throw error;
  }
}

// Called before the app shows, when this browser has nothing of ours: if the cookie still
// knows the code, the browser emptied its storage and everything can come back unasked.
export async function recover() {
  if (!backupSupported()) return false;
  try {
    const code = await rememberedCode();
    return code ? await bringBack(code) : false;
  } catch {
    return false;
  }
}

// Clearing this phone. The cookie goes too, or the next visit would bring everything back.
export async function forgetThisPhone() {
  await running;
  window.clearTimeout(timer);
  await forget().catch(() => window.localStorage.setItem(clearedKey, "1"));
  problem = "";
  announce();
}
