"use client";
/* eslint-disable @next/next/no-img-element */
// Christmas special pages: the home banner and the list (filter by country). Data: content/christmas.csv. Switch: christmasSpecial in app/christmas.ts.
import { useState } from "react";
import { christmasItems, christmasSpecial } from "./christmas";
import { countries } from "./sharing";
import {
  christmasVisible,
  filterChristmas,
  hasEnded,
  todayIso,
  type ChristmasItem,
  type ChristmasType,
} from "./christmas-filter";

type Lang = "en" | "zh";

export const showChristmas = () => christmasVisible(christmasSpecial, todayIso()) && christmasItems.length > 0;

const copy = {
  zh: {
    title: "圣诞特辑",
    bannerHint: "法国和欧洲的圣诞市集和活动",
    back: "返回",
    allCountries: "全部国家",
    count: "共 {n} 条",
    empty: "这个筛选下没有内容",
    emptyHint: "换一个国家试试。",
    endedHidden: "还有 {n} 条已经结束",
    showEnded: "显示",
    hideEnded: "隐藏已结束",
    ended: "已结束",
    unverified: "待核实",
    unverifiedHint: "还没对照官方页面核实，出发前请自己点来源确认。",
    datesUnknown: "日期未知",
    endUnknown: "{start} 起，结束日期未知",
    hoursUnknown: "营业时间未知",
    free: "免费",
    paid: "收费",
    priceUnknown: "价格未知",
    map: "地图",
    source: "来源",
    checkedOn: "最后核对于 {date}",
    photoFrom: "图片",
    flipHint: "点卡片看时间、地点",
    flipBack: "点一下翻回去",
    types: { market: "市集", show: "演出", free: "免费活动" } as Record<ChristmasType, string>,
  },
  en: {
    title: "Christmas special",
    bannerHint: "Christmas markets and events in France and Europe",
    back: "Back",
    allCountries: "All countries",
    count: "{n} entries",
    empty: "Nothing matches",
    emptyHint: "Try another country.",
    endedHidden: "{n} more already ended",
    showEnded: "Show",
    hideEnded: "Hide ended",
    ended: "Ended",
    unverified: "Not verified",
    unverifiedHint: "Not checked against an official page yet. Open the source before you go.",
    datesUnknown: "Dates unknown",
    endUnknown: "From {start}, end date unknown",
    hoursUnknown: "Hours unknown",
    free: "Free",
    paid: "Paid",
    priceUnknown: "Price unknown",
    map: "Map",
    source: "Source",
    checkedOn: "Last checked {date}",
    photoFrom: "Photo",
    flipHint: "Tap for dates and place",
    flipBack: "Tap to flip back",
    types: { market: "Markets", show: "Shows", free: "Free" } as Record<ChristmasType, string>,
  },
};

const typeIcons: Record<ChristmasType, string> = {
  market: "storefront",
  show: "theater_comedy",
  free: "redeem",
};

function Icon({ name, filled = false }: { name: string; filled?: boolean }) {
  return (
    <span className="material-symbols-outlined" style={{ fontVariationSettings: filled ? "'FILL' 1" : "'FILL' 0" }}>
      {name}
    </span>
  );
}

function shortDate(iso: string, lang: Lang) {
  const [, month, day] = iso.split("-").map(Number);
  return lang === "zh" ? `${month} 月 ${day} 日` : new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function dateRange(item: ChristmasItem, lang: Lang) {
  const c = copy[lang];
  if (!item.startDate && !item.endDate) return c.datesUnknown;
  if (item.startDate && !item.endDate) return c.endUnknown.replace("{start}", shortDate(item.startDate, lang));
  if (!item.startDate) return `– ${shortDate(item.endDate!, lang)}`;
  if (item.startDate === item.endDate) return shortDate(item.startDate, lang);
  return `${shortDate(item.startDate, lang)} – ${shortDate(item.endDate!, lang)}`;
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

const cityLabel = (item: Pick<ChristmasItem, "city" | "cityZh">, lang: Lang) => (lang === "zh" ? item.cityZh : item.city);

// Countries in the order they first appear in the data (France first).
const usedCountries = Array.from(new Set(christmasItems.map((item) => item.country)))
  .map((code) => countries.find((item) => item.code === code))
  .filter((item) => item !== undefined);

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      className={`flex shrink-0 items-center gap-1 rounded-full px-3.5 py-2 text-sm font-bold transition active:scale-95 ${active ? "border-[1.5px] border-sky-500 bg-sky-500 text-white" : "border-[1.5px] border-slate-900 bg-white/70 text-slate-900"}`}
      onClick={onClick}
      aria-pressed={active}
    >
      {children}
    </button>
  );
}

