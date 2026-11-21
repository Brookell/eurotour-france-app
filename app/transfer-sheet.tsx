"use client";
// Moving to another device without an account. "Send" parks this browser's Been There data on
// the server under a short code (15 minutes, one use); "Receive" claims it on the new device,
// replaces what is there and reloads. On iPhone this is also how data gets from Safari into
// the home-screen app, which has its own separate storage.
import { useState } from "react";

type Lang = "en" | "zh";

const copy = {
  zh: {
    title: "迁移数据",
    send: "迁出这台设备",
    receive: "迁入这台设备",
    makeCode: "生成迁移码",
    making: "生成中…",
    codeNote: "在新设备上打开「我的 → 迁移数据 → 迁入这台设备」，输入这个码。15 分钟内有效，只能用一次。",
    copy: "复制",
    copied: "已复制",
    codeLabel: "迁移码",
    replaceNote: "迁移码会替换这台设备上现在的数据；Been There 团队给的找回码会合并进来，不会覆盖。",
    move: "开始迁移",
    moving: "迁移中…",
    close: "关闭",
    errors: {
      not_found: "这个码不对，或者已经过期、用过了。",
      too_big: "数据太大了（多半是照片：「仅自己可见」的地点或旅途封面），先删掉几张再试。",
      rate_limited: "生成得太频繁了，过一会儿再试。",
      failed: "没迁移成功，检查一下网络再试。",
    },
  },
  en: {
    title: "Move my data",
    send: "Move from here",
    receive: "Move to here",
    makeCode: "Get a transfer code",
    making: "Getting a code…",
    codeNote: "On the new device, open Profile → Move my data → Move to here and enter this code. It works once, for 15 minutes.",
    copy: "Copy",
    copied: "Copied",
    codeLabel: "Transfer code",
    replaceNote: "A transfer code replaces the data on this device; a recovery code from the Been There team is added to it instead.",
    move: "Move it here",
    moving: "Moving…",
    close: "Close",
    errors: {
      not_found: "That code is wrong, expired or already used.",
      too_big: "Too much data (probably photos on private places or trip covers). Remove a few and try again.",
      rate_limited: "Too many codes for now. Try again in a while.",
      failed: "That didn't work. Check your connection and try again.",
    },
  },
};

// Everything Been There keeps in this browser, except per-device bookkeeping.
const skippedKeys = new Set(["eurotour:last-visit", "eurotour:install-guide"]);

function collectLocalData() {
  const data: Record<string, string> = {};
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (!key || !key.startsWith("eurotour:") || skippedKeys.has(key)) continue;
    data[key] = window.localStorage.getItem(key) ?? "";
  }
  return data;
}

function replaceLocalData(data: Record<string, string>) {
  const existing: string[] = [];
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (key && key.startsWith("eurotour:") && !skippedKeys.has(key)) existing.push(key);
  }
  existing.forEach((key) => window.localStorage.removeItem(key));
  Object.entries(data).forEach(([key, value]) => {
    if (key.startsWith("eurotour:")) window.localStorage.setItem(key, value);
  });
}

// A recovery code from the Been There team carries only what the server knows (edit keys for
// your places, your review ids, your nickname). It is added to this device's data instead of
// replacing it, so anything you've done since stays.
function mergeRestore(raw: string) {
  const restore = JSON.parse(raw) as { name?: string; editKeys?: Record<string, string>; reviewIds?: string[] };
  const read = (key: string, fallback: string) => {
    try {
      return JSON.parse(window.localStorage.getItem(key) ?? fallback) as Record<string, unknown>;
    } catch {
      return JSON.parse(fallback) as Record<string, unknown>;
    }
  };
  const keys = { ...read("eurotour:edit-keys", "{}"), ...(restore.editKeys ?? {}) };
  window.localStorage.setItem("eurotour:edit-keys", JSON.stringify(keys));
  const state = read("eurotour:v1", "{}");
  const list = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
  state.myReviewIds = [...new Set([...list(state.myReviewIds), ...(restore.reviewIds ?? [])])];
  state.mySpotIds = [...new Set([...list(state.mySpotIds), ...Object.keys(restore.editKeys ?? {})])];
  if (restore.name && !(typeof state.profileName === "string" && state.profileName.trim())) state.profileName = restore.name;
  window.localStorage.setItem("eurotour:v1", JSON.stringify(state));
}

