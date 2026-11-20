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

function CountryChips({ lang, country, setCountry }: { lang: Lang; country: string; setCountry: (country: string) => void }) {
  const tab = (active: boolean) => `shrink-0 border-b-2 pb-0.5 text-sm font-extrabold transition ${active ? "border-white text-white" : "border-transparent text-white/75"}`;
  return (
    <div className="-mx-5 flex gap-4 overflow-x-auto px-5 py-1 no-scrollbar">
      <button className={tab(country === "all")} onClick={() => setCountry("all")} aria-pressed={country === "all"}>{copy[lang].allCountries}</button>
      {usedCountries.map((item) => (
        <button key={item.code} className={tab(country === item.code)} onClick={() => setCountry(item.code)} aria-pressed={country === item.code}>
          {item[lang]}
        </button>
      ))}
    </div>
  );
}

export function ChristmasBanner({ lang, onOpen }: { lang: Lang; onOpen: () => void }) {
  const thumbs = christmasItems.filter((item) => item.photo).slice(0, 3);
  return (
    <button
      className="relative -mt-1 block h-[120px] w-full overflow-hidden rounded-[1.75rem] border border-white/40 text-left text-white shadow-[0_18px_40px_-24px_rgba(120,10,30,0.7)] backdrop-blur-xl transition active:scale-[0.99]"
      onClick={onOpen}
      aria-label={copy[lang].title}
      style={{ background: "radial-gradient(120% 140% at 0% 0%, rgba(200,16,46,0.88) 0%, rgba(200,16,46,0.55) 45%, transparent 75%), radial-gradient(110% 150% at 100% 100%, rgba(22,128,72,0.85) 0%, rgba(22,128,72,0.5) 45%, transparent 78%), rgba(255,255,255,0.18)" }}
    >
      {/* Red and green glass: soft colour clouds plus a little grain, so the page shows through. */}
      <span className="absolute inset-0 opacity-35 mix-blend-overlay" style={{ backgroundImage: "url(/style/xmas-red.webp)", backgroundSize: "160% auto", backgroundPosition: "30% 40%" }} />
      <span className="absolute inset-y-0 left-5 flex flex-col justify-center">
        <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-white/75">Special · {christmasItems.length}</span>
        <span className="mt-1 text-[2.2rem] font-black leading-[0.9] tracking-[-0.05em] drop-shadow-[0_2px_10px_rgba(80,0,10,0.25)]">Christmas.</span>
      </span>
      <span className="absolute bottom-4 right-4 flex items-center">
        {thumbs.map((item, index) => (
          <img
            key={item.id}
            src={item.photo!}
            alt=""
            className="h-9 w-9 rounded-full border-2 border-white/80 object-cover"
            style={{ marginLeft: index ? -12 : 0, zIndex: 3 - index }}
          />
        ))}
      </span>
      <span className="glass-btn absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-full text-white">
        <Icon name="arrow_forward" />
      </span>
    </button>
  );
}

// A flip card: the front shows only the photo, name and short note; tapping it turns it
// over to the details (dates, hours, price, address, source). Both faces share one grid
// cell, so the card is as tall as the taller face.
// Editorial layout: a full-bleed square-cornered photo with the name set over its lower edge,
// then an index/type/country line with the dates in blue. Tap to open the practical details.
// Soft edges so photos melt into the page instead of ending in hard corners.
const photoFeather: React.CSSProperties = {
  WebkitMaskImage: "linear-gradient(to right, transparent 0%, #000 16%, #000 84%, transparent 100%), linear-gradient(to bottom, transparent 0%, #000 22%, #000 55%, transparent 96%)",
  maskImage: "linear-gradient(to right, transparent 0%, #000 16%, #000 84%, transparent 100%), linear-gradient(to bottom, transparent 0%, #000 22%, #000 55%, transparent 96%)",
  WebkitMaskComposite: "source-in",
  maskComposite: "intersect",
};

