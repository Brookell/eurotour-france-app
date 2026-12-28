"use client";
/* eslint-disable @next/next/no-img-element */

import { Component, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { chineseNames, europeExamples } from "../examples";
import { countryName } from "../sharing";

// Private dashboard for the site owner. Open /stats#key=YOUR_KEY once; the key is then
// remembered in this browser and the link can be bookmarked.
type Day = { day: string; visitors: number; users: number; shares: number; reviews: number; replies: number };
type Stats = {
  totals: {
    users: number;
    visits: number;
    shares: number;
    photos: number;
    reviews: number;
    reviewPhotos: number;
    reviewsOffFeed: number;
    replies: number;
    reports: number;
    feedback: number;
    hidden: number;
  };
  daily: Day[];
  joins: { created_at: string; name: string; city: string; lang: string }[];
  cities: { city: string; users: number }[];
  langs: { lang: string; users: number }[];
  shareCountries: { country: string; shares: number }[];
  collections: { collection: string; places: number }[];
  shares: { id: number; created_at: string; author: string; name: string; city: string; country: string; hidden: number; photo: number }[];
  reviews: { created_at: string; author: string; place_id: string; rating: number | null; text: string; hidden: number; has_photo: number }[];
  replies: { created_at: string; author: string; review_id: number; text: string; hidden: number }[];
  reports: { created_at: string; target_type: string; target_id: string; reason: string; note: string }[];
  generatedAt: string;
};

const keyStorage = "eurotour:stats-key";

// Line and column charts use a validated categorical set (blue, orange, aqua; colorblind-safe
// as neighbours). Part-of-a-whole cards use shades of the brand blue, always with a legend
// that prints each value, so nothing depends on telling two blues apart.
const palette = { blue: "#2a78d6", orange: "#eb6834", aqua: "#1baf7a" };
const blues = ["#1d4ed8", "#3b82f6", "#93c5fd", "#bfdbfe", "#dbeafe"];

const collectionNames: Record<string, string> = { ugly: "怪东西合集", adult: "成人合集", spooky: "阴森合集", arts: "文艺合集", sports: "体育合集", photo: "出片合集（已下线）" };
const targetNames: Record<string, string> = { spot: "地点", review: "评论", reply: "回复" };

const sections = [
  { id: "overview", label: "概览", icon: "dashboard" },
  { id: "growth", label: "增长", icon: "trending_up" },
  { id: "activity", label: "互动", icon: "forum" },
  { id: "audience", label: "用户画像", icon: "groups" },
  { id: "content", label: "内容", icon: "photo_library" },
  { id: "latest", label: "最新动态", icon: "receipt_long" },
] as const;
const moreSections = [
  { id: "reports", label: "举报与反馈", icon: "flag" },
  { id: "daily", label: "每日明细", icon: "calendar_month" },
  { id: "recover", label: "帮用户找回", icon: "key" },
] as const;

const viewStorage = "eurotour:stats-view";
const allViews = [...sections, ...moreSections];

// The section shown last time, so a refresh lands on the same page.
function readView() {
  try {
    const saved = window.localStorage.getItem(viewStorage) ?? "";
    return allViews.some((item) => item.id === saved) ? saved : "overview";
  } catch {
    return "overview";
  }
}

// The key can come from the link (#key=… or ?key=…, since some in-app browsers drop the
// #part) or from this browser, where it's kept in both local and session storage.
function readKey() {
  if (typeof window === "undefined") return "";
  const fromLink = new URLSearchParams(window.location.hash.slice(1)).get("key") || new URLSearchParams(window.location.search).get("key");
  if (fromLink) return fromLink.trim();
  for (const store of [() => window.localStorage, () => window.sessionStorage]) {
    try {
      const saved = store().getItem(keyStorage);
      if (saved) return saved;
    } catch {
      // Storage can be blocked (private mode, some in-app browsers); try the next one.
    }
  }
  return "";
}

function rememberKey(key: string) {
  for (const store of [() => window.localStorage, () => window.sessionStorage]) {
    try {
      store().setItem(keyStorage, key);
    } catch {
      // Then the key is asked for again next time.
    }
  }
}

// Drops a saved key once the server says it's wrong (a wrong key in a link leaves a good
// saved one alone).
function forgetKey(wrongKey: string) {
  for (const store of [() => window.localStorage, () => window.sessionStorage]) {
    try {
      if (store().getItem(keyStorage) === wrongKey) store().removeItem(keyStorage);
    } catch {
      // Nothing saved anyway.
    }
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Loads the numbers, giving each try 15 seconds and trying three times before giving up,
// so a slow moment or a network blip doesn't leave the page empty.
async function loadStats(key: string): Promise<{ ok: true; stats: Stats } | { ok: false; reason: "denied" | "error" }> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt > 0) await wait(attempt * 1500);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch("/api/stats", { headers: { "x-stats-key": key }, cache: "no-store", signal: controller.signal });
      if (response.status === 401 || response.status === 404) return { ok: false, reason: "denied" };
      if (response.ok) return { ok: true, stats: (await response.json()) as Stats };
    } catch {
      // Timed out or offline: try again.
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, reason: "error" };
}

// If drawing the dashboard ever fails, show a way out instead of a blank page.
class StatsErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="grid min-h-screen place-items-center bg-gradient-to-br from-[#a9c9ff] to-[#7aa7f5] p-4">
        <div className="w-full max-w-sm rounded-3xl bg-white p-7 text-center shadow-nav">
          <p className="text-lg font-extrabold text-slate-900">数据页出了点问题</p>
          <p className="mt-2 text-sm text-slate-500">重新加载一般就好了。</p>
          <button
            className="mt-5 w-full rounded-xl bg-[#3b82f6] py-3 text-sm font-bold text-white"
            onClick={() => {
              try {
                window.localStorage.removeItem("eurotour:stats-view");
              } catch {
                // Fine.
              }
              window.location.reload();
            }}
          >
            重新加载
          </button>
        </div>
      </main>
    );
  }
}

