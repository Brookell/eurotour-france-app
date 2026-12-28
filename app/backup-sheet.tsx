"use client";
// Profile → Backup: your recovery code, the automatic backup's switch, and the place to type
// a code on a new phone. Also takes the shorter recovery codes the Been There team hands out,
// which add what the server knows about your posts instead of replacing what's here.
import { useEffect, useState, useSyncExternalStore } from "react";
import { BackupError, backupStatus, backupSupported, codeLength, markCodeSeen, readCode, restoreBackup, showCode, turnOffBackup, turnOnBackup, watchBackup, type BackupStatus } from "./backup";
import { countRecords, writeLocal } from "./local-data";

type Lang = "en" | "zh";
const teamCodeLength = 8;

const copy = {
  zh: {
    title: "备份",
    askTitle: "给记录留个备份",
    askBody: "现在记录只存在这台手机里，换手机或清掉浏览器就没了。开启后会加密存一份，随时能找回。",
    turnOn: "开启自动备份",
    noThanks: "不用了",
    codeLabel: "你的找回码",
    codeNote: "换了手机，或者记录不见了，输入它就能全部找回。先存到备忘录里吧。",
    noteName: "Been There 找回码",
    copy: "复制",
    copied: "已复制",
    auto: "自动备份",
    off: "已关闭，没有备份",
    never: "正在备份…",
    now: "刚刚备份过",
    minutes: "{n} 分钟前备份过",
    hours: "{n} 小时前备份过",
    days: "{n} 天前备份过",
    offline: "还没备份上，稍后会自动再试",
    full: "备份空间满了，先少放几张照片",
    enter: "输入找回码",
    done: "完成",
    receiveTitle: "找回记录",
    replaces: "这台设备上现在的记录会被替换掉",
    restore: "找回",
    replace: "替换并找回",
    restoring: "正在找回…",
    close: "关闭",
    errors: {
      not_found: "没找到这个码，看看有没有输错",
      offline: "没连上网，稍后再试",
      no_room: "这台设备存不下了，清理一下浏览器空间再试",
      old_browser: "这台设备的系统太旧，更新后再试",
      failed: "没成功，稍后再试一次",
    },
  },
  en: {
    title: "Backup",
    askTitle: "Keep a backup",
    askBody: "Your records only live on this phone, so a new phone or a cleared browser would lose them. This saves an encrypted copy you can always get back.",
    turnOn: "Turn on backup",
    noThanks: "No thanks",
    codeLabel: "Your recovery code",
    codeNote: "New phone, or everything gone? Enter this to get it all back. Keep it in your notes.",
    noteName: "Been There recovery code",
    copy: "Copy",
    copied: "Copied",
    auto: "Automatic backup",
    off: "Off, nothing is backed up",
    never: "Backing up…",
    now: "Backed up just now",
    minutes: "Backed up {n} min ago",
    hours: "Backed up {n} h ago",
    days: "Backed up {n} days ago",
    offline: "Not backed up yet, will try again soon",
    full: "No room left, try fewer photos",
    enter: "Enter a recovery code",
    done: "Done",
    receiveTitle: "Get it back",
    replaces: "This replaces what's on this device now",
    restore: "Get it back",
    replace: "Replace and get it back",
    restoring: "Getting it back…",
    close: "Close",
    errors: {
      not_found: "No backup with that code. Check for typos.",
      offline: "No connection. Try again in a bit.",
      no_room: "This device is out of space. Clear some browser data and try again.",
      old_browser: "This device's system is too old. Update it and try again.",
      failed: "That didn't work. Try again in a bit.",
    },
  },
};

const nothingYet: BackupStatus = { on: false, code: "", savedAt: 0, seen: false, problem: "" };
export const useBackupStatus = () => useSyncExternalStore(watchBackup, backupStatus, () => nothingYet);

function statusLine(status: BackupStatus, lang: Lang, now: number) {
  const c = copy[lang];
  if (!status.on) return c.off;
  if (status.problem) return c[status.problem];
  if (!status.savedAt) return c.never;
  const minutes = Math.floor((now - status.savedAt) / 60_000);
  if (minutes < 1) return c.now;
  if (minutes < 60) return c.minutes.replace("{n}", String(minutes));
  if (minutes < 60 * 24) return c.hours.replace("{n}", String(Math.floor(minutes / 60)));
  return c.days.replace("{n}", String(Math.floor(minutes / 60 / 24)));
}

