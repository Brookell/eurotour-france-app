"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

// Private numbers for the site owner. Open /stats#key=YOUR_KEY once; the key is then
// remembered in this browser and the link can be bookmarked.
type Day = { day: string; visitors: number; users: number; shares: number; reviews: number };
type Stats = {
  totals: { users: number; visits: number; shares: number; photos: number; reviews: number; reports: number; feedback: number };
  daily: Day[];
  joins: { created_at: string; name: string; city: string; lang: string }[];
  cities: { city: string; users: number }[];
  shares: { id: number; created_at: string; author: string; name: string; city: string; country: string; hidden: number; photo: number }[];
  reviews: { created_at: string; author: string; place_id: string; rating: number | null; text: string; hidden: number }[];
  reports: { created_at: string; target_type: string; target_id: string; reason: string; note: string }[];
  generatedAt: string;
};

const keyStorage = "eurotour:stats-key";

function readKey() {
  if (typeof window === "undefined") return "";
  const fromHash = new URLSearchParams(window.location.hash.slice(1)).get("key");
  if (fromHash) return fromHash;
  try {
    return window.localStorage.getItem(keyStorage) ?? "";
  } catch {
    return "";
  }
}

// D1 stores UTC "YYYY-MM-DD HH:MM:SS"; show it in the viewer's own time.
function when(value: string) {
  const date = new Date(`${value.replace(" ", "T")}Z`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

const subscribeToNothing = () => () => {};

// The key lives in the link's #hash and this browser's storage, which only the browser can
// see, so render an empty shell on the server and the real page once mounted.
export default function StatsPage() {
  const isClient = useSyncExternalStore(subscribeToNothing, () => true, () => false);
  if (!isClient) return <main className="min-h-screen" />;
  return <StatsView />;
}

function StatsView() {
  const [key, setKey] = useState(readKey);
  const [draft, setDraft] = useState("");
  const [stats, setStats] = useState<Stats | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "denied" | "error">(key ? "loading" : "idle");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    fetch("/api/stats", { headers: { "x-stats-key": key } })
      .then(async (response) => {
        if (cancelled) return;
        if (response.status === 401 || response.status === 404) {
          setStatus("denied");
          return;
        }
        if (!response.ok) throw new Error(String(response.status));
        setStats((await response.json()) as Stats);
        setStatus("idle");
        try {
          window.localStorage.setItem(keyStorage, key);
        } catch {
          // Then the key is just asked for again next time.
        }
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [key, refresh]);

  if (!stats) {
    return (
      <main className="mx-auto min-h-screen max-w-md px-5 py-10">
        <h1 className="text-2xl font-extrabold">EuroTour 数据</h1>
        {status === "loading" ? (
          <p className="mt-4 text-sm text-slate-500">加载中…</p>
        ) : (
          <form
            className="mt-6 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              setStatus("loading");
              setKey(draft.trim());
            }}
          >
            <p className="text-sm text-slate-500">{status === "denied" ? "密钥不对，再试一次。" : status === "error" ? "暂时加载不出来，稍后再试。" : "输入数据页密钥。"}</p>
            <input className="profile-field" type="password" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="密钥" />
            <button className="w-full rounded-full bg-sky-500 py-3 font-bold text-white" type="submit">
              查看
            </button>
          </form>
        )}
      </main>
    );
  }

  const today = stats.daily[stats.daily.length - 1];
  const yesterday = stats.daily[stats.daily.length - 2];
  const week = stats.daily.slice(-7);
  const sum = (days: Day[], field: keyof Omit<Day, "day">) => days.reduce((total, day) => total + day[field], 0);
  const peak = Math.max(1, ...stats.daily.map((day) => day.visitors));
  const tiles = [
    { label: "今日新用户", value: today.users, note: `昨天 ${yesterday?.users ?? 0}` },
    { label: "今日访客", value: today.visitors, note: `昨天 ${yesterday?.visitors ?? 0}` },
    { label: "累计用户", value: stats.totals.users, note: `近 7 天 +${sum(week, "users")}` },
    { label: "公开分享", value: stats.totals.shares, note: `${stats.totals.photos} 张照片` },
    { label: "点评", value: stats.totals.reviews, note: `近 7 天 +${sum(week, "reviews")}` },
    { label: "举报 / 反馈", value: `${stats.totals.reports} / ${stats.totals.feedback}`, note: "见下方" },
  ];

  return (
    <main className="mx-auto min-h-screen max-w-md space-y-5 px-5 py-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold">EuroTour 数据</h1>
          <p className="text-xs text-slate-500">更新于 {new Date(stats.generatedAt).toLocaleString("zh-CN")} · 日期按 UTC</p>
        </div>
        <button className="rounded-full bg-white px-4 py-2 text-sm font-bold text-sky-600 shadow-soft" onClick={() => setRefresh((n) => n + 1)}>
          刷新
        </button>
      </header>

      <section className="grid grid-cols-2 gap-3">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-2xl bg-white p-4 shadow-soft">
            <p className="text-xs font-bold text-slate-500">{tile.label}</p>
            <p className="mt-1 text-3xl font-extrabold text-slate-900">{tile.value}</p>
            <p className="mt-0.5 text-xs text-slate-400">{tile.note}</p>
          </div>
        ))}
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-soft">
        <h2 className="text-sm font-bold">近 30 天</h2>
        <p className="text-xs text-slate-400">柱子 = 访客，蓝色部分 = 新用户</p>
        <div className="mt-3 flex h-32 items-end gap-[3px]">
          {stats.daily.map((day) => (
            <div key={day.day} className="relative flex-1 rounded-t bg-sky-100" style={{ height: `${(day.visitors / peak) * 100}%` }} title={`${day.day}: ${day.visitors} 访客, ${day.users} 新用户`}>
              <div className="absolute inset-x-0 bottom-0 rounded-t bg-sky-500" style={{ height: day.visitors ? `${(Math.min(day.users, day.visitors) / day.visitors) * 100}%` : 0 }} />
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-slate-400">
          <span>{stats.daily[0]?.day.slice(5)}</span>
          <span>{today.day.slice(5)}</span>
        </div>
        <table className="mt-4 w-full text-left text-xs">
          <thead className="text-slate-400">
            <tr>
              <th className="py-1 font-semibold">日期</th>
              <th className="py-1 text-right font-semibold">访客</th>
              <th className="py-1 text-right font-semibold">新用户</th>
              <th className="py-1 text-right font-semibold">分享</th>
              <th className="py-1 text-right font-semibold">点评</th>
            </tr>
          </thead>
          <tbody>
            {[...stats.daily].reverse().slice(0, 14).map((day) => (
              <tr key={day.day} className="border-t border-slate-100">
                <td className="py-1.5">{day.day.slice(5)}</td>
                <td className="py-1.5 text-right">{day.visitors}</td>
                <td className="py-1.5 text-right font-bold text-sky-600">{day.users}</td>
                <td className="py-1.5 text-right">{day.shares}</td>
                <td className="py-1.5 text-right">{day.reviews}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-soft">
        <h2 className="text-sm font-bold">最新加入的用户</h2>
        <p className="text-xs text-slate-400">名字从这次更新后开始记录，之前加入的显示为「未记录」</p>
        <ul className="mt-2 divide-y divide-slate-100 text-sm">
          {stats.joins.length === 0 && <li className="py-1 text-slate-400">还没有</li>}
          {stats.joins.map((row, index) => (
            <li key={index} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0 truncate">
                <span className={row.name ? "font-bold" : "text-slate-400"}>{row.name || "未记录"}</span>
                {row.city && <span className="text-slate-400"> · {row.city}</span>}
              </span>
              <span className="shrink-0 text-xs text-slate-400">{when(row.created_at)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-soft">
        <h2 className="text-sm font-bold">新用户的交换城市</h2>
        <ul className="mt-2 space-y-1.5 text-sm">
          {stats.cities.length === 0 && <li className="text-slate-400">还没有</li>}
          {stats.cities.map((row) => (
            <li key={row.city} className="flex justify-between">
              <span>{row.city}</span>
              <span className="font-bold">{row.users}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-soft">
        <h2 className="text-sm font-bold">最新公开分享</h2>
        <ul className="mt-2 divide-y divide-slate-100 text-sm">
          {stats.shares.length === 0 && <li className="py-1 text-slate-400">还没有</li>}
          {stats.shares.map((row) => (
            <li key={row.id} className="py-2">
              <p className="font-bold">
                {row.name} <span className="font-normal text-slate-400">· {row.city} · {row.country}</span>
              </p>
              <p className="text-xs text-slate-500">
                {row.author} · {when(row.created_at)} {row.photo ? "· 有照片" : ""} {row.hidden ? "· 已隐藏" : ""}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-soft">
        <h2 className="text-sm font-bold">最新点评</h2>
        <ul className="mt-2 divide-y divide-slate-100 text-sm">
          {stats.reviews.length === 0 && <li className="py-1 text-slate-400">还没有</li>}
          {stats.reviews.map((row, index) => (
            <li key={index} className="py-2">
              <p>
                <span className="font-bold">{row.author}</span> · {row.place_id} · {row.rating ? "★".repeat(row.rating) : ""}
              </p>
              <p className="text-xs text-slate-500">
                {row.text} · {when(row.created_at)} {row.hidden ? "· 已隐藏" : ""}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-soft">
        <h2 className="text-sm font-bold">举报和反馈</h2>
        <ul className="mt-2 divide-y divide-slate-100 text-sm">
          {stats.reports.length === 0 && <li className="py-1 text-slate-400">还没有</li>}
          {stats.reports.map((row, index) => (
            <li key={index} className="py-2">
              <p className="font-bold">
                {row.target_type === "app" ? "意见反馈" : `举报 ${row.target_type} #${row.target_id}`} <span className="font-normal text-slate-400">· {row.reason}</span>
              </p>
              <p className="text-xs text-slate-500">
                {row.note || "（没有补充说明）"} · {when(row.created_at)}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