async function post(body: unknown) {
  try {
    const response = await fetch("/api/transfer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = (await response.json().catch(() => ({}))) as { code?: string; payload?: string; error?: string };
    return response.ok ? data : { error: data.error ?? "failed" };
  } catch {
    return { error: "failed" };
  }
}

export function TransferSheet({ lang, startWith = "send", onClose }: { lang: Lang; startWith?: "send" | "receive"; onClose: () => void }) {
  const c = copy[lang];
  const [mode, setMode] = useState(startWith);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [typed, setTyped] = useState("");
  const errorText = (key: string) => c.errors[key as keyof typeof c.errors] ?? c.errors.failed;

  const makeCode = async () => {
    setBusy(true);
    setError("");
    const result = await post({ action: "create", payload: JSON.stringify(collectLocalData()) });
    setBusy(false);
    if (result.code) setCode(result.code);
    else setError(errorText(result.error ?? "failed"));
  };

  const receive = async () => {
    setBusy(true);
    setError("");
    const result = await post({ action: "claim", code: typed });
    if (!result.payload) {
      setBusy(false);
      setError(errorText(result.error ?? "failed"));
      return;
    }
    try {
      const data = JSON.parse(result.payload) as Record<string, string>;
      if (data["eurotour:restore"]) mergeRestore(data["eurotour:restore"]);
      else replaceLocalData(data);
      window.location.reload();
    } catch {
      setBusy(false);
      setError(c.errors.failed);
    }
  };

  const shownCode = code ? `${code.slice(0, 4)}-${code.slice(4)}` : "";
  const tab = (id: "send" | "receive", label: string) => (
    <button
      className={`flex-1 rounded-full py-2 text-sm font-bold transition ${mode === id ? "bg-slate-900 text-white" : "text-slate-600"}`}
      onClick={() => {
        setMode(id);
        setError("");
      }}
      aria-pressed={mode === id}
    >
      {label}
    </button>
  );

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center">
      <button className="absolute inset-0 bg-slate-950/35" onClick={onClose} aria-label={c.close} />
      <section
        className="sheet-up relative w-full max-w-md rounded-t-[2rem] bg-[#ecebe8] p-5 pb-[max(2rem,env(safe-area-inset-bottom))] shadow-nav sm:rounded-[2rem]"
        role="dialog"
        aria-modal="true"
        aria-label={c.title}
      >
        <h2 className="text-[2rem] font-black leading-none tracking-[-0.05em]">{c.title}</h2>
        <div className="mt-4 flex rounded-full bg-white/60 p-1">
          {tab("send", c.send)}
          {tab("receive", c.receive)}
        </div>

        {mode === "send" ? (
          <div className="mt-5">
            {code ? (
              <>
                <p className="text-xs font-bold text-slate-500">{c.codeLabel}</p>
                <div className="mt-1 flex items-center justify-between gap-3">
                  <span className="select-all font-mono text-[2.4rem] font-black tracking-[0.06em] text-slate-900">{shownCode}</span>
                  <button
                    className="shrink-0 rounded-full bg-white/70 px-4 py-2 text-sm font-bold text-sky-600"
                    onClick={() => {
                      navigator.clipboard?.writeText(shownCode).then(() => setCopied(true)).catch(() => {});
                    }}
                  >
                    {copied ? c.copied : c.copy}
                  </button>
                </div>
                <p className="mt-2 text-xs font-semibold leading-5 text-slate-500">{c.codeNote}</p>
              </>
            ) : (
              <button className="w-full rounded-full bg-sky-500 py-3.5 text-sm font-bold text-white shadow-blue disabled:opacity-60" disabled={busy} onClick={makeCode}>
                {busy ? c.making : c.makeCode}
              </button>
            )}
          </div>
        ) : (
          <div className="mt-5">
            <input
              className="profile-field text-center font-mono text-2xl font-black uppercase tracking-[0.12em]"
              aria-label={c.codeLabel}
              placeholder="XXXX-XXXX"
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              maxLength={9}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
            />
            <p className="mt-2 text-xs font-semibold text-slate-500">{c.replaceNote}</p>
            <button
              className="mt-4 w-full rounded-full bg-sky-500 py-3.5 text-sm font-bold text-white shadow-blue disabled:opacity-60"
              disabled={busy || typed.replace(/[^a-z0-9]/gi, "").length !== 8}
              onClick={receive}
            >
              {busy ? c.moving : c.move}
            </button>
          </div>
        )}

        {error && (
          <p className="mt-3 text-sm font-bold text-rose-500" role="alert">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}