// A code from the Been There team carries only what the server knows (edit keys for your
// places, your review ids, your nickname), so it is added to this device's data.
async function restoreFromTeam(code: string) {
  let response: Response;
  try {
    response = await fetch("/api/transfer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "claim", code }) });
  } catch {
    throw new BackupError("offline");
  }
  const result = (await response.json().catch(() => ({}))) as { payload?: string; error?: string };
  const packed = result.payload ? (JSON.parse(result.payload) as Record<string, string>)["eurotour:restore"] : "";
  if (!packed) throw new BackupError(result.error ?? "not_found");
  const restore = JSON.parse(packed) as { name?: string; editKeys?: Record<string, string>; reviewIds?: string[] };
  const read = (key: string) => {
    try {
      return (JSON.parse(window.localStorage.getItem(key) ?? "{}") ?? {}) as Record<string, unknown>;
    } catch {
      return {};
    }
  };
  writeLocal("eurotour:edit-keys", JSON.stringify({ ...read("eurotour:edit-keys"), ...restore.editKeys }));
  const state = read("eurotour:v1");
  const list = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
  state.myReviewIds = [...new Set([...list(state.myReviewIds), ...(restore.reviewIds ?? [])])];
  state.mySpotIds = [...new Set([...list(state.mySpotIds), ...Object.keys(restore.editKeys ?? {})])];
  if (restore.name && !(typeof state.profileName === "string" && state.profileName.trim())) state.profileName = restore.name;
  writeLocal("eurotour:v1", JSON.stringify(state));
}

const mainButton = "w-full rounded-full bg-sky-500 py-3.5 text-sm font-bold text-white shadow-blue transition active:scale-[0.98] disabled:opacity-60";

// `start`: "code" shows this phone's backup, "enter" goes straight to typing a code, "ask"
// offers to turn the backup on. `prompted`: the app brought it up, so it ends with "Done"
// instead of the way to type another code.
export function BackupSheet({
  lang,
  start = "code",
  prompted = false,
  onDecline,
  onClose,
}: {
  lang: Lang;
  start?: "code" | "enter" | "ask";
  prompted?: boolean;
  onDecline?: () => void;
  onClose: () => void;
}) {
  const c = copy[lang];
  const status = useBackupStatus();
  const [view, setView] = useState(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [typed, setTyped] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const hasRecords = useState(countRecords)[0] > 0;
  const code = readCode(typed);
  const replacing = hasRecords && code.length === codeLength;
  const codeShown = view === "code" && status.on;

  useEffect(() => {
    if (codeShown) markCodeSeen();
  }, [codeShown]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 20_000);
    return () => window.clearInterval(timer);
  }, []);

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (reason) {
      const key = reason instanceof BackupError ? reason.message : reason instanceof DOMException && reason.name === "QuotaExceededError" ? "no_room" : "failed";
      setError(c.errors[key as keyof typeof c.errors] ?? c.errors.failed);
      setBusy(false);
      return;
    }
    setBusy(false);
  };

  const restore = () =>
    attempt(async () => {
      if (code.length === codeLength) await restoreBackup(code);
      else await restoreFromTeam(code);
      window.location.reload();
      // Stay on "getting it back" until the page is gone.
      await new Promise(() => {});
    });

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center">
      <button className="absolute inset-0 bg-slate-950/35" onClick={onClose} aria-label={c.close} />
      <section
        className="sheet-up relative w-full max-w-md rounded-t-[2rem] bg-[#ecebe8] p-5 pb-[max(2rem,env(safe-area-inset-bottom))] shadow-nav sm:rounded-[2rem]"
        role="dialog"
        aria-modal="true"
        aria-label={view === "ask" ? c.askTitle : view === "enter" ? c.receiveTitle : c.title}
      >
        <h2 className="text-[2rem] font-black leading-none tracking-[-0.05em]">{view === "ask" ? c.askTitle : view === "enter" ? c.receiveTitle : c.title}</h2>

        {view === "ask" && (
          <>
            <p className="mt-3 text-sm font-semibold leading-6 text-slate-600">{c.askBody}</p>
            <button
              className={`mt-5 ${mainButton}`}
              onClick={() => {
                turnOnBackup();
                setView("code");
              }}
            >
              {c.turnOn}
            </button>
            <button className="mt-1 w-full py-3 text-sm font-bold text-slate-500" onClick={onDecline}>
              {c.noThanks}
            </button>
          </>
        )}

        {view === "code" && (
          <>
            {status.on && (
              <div className="mt-5">
                <p className="text-xs font-bold text-slate-500">{c.codeLabel}</p>
                <p className="mt-1.5 select-all whitespace-nowrap font-mono text-[clamp(1.45rem,7.4vw,1.95rem)] font-black tracking-[0.01em] text-slate-900">{showCode(status.code)}</p>
                <p className="mt-2 text-sm font-semibold leading-6 text-slate-600">{c.codeNote}</p>
                <button
                  className={`mt-4 ${mainButton}`}
                  onClick={() => {
                    navigator.clipboard?.writeText(`${c.noteName} ${showCode(status.code)}`).then(() => setCopied(true)).catch(() => {});
                  }}
                >
                  {copied ? c.copied : c.copy}
                </button>
              </div>
            )}
            {backupSupported() && (
              <button
                className="mt-4 flex w-full items-center gap-3 rounded-[1.5rem] bg-white/60 px-4 py-3.5 text-left disabled:opacity-60"
                role="switch"
                aria-checked={status.on}
                disabled={busy}
                onClick={() => (status.on ? attempt(turnOffBackup) : turnOnBackup())}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-slate-900">{c.auto}</span>
                  <span className="mt-0.5 block text-xs font-semibold text-slate-500" aria-live="polite">{statusLine(status, lang, now)}</span>
                </span>
                <span className={`flex h-7 w-12 shrink-0 rounded-full p-0.5 transition-colors duration-200 ${status.on ? "bg-sky-500" : "bg-slate-300"}`} aria-hidden="true">
                  <span className={`h-6 w-6 rounded-full bg-white shadow-sm transition-transform duration-200 ${status.on ? "translate-x-5" : ""}`} />
                </span>
              </button>
            )}
            <button
              className="mt-1 w-full py-3 text-sm font-bold text-sky-600"
              onClick={() => {
                if (prompted) return onClose();
                setError("");
                setView("enter");
              }}
            >
              {prompted ? c.done : c.enter}
            </button>
          </>
        )}

        {view === "enter" && (
          <div className="mt-5">
            <input
              className="profile-field text-center font-mono text-xl font-black uppercase tracking-[0.04em]"
              aria-label={c.codeLabel}
              placeholder="XXXX-XXXX-XXXX"
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={typed}
              onChange={(event) => {
                setTyped(showCode(readCode(event.target.value)));
                setError("");
              }}
            />
            {replacing && <p className="mt-2 text-center text-xs font-bold text-rose-500">{c.replaces}</p>}
            <button className={`mt-4 ${mainButton}`} disabled={busy || (code.length !== codeLength && code.length !== teamCodeLength)} onClick={restore}>
              {busy ? c.restoring : replacing ? c.replace : c.restore}
            </button>
          </div>
        )}

        {error && (
          <p className="mt-3 text-center text-sm font-bold text-rose-500" role="alert">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}

const clearCopy = {
  zh: {
    title: "清空这台设备？",
    body: "收藏、去过的地方、旅行和照片都会从这台设备上删掉。已经发布的地点和点评还在。",
    kept: "备份会留着，用它找回来",
    gone: "没有备份，清空后找不回来",
    cancel: "取消",
    clear: "清空",
    clearing: "清空中…",
    both: "连备份一起删掉",
    failed: "没连上网，最新的记录还没备份好。连上网再试。",
    failedBoth: "没连上网，备份还没删掉。连上网再试。",
  },
  en: {
    title: "Clear this device?",
    body: "Saved places, visits, trips and photos are deleted from this device. Places and reviews you've published stay.",
    kept: "Your backup stays. Get it back with",
    gone: "There's no backup, so this can't be undone",
    cancel: "Cancel",
    clear: "Clear",
    clearing: "Clearing…",
    both: "Delete the backup too",
    failed: "No connection, so your latest changes aren't backed up yet. Try again online.",
    failedBoth: "No connection, so the backup isn't deleted yet. Try again online.",
  },
};

export function ClearDialog({ lang, onClear, onClose }: { lang: Lang; onClear: (keepBackup: boolean) => Promise<void>; onClose: () => void }) {
  const c = clearCopy[lang];
  const [status] = useState(backupStatus);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const clear = async (keepBackup: boolean) => {
    setBusy(true);
    setError("");
    try {
      await onClear(keepBackup);
    } catch {
      setError(keepBackup ? c.failed : c.failedBoth);
      setBusy(false);
    }
  };
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center px-6">
      <button className="absolute inset-0 bg-slate-950/40" onClick={onClose} aria-label={c.cancel} />
      <section className="picker-popover relative w-full max-w-sm rounded-[2rem] bg-white p-6 text-center shadow-nav" role="alertdialog" aria-modal="true" aria-labelledby="clear-title" aria-describedby="clear-body">
        <h2 id="clear-title" className="text-xl font-black tracking-[-0.03em]">{c.title}</h2>
        <p id="clear-body" className="mt-2 text-sm leading-6 text-slate-500">{c.body}</p>
        <div className="mt-4 rounded-2xl bg-slate-100 px-3 py-3">
          <p className="text-xs font-bold text-slate-600">{status.on ? c.kept : c.gone}</p>
          {status.on && <p className="mt-1 select-all whitespace-nowrap font-mono text-lg font-black text-slate-900">{showCode(status.code)}</p>}
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button className="rounded-full bg-sky-50 py-3 text-sm font-bold text-slate-600" onClick={onClose}>
            {c.cancel}
          </button>
          <button className="rounded-full bg-rose-500 py-3 text-sm font-bold text-white shadow-soft disabled:opacity-60" disabled={busy} onClick={() => clear(true)}>
            {busy ? c.clearing : c.clear}
          </button>
        </div>
        {status.on && (
          <button className="mt-2 w-full py-2 text-sm font-bold text-rose-500 disabled:opacity-60" disabled={busy} onClick={() => clear(false)}>
            {c.both}
          </button>
        )}
        {error && (
          <p className="mt-2 text-sm font-bold text-rose-500" role="alert">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}