function ChristmasCard({ lang, item, today, index }: { lang: Lang; item: ChristmasItem; today: string; index: number }) {
  const c = copy[lang];
  const [open, setOpen] = useState(false);
  const zhTitle = lang === "zh" ? item.nameZh : null;
  const note = lang === "zh" ? item.noteZh : (item.noteEn ?? item.noteZh);
  const mapUrl = item.mapUrl ?? (item.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.address)}` : null);
  const price = item.price === "free" ? c.free : item.price === "paid" ? c.paid : c.priceUnknown;
  const ended = hasEnded(item, today);
  const countryLabel = usedCountries.find((entry) => entry.code === item.country)?.[lang] ?? item.country;
  const stop = (event: React.MouseEvent) => event.stopPropagation();
  return (
    <li className={ended ? "opacity-60" : ""}>
      <div
        role="button"
        tabIndex={0}
        aria-expanded={open}
        aria-label={`${item.name}，${open ? c.flipBack : c.flipHint}`}
        className="cursor-pointer"
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setOpen((value) => !value);
          }
        }}
      >
        <div className="relative -mx-5 h-60">
          <div className="absolute inset-0 bg-[#1f7a4d]" style={photoFeather}>
            {item.photo ? (
              <img src={item.photo} alt={item.name} className="h-full w-full object-cover" loading="lazy" />
            ) : (
              <span className="grid h-full place-items-center text-[56px] text-white"><Icon name={typeIcons[item.type]} /></span>
            )}
          </div>
          {item.photoCredit && (
            <span className="absolute right-8 top-7 max-w-[60%] truncate rounded-full bg-black/30 px-2 py-0.5 text-[10px] font-medium text-white/90">{item.photoCredit}</span>
          )}
        </div>
        <h2 className={`relative break-words font-black leading-[0.9] tracking-[-0.05em] text-slate-900 ${item.name.length > 18 ? "-mt-5 text-[1.75rem]" : "-mt-7 text-[2.4rem]"}`}>{item.name}</h2>
        <div className="mt-2 flex items-baseline justify-between gap-3">
          <span className="text-[11px] font-extrabold text-[#1f7a4d]">
            {String(index + 1).padStart(2, "0")} · {c.types[item.type]} · {countryLabel}
            {ended && ` · ${c.ended}`}
          </span>
          <span className="shrink-0 text-base font-black tracking-[-0.03em] text-[#c8102e]">{dateRange(item, lang)}</span>
        </div>
        {zhTitle && <p className="mt-1 text-sm font-bold">{zhTitle} · {cityLabel(item, lang)}</p>}
        {note && <p className="mt-1 text-sm leading-6 text-slate-600">{note}</p>}
        {!item.verified && <p className="mt-1 text-xs font-semibold text-amber-700">{c.unverified} · {c.unverifiedHint}</p>}
        {open && (
          <dl className="mt-3 space-y-1.5 border-t border-slate-900/15 pt-3 text-sm text-slate-700">
            <div className="flex gap-2"><dt className="text-slate-400"><Icon name="schedule" /></dt><dd>{item.openingHours ?? c.hoursUnknown}</dd></div>
            <div className="flex gap-2"><dt className="text-slate-400"><Icon name="euro" /></dt><dd>{price}{item.priceNote ? ` · ${item.priceNote}` : ""}</dd></div>
            {item.address && (
              <div className="flex gap-2">
                <dt className="text-slate-400"><Icon name="location_on" /></dt>
                <dd className="min-w-0">
                  {item.address}
                  {mapUrl && <a className="ml-1.5 font-bold text-[#1f7a4d]" href={mapUrl} target="_blank" rel="noreferrer" onClick={stop}>{c.map}</a>}
                </dd>
              </div>
            )}
            <p className="pt-1 text-xs font-medium text-slate-400">
              {c.source}：
              <a className="text-[#1f7a4d]" href={item.officialUrl} target="_blank" rel="noreferrer" onClick={stop}>{hostOf(item.officialUrl)}</a>
              {" · "}
              {c.checkedOn.replace("{date}", item.lastVerified)}
            </p>
          </dl>
        )}
        <p className="mt-2 text-xs font-bold text-[#1f7a4d]">{open ? c.flipBack : c.flipHint}</p>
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
      style={{ backgroundImage: "url(/style/xmas-red.webp)", backgroundSize: "100% auto", backgroundRepeat: "no-repeat", backgroundPosition: "center 1rem" }}
    >
      <header className="text-white">
        <button className="grid h-10 w-10 place-items-center rounded-full border-[1.5px] border-white/80 bg-white/15 backdrop-blur" onClick={onBack} aria-label={c.back}>
          <Icon name="arrow_back" />
        </button>
        <h1 className="mt-6 whitespace-nowrap text-[3.4rem] font-black leading-[0.84] tracking-[-0.06em]">Christmas.</h1>
      </header>

      <CountryChips lang={lang} country={country} setCountry={setCountry} />

      <p className="px-1 text-xs font-bold text-white/80">{c.count.replace("{n}", String(shown.length))}</p>

      {shown.length === 0 ? (
        <section className="rounded-[2rem] border border-white/70 bg-white/90 p-7 text-center shadow-soft">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[#f6dfe2] text-[#c8102e]"><Icon name="park" /></span>
          <h2 className="mt-4 text-lg font-bold">{c.empty}</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">{c.emptyHint}</p>
        </section>
      ) : (
        <ul className="space-y-10">
          {shown.map((item, index) => <ChristmasCard key={item.id} lang={lang} item={item} today={today} index={index} />)}
        </ul>
      )}

      {(endedCount > 0 || showEnded) && (
        <p className="text-center text-sm font-semibold text-slate-500">
          {showEnded ? (
            <button className="font-bold text-[#1f7a4d]" onClick={() => setShowEnded(false)}>{c.hideEnded}</button>
          ) : (
            <>
              {c.endedHidden.replace("{n}", String(endedCount))} ·{" "}
              <button className="font-bold text-[#1f7a4d]" onClick={() => setShowEnded(true)}>{c.showEnded}</button>
            </>
          )}
        </p>
      )}
    </div>
  );
}
