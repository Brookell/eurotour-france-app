/// <reference types="vite/client" />
// Photos for the built-in places live in content/place-photos.csv, so they can be edited
// in a spreadsheet without touching code. See content/README.md for how to replace one.
import photosCsv from "../content/place-photos.csv?raw";

// Minimal CSV reader: commas separate fields, double quotes wrap fields that contain
// commas or quotes, and "" inside quotes is a literal quote.
export function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  row.push(field);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}

function loadPlaceImages() {
  const [header, ...rows] = parseCsv(photosCsv);
  const column = (name: string) => header.findIndex((value) => value.trim().replace(/^\uFEFF/, "") === name);
  const idColumn = column("id");
  const urlColumn = column("photo_url");
  const creditColumn = column("credit_url");
  const images: Record<string, { src: string; credit: string }> = {};
  for (const row of rows) {
    const id = row[idColumn]?.trim();
    const src = row[urlColumn]?.trim();
    if (id && src) images[id] = { src, credit: row[creditColumn]?.trim() ?? "" };
  }
  return images;
}

export const placeImages = loadPlaceImages();
