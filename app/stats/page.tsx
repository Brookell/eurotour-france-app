"use client";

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

// Chart colors: a validated categorical set (blue, orange, aqua; colorblind-safe as
// neighbours). Aqua is light on white, so every chart also has a legend with numbers.
const palette = { blue: "#2a78d6", orange: "#eb6834", aqua: "#1baf7a" };

const collectionNames: Record<string, string> = { ugly: "怪东西合集", adult: "成人合集", spooky: "阴森合集", photo: "出片合集（已下线）" };
const targetNames: Record<string, string> = { spot: "地点", review: "评论", reply: "回复" };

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

const subscribeToNothing = () => () => {};

// The key lives in the link's #hash and this browser's storage, which only the browser can
// see, so render an empty shell on the server and the real page once mounted.
export default function StatsPage() {
  const isClient = useSyncExternalStore(subscribeToNothing, () => true, () => false);
  if (!isClient) return <main className="min-h-screen bg-slate-50" />;
  return <StatsView />;
}

function StatsView() {
  const [key, setKey] = useState(readKey);
  const [draft, setDraft] = useState("");
  const [stats, setStats] = useState<Stats | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "denied" | "error">(key ? "loading" : "idle");
  const [refresh, setRefresh] = useState(0);
  const [range, setRange] = useState<7 | 30>(7);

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
      <main className="min-h-screen bg-slate-50">
        <div className="mx-auto max-w-md px-5 py-10">
          <h1 className="text-2xl font-extrabold text-slate-900">EuroTour 数据</h1>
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
  const delta = (field: keyof Omit<Day, "day">) => (comparable ? sum(shown, field) - sum(before, field) : null);
  const langTotal = stats.langs.reduce((total, row) => total + row.users, 0);
  const shareName = new Map(stats.shares.map((row) => [`spot-${row.id}`, row.name]));

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-5xl space-y-8 px-4 py-6 sm:px-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-sky-600">EuroTour</p>
            <h1 className="text-2xl font-extrabold">使用情况</h1>
            <p className="mt-0.5 text-xs text-slate-500">更新于 {new Date(stats.generatedAt).toLocaleString("zh-CN")} · 按天统计用 UTC 日期</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-full bg-white p-1 shadow-soft" role="group" aria-label="时间范围">
              {([7, 30] as const).map((days) => (
                <button
                  key={days}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${range === days ? "bg-slate-900 text-white" : "text-slate-500"}`}
                  onClick={() => setRange(days)}
                  aria-pressed={range === days}
                >
                  近 {days} 天
                </button>
              ))}
            </div>
            <button className="rounded-full bg-white px-4 py-2 text-xs font-bold text-sky-600 shadow-soft" onClick={() => setRefresh((n) => n + 1)}>
              刷新
            </button>
          </div>
        </header>

        <Section title="概览" hint={`「近 ${range} 天」和再往前的 ${range} 天比较`}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Tile label="今日新用户" value={today.users} note={`昨天 ${yesterday?.users ?? 0}`} />
            <Tile label={`近 ${range} 天新用户`} value={sum(shown, "users")} change={delta("users")} />
            <Tile label={`近 ${range} 天访客`} value={sum(shown, "visitors")} change={delta("visitors")} hint="每个浏览器每天算一次" />
            <Tile label="累计用户" value={totals.users} note={`累计访问 ${totals.visits}`} />
            <Tile label="公开分享" value={totals.shares} change={delta("shares")} note={`${totals.photos} 张照片`} />
            <Tile label="评论" value={totals.reviews} change={delta("reviews")} note={`${totals.reviewPhotos} 条带图`} />
            <Tile label="回复" value={totals.replies} change={delta("replies")} />
            <Tile label="举报 / 反馈" value={`${totals.reports} / ${totals.feedback}`} note={totals.hidden ? `${totals.hidden} 条已自动隐藏` : "没有被隐藏的内容"} />
          </div>
        </Section>

        <div className="grid gap-8 lg:grid-cols-2">
          <Section title="增长" hint="每天有多少人来、多少人完成设置">
            <Card>
              <LineChart
                days={shown}
                series={[
                  { key: "visitors", label: "访客", color: palette.blue },
                  { key: "users", label: "新用户", color: palette.orange },
                ]}
              />
            </Card>
          </Section>

          <Section title="互动" hint="大家每天发了多少内容">
            <Card>
              <StackedColumns
                days={shown}
                series={[
                  { key: "shares", label: "分享", color: palette.blue },
                  { key: "reviews", label: "评论", color: palette.orange },
                  { key: "replies", label: "回复", color: palette.aqua },
                ]}
              />
            </Card>
          </Section>
        </div>

        <Section title="用户画像" hint="新用户从哪来、用什么语言">
          <div className="grid gap-3 md:grid-cols-3">
            <Card title="交换城市">
              <BarList rows={stats.cities.map((row) => ({ label: row.city, value: row.users }))} color={palette.blue} empty="还没有" />
            </Card>
            <Card title="语言">
              {langTotal === 0 ? (
                <p className="text-sm text-slate-400">还没有</p>
              ) : (
                <SplitBar
                  parts={stats.langs.map((row, index) => ({
                    label: row.lang === "zh" ? "中文" : row.lang === "en" ? "English" : "未知",
                    value: row.users,
                    color: [palette.blue, palette.orange, palette.aqua][index] ?? "#94a3b8",
                  }))}
                />
              )}
            </Card>
            <Card title="分享最多的国家">
              <BarList rows={stats.shareCountries.map((row) => ({ label: countryName(row.country, "zh"), value: row.shares }))} color={palette.blue} empty="还没有" />
            </Card>
          </div>
        </Section>

        <Section title="内容" hint="大家怎么用这些功能">
          <div className="grid gap-3 md:grid-cols-3">
            <Card title="分享带照片">
              <Ratio part={totals.photos} whole={totals.shares} />
            </Card>
            <Card title="评论带照片">
              <Ratio part={totals.reviewPhotos} whole={totals.reviews} />
            </Card>
            <Card title="评论发到动态">
              <Ratio part={totals.reviews - totals.reviewsOffFeed} whole={totals.reviews} />
            </Card>
          </div>
          <Card title="同学加进合集的地点" className="mt-3">
            <BarList rows={stats.collections.map((row) => ({ label: collectionNames[row.collection] ?? row.collection, value: row.places }))} color={palette.aqua} empty="还没有人把地点加进合集" />
          </Card>
        </Section>

        <Section title="最新动态" hint="点上面的标签切换">
          <Card>
            <Tabs
              tabs={[
                {
                  label: `新用户 ${stats.joins.length}`,
                  content: (
                    <List
                      empty="还没有"
                      rows={stats.joins.map((row) => ({
                        main: <span className={row.name ? "font-bold" : "text-slate-400"}>{row.name || "未记录名字"}</span>,
                        sub: [row.city, row.lang === "zh" ? "中文" : row.lang === "en" ? "English" : ""].filter(Boolean).join(" · "),
                        time: row.created_at,
                      }))}
                    />
                  ),
                },
                {
                  label: "分享",
                  content: (
                    <List
                      empty="还没有"
                      rows={stats.shares.map((row) => ({
                        main: (
                          <>
                            <span className="font-bold">{row.name}</span> <span className="text-slate-400">· {row.city} · {countryName(row.country, "zh")}</span>
                          </>
                        ),
                        sub: [row.author, row.photo ? "有照片" : "", row.hidden ? "已隐藏" : ""].filter(Boolean).join(" · "),
                        time: row.created_at,
                      }))}
                    />
                  ),
                },
                {
                  label: "评论",
                  content: (
                    <List
                      empty="还没有"
                      rows={stats.reviews.map((row) => ({
                        main: (
                          <>
                            <span className="font-bold">{row.author}</span> <span className="text-slate-400">· {shareName.get(row.place_id) ?? row.place_id}</span>
                          </>
                        ),
                        sub: [row.text, row.has_photo ? "带图" : "", row.hidden ? "已隐藏" : ""].filter(Boolean).join(" · "),
                        time: row.created_at,
                      }))}
                    />
                  ),
                },
                {
                  label: "回复",
                  content: (
                    <List
                      empty="还没有"
                      rows={stats.replies.map((row) => ({
                        main: <span className="font-bold">{row.author}</span>,
                        sub: [row.text, row.hidden ? "已隐藏" : ""].filter(Boolean).join(" · "),
                        time: row.created_at,
                      }))}
                    />
                  ),
                },
              ]}
            />
          </Card>
        </Section>

        <Section title="举报与反馈" hint="被 3 个不同的人举报的内容会自动隐藏">
          <Card>
            <List
              empty="还没有，很好"
              rows={stats.reports.map((row) => ({
                main: <span className="font-bold">{row.target_type === "app" ? "意见反馈" : `举报${targetNames[row.target_type] ?? row.target_type} #${row.target_id}`}</span>,
                sub: [row.target_type === "app" ? "" : row.reason, row.note || (row.target_type === "app" ? "" : "没有补充说明")].filter(Boolean).join(" · "),
                time: row.created_at,
              }))}
            />
          </Card>
        </Section>

        <Section title="每日明细" hint={`近 ${range} 天，最新的在上面`}>
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-sm">
                <thead className="text-xs text-slate-400">
                  <tr>
                    {["日期", "访客", "新用户", "分享", "评论", "回复"].map((head, index) => (
                      <th key={head} className={`py-1.5 font-semibold ${index ? "text-right" : ""}`}>
                        {head}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {[...shown].reverse().map((day) => (
                    <tr key={day.day} className="border-t border-slate-100">
                      <td className="py-1.5 text-slate-600">{shortDay(day.day)}</td>
                      <td className="py-1.5 text-right">{day.visitors}</td>
                      <td className="py-1.5 text-right font-bold">{day.users}</td>
                      <td className="py-1.5 text-right">{day.shares}</td>
                      <td className="py-1.5 text-right">{day.reviews}</td>
                      <td className="py-1.5 text-right">{day.replies}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </Section>
      </div>
    </main>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="min-w-0">
      <div className="mb-3 flex items-baseline gap-2">
        <h2 className="text-base font-extrabold">{title}</h2>
        {hint && <p className="text-xs text-slate-400">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function Card({ title, className = "", children }: { title?: string; className?: string; children: ReactNode }) {
  return (
    <div className={`min-w-0 rounded-2xl bg-white p-4 shadow-soft ${className}`}>
      {title && <h3 className="mb-3 text-sm font-bold text-slate-700">{title}</h3>}
      {children}
    </div>
  );
}

function Tile({ label, value, note, change, hint }: { label: string; value: number | string; note?: string; change?: number | null; hint?: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-soft" title={hint}>
      <p className="text-xs font-bold text-slate-500">{label}</p>
      <p className="mt-1 text-3xl font-extrabold tabular-nums">{value}</p>
      {change !== undefined && change !== null ? (
        <p className={`mt-0.5 text-xs font-semibold ${change > 0 ? "text-emerald-600" : change < 0 ? "text-rose-500" : "text-slate-400"}`}>
          {change > 0 ? `↑ 比之前多 ${change}` : change < 0 ? `↓ 比之前少 ${-change}` : "和之前持平"}
          {note && <span className="text-slate-400"> · {note}</span>}
        </p>
      ) : (
        note && <p className="mt-0.5 text-xs text-slate-400">{note}</p>
      )}
    </div>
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

const chartHeight = 190;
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
            <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke="#e2e8f0" strokeWidth={1} />
            <text x={pad.left - 6} y={y + 4} textAnchor="end" fontSize={11} fill="#94a3b8">
              {Number.isInteger(tick) ? tick : tick.toFixed(1)}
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
    <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      {series.map((item) => (
        <span key={item.key} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: item.color }} />
          {item.label} <span className="font-bold tabular-nums text-slate-900">{sum(days, item.key)}</span>
        </span>
      ))}
    </div>
  );
}

function Tooltip({ day, series, left, width }: { day: Day; series: Series[]; left: number; width: number }) {
  return (
    <div
      className="pointer-events-none absolute top-0 z-10 rounded-xl bg-slate-900 px-3 py-2 text-xs text-white shadow-nav"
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
                  <rect x={x(index) - slot / 2} y={pad.top} width={slot} height={plotHeight} fill={hover === index ? "#f1f5f9" : "transparent"} />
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

// Ranked bars with the value at the tip.
function BarList({ rows, color, empty }: { rows: { label: string; value: number }[]; color: string; empty: string }) {
  if (rows.length === 0) return <p className="text-sm text-slate-400">{empty}</p>;
  const max = Math.max(...rows.map((row) => row.value));
  return (
    <ul className="space-y-2">
      {rows.map((row) => (
        <li key={row.label} className="text-sm" title={`${row.label}: ${row.value}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-slate-700">{row.label}</span>
            <span className="shrink-0 font-bold tabular-nums">{row.value}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-slate-100">
            <div className="h-2 rounded-full" style={{ width: `${(row.value / max) * 100}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

// Parts of a whole as one bar, labelled with counts and shares underneath.
function SplitBar({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((all, part) => all + part.value, 0);
  return (
    <div>
      <div className="flex h-3 gap-[2px] overflow-hidden rounded-full">
        {parts.map((part) => (
          <div key={part.label} style={{ width: `${(part.value / total) * 100}%`, background: part.color }} title={`${part.label}: ${part.value}`} />
        ))}
      </div>
      <ul className="mt-3 space-y-1.5 text-sm">
        {parts.map((part) => (
          <li key={part.label} className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-slate-700">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: part.color }} />
              {part.label}
            </span>
            <span className="tabular-nums">
              <span className="font-bold">{part.value}</span> <span className="text-slate-400">{percent(part.value, total)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// One share as a big number, with the counts behind it.
function Ratio({ part, whole }: { part: number; whole: number }) {
  return (
    <div>
      <p className="text-3xl font-extrabold tabular-nums">{percent(part, whole)}</p>
      <p className="mt-0.5 text-xs text-slate-400">
        {part} / {whole}
      </p>
      <div className="mt-2 h-2 rounded-full bg-slate-100">
        <div className="h-2 rounded-full" style={{ width: whole ? `${(part / whole) * 100}%` : 0, background: palette.blue }} />
      </div>
    </div>
  );
}

function Tabs({ tabs }: { tabs: { label: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(0);
  return (
    <div>
      <div className="mb-3 flex gap-1 overflow-x-auto" role="tablist">
        {tabs.map((tab, index) => (
          <button
            key={tab.label}
            role="tab"
            aria-selected={active === index}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition ${active === index ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"}`}
            onClick={() => setActive(index)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">{tabs[active].content}</div>
    </div>
  );
}

function List({ rows, empty }: { rows: { main: ReactNode; sub?: string; time: string }[]; empty: string }) {
  if (rows.length === 0) return <p className="text-sm text-slate-400">{empty}</p>;
  return (
    <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto text-sm">
      {rows.map((row, index) => (
        <li key={index} className="flex items-start justify-between gap-3 py-2">
          <div className="min-w-0">
            <p className="truncate">{row.main}</p>
            {row.sub && <p className="truncate text-xs text-slate-500">{row.sub}</p>}
          </div>
          <span className="shrink-0 text-xs text-slate-400">{when(row.time)}</span>
        </li>
      ))}
    </ul>
  );
}
