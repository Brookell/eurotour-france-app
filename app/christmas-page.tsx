"use client";
// Christmas special pages: the home banner, the list (filter by city and day) and the
// "holiday pitfalls" page. Data: content/christmas.csv. Switch: christmasSpecial in app/christmas.ts.
import { useState } from "react";
import { christmasItems, christmasSpecial } from "./christmas";
import {
  christmasTypes,
  christmasVisible,
  closedOn,
  everywhere,
  filterChristmas,
  hasEnded,
  runsOn,
  todayIso,
  type ChristmasItem,
  type ChristmasType,
} from "./christmas-filter";

type Lang = "en" | "zh";

export const showChristmas = () => christmasVisible(christmasSpecial, todayIso()) && christmasItems.length > 0;

const copy = {
  zh: {
    title: "圣诞特辑",
    bannerHint: "艾克斯、马赛的市集、灯饰和假期提醒",
    back: "返回",
    allCities: "全部城市",
    allDays: "全部日期",
    pickDay: "选日期",
    allTypes: "全部类型",
    count: "共 {n} 条",
    empty: "这个筛选下没有内容",
    emptyHint: "换一个城市或日期试试。",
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
    everywhere: "全法国",
    tipsButton: "圣诞假期避坑",
    tipsTitle: "圣诞假期避坑",
    tipsIntro: "12 月 24 日到 1 月 1 日，很多地方关门、提前收摊或减班。出门前先看这里。",
    checklist: "出门前",
    checklistItems: [
      "25 号和 1 号是法定假日，前一天把吃的和日用品买好。",
      "节日交通常常减班，出门前查好去程和末班车。",
      "博物馆、景点去之前看官网的节日开放时间。",
      "标着「待核实」的信息别全信，点来源自己确认。",
    ],
    nothingThatDay: "这一天暂时没有记录到的提醒。",
    days: { "12-24": "12 月 24 日 · 平安夜", "12-25": "12 月 25 日 · 圣诞节", "12-31": "12 月 31 日 · 跨年夜", "01-01": "1 月 1 日 · 元旦" },
    types: { market: "市集", lights: "灯饰", show: "演出", free: "免费活动", practical: "交通与营业提醒" } as Record<ChristmasType, string>,
  },
  en: {
    title: "Christmas special",
    bannerHint: "Markets, lights and holiday tips",
    back: "Back",
    allCities: "All cities",
    allDays: "All dates",
    pickDay: "Pick a day",
    allTypes: "All types",
    count: "{n} entries",
    empty: "Nothing matches",
    emptyHint: "Try another city or day.",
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
    everywhere: "All of France",
    tipsButton: "Holiday pitfalls",
    tipsTitle: "Holiday pitfalls",
    tipsIntro: "From 24 Dec to 1 Jan many places close, shut early or run fewer services. Check here first.",
    checklist: "Before you go",
    checklistItems: [
      "25 Dec and 1 Jan are public holidays; buy food the day before.",
      "Transport often runs less on holidays; check your way there and the last service back.",
      "Check museums' holiday hours on their official site.",
      "Entries marked “Not verified” may be wrong; open the source.",
    ],
    nothingThatDay: "Nothing recorded for this day yet.",
    days: { "12-24": "24 Dec · Christmas Eve", "12-25": "25 Dec · Christmas Day", "12-31": "31 Dec · New Year's Eve", "01-01": "1 Jan · New Year's Day" },
    types: { market: "Markets", lights: "Lights", show: "Shows", free: "Free", practical: "Getting around & hours" } as Record<ChristmasType, string>,
  },
};

const typeIcons: Record<ChristmasType, string> = {
  market: "storefront",
  lights: "emoji_objects",
  show: "theater_comedy",
  free: "redeem",
  practical: "schedule",
};

// The season the data is for: 24 Dec in the year the special ends in December.
const seasonYear = Number((christmasSpecial.hideAfter ?? todayIso()).slice(0, 4)) - 1;
const keyDays = ["12-24", "12-25", "12-31", "01-01"] as const;
const keyDayIso = (key: (typeof keyDays)[number]) => `${key === "01-01" ? seasonYear + 1 : seasonYear}-${key}`;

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