// D1 stores UTC "YYYY-MM-DD HH:MM:SS"; show it in the viewer's own time.
function when(value: string) {
  const date = new Date(`${value.replace(" ", "T")}Z`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

const shortDay = (day: string) => `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`;
const sum = (days: Day[], field: keyof Omit<Day, "day">) => days.reduce((total, day) => total + day[field], 0);
const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "–");
const hueOf = (text: string) => [...text].reduce((total, char) => total + char.charCodeAt(0), 0) % 360;
const initial = (text: string) => text.trim().slice(0, 1).toUpperCase() || "?";

function Icon({ name, className = "" }: { name: string; className?: string }) {
  return <span aria-hidden="true" className={`material-symbols-outlined ${className}`}>{name}</span>;
}

const subscribeToNothing = () => () => {};

// The key lives in the link's #hash and this browser's storage, which only the browser can
// see, so render an empty shell on the server and the real page once mounted.
export default function StatsPage() {
  const isClient = useSyncExternalStore(subscribeToNothing, () => true, () => false);
  if (!isClient) return <main className="min-h-screen bg-[#8fb9ff]" />;
  return (
    <StatsErrorBoundary>
      <StatsView />
    </StatsErrorBoundary>
  );
}

function StatsView() {
  const [key, setKey] = useState(readKey);
  const [stats, setStats] = useState<Stats | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "denied" | "error">(key ? "loading" : "idle");
  const [refresh, setRefresh] = useState(0);
  const [range, setRange] = useState<7 | 30>(7);
  const [active, setActive] = useState(readView);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    loadStats(key).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setStats(result.stats);
        setStatus("idle");
        rememberKey(key);
      } else {
        if (result.reason === "denied") forgetKey(key);
        setStatus(result.reason);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [key, refresh]);

  // Pasting a new #key=… link into an open tab doesn't reload the page, so watch for it.
  useEffect(() => {
    const onHash = () => {
      const fromHash = new URLSearchParams(window.location.hash.slice(1)).get("key");
      if (fromHash && fromHash !== key) {
        setStatus("loading");
        setKey(fromHash.trim());
      }
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [key]);

  const retry = () => {
    setStatus("loading");
    setRefresh((n) => n + 1);
  };

  if (!stats) {
    return (
      <main className="grid min-h-screen place-items-center bg-gradient-to-br from-[#a9c9ff] to-[#7aa7f5] p-4">
        <div className="w-full max-w-sm rounded-3xl bg-white p-7 shadow-nav">
          <Brand dark={false} />
          {status === "loading" ? (
            <p className="mt-6 text-sm text-slate-500">加载中…（网络慢的时候会自动重试）</p>
          ) : (
            <>
            {status === "error" && key && (
              <div className="mt-6 rounded-2xl bg-amber-50 p-4">
                <p className="text-sm font-bold text-amber-800">暂时连不上数据，已经自动重试了 3 次。</p>
                <p className="mt-1 text-xs text-amber-700">检查一下网络，再点重试。</p>
                <button className="mt-3 w-full rounded-xl bg-[#3b82f6] py-2.5 text-sm font-bold text-white" onClick={retry}>
                  重试
                </button>
              </div>
            )}
            <PinPad
              onKey={(found) => {
                setStatus("loading");
                setKey(found);
              }}
            />
            </>
          )}
        </div>
      </main>
    );
  }

  const { totals } = stats;
  const today = stats.daily[stats.daily.length - 1];
  const yesterday = stats.daily[stats.daily.length - 2];
  const shown = stats.daily.slice(-range);
  // The same number of days just before, for "vs the previous period".
  const before = stats.daily.slice(-range * 2, -range);
  const comparable = before.length === range;
  const change = (field: keyof Omit<Day, "day">) => {
    if (!comparable) return null;
    const now = sum(shown, field);
    const then = sum(before, field);
    return { now, then, diff: now - then };
  };
  // Place names for reviews: shared places by id, built-in ones by their Chinese or original name.
  const shareName = new Map<string, string>([
    ...europeExamples.map((place) => [place.id, chineseNames[place.id] ?? place.name] as [string, string]),
    ...stats.shares.map((row) => [`spot-${row.id}`, row.name] as [string, string]),
  ]);

  const show = (id: string) => {
    setActive(id);
    try {
      window.localStorage.setItem(viewStorage, id);
    } catch {
      // Then it just opens on 概览 next time.
    }
  };
  const current = allViews.find((item) => item.id === active) ?? allViews[0];
  const usesRange = ["overview", "growth", "activity", "daily"].includes(current.id);

  const totalCard = (
    <Card>
      <p className="text-xs text-slate-500">累计用户</p>
      <p className="mt-1 text-4xl font-extrabold tracking-tight text-slate-900 tabular-nums">{totals.users}</p>
      <p className="mt-1 text-xs text-slate-400">累计访问 {totals.visits} 次</p>
      <div className="mt-5 grid grid-cols-4 gap-2 text-center">
        {[
          { icon: "person_add", label: "今日新用户", value: today.users },
          { icon: "visibility", label: "今日访客", value: today.visitors },
          { icon: "add_location_alt", label: "分享", value: totals.shares },
          { icon: "rate_review", label: "评论", value: totals.reviews },
        ].map((item) => (
          <div key={item.label}>
            <span className="mx-auto grid h-10 w-10 place-items-center rounded-full border border-slate-200 text-slate-700">
              <Icon name={item.icon} />
            </span>
            <p className="mt-1.5 text-sm font-bold tabular-nums text-slate-900">{item.value}</p>
            <p className="text-[11px] text-slate-500">{item.label}</p>
          </div>
        ))}
      </div>
    </Card>
  );

  const views: Record<string, { hint: string; body: ReactNode }> = {
    overview: {
      hint: `最重要的几个数字，和再往前的 ${range} 天比较`,
      body: (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-5">
            <Card title="关键数字">
              <div className="grid gap-3 sm:grid-cols-2">
                <StatBox icon="person_add" label={`近 ${range} 天新用户`} value={sum(shown, "users")} change={change("users")} />
                <StatBox icon="visibility" label={`近 ${range} 天访客`} value={sum(shown, "visitors")} change={change("visitors")} />
                <StatBox icon="add_location_alt" label={`近 ${range} 天分享`} value={sum(shown, "shares")} change={change("shares")} />
                <StatBox icon="chat" label={`近 ${range} 天评论和回复`} value={sum(shown, "reviews") + sum(shown, "replies")} change={null} note={`今日新用户 ${today.users} · 昨天 ${yesterday?.users ?? 0}`} />
              </div>
            </Card>
            <Card title="最新加入" action={<span className="text-xs text-slate-400">共 {totals.users} 人</span>}>
              {stats.joins.length === 0 ? (
                <p className="text-sm text-slate-400">还没有</p>
              ) : (
                <div className="-mx-1 flex gap-4 overflow-x-auto px-1 pb-1 no-scrollbar">
                  {stats.joins.slice(0, 14).map((row, index) => {
                    const name = row.name || "未记录";
                    return (
                      <div key={index} className="w-14 shrink-0 text-center" title={`${name} · ${row.city} · ${when(row.created_at)}`}>
                        <span
                          className={`mx-auto grid h-12 w-12 place-items-center rounded-full text-base font-extrabold ${row.name ? "text-white" : "bg-slate-100 text-slate-400"}`}
                          style={row.name ? { background: `hsl(${hueOf(name)} 65% 58%)` } : undefined}
                        >
                          {row.name ? initial(name) : "?"}
                        </span>
                        <p className="mt-1.5 truncate text-[11px] text-slate-600">{name}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>
          <div className="min-w-0">{totalCard}</div>
        </div>
      ),
    },
    growth: {
      hint: "每天有多少人来、多少人完成设置",
      body: (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <StatBox icon="visibility" label={`近 ${range} 天访客`} value={sum(shown, "visitors")} change={change("visitors")} />
            <StatBox icon="person_add" label={`近 ${range} 天新用户`} value={sum(shown, "users")} change={change("users")} />
          </div>
          <Card title="每天的访客和新用户">
            <LineChart
              days={shown}
              series={[
                { key: "visitors", label: "访客", color: palette.blue },
                { key: "users", label: "新用户", color: palette.orange },
              ]}
            />
          </Card>
        </div>
      ),
    },
    activity: {
      hint: "大家每天发了多少内容",
      body: (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <StatBox icon="add_location_alt" label={`近 ${range} 天分享`} value={sum(shown, "shares")} change={change("shares")} />
            <StatBox icon="rate_review" label={`近 ${range} 天评论`} value={sum(shown, "reviews")} change={change("reviews")} />
            <StatBox icon="reply" label={`近 ${range} 天回复`} value={sum(shown, "replies")} change={change("replies")} />
          </div>
          <Card title="每天发布的内容">
            <StackedColumns
              days={shown}
              series={[
                { key: "shares", label: "分享", color: palette.blue },
                { key: "reviews", label: "评论", color: palette.orange },
                { key: "replies", label: "回复", color: palette.aqua },
              ]}
            />
          </Card>
        </div>
      ),
    },
    audience: {
      hint: "新用户从哪来、用什么语言、大家在分享哪些国家",
      body: (
        <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
          <AudienceCard stats={stats} />
          <div className="min-w-0 space-y-5">
            <Card title="交换城市">
              <BarList rows={stats.cities.map((row) => ({ label: row.city, value: row.users }))} empty="还没有" />
            </Card>
            <Card title="分享最多的国家">
              <BarList rows={stats.shareCountries.map((row) => ({ label: countryName(row.country, "zh"), value: row.shares }))} empty="还没有" />
            </Card>
          </div>
        </div>
      ),
    },
    content: {
      hint: "大家怎么用照片、动态和合集",
      body: (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="照片和动态">
            <div className="space-y-5">
              <Meter label="分享带照片" part={totals.photos} whole={totals.shares} />
              <Meter label="评论带照片" part={totals.reviewPhotos} whole={totals.reviews} />
              <Meter label="评论发到动态" part={totals.reviews - totals.reviewsOffFeed} whole={totals.reviews} />
            </div>
          </Card>
          <Card title="同学加进合集的地点">
            <BarList rows={stats.collections.map((row) => ({ label: collectionNames[row.collection] ?? row.collection, value: row.places }))} empty="还没有人把地点加进合集" />
          </Card>
        </div>
      ),
    },
    latest: {
      hint: "每一类最新的 20 条",
      body: (
        <div className="grid gap-5 lg:grid-cols-2">
          <ActivityList
            title="新用户"
            icon="person_add"
            rows={stats.joins.slice(0, 20).map((row) => ({
              title: row.name || "未记录名字",
              detail: [row.city, row.lang === "zh" ? "中文" : row.lang === "en" ? "English" : ""].filter(Boolean).join(" · "),
              time: row.created_at,
              hidden: false,
            }))}
          />
          <ActivityList
            title="分享"
            icon="add_location_alt"
            rows={stats.shares.map((row) => ({
              title: row.name,
              detail: `${row.author} · ${row.city} · ${countryName(row.country, "zh")}${row.photo ? " · 有照片" : ""}`,
              time: row.created_at,
              hidden: Boolean(row.hidden),
            }))}
          />
          <ActivityList
            title="评论"
            icon="rate_review"
            rows={stats.reviews.map((row) => ({
              title: `${row.author} → ${shareName.get(row.place_id) ?? row.place_id}`,
              detail: row.text + (row.has_photo ? " · 带图" : ""),
              time: row.created_at,
              hidden: Boolean(row.hidden),
            }))}
          />
          <ActivityList
            title="回复"
            icon="reply"
            rows={stats.replies.map((row) => ({ title: row.author, detail: row.text, time: row.created_at, hidden: Boolean(row.hidden) }))}
          />
        </div>
      ),
    },
    reports: {
      hint: "被 3 个不同的人举报的内容会自动隐藏",
      body: (
        <Card title="最新的举报和反馈" action={<span className="text-xs text-slate-400">{totals.hidden ? `${totals.hidden} 条已自动隐藏` : "没有被隐藏的内容"}</span>}>
          {stats.reports.length === 0 ? (
            <p className="text-sm text-slate-400">还没有，很好</p>
          ) : (
            <ul className="divide-y divide-slate-50">
              {stats.reports.map((row, index) => (
                <li key={index} className="flex gap-3 py-3">
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${row.target_type === "app" ? "bg-sky-50 text-sky-600" : "bg-rose-50 text-rose-500"}`}>
                    <Icon name={row.target_type === "app" ? "chat" : "flag"} />
                  </span>
                  <div className="min-w-0 text-sm">
                    <p className="font-bold text-slate-800">{row.target_type === "app" ? "意见反馈" : `举报${targetNames[row.target_type] ?? row.target_type} #${row.target_id}`}</p>
                    <p className="text-xs text-slate-500">
                      {[row.target_type === "app" ? "" : row.reason, row.note].filter(Boolean).join(" · ") || "没有补充说明"} · {when(row.created_at)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ),
    },
    recover: {
      hint: "按昵称找到某个用户发过的地点和点评，勾选后生成专属找回码（7 天内有效，只能用一次）",
      body: <RecoverPanel statsKey={key} />,
    },
    daily: {
      hint: `近 ${range} 天每天的数字，最新的在上面`,
      body: (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[460px] text-left text-sm">
              <thead className="text-xs text-slate-400">
                <tr className="border-b border-slate-100">
                  {["日期", "访客", "新用户", "分享", "评论", "回复"].map((head, index) => (
                    <th key={head} className={`pb-2.5 font-medium ${index ? "text-right" : ""}`}>
                      {head}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="tabular-nums text-slate-700">
                {[...shown].reverse().map((day) => (
                  <tr key={day.day} className="border-b border-slate-50 last:border-0">
                    <td className="py-2.5 text-slate-500">{shortDay(day.day)}</td>
                    <td className="py-2.5 text-right">{day.visitors}</td>
                    <td className="py-2.5 text-right font-bold text-slate-900">{day.users}</td>
                    <td className="py-2.5 text-right">{day.shares}</td>
                    <td className="py-2.5 text-right">{day.reviews}</td>
                    <td className="py-2.5 text-right">{day.replies}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ),
    },
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-[#a9c9ff] to-[#7aa7f5] lg:h-screen lg:overflow-hidden lg:p-8">
      {/* On wide screens the frame fills the window: the sidebar never moves and only the
          right side scrolls. Narrow screens get a dark top bar and scroll the page. */}
      <div className="mx-auto flex min-h-screen max-w-[1400px] bg-[#f5f7fb] shadow-nav lg:h-full lg:min-h-0 lg:overflow-hidden lg:rounded-[28px]">
        <aside className="hidden w-60 shrink-0 flex-col bg-[#172036] px-5 py-7 text-white/70 lg:flex">
          <Brand dark />
          <NavGroup title="数据" items={sections} active={current.id} onGo={show} />
          <NavGroup title="其他" items={moreSections} active={current.id} onGo={show} />
          <button className="mt-auto flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-white/5" onClick={retry}>
            <Icon name="refresh" /> 刷新数据
          </button>
        </aside>

        <div className="min-w-0 flex-1 lg:overflow-y-auto">
          <div className="sticky top-0 z-20 bg-[#172036] px-4 pb-3 pt-4 text-white lg:hidden">
            <div className="flex items-center justify-between">
              <Brand dark />
              <button className="grid h-9 w-9 place-items-center rounded-full bg-white/10" onClick={retry} aria-label="刷新数据">
                <Icon name="refresh" />
              </button>
            </div>
            <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 no-scrollbar">
              {allViews.map((item) => (
                <button
                  key={item.id}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${current.id === item.id ? "bg-[#3b82f6] text-white" : "bg-white/10 text-white/70"}`}
                  onClick={() => show(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-5 p-4 sm:p-6 lg:p-7">
            {status === "error" && (
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
                <span>刷新失败，下面是上一次的数据。</span>
                <button className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-amber-700" onClick={retry}>
                  重试
                </button>
              </div>
            )}
            {status === "loading" && <p className="text-xs text-slate-400">正在刷新…</p>}
            <header className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-extrabold text-slate-900">{current.label}</h1>
                <p className="mt-0.5 text-xs text-slate-500">
                  {views[current.id].hint} · 更新于 {new Date(stats.generatedAt).toLocaleString("zh-CN")}
                </p>
              </div>
              {usesRange && (
                <Segmented
                  options={[
                    { value: 7, label: "近 7 天" },
                    { value: 30, label: "近 30 天" },
                  ]}
                  value={range}
                  onChange={(value) => setRange(value as 7 | 30)}
                />
              )}
            </header>
            <div key={current.id} className="page-fade">
              {views[current.id].body}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

function Brand({ dark }: { dark: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <img src="/apple-touch-icon.png" alt="" className="h-9 w-9 rounded-xl" />
      <div>
        <p className={`text-base font-extrabold leading-tight ${dark ? "text-white" : "text-slate-900"}`}>Been There</p>
        <p className={`text-[11px] ${dark ? "text-white/50" : "text-slate-400"}`}>数据中心 · 仅你可见</p>
      </div>
    </div>
  );
}

function NavGroup({ title, items, active, onGo }: { title: string; items: readonly { id: string; label: string; icon: string }[]; active: string; onGo: (id: string) => void }) {
  return (
    <nav className="mt-9">
      <p className="mb-2 px-3 text-[11px] font-bold uppercase tracking-[0.12em] text-white/40">{title}</p>
      <ul className="space-y-1">
        {items.map((item) => (
          <li key={item.id}>
            <button
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${active === item.id ? "bg-[#3b82f6] font-bold text-white shadow-blue" : "hover:bg-white/5"}`}
              onClick={() => onGo(item.id)}
            >
              <Icon name={item.icon} /> {item.label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Card({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-2xl border border-slate-100 bg-white p-5">
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-[15px] font-bold text-slate-900">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

function Segmented<T extends string | number>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  return (
    <div className="flex rounded-full border border-slate-200 bg-white p-1" role="group">
      {options.map((option) => (
        <button
          key={String(option.value)}
          className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${value === option.value ? "bg-[#3b82f6] text-white shadow-blue" : "text-slate-500"}`}
          onClick={() => onChange(option.value)}
          aria-pressed={value === option.value}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function StatBox({ icon, label, value, change, note }: { icon: string; label: string; value: number; change: { diff: number; then: number } | null; note?: string }) {
  const pct = change && change.then > 0 ? Math.round((change.diff / change.then) * 100) : null;
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-100 p-4">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-slate-200 text-slate-700">
        <Icon name={icon} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs text-slate-500">{label}</p>
        <p className="text-xl font-extrabold tabular-nums text-slate-900">{value}</p>
        {note && <p className="truncate text-[11px] text-slate-400">{note}</p>}
      </div>
      {change && (
        <span
          className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
            change.diff > 0 ? "border-emerald-200 bg-emerald-50 text-emerald-600" : change.diff < 0 ? "border-rose-200 bg-rose-50 text-rose-500" : "border-slate-200 bg-slate-50 text-slate-500"
          }`}
          title={`之前 ${change.then}`}
        >
          {pct === null ? (change.diff > 0 ? `+${change.diff}` : change.diff === 0 ? "持平" : String(change.diff)) : `${pct > 0 ? "+" : ""}${pct}%`}
        </span>
      )}
    </div>
  );
}

// Who the new users are: language or exchange city, as a ring with the total in the middle.
function AudienceCard({ stats }: { stats: Stats }) {
  const [view, setView] = useState<"lang" | "city">("lang");
  const top = stats.cities.slice(0, 4);
  const rest = stats.cities.slice(4).reduce((total, row) => total + row.users, 0);
  const parts =
    view === "lang"
      ? stats.langs.map((row) => ({ label: row.lang === "zh" ? "中文" : row.lang === "en" ? "English" : "未知", value: row.users }))
      : [...top.map((row) => ({ label: row.city, value: row.users })), ...(rest ? [{ label: "其他城市", value: rest }] : [])];
  const total = parts.reduce((all, part) => all + part.value, 0);
  return (
    <section className="min-w-0 rounded-2xl border border-slate-100 bg-white p-5">
      <Segmented
        options={[
          { value: "lang", label: "语言" },
          { value: "city", label: "交换城市" },
        ]}
        value={view}
        onChange={(value) => setView(value as "lang" | "city")}
      />
      {total === 0 ? (
        <p className="py-10 text-center text-sm text-slate-400">还没有</p>
      ) : (
        <>
          <Donut parts={parts.map((part, index) => ({ ...part, color: blues[index] ?? blues[blues.length - 1] }))} total={total} caption={view === "lang" ? "新用户" : "有城市的新用户"} />
          <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-slate-600">
            {parts.map((part, index) => (
              <li key={part.label} className="flex items-center gap-2">
                <span className="h-3 w-3 shrink-0 rounded-[4px]" style={{ background: blues[index] ?? blues[blues.length - 1] }} />
                <span className="truncate">{part.label}</span>
                <span className="ml-auto font-bold tabular-nums text-slate-900">{part.value}</span>
                <span className="w-9 text-right tabular-nums text-slate-400">{percent(part.value, total)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function Donut({ parts, total, caption }: { parts: { label: string; value: number; color: string }[]; total: number; caption: string }) {
  const size = 200;
  const stroke = 26;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  // A small gap between segments, the same width everywhere.
  const gap = parts.length > 1 ? 6 : 0;
  // Where each segment starts along the ring.
  const starts = parts.map((_, index) => parts.slice(0, index).reduce((all, part) => all + (part.value / total) * circumference, 0));
  return (
    <div className="relative mx-auto mt-5 w-fit">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        {parts.map((part, index) => {
          const length = (part.value / total) * circumference;
          const visible = Math.max(0, length - gap);
          const dash = `${visible} ${circumference - visible}`;
          return (
            <circle
              key={part.label}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={part.color}
              strokeWidth={stroke}
              strokeDasharray={dash}
              strokeDashoffset={-starts[index]}
            >
              <title>{`${part.label}: ${part.value}`}</title>
            </circle>
          );
        })}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="text-2xl font-extrabold tabular-nums text-slate-900">{total}</p>
          <p className="text-xs text-slate-500">{caption}</p>
        </div>
      </div>
    </div>
  );
}

type ActivityRow = { title: string; detail: string; time: string; hidden: boolean };

// One kind of recent activity as its own list.
function ActivityList({ title, icon, rows }: { title: string; icon: string; rows: ActivityRow[] }) {
  return (
    <Card title={title} action={<span className="text-xs text-slate-400">{rows.length} 条</span>}>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-400">还没有</p>
      ) : (
        <ul className="max-h-[26rem] divide-y divide-slate-50 overflow-y-auto">
          {rows.map((row, index) => (
            <li key={index} className="flex items-center gap-3 py-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-slate-200 text-slate-600">
                <Icon name={icon} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-slate-800">{row.title}</p>
                {row.detail && <p className="truncate text-xs text-slate-500">{row.detail}</p>}
              </div>
              <div className="shrink-0 text-right">
                {row.hidden && <span className="mb-0.5 inline-block rounded-md border border-rose-200 bg-rose-50 px-1.5 text-[10px] font-bold text-rose-500">已隐藏</span>}
                <p className="text-[11px] text-slate-400">{when(row.time)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// Tracks an element's width so the charts draw in real pixels (crisp text, true 2px lines).
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

type Series = { key: keyof Omit<Day, "day">; label: string; color: string };

// A round top for the y-axis that splits into two whole-number halves (4, 6, 8, 10, 20, 30…).
function niceMax(value: number) {
  if (value <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(value));
  for (const m of [1, 2, 3, 4, 5, 6, 8, 10]) {
    const top = m * step;
    if (top >= value && top % 2 === 0) return top;
  }
  return 10 * step;
}

const chartHeight = 200;
const pad = { top: 12, right: 12, bottom: 24, left: 28 };

function Axes({ width, max, days, x }: { width: number; max: number; days: Day[]; x: (index: number) => number }) {
  const ticks = [0, max / 2, max];
  const labelEvery = Math.ceil(days.length / 6);
  return (
    <g>
      {ticks.map((tick) => {
        const y = pad.top + (chartHeight - pad.top - pad.bottom) * (1 - tick / max);
        return (
          <g key={tick}>
            <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke="#eef2f7" strokeWidth={1} />
            <text x={pad.left - 6} y={y + 4} textAnchor="end" fontSize={11} fill="#94a3b8">
              {tick}
            </text>
          </g>
        );
      })}
      {days.map((day, index) =>
        (days.length - 1 - index) % labelEvery === 0 ? (
          <text key={day.day} x={x(index)} y={chartHeight - 6} textAnchor="middle" fontSize={11} fill="#94a3b8">
            {shortDay(day.day)}
          </text>
        ) : null,
      )}
    </g>
  );
}

function Legend({ series, days }: { series: Series[]; days: Day[] }) {
  return (
    <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      {series.map((item) => (
        <span key={item.key} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: item.color }} />
          {item.label} <span className="font-bold tabular-nums text-slate-900">{sum(days, item.key)}</span>
        </span>
      ))}
    </div>
  );
}

function Tooltip({ day, series, left, width }: { day: Day; series: Series[]; left: number; width: number }) {
  return (
    <div
      className="pointer-events-none absolute top-0 z-10 rounded-xl bg-[#172036] px-3 py-2 text-xs text-white shadow-nav"
      style={{ left: Math.min(Math.max(left - 60, 0), width - 130), width: 130 }}
    >
      <p className="font-bold">{shortDay(day.day)}</p>
      {series.map((item) => (
        <p key={item.key} className="mt-0.5 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: item.color }} />
            {item.label}
          </span>
          <span className="font-bold tabular-nums">{day[item.key]}</span>
        </p>
      ))}
    </div>
  );
}

// Several series of the same unit (people per day) over time, with a hover crosshair.
function LineChart({ days, series }: { days: Day[]; series: Series[] }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(1, ...days.flatMap((day) => series.map((item) => day[item.key]))));
  const innerWidth = Math.max(1, width - pad.left - pad.right);
  const x = (index: number) => pad.left + (days.length === 1 ? innerWidth / 2 : (innerWidth * index) / (days.length - 1));
  const y = (value: number) => pad.top + (chartHeight - pad.top - pad.bottom) * (1 - value / max);
  return (
    <div>
      <Legend series={series} days={days} />
      <div ref={ref} className="relative w-full min-w-0 overflow-hidden" onPointerLeave={() => setHover(null)}>
        {width > 0 && (
          <svg
            width={width}
            height={chartHeight}
            className="touch-pan-y"
            onPointerMove={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              const index = Math.round(((event.clientX - box.left - pad.left) / innerWidth) * (days.length - 1));
              setHover(Math.min(days.length - 1, Math.max(0, index)));
            }}
          >
            <Axes width={width} max={max} days={days} x={x} />
            {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={chartHeight - pad.bottom} stroke="#cbd5e1" strokeWidth={1} />}
            {series.map((item) => (
              <g key={item.key}>
                <path
                  d={`${days.map((day, index) => `${index ? "L" : "M"}${x(index)},${y(day[item.key])}`).join(" ")} L${x(days.length - 1)},${y(0)} L${x(0)},${y(0)} Z`}
                  fill={item.color}
                  opacity={0.08}
                />
                <path
                  d={days.map((day, index) => `${index ? "L" : "M"}${x(index)},${y(day[item.key])}`).join(" ")}
                  fill="none"
                  stroke={item.color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                <circle cx={x(days.length - 1)} cy={y(days[days.length - 1][item.key])} r={4} fill={item.color} stroke="#fff" strokeWidth={2} />
                {hover !== null && <circle cx={x(hover)} cy={y(days[hover][item.key])} r={4.5} fill={item.color} stroke="#fff" strokeWidth={2} />}
              </g>
            ))}
          </svg>
        )}
        {hover !== null && <Tooltip day={days[hover]} series={series} left={x(hover)} width={width} />}
      </div>
    </div>
  );
}

// What was posted each day, stacked by kind, with a hover tooltip per day.
function StackedColumns({ days, series }: { days: Day[]; series: Series[] }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(1, ...days.map((day) => series.reduce((total, item) => total + day[item.key], 0))));
  const innerWidth = Math.max(1, width - pad.left - pad.right);
  const slot = innerWidth / days.length;
  const barWidth = Math.min(24, Math.max(3, slot - 4));
  const x = (index: number) => pad.left + slot * index + slot / 2;
  const plotHeight = chartHeight - pad.top - pad.bottom;
  const baseline = chartHeight - pad.bottom;
  return (
    <div>
      <Legend series={series} days={days} />
      <div ref={ref} className="relative w-full min-w-0 overflow-hidden" onPointerLeave={() => setHover(null)}>
        {width > 0 && (
          <svg width={width} height={chartHeight} className="touch-pan-y">
            <Axes width={width} max={max} days={days} x={x} />
            {days.map((day, index) => {
              let top = baseline;
              const segments = series
                .map((item) => ({ item, value: day[item.key] }))
                .filter((segment) => segment.value > 0)
                .map((segment) => {
                  const height = (segment.value / max) * plotHeight;
                  top -= height;
                  return { ...segment, y: top, height };
                });
              return (
                <g key={day.day} onPointerEnter={() => setHover(index)}>
                  {/* A full-height hit area, bigger than the bars themselves. */}
                  <rect x={x(index) - slot / 2} y={pad.top} width={slot} height={plotHeight} rx={6} fill={hover === index ? "#f1f5f9" : "transparent"} />
                  {segments.map((segment, segmentIndex) => {
                    const last = segmentIndex === segments.length - 1;
                    // 2px surface gap between stacked segments; only the top end is rounded.
                    const height = Math.max(1, segment.height - (last ? 0 : 2));
                    const radius = last ? Math.min(4, height / 2, barWidth / 2) : 0;
                    const left = x(index) - barWidth / 2;
                    const yTop = segment.y;
                    return (
                      <path
                        key={segment.item.key}
                        d={`M${left},${yTop + height} V${yTop + radius} Q${left},${yTop} ${left + radius},${yTop} H${left + barWidth - radius} Q${left + barWidth},${yTop} ${left + barWidth},${yTop + radius} V${yTop + height} Z`}
                        fill={segment.item.color}
                      />
                    );
                  })}
                </g>
              );
            })}
          </svg>
        )}
        {hover !== null && <Tooltip day={days[hover]} series={series} left={x(hover)} width={width} />}
      </div>
    </div>
  );
}

// Ranked bars with the value at the tip, in the brand blue.
function BarList({ rows, empty }: { rows: { label: string; value: number }[]; empty: string }) {
  if (rows.length === 0) return <p className="text-sm text-slate-400">{empty}</p>;
  const max = Math.max(...rows.map((row) => row.value));
  return (
    <ul className="space-y-2.5">
      {rows.map((row) => (
        <li key={row.label} className="text-sm" title={`${row.label}: ${row.value}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-slate-600">{row.label}</span>
            <span className="shrink-0 font-bold tabular-nums text-slate-900">{row.value}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-slate-100">
            <div className="h-2 rounded-full bg-[#3b82f6]" style={{ width: `${(row.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

// One ratio against its whole, as a labelled meter.
function Meter({ label, part, whole }: { label: string; part: number; whole: number }) {
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-slate-600">{label}</span>
        <span>
          <span className="font-extrabold tabular-nums text-slate-900">{percent(part, whole)}</span>
          <span className="ml-1.5 text-xs tabular-nums text-slate-400">
            {part}/{whole}
          </span>
        </span>
      </div>
      <div className="mt-1.5 h-2 rounded-full bg-slate-100">
        <div className="h-2 rounded-full bg-[#3b82f6]" style={{ width: whole ? `${(part / whole) * 100}%` : 0 }} />
      </div>
    </div>
  );
}

type FoundSpot = { id: string; name: string; city: string; author: string; createdAt: string; hidden: number };
type FoundReview = { id: string; placeId: string; text: string; author: string; createdAt: string; hidden: number };

// Recovery for someone who lost their phone's data. Search their nickname, tick what they
// posted, and give them the code: in the app they open 我的 → 备份 → 输入找回码 (or the link on
// the welcome page) and enter it. Their places become editable again and their reviews count
// as theirs. Check it's really them first: anyone can type any nickname, and making a code
// replaces the edit key on the ticked places.
function RecoverPanel({ statsKey }: { statsKey: string }) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ spots: FoundSpot[]; reviews: FoundReview[] } | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<{ code: string; places: number; reviews: number } | null>(null);

  const search = async () => {
    if (!query.trim()) return;
    setBusy(true);
    setMessage("");
    setResult(null);
    try {
      const response = await fetch(`/api/admin-restore?author=${encodeURIComponent(query.trim())}`, { headers: { "x-stats-key": statsKey }, cache: "no-store" });
      const data = (await response.json()) as { spots: FoundSpot[]; reviews: FoundReview[] };
      setFound(data);
      // Tick everything under exactly this nickname to start with.
      const exact = query.trim().toLowerCase();
      setPicked([
        ...data.spots.filter((row) => row.author.toLowerCase() === exact).map((row) => row.id),
        ...data.reviews.filter((row) => row.author.toLowerCase() === exact).map((row) => `review:${row.id}`),
      ]);
    } catch {
      setMessage("没查到，检查一下网络再试。");
    }
    setBusy(false);
  };

  const makeCode = async () => {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin-restore", {
        method: "POST",
        headers: { "x-stats-key": statsKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          name: query.trim(),
          spotIds: picked.filter((id) => !id.startsWith("review:")),
          reviewIds: picked.filter((id) => id.startsWith("review:")).map((id) => id.slice("review:".length)),
        }),
      });
      const data = (await response.json()) as { code?: string; places?: number; reviews?: number };
      if (data.code) setResult({ code: data.code, places: data.places ?? 0, reviews: data.reviews ?? 0 });
      else setMessage("没生成成功，再试一次。");
    } catch {
      setMessage("没生成成功，检查一下网络再试。");
    }
    setBusy(false);
  };

  const toggle = (id: string) => setPicked((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  const row = (id: string, title: string, sub: string, hidden: number) => (
    <label key={id} className="flex cursor-pointer items-start gap-3 rounded-xl px-2 py-2 hover:bg-slate-50" aria-label={title}>
      <input type="checkbox" className="mt-1" aria-label={title} checked={picked.includes(id)} onChange={() => toggle(id)} />
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-slate-800">
          {title}
          {hidden ? <span className="ml-1 text-xs text-rose-500">（已隐藏）</span> : null}
        </span>
        <span className="block truncate text-xs text-slate-400">{sub}</span>
      </span>
    </label>
  );

  return (
    <div className="space-y-5">
      <Card title="1. 按昵称查找">
        <div className="flex gap-2">
          <input
            className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#3b82f6]"
            placeholder="用户的昵称"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") search();
            }}
          />
          <button className="rounded-xl bg-[#3b82f6] px-4 text-sm font-bold text-white disabled:opacity-50" disabled={busy || !query.trim()} onClick={search}>
            查找
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-400">先确认对方真的是这个人（比如让他说出发过哪些地点、什么时候发的），因为任何人都能报出别人的昵称。</p>
      </Card>

      {found && (
        <Card title={`2. 勾选属于 TA 的内容（${picked.length} 项）`}>
          {found.spots.length === 0 && found.reviews.length === 0 ? (
            <p className="text-sm text-slate-500">这个昵称下没有找到任何地点或点评。</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <p className="mb-1 text-xs font-bold text-slate-500">分享的地点 {found.spots.length}</p>
                {found.spots.map((spot) => row(spot.id, spot.name, `${spot.author} · ${spot.city} · ${when(spot.createdAt)}`, spot.hidden))}
              </div>
              <div>
                <p className="mb-1 text-xs font-bold text-slate-500">点评 {found.reviews.length}</p>
                {found.reviews.map((review) => row(`review:${review.id}`, review.text, `${review.author} · ${review.placeId} · ${when(review.createdAt)}`, review.hidden))}
              </div>
            </div>
          )}
          <button className="mt-4 w-full rounded-xl bg-[#3b82f6] py-2.5 text-sm font-bold text-white disabled:opacity-50" disabled={busy || picked.length === 0} onClick={makeCode}>
            生成找回码
          </button>
          <p className="mt-2 text-xs text-slate-400">生成后，勾选地点原来的编辑权限会失效，换成这个找回码里的新权限。</p>
        </Card>
      )}

      {result && (
        <Card title="3. 把这个码发给 TA">
          <p className="select-all font-mono text-4xl font-black tracking-[0.08em] text-slate-900">
            {result.code.slice(0, 4)}-{result.code.slice(4)}
          </p>
          <p className="mt-2 text-sm text-slate-600">
            包含 {result.places} 个地点、{result.reviews} 条点评。7 天内有效，只能用一次。
          </p>
          <p className="mt-1 text-xs text-slate-400">TA 在 App 里打开「我的 → 备份 → 输入找回码」（或欢迎页的「输入找回码」），输入这个码。不会覆盖 TA 现在手机上的数据。收藏、旅途日记和仅自己可见的地点不在这个码里；如果 TA 存过自己的 12 位找回码，用那个就能全部找回。</p>
        </Card>
      )}
      {message && <p className="text-sm font-bold text-rose-500">{message}</p>}
    </div>
  );
}

// Sign-in with the 6-digit admin password on an on-screen number pad, so no system keyboard is
// involved. The server checks the password and, if it's right, hands back the stats key.
function PinPad({ onKey }: { onKey: (key: string) => void }) {
  const [digits, setDigits] = useState("");
  const [state, setState] = useState<"idle" | "checking" | "wrong" | "locked" | "error">("idle");
  const length = 6;

  const submit = async (pin: string) => {
    setState("checking");
    try {
      const response = await fetch("/api/admin-login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin }), cache: "no-store" });
      const data = (await response.json().catch(() => ({}))) as { key?: string; error?: string };
      if (data.key) {
        onKey(data.key);
        return;
      }
      setState(data.error === "locked" ? "locked" : response.status === 401 ? "wrong" : "error");
    } catch {
      setState("error");
    }
    setDigits("");
  };

  const press = (digit: string) => {
    if (state === "checking" || digits.length >= length) return;
    const next = digits + digit;
    setDigits(next);
    if (state !== "idle") setState("idle");
    if (next.length === length) submit(next);
  };

  const message =
    state === "wrong" ? "密码不对，再试一次。" : state === "locked" ? "试错太多次了，一小时后再试。" : state === "error" ? "连不上，检查一下网络再试。" : state === "checking" ? "验证中…" : "输入管理密码";

  return (
    <div className="mt-6">
      <p className={`text-center text-sm ${state === "wrong" || state === "locked" || state === "error" ? "font-bold text-rose-500" : "text-slate-500"}`}>{message}</p>
      <div className="mt-4 flex justify-center gap-3" aria-label="已输入的位数">
        {Array.from({ length }, (_, index) => (
          <span key={index} className={`h-3.5 w-3.5 rounded-full transition ${index < digits.length ? "bg-slate-900" : "border-2 border-slate-300"}`} />
        ))}
      </div>
      <div className="mx-auto mt-6 grid max-w-[260px] grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
          <button key={digit} type="button" className="h-16 rounded-full bg-slate-100 text-2xl font-bold text-slate-900 transition active:scale-95 active:bg-slate-200" onClick={() => press(digit)}>
            {digit}
          </button>
        ))}
        <span />
        <button type="button" className="h-16 rounded-full bg-slate-100 text-2xl font-bold text-slate-900 transition active:scale-95 active:bg-slate-200" onClick={() => press("0")}>
          0
        </button>
        <button
          type="button"
          className="h-16 rounded-full text-sm font-bold text-slate-500 transition active:scale-95"
          onClick={() => setDigits((current) => current.slice(0, -1))}
          aria-label="删除一位"
        >
          删除
        </button>
      </div>
    </div>
  );
}
