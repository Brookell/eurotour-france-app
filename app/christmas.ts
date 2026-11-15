/// <reference types="vite/client" />
// Christmas special. Edit content/christmas.csv in a spreadsheet to add or fix entries
// (one row per entry). To add a place, add rows with its city and country code; a new
// country shows up in the country filter by itself.
import christmasCsv from "../content/christmas.csv?raw";
import { christmasTypes, type ChristmasItem, type ChristmasPrice, type ChristmasType } from "./christmas-filter";
import { parseCsv } from "./place-images";
import { countries } from "./sharing";

const countryCodes = new Set<string>(countries.map((item) => item.code));

// The on/off switch. Set enabled to false and redeploy to take the special down at once.
// It also hides itself after hideAfter (yyyy-mm-dd), so it won't linger after the season.
export const christmasSpecial = {
  enabled: true,
  hideAfter: "2027-01-10" as string | null,
};

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

function loadChristmas() {
  const [header, ...rows] = parseCsv(christmasCsv);
  const column = (name: string) => header.findIndex((value) => value.trim().replace(/^\uFEFF/, "") === name);
  const at = (row: string[], name: string) => row[column(name)]?.trim() ?? "";
  const orNull = (value: string) => (value ? value : null);
  const dateOrNull = (value: string) => (isoDate.test(value) ? value : null);
  const items: ChristmasItem[] = [];
  for (const row of rows) {
    const id = at(row, "id");
    const type = at(row, "type") as ChristmasType;
    const officialUrl = at(row, "officialUrl");
    const lastVerified = at(row, "lastVerified");
    // Every entry needs a source link and a check date; skip rows without them.
    if (!id || !at(row, "name") || !at(row, "city") || !countryCodes.has(at(row, "country")) || !christmasTypes.includes(type)) continue;
    if (!/^https:\/\//.test(officialUrl) || !isoDate.test(lastVerified)) continue;
    const price = at(row, "price");
    items.push({
      id,
      type,
      city: at(row, "city"),
      cityZh: at(row, "city_zh") || at(row, "city"),
      country: at(row, "country"),
      name: at(row, "name"),
      nameZh: orNull(at(row, "name_zh")),
      startDate: dateOrNull(at(row, "startDate")),
      endDate: dateOrNull(at(row, "endDate")),
      closedDates: at(row, "closedDates").split(/[;\s]+/).filter((value) => isoDate.test(value)),
      openingHours: orNull(at(row, "openingHours")),
      price: (["free", "paid"].includes(price) ? price : "unknown") as ChristmasPrice,
      priceNote: orNull(at(row, "priceNote")),
      address: orNull(at(row, "address")),
      mapUrl: orNull(at(row, "mapUrl")),
      officialUrl,
      photo: /^\/christmas\/[\w-]+\.(jpe?g|png|webp)$/.test(at(row, "photo")) ? at(row, "photo") : null,
      photoCredit: orNull(at(row, "photoCredit")),
      lastVerified,
      verified: at(row, "verified").toLowerCase() === "true",
      noteZh: at(row, "noteZh"),
      noteEn: orNull(at(row, "noteEn")),
    });
  }
  return items;
}

export const christmasItems = loadChristmas();
