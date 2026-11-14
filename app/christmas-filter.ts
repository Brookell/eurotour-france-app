// Christmas special: the data type and the pure filtering logic (no imports, so it can be
// tested on its own). The data itself lives in content/christmas.csv, read by app/christmas.ts.

export type ChristmasType = "market" | "lights" | "show" | "free" | "practical";
export type ChristmasPrice = "free" | "paid" | "unknown";

export type ChristmasItem = {
  id: string;
  type: ChristmasType;
  city: string; // English city name; "France" means it applies everywhere
  cityZh: string;
  name: string;
  nameZh: string | null;
  startDate: string | null; // ISO yyyy-mm-dd, null when unknown
  endDate: string | null;
  closedDates: string[]; // days inside the range when it is shut (e.g. 25 Dec)
  openingHours: string | null;
  price: ChristmasPrice;
  priceNote: string | null;
  address: string | null;
  mapUrl: string | null;
  officialUrl: string; // required
  lastVerified: string; // required, yyyy-mm-dd
  verified: boolean; // true only when checked against the official page
  noteZh: string;
  noteEn: string | null;
};

export const christmasTypes: ChristmasType[] = ["market", "lights", "show", "free", "practical"];
export const everywhere = "France";

// Today as yyyy-mm-dd in the phone's own time zone.
export function todayIso(now = new Date()) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// Ended only when we know the end date and it is before today.
export function hasEnded(item: ChristmasItem, today: string) {
  return item.endDate !== null && item.endDate < today;
}

// Shut on a day it would otherwise run (listed in closedDates).
export function closedOn(item: ChristmasItem, day: string) {
  return item.closedDates.includes(day);
}

// Does the item run on this day? Unknown start = no lower bound; unknown end = still running.
// Items with no dates at all only show when no day is picked.
export function runsOn(item: ChristmasItem, day: string) {
  if (!item.startDate && !item.endDate) return false;
  if (item.startDate && day < item.startDate) return false;
  if (item.endDate && day > item.endDate) return false;
  return !item.closedDates.includes(day);
}

export type ChristmasFilter = { city: string; day: string | null; showEnded: boolean; type?: ChristmasType | null };

export function filterChristmas(items: ChristmasItem[], filter: ChristmasFilter, today: string) {
  return items
    .filter((item) => filter.city === "all" || item.city === filter.city || item.city === everywhere)
    .filter((item) => !filter.type || item.type === filter.type)
    .filter((item) => filter.showEnded || !hasEnded(item, today))
    .filter((item) => !filter.day || runsOn(item, filter.day))
    .sort((a, b) => (a.startDate ?? "9999").localeCompare(b.startDate ?? "9999") || a.id.localeCompare(b.id));
}

// The special switches itself off after hideAfter even if enabled is left on.
export function christmasVisible(config: { enabled: boolean; hideAfter: string | null }, today: string) {
  return config.enabled && (!config.hideAfter || today <= config.hideAfter);
}
