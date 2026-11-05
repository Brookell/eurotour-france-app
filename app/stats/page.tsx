"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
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
] as const;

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

const shortDay = (day: string) => `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`;
const sum = (days: Day[], field: keyof Omit<Day, "day">) => days.reduce((total, day) => total + day[field], 0);
const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "–");
const hueOf = (text: string) => [...text].reduce((total, char) => total + char.charCodeAt(0), 0) % 360;
const initial = (text: string) => text.trim().slice(0, 1).toUpperCase() || "?";

function Icon({ name, className = "" }: { name: string; className?: string }) {
  return <span className={`material-symbols-outlined ${className}`}>{name}</span>;
}

const subscribeToNothing = () => () => {};

// The key lives in the link's #hash and this browser's storage, which only the browser can
// see, so render an empty shell on the server and the real page once mounted.
export default function StatsPage() {
  const isClient = useSyncExternalStore(subscribeToNothing, () => true, () => false);
  if (!isClient) return <main className="min-h-screen bg-[#8fb9ff]" />;
  return <StatsView />;
}

function StatsView() {
  const [key, setKey] = useState(readKey);
  const [draft, setDraft] = useState("");
  const [stats, setStats] = useState<Stats | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "denied" | "error">(key ? "loading" : "idle");
  const [refresh, setRefresh] = useState(0);
  const [range, setRange] = useState<7 | 30>(7);
  const [active, setActive] = useState("overview");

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

  // Highlight the section being read as the page scrolls.
  const loaded = Boolean(stats);
  useEffect(() => {
    if (!loaded) return;
    const ids = [...sections, ...moreSections].map((item) => item.id);
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setActive(visible.target.id);
      },
      { rootMargin: "-20% 0px -60% 0px" },
    );
    for (const id of ids) {
      const node = document.getElementById(id);
      if (node) observer.observe(node);
    }
    return () => observer.disconnect();
  }, [loaded]);

  if (!stats) {
    return (
      <main className="grid min-h-screen place-items-center bg-gradient-to-br from-[#a9c9ff] to-[#7aa7f5] p-4">
        <div className="w-full max-w-sm rounded-3xl bg-white p-7 shadow-nav">
          <Brand dark={false} />
          {status === "loading" ? (
            <p className="mt-6 text-sm text-slate-500">加载中…</p>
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
              <button className="w-full rounded-xl bg-[#3b82f6] py-3 text-sm font-bold text-white" type="submit">
                查看
              </button>
            </form>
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
  const shareName = new Map(stats.shares.map((row) => [`spot-${row.id}`, row.name]));

  const goTo = (id: string) => {
    setActive(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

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

  return (
    <main className="min-h-screen bg-gradient-to-br from-[#a9c9ff] to-[#7aa7f5] lg:p-8">
      <div className="mx-auto flex min-h-screen max-w-[1400px] overflow-clip bg-[#f5f7fb] shadow-nav lg:min-h-[calc(100vh-4rem)] lg:rounded-[28px]">
        {/* Sidebar on wide screens; a dark bar with scrolling chips on narrow ones. */}
        <aside className="hidden w-60 shrink-0 bg-[#172036] text-white/70 lg:block">
          {/* The navigation stays in view while the page scrolls. */}
          <div className="sticky top-8 flex h-[calc(100vh-4rem)] flex-col px-5 py-7">
            <Brand dark />
            <NavGroup title="数据" items={sections} active={active} onGo={goTo} />
            <NavGroup title="其他" items={moreSections} active={active} onGo={goTo} />
            <button className="mt-auto flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-white/5" onClick={() => setRefresh((n) => n + 1)}>
              <Icon name="refresh" /> 刷新数据
            </button>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <div className="sticky top-0 z-20 bg-[#172036] px-4 pb-3 pt-4 text-white lg:hidden">
            <div className="flex items-center justify-between">
              <Brand dark />
              <button className="grid h-9 w-9 place-items-center rounded-full bg-white/10" onClick={() => setRefresh((n) => n + 1)} aria-label="刷新数据">
                <Icon name="refresh" />
              </button>
            </div>
            <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 no-scrollbar">
              {[...sections, ...moreSections].map((item) => (
                <button
                  key={item.id}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${active === item.id ? "bg-[#3b82f6] text-white" : "bg-white/10 text-white/70"}`}
                  onClick={() => goTo(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-5 p-4 sm:p-6 lg:p-7">
            <header className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-extrabold text-slate-900">欢迎回来 👋</h1>
                <p className="mt-0.5 text-xs text-slate-500">更新于 {new Date(stats.generatedAt).toLocaleString("zh-CN")} · 按天统计用 UTC 日期</p>
              </div>
              <Segmented
                options={[
                  { value: 7, label: "近 7 天" },
                  { value: 30, label: "近 30 天" },
                ]}
                value={range}
                onChange={(value) => setRange(value as 7 | 30)}
              />
            </header>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
              <div className="min-w-0 space-y-5">
                <div className="lg:hidden">{totalCard}</div>

                <Card id="overview" title="最新加入" action={<span className="text-xs text-slate-400">共 {totals.users} 人</span>}>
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

                <Card title="概览" action={<span className="text-xs text-slate-400">和再往前的 {range} 天比</span>}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <StatBox icon="person_add" label={`近 ${range} 天新用户`} value={sum(shown, "users")} change={change("users")} />
                    <StatBox icon="visibility" label={`近 ${range} 天访客`} value={sum(shown, "visitors")} change={change("visitors")} />
                    <StatBox icon="add_location_alt" label={`近 ${range} 天分享`} value={sum(shown, "shares")} change={change("shares")} />
                    <StatBox icon="chat" label={`近 ${range} 天评论和回复`} value={sum(shown, "reviews") + sum(shown, "replies")} change={null} note={`今日新用户 ${today.users} · 昨天 ${yesterday?.users ?? 0}`} />
                  </div>
                </Card>

                <Card id="growth" title="增长" action={<span className="text-xs text-slate-400">每天的访客和新用户</span>}>
                  <LineChart
                    days={shown}
                    series={[
                      { key: "visitors", label: "访客", color: palette.blue },
                      { key: "users", label: "新用户", color: palette.orange },
                    ]}
                  />
                </Card>

                <Card id="activity" title="互动" action={<span className="text-xs text-slate-400">每天发了多少内容</span>}>
                  <StackedColumns
                    days={shown}
                    series={[
                      { key: "shares", label: "分享", color: palette.blue },
                      { key: "reviews", label: "评论", color: palette.orange },
                      { key: "replies", label: "回复", color: palette.aqua },
                    ]}
                  />
                </Card>

                <ActivityTable stats={stats} shareName={shareName} />
              </div>

              <div className="min-w-0 space-y-5">
                <div className="hidden lg:block">{totalCard}</div>
                <AudienceCard stats={stats} onShowDaily={() => goTo("daily")} />
                <Card title="分享最多的国家">
                  <BarList rows={stats.shareCountries.map((row) => ({ label: countryName(row.country, "zh"), value: row.shares }))} empty="还没有" />
                </Card>
                <Card id="content" title="内容">
                  <div className="space-y-4">
                    <Meter label="分享带照片" part={totals.photos} whole={totals.shares} />
                    <Meter label="评论带照片" part={totals.reviewPhotos} whole={totals.reviews} />
                    <Meter label="评论发到动态" part={totals.reviews - totals.reviewsOffFeed} whole={totals.reviews} />
                  </div>
                </Card>
                <Card title="同学加进合集的地点">
                  <BarList rows={stats.collections.map((row) => ({ label: collectionNames[row.collection] ?? row.collection, value: row.places }))} empty="还没有人把地点加进合集" />
                </Card>
                <Card id="reports" title="举报与反馈" action={<span className="text-xs text-slate-400">{totals.hidden ? `${totals.hidden} 条已自动隐藏` : "没有被隐藏的内容"}</span>}>
                  {stats.reports.length === 0 ? (
                    <p className="text-sm text-slate-400">还没有，很好</p>
                  ) : (
                    <ul className="max-h-80 space-y-3 overflow-y-auto">
                      {stats.reports.map((row, index) => (
                        <li key={index} className="flex gap-3">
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
              </div>
            </div>

            <Card id="daily" title="每日明细" action={<span className="text-xs text-slate-400">近 {range} 天，最新的在上面</span>}>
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
        <p className={`text-base font-extrabold leading-tight ${dark ? "text-white" : "text-slate-900"}`}>EuroTour</p>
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

function Card({ id, title, action, children }: { id?: string; title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="min-w-0 scroll-mt-28 rounded-2xl border border-slate-100 bg-white p-5 lg:scroll-mt-6">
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
function AudienceCard({ stats, onShowDaily }: { stats: Stats; onShowDaily: () => void }) {
  const [view, setView] = useState<"lang" | "city">("lang");
  const top = stats.cities.slice(0, 4);
  const rest = stats.cities.slice(4).reduce((total, row) => total + row.users, 0);
  const parts =
    view === "lang"
      ? stats.langs.map((row) => ({ label: row.lang === "zh" ? "中文" : row.lang === "en" ? "English" : "未知", value: row.users }))
      : [...top.map((row) => ({ label: row.city, value: row.users })), ...(rest ? [{ label: "其他城市", value: rest }] : [])];
  const total = parts.reduce((all, part) => all + part.value, 0);
  return (
    <section id="audience" className="min-w-0 scroll-mt-28 rounded-2xl border border-slate-100 bg-white p-5 lg:scroll-mt-6">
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
      <button className="mt-5 w-full rounded-full border border-slate-200 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50" onClick={onShowDaily}>
        查看每日明细
      </button>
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

type Activity = { kind: "join" | "share" | "review" | "reply"; title: string; detail: string; time: string; hidden: boolean };

const activityKinds = {
  join: { label: "新用户", icon: "person_add" },
  share: { label: "分享", icon: "add_location_alt" },
  review: { label: "评论", icon: "rate_review" },
  reply: { label: "回复", icon: "reply" },
} as const;

// Everything that happened lately in one table, newest first, filterable by kind.
function ActivityTable({ stats, shareName }: { stats: Stats; shareName: Map<string, string> }) {
  const [filter, setFilter] = useState<"all" | Activity["kind"]>("all");
  const rows: Activity[] = [
    ...stats.joins.map((row) => ({ kind: "join" as const, title: row.name || "未记录名字", detail: [row.city, row.lang === "zh" ? "中文" : row.lang === "en" ? "English" : ""].filter(Boolean).join(" · "), time: row.created_at, hidden: false })),
    ...stats.shares.map((row) => ({ kind: "share" as const, title: row.name, detail: `${row.author} · ${row.city} · ${countryName(row.country, "zh")}${row.photo ? " · 有照片" : ""}`, time: row.created_at, hidden: Boolean(row.hidden) })),
    ...stats.reviews.map((row) => ({ kind: "review" as const, title: `${row.author} → ${shareName.get(row.place_id) ?? row.place_id}`, detail: row.text + (row.has_photo ? " · 带图" : ""), time: row.created_at, hidden: Boolean(row.hidden) })),
    ...stats.replies.map((row) => ({ kind: "reply" as const, title: row.author, detail: row.text, time: row.created_at, hidden: Boolean(row.hidden) })),
  ]
    .filter((row) => filter === "all" || row.kind === filter)
    .sort((a, b) => b.time.localeCompare(a.time))
    .slice(0, 20);
  return (
    <Card
      id="latest"
      title="最新动态"
      action={
        <label className="relative">
          <select
            className="appearance-none rounded-full border border-slate-200 bg-white py-1.5 pl-3 pr-8 text-xs font-bold text-slate-600 outline-none"
            value={filter}
            onChange={(event) => setFilter(event.target.value as typeof filter)}
            aria-label="筛选"
          >
            <option value="all">全部</option>
            {Object.entries(activityKinds).map(([value, kind]) => (
              <option key={value} value={value}>
                {kind.label}
              </option>
            ))}
          </select>
          <Icon name="expand_more" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400" />
        </label>
      }
    >
      {rows.length === 0 ? (
        <p className="text-sm text-slate-400">还没有</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] table-fixed text-left text-sm">
            <thead className="text-xs text-slate-400">
              <tr className="border-b border-slate-100">
                <th className="pb-2.5 font-medium">内容</th>
                <th className="w-28 pb-2.5 font-medium">时间</th>
                <th className="w-20 pb-2.5 text-center font-medium">状态</th>
                <th className="w-16 pb-2.5 text-right font-medium">类型</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index} className="border-b border-slate-50 last:border-0">
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-slate-200 text-slate-600">
                        <Icon name={activityKinds[row.kind].icon} />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-bold text-slate-800">{row.title}</p>
                        {row.detail && <p className="truncate text-xs text-slate-500">{row.detail}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="whitespace-nowrap py-3 pr-3 text-xs text-slate-500">{when(row.time)}</td>
                  <td className="py-3 text-center">
                    <span
                      className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                        row.hidden ? "border-rose-200 bg-rose-50 text-rose-500" : "border-emerald-200 bg-emerald-50 text-emerald-600"
                      }`}
                    >
                      {row.hidden ? "已隐藏" : row.kind === "join" ? "已加入" : "公开"}
                    </span>
                  </td>
                  <td className="py-3 text-right text-xs font-bold text-slate-600">{activityKinds[row.kind].label}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
