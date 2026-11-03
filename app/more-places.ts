/// <reference types="vite/client" />
// More built-in places, kept in content/new-places.csv so they can be edited in a
// spreadsheet (one row per place, Chinese and English text side by side).
import placesCsv from "../content/new-places.csv?raw";
import type { ExamplePlace } from "./examples";
import { parseCsv } from "./place-images";
import { countries, normalizeCategory, type CountryCode } from "./sharing";

const countryCodes = new Set<string>(countries.map((item) => item.code));

function loadMorePlaces() {
  const [header, ...rows] = parseCsv(placesCsv);
  const column = (name: string) => header.findIndex((value) => value.trim().replace(/^\uFEFF/, "") === name);
  const at = (row: string[], name: string) => row[column(name)]?.trim() ?? "";
  const places: ExamplePlace[] = [];
  const chineseNames: Record<string, string> = {};
  for (const row of rows) {
    const id = at(row, "id");
    const country = at(row, "country");
    // Skip half-filled or mistyped rows instead of breaking the app.
    if (!id || !at(row, "name") || !countryCodes.has(country)) continue;
    places.push({
      id,
      country: country as CountryCode,
      city: { en: at(row, "city"), zh: at(row, "city_zh") || at(row, "city") },
      name: at(row, "name"),
      category: normalizeCategory(at(row, "category")),
      tags: [],
      price: { en: "", zh: "" },
      summary: { en: at(row, "summary_en"), zh: at(row, "summary_zh") || at(row, "summary_en") },
      tip: { en: at(row, "tip_en"), zh: at(row, "tip_zh") || at(row, "tip_en") },
    });
    if (at(row, "name_zh")) chineseNames[id] = at(row, "name_zh");
  }
  return { places, chineseNames };
}

export const morePlaces = loadMorePlaces();