const cityLabel = (item: Pick<ChristmasItem, "city" | "cityZh">, lang: Lang) =>
  item.city === everywhere ? copy[lang].everywhere : lang === "zh" ? item.cityZh : item.city;

const cities = Array.from(new Map(christmasItems.filter((item) => item.city !== everywhere).map((item) => [item.city, item])).values());

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      className={`flex shrink-0 items-center gap-1 rounded-full px-3.5 py-2 text-sm font-bold transition active:scale-95 ${active ? "bg-slate-900 text-white shadow-soft" : "bg-white/90 text-slate-600 shadow-soft"}`}
      onClick={onClick}
      aria-pressed={active}
    >
      {children}
    </button>
  );
}

function Header({ lang, title, onBack, children }: { lang: Lang; title: string; onBack: () => void; children?: React.ReactNode }) {
  return (
    <header className="flex items-center gap-3">
      <button className="glass-icon shrink-0" onClick={onBack} aria-label={copy[lang].back}>
        <Icon name="arrow_back_ios_new" />
      </button>
      <h1 className="min-w-0 flex-1 text-2xl font-extrabold">{title}</h1>
      {children}
    </header>
  );
}

function CityChips({ lang, city, setCity }: { lang: Lang; city: string; setCity: (city: string) => void }) {
  return (
    <div className="-mx-5 flex gap-2 overflow-x-auto px-5 py-1">
      <Chip active={city === "all"} onClick={() => setCity("all")}>{copy[lang].allCities}</Chip>
      {cities.map((item) => (
        <Chip key={item.city} active={city === item.city} onClick={() => setCity(item.city)}>
          {cityLabel(item, lang)}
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

function ChristmasCard({ lang, item, today }: { lang: Lang; item: ChristmasItem; today: string }) {
  const c = copy[lang];
  const title = lang === "zh" ? (item.nameZh ?? item.name) : item.name;
  const note = lang === "zh" ? item.noteZh : (item.noteEn ?? item.noteZh);
  const mapUrl = item.mapUrl ?? (item.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.address)}` : null);
  const price = item.price === "free" ? c.free : item.price === "paid" ? c.paid : c.priceUnknown;
  const ended = hasEnded(item, today);
  return (
    <li className={`rounded-[1.75rem] border bg-white/95 p-4 shadow-soft ${item.verified ? "border-white/70" : "border-amber-200"} ${ended ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
        <span className="flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-sky-600">
          <span className="text-[15px] leading-none"><Icon name={typeIcons[item.type]} /></span>
          {c.types[item.type]}
        </span>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-500">{cityLabel(item, lang)}</span>
        {ended && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-500">{c.ended}</span>}
        {!item.verified && (
          <span className="flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-amber-700">
            <span className="text-[15px] leading-none"><Icon name="warning" /></span>
            {c.unverified}
          </span>
        )}
      </div>
      <h2 className="mt-2.5 text-lg font-extrabold leading-snug">{title}</h2>
      {lang === "zh" && item.nameZh && <p className="text-xs font-semibold text-slate-400">{item.name}</p>}
      {note && <p className="mt-2 text-sm leading-6 text-slate-700">{note}</p>}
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
                <a className="ml-1.5 font-bold text-sky-600" href={mapUrl} target="_blank" rel="noreferrer">{c.map}</a>
              )}
            </dd>
          </div>
        )}
      </dl>
      <p className="mt-3 border-t border-slate-100 pt-2.5 text-xs font-semibold text-slate-400">
        {c.source}：
        <a className="text-sky-600 underline-offset-2 hover:underline" href={item.officialUrl} target="_blank" rel="noreferrer">{hostOf(item.officialUrl)}</a>
        {" · "}
        {c.checkedOn.replace("{date}", item.lastVerified)}
      </p>
    </li>
  );
}

export function ChristmasPage({ lang, onBack, onOpenTips }: { lang: Lang; onBack: () => void; onOpenTips: () => void }) {
  const c = copy[lang];
  const today = todayIso();
  const [city, setCity] = useState("all");
  const [day, setDay] = useState<string | null>(null);
  const [type, setType] = useState<ChristmasType | null>(null);
  const [showEnded, setShowEnded] = useState(false);
  const shown = filterChristmas(christmasItems, { city, day, type, showEnded }, today);
  const withEnded = filterChristmas(christmasItems, { city, day, type, showEnded: true }, today);
  const endedCount = withEnded.length - filterChristmas(christmasItems, { city, day, type, showEnded: false }, today).length;
  const customDay = day && !keyDays.some((key) => keyDayIso(key) === day);

  return (
    <div className="space-y-4 px-5 pt-5 pb-8">
      <Header lang={lang} title={c.title} onBack={onBack}>
        <button className="flex shrink-0 items-center gap-1 rounded-full bg-rose-500 px-3.5 py-2 text-sm font-bold text-white shadow-soft active:scale-95" onClick={onOpenTips}>
          <Icon name="warning" />
          {c.tipsButton}
        </button>
      </Header>

      <CityChips lang={lang} city={city} setCity={setCity} />

      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 py-1">
        <Chip active={!day} onClick={() => setDay(null)}>{c.allDays}</Chip>
        {keyDays.map((key) => (
          <Chip key={key} active={day === keyDayIso(key)} onClick={() => setDay(keyDayIso(key))}>
            {shortDate(keyDayIso(key), lang)}
          </Chip>
        ))}
        <label className={`relative flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-3.5 py-2 text-sm font-bold shadow-soft ${customDay ? "bg-slate-900 text-white" : "bg-white/90 text-slate-600"}`}>
          <Icon name="event" />
          {customDay ? shortDate(day, lang) : c.pickDay}
          <input
            type="date"
            className="absolute inset-0 cursor-pointer opacity-0"
            value={day ?? ""}
            onChange={(event) => setDay(event.target.value || null)}
            aria-label={c.pickDay}
          />
        </label>
      </div>

      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 py-1">
        <Chip active={!type} onClick={() => setType(null)}>{c.allTypes}</Chip>
        {christmasTypes.map((key) => (
          <Chip key={key} active={type === key} onClick={() => setType(type === key ? null : key)}>
            {c.types[key]}
          </Chip>
        ))}
      </div>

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

// An entry belongs to a key day when it is a practical reminder running that day, or when it
// is shut that day (closedDates) or its hours mention that day (e.g. closing early on 24/12).
function relevantOn(item: ChristmasItem, key: (typeof keyDays)[number]) {
  const day = keyDayIso(key);
  const [month, date] = key.split("-").map(Number);
  if (closedOn(item, day)) return true;
  if (!runsOn(item, day)) return false;
  return item.type === "practical" || (item.openingHours?.includes(`${month}/${date}`) ?? false);
}

export function ChristmasTipsPage({ lang, onBack }: { lang: Lang; onBack: () => void }) {
  const c = copy[lang];
  const today = todayIso();
  const [city, setCity] = useState("all");
  const inCity = filterChristmas(christmasItems, { city, day: null, showEnded: true }, today);
  return (
    <div className="space-y-4 px-5 pt-5 pb-8">
      <Header lang={lang} title={c.tipsTitle} onBack={onBack} />
      <p className="px-1 text-sm leading-6 text-slate-600">{c.tipsIntro}</p>

      <section className="rounded-[1.75rem] bg-slate-900 p-4 text-white shadow-soft">
        <h2 className="flex items-center gap-1.5 text-sm font-extrabold"><Icon name="checklist" />{c.checklist}</h2>
        <ul className="mt-2 space-y-1.5 text-sm leading-6 text-white/85">
          {c.checklistItems.map((line) => <li key={line}>· {line}</li>)}
        </ul>
      </section>

      <CityChips lang={lang} city={city} setCity={setCity} />

      {keyDays.map((key) => {
        const items = inCity.filter((item) => relevantOn(item, key));
        return (
          <section key={key} className="space-y-2.5">
            <h2 className="px-1 text-base font-extrabold">{c.days[key]}</h2>
            {items.length === 0 ? (
              <p className="rounded-2xl bg-white/80 px-4 py-3 text-sm text-slate-400 shadow-soft">{c.nothingThatDay}</p>
            ) : (
              <ul className="space-y-3">
                {items.map((item) => <ChristmasCard key={item.id} lang={lang} item={item} today={today} />)}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