function CountryChips({ lang, country, setCountry }: { lang: Lang; country: string; setCountry: (country: string) => void }) {
  return (
    <div className="-mx-5 flex gap-2 overflow-x-auto px-5 py-1">
      <Chip active={country === "all"} onClick={() => setCountry("all")}>{copy[lang].allCountries}</Chip>
      {usedCountries.map((item) => (
        <Chip key={item.code} active={country === item.code} onClick={() => setCountry(item.code)}>
          {item[lang]}
        </Chip>
      ))}
    </div>
  );
}

export function ChristmasBanner({ lang, onOpen }: { lang: Lang; onOpen: () => void }) {
  const c = copy[lang];
  return (
    <button
      className="-mt-2 flex w-full items-center gap-3 rounded-2xl border border-rose-100 bg-white px-4 py-2.5 text-left shadow-soft transition active:scale-[0.99]"
      onClick={onOpen}
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-rose-50 text-[20px] text-rose-500">
        <Icon name="park" filled />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-extrabold text-slate-900">{c.title}</span>
        <span className="block truncate text-xs font-semibold text-slate-500">{c.bannerHint}</span>
      </span>
      <span className="text-slate-400"><Icon name="chevron_right" /></span>
    </button>
  );
}

// A flip card: the front shows only the photo, name and short note; tapping it turns it
// over to the details (dates, hours, price, address, source). Both faces share one grid
// cell, so the card is as tall as the taller face.
function ChristmasCard({ lang, item, today }: { lang: Lang; item: ChristmasItem; today: string }) {
  const c = copy[lang];
  const [flipped, setFlipped] = useState(false);
  const title = lang === "zh" ? (item.nameZh ?? item.name) : item.name;
  const note = lang === "zh" ? item.noteZh : (item.noteEn ?? item.noteZh);
  const mapUrl = item.mapUrl ?? (item.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.address)}` : null);
  const price = item.price === "free" ? c.free : item.price === "paid" ? c.paid : c.priceUnknown;
  const ended = hasEnded(item, today);
  const face = "rounded-[1.75rem] border bg-white/95 shadow-soft [backface-visibility:hidden] [grid-area:1/1] " + (item.verified ? "border-white/70" : "border-amber-200");
  const stop = (event: React.MouseEvent) => event.stopPropagation();
  const badges = (
    <>
      {ended && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-500">{c.ended}</span>}
      {!item.verified && (
        <span className="flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-amber-700">
          <span className="text-[15px] leading-none"><Icon name="warning" /></span>
          {c.unverified}
        </span>
      )}
    </>
  );
  return (
    <li className={`[perspective:1200px] ${ended ? "opacity-60" : ""}`}>
      <div
        role="button"
        tabIndex={0}
        aria-pressed={flipped}
        aria-label={`${title}，${flipped ? c.flipBack : c.flipHint}`}
        className={`grid cursor-pointer transition-transform duration-500 [transform-style:preserve-3d] ${flipped ? "[transform:rotateY(180deg)]" : ""}`}
        onClick={() => setFlipped((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setFlipped((value) => !value);
          }
        }}
      >
        <article className={`${face} overflow-hidden ${flipped ? "pointer-events-none" : ""}`} aria-hidden={flipped}>
          <div className="relative h-48 bg-gradient-to-br from-rose-100 via-amber-50 to-sky-100">
            {item.photo ? (
              <img src={item.photo} alt={title} className="h-full w-full object-cover" loading="lazy" />
            ) : (
              <span className="grid h-full place-items-center text-[56px] text-rose-400"><Icon name={typeIcons[item.type]} /></span>
            )}
            <div className="absolute left-3 top-3 flex flex-wrap gap-1.5 text-xs font-bold">
              <span className="flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-sky-600 backdrop-blur">
                <span className="text-[15px] leading-none"><Icon name={typeIcons[item.type]} /></span>
                {c.types[item.type]}
              </span>
              <span className="rounded-full bg-white/90 px-2.5 py-1 text-slate-600 backdrop-blur">{cityLabel(item, lang)}</span>
              {badges}
            </div>
            {item.photoCredit && (
              <span className="absolute bottom-1.5 right-2 max-w-[85%] truncate rounded-full bg-black/35 px-2 py-0.5 text-[10px] font-semibold text-white/90">{item.photoCredit}</span>
            )}
          </div>
          <div className="p-4">
            <h2 className="text-lg font-extrabold leading-snug">{title}</h2>
            {lang === "zh" && item.nameZh && <p className="text-xs font-semibold text-slate-400">{item.name}</p>}
            {note && <p className="mt-2 text-sm leading-6 text-slate-700">{note}</p>}
            <p className="mt-3 flex items-center gap-1 text-xs font-bold text-sky-600">
              <span className="text-[16px] leading-none"><Icon name="flip" /></span>
              {c.flipHint}
            </p>
          </div>
        </article>

        <article className={`${face} flex flex-col p-4 [transform:rotateY(180deg)] ${flipped ? "" : "pointer-events-none"}`} aria-hidden={!flipped}>
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
            <span className="flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-sky-600">
              <span className="text-[15px] leading-none"><Icon name={typeIcons[item.type]} /></span>
              {c.types[item.type]}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-500">{cityLabel(item, lang)}</span>
            {badges}
          </div>
          <h2 className="mt-2.5 text-base font-extrabold leading-snug">{title}</h2>
          {!item.verified && <p className="mt-2 rounded-2xl bg-amber-50 px-3 py-2 text-xs font-semibold leading-5 text-amber-800">{c.unverifiedHint}</p>}
          <dl className="mt-3 space-y-1.5 text-sm text-slate-600">
            <div className="flex gap-2"><dt className="text-slate-400"><Icon name="calendar_month" /></dt><dd>{dateRange(item, lang)}</dd></div>
            <div className="flex gap-2"><dt className="text-slate-400"><Icon name="schedule" /></dt><dd>{item.openingHours ?? c.hoursUnknown}</dd></div>
            <div className="flex gap-2">
              <dt className="text-slate-400"><Icon name="euro" /></dt>
              <dd>{price}{item.priceNote ? ` · ${item.priceNote}` : ""}</dd>
            </div>
            {item.address && (
              <div className="flex gap-2">
                <dt className="text-slate-400"><Icon name="location_on" /></dt>
                <dd className="min-w-0">
                  {item.address}
                  {mapUrl && (
                    <a className="ml-1.5 font-bold text-sky-600" href={mapUrl} target="_blank" rel="noreferrer" onClick={stop}>{c.map}</a>
                  )}
                </dd>
              </div>
            )}
          </dl>
          <div className="mt-auto pt-3">
            <p className="border-t border-slate-100 pt-2.5 text-xs font-semibold leading-5 text-slate-400">
              {c.source}：
              <a className="text-sky-600 underline-offset-2 hover:underline" href={item.officialUrl} target="_blank" rel="noreferrer" onClick={stop}>{hostOf(item.officialUrl)}</a>
              {" · "}
              {c.checkedOn.replace("{date}", item.lastVerified)}
              {item.photoCredit && (
                <>
                  <br />
                  {c.photoFrom}：{item.photoCredit}
                </>
              )}
            </p>
            <p className="mt-2 flex items-center gap-1 text-xs font-bold text-sky-600">
              <span className="text-[16px] leading-none"><Icon name="flip" /></span>
              {c.flipBack}
            </p>
          </div>
        </article>
      </div>
    </li>
  );
}

export function ChristmasPage({ lang, onBack }: { lang: Lang; onBack: () => void }) {
  const c = copy[lang];
  const today = todayIso();
  const [country, setCountry] = useState("all");
  const [showEnded, setShowEnded] = useState(false);
  const shown = filterChristmas(christmasItems, { country, day: null, showEnded }, today);
  const withEnded = filterChristmas(christmasItems, { country, day: null, showEnded: true }, today);
  const endedCount = withEnded.length - filterChristmas(christmasItems, { country, day: null, showEnded: false }, today).length;

  return (
    <div
      className="space-y-4 px-5 pt-5 pb-8"
      style={{ backgroundImage: "url(/style/xmas-head.webp)", backgroundSize: "100% auto", backgroundRepeat: "no-repeat", backgroundPosition: "center top" }}
    >
      <header className="text-white">
        <div className="flex items-center justify-between border-b-[1.5px] border-white pb-2 text-[11px] font-semibold">
          <button className="flex items-center gap-1" onClick={onBack} aria-label={c.back}>
            <Icon name="arrow_back" />
            {c.title}
          </button>
          <span>{c.count.replace("{n}", String(christmasItems.length))}</span>
        </div>
        <h1 className="mt-6 text-[4rem] font-black leading-[0.84] tracking-[-0.06em]">
          christ
          <br />
          mas.
        </h1>
      </header>

      <CountryChips lang={lang} country={country} setCountry={setCountry} />

      <p className="px-1 text-xs font-bold text-slate-400">{c.count.replace("{n}", String(shown.length))}</p>

      {shown.length === 0 ? (
        <section className="rounded-[2rem] border border-white/70 bg-white/90 p-7 text-center shadow-soft">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-sky-50 text-sky-500"><Icon name="park" /></span>
          <h2 className="mt-4 text-lg font-bold">{c.empty}</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">{c.emptyHint}</p>
        </section>
      ) : (
        <ul className="space-y-3">
          {shown.map((item) => <ChristmasCard key={item.id} lang={lang} item={item} today={today} />)}
        </ul>
      )}

      {(endedCount > 0 || showEnded) && (
        <p className="text-center text-sm font-semibold text-slate-500">
          {showEnded ? (
            <button className="font-bold text-sky-600" onClick={() => setShowEnded(false)}>{c.hideEnded}</button>
          ) : (
            <>
              {c.endedHidden.replace("{n}", String(endedCount))} ·{" "}
              <button className="font-bold text-sky-600" onClick={() => setShowEnded(true)}>{c.showEnded}</button>
            </>
          )}
        </p>
      )}
    </div>
  );
}
