// "Been there." trip posters, drawn on a canvas so the saved image looks the same on every
// phone (iPhone Safari can't reliably turn HTML into an image). Seven templates share one set of
// data built from the user's own records; anything missing is simply left off, nothing is made
// up. Designed at 540×960 and drawn at 2× (1080×1920).
import { europeMapShapes } from "./europe-map";

export type PosterCountry = {
  code: string;
  name: string;
  cities: string[];
  // e.g. "Sep 2025", "Sep–Oct 2025"; empty when no trip there has a month.
  when: string;
  places: string[];
};

export type PosterData = {
  name: string;
  countryCount: number;
  cityCount: number;
  placeCount: number;
  tripCount: number;
  // Short forms for the poster, empty when no trip has a month.
  periodShort: string; // "Sep 2025 — Jul 2026"
  periodNumeric: string; // "2025-09 → 2026-07"
  countries: PosterCountry[];
  cities: { name: string; lng?: number; lat?: number }[];
  places: string[];
  visitedCodes: string[];
};

export const posterTemplates = [
  { id: "grid", zh: "网格", en: "Grid" },
  { id: "beams", zh: "光柱", en: "Beams" },
  { id: "blue", zh: "电光蓝", en: "Electric" },
  { id: "pale", zh: "留白", en: "Pale" },
  { id: "glow", zh: "光晕", en: "Glow" },
  { id: "serif", zh: "衬线", en: "Serif" },
  { id: "notes", zh: "笔记", en: "Notes" },
] as const;
export type PosterTemplate = (typeof posterTemplates)[number]["id"];

export const posterWidth = 1080;
export const posterHeight = 1920;
const W = 540;
const H = 960;

type Ctx = CanvasRenderingContext2D;
const sans = '"Inter Tight", "PingFang SC", system-ui, sans-serif';
const serif = '"Newsreader", "Songti SC", Georgia, serif';
const mono = '"IBM Plex Mono", ui-monospace, Menlo, monospace';

// ---------- words ----------

const numberWords = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const word = (n: number) => numberWords[n] ?? String(n);
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const pad = (n: number) => String(n).padStart(2, "0");
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
// "Five countries later"
export const posterSubtitle = (data: PosterData) => `${capital(word(data.countryCount))} ${plural(data.countryCount, "country", "countries")} later`;
const lower = (text: string) => text.toLowerCase();

// ---------- drawing helpers ----------

function setFont(ctx: Ctx, weight: number | string, size: number, family = sans, style = "") {
  ctx.font = `${style ? `${style} ` : ""}${weight} ${size}px ${family}`;
}

function setSpacing(ctx: Ctx, px: number) {
  if ("letterSpacing" in ctx) (ctx as Ctx & { letterSpacing: string }).letterSpacing = `${px}px`;
}

function text(ctx: Ctx, value: string, x: number, y: number, color: string, align: CanvasTextAlign = "left", maxWidth?: number) {
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  if (maxWidth && ctx.measureText(value).width > maxWidth) {
    let cut = value;
    while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
    value = `${cut.trimEnd()}…`;
  }
  ctx.fillText(value, x, y);
}

// Word-wraps (or character-wraps for Chinese) into at most `maxLines` lines; returns the y after.
function wrap(ctx: Ctx, value: string, x: number, y: number, width: number, lineHeight: number, maxLines: number, color: string, align: CanvasTextAlign = "left") {
  const tokens = /\s/.test(value) ? value.split(/(\s+)/) : [...value];
  const lines: string[] = [];
  let line = "";
  for (const token of tokens) {
    const next = line + token;
    if (ctx.measureText(next.trim()).width > width && line.trim()) {
      lines.push(line.trim());
      line = token.trimStart();
    } else line = next;
  }
  if (line.trim()) lines.push(line.trim());
  const shown = lines.slice(0, maxLines);
  if (lines.length > maxLines) {
    let last = shown[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1);
    shown[maxLines - 1] = `${last.trimEnd()}…`;
  }
  shown.forEach((entry, index) => text(ctx, entry, x, y + index * lineHeight, color, align));
  return y + shown.length * lineHeight;
}

// A soft, blurred-looking blob made from a radial gradient (no canvas filters needed).
// `falloff` below 2 keeps more of the colour towards the edge (a fuller glow).
function blob(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, color: string, alpha: number, rotate = 0, falloff = 2.2) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotate);
  ctx.scale(1, ry / rx);
  // A long, smooth falloff (like a heavy blur), not a disc with a soft rim.
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  const steps = 10;
  for (let step = 0; step <= steps; step += 1) {
    const at = step / steps;
    const strength = Math.pow(Math.cos((at * Math.PI) / 2), falloff);
    gradient.addColorStop(at, withAlpha(color, strength));
  }
  ctx.globalAlpha = alpha;
  ctx.fillStyle = gradient;
  ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
  ctx.restore();
}

// "#rrggbb" → "rgba(r,g,b,a)"
function withAlpha(hex: string, alpha: number) {
  const value = parseInt(hex.slice(1), 16);
  return `rgba(${(value >> 16) & 255},${(value >> 8) & 255},${value & 255},${alpha.toFixed(3)})`;
}

function line(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, width = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

let noiseTile: HTMLCanvasElement | null = null;
// Fine film grain over the whole poster, like the reference prints.
function grain(ctx: Ctx, alpha: number) {
  if (!noiseTile) {
    noiseTile = document.createElement("canvas");
    noiseTile.width = noiseTile.height = 256;
    const tileCtx = noiseTile.getContext("2d")!;
    const image = tileCtx.createImageData(256, 256);
    for (let index = 0; index < image.data.length; index += 4) {
      const value = Math.random() * 255;
      image.data[index] = image.data[index + 1] = image.data[index + 2] = value;
      image.data[index + 3] = 255;
    }
    tileCtx.putImageData(image, 0, 0);
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = "overlay";
  ctx.fillStyle = ctx.createPattern(noiseTile, "repeat")!;
  ctx.fillRect(0, 0, posterWidth, posterHeight);
  ctx.restore();
}

// The app's logo: a ring of 11 dots with a four-point star at the top (256-unit artwork).
const logoDots = [[173, 56.1], [205.9, 89], [218, 134], [205.9, 179], [173, 211.9], [128, 224], [83, 211.9], [50.1, 179], [38, 134], [50.1, 89], [83, 56.1]];
const logoStar = [[128, 13], [134, 38], [159, 44], [134, 50], [128, 75], [122, 50], [97, 44], [122, 38]];
function logo(ctx: Ctx, cx: number, cy: number, size: number, color: string) {
  const s = size / 256;
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.fillStyle = color;
  for (const [x, y] of logoDots) {
    ctx.beginPath();
    ctx.arc(x * s, y * s, 9.5 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  logoStar.forEach(([x, y], index) => (index ? ctx.lineTo(x * s, y * s) : ctx.moveTo(x * s, y * s)));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ---------- the map ----------

const mapK = 1000 / 70;
const mapKy = 1000 / (70 * Math.cos((50 * Math.PI) / 180));
const project = (lng: number, lat: number) => ({ x: (lng + 25) * mapK, y: (72 - lat) * mapKy });
const shapePaths = typeof Path2D === "undefined" ? [] : europeMapShapes.map((shape) => ({ code: shape.code, path: new Path2D(shape.d), d: shape.d }));

// The area of the map (in map units) that frames the countries you've been to.
function mapFrame(codes: string[], aspect: number) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const shape of europeMapShapes) {
    if (!shape.code || !codes.includes(shape.code)) continue;
    const numbers = shape.d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
    for (let index = 0; index + 1 < numbers.length; index += 2) {
      minX = Math.min(minX, numbers[index]);
      maxX = Math.max(maxX, numbers[index]);
      minY = Math.min(minY, numbers[index + 1]);
      maxY = Math.max(maxY, numbers[index + 1]);
    }
  }
  if (!Number.isFinite(minX)) [minX, minY, maxX, maxY] = [220, 300, 700, 720];
  let w = Math.max(maxX - minX, 260) * 1.35;
  let h = Math.max(maxY - minY, 220) * 1.35;
  if (w / h > aspect) h = w / aspect;
  else w = h * aspect;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

// Every poster names its cities on the map; a halo in the background colour keeps a label
// readable whether it lands on a filled country or on the sea.
type MapStyle = { on: string; off: string; stroke: string; dot: string; labels: { color: string; font: string; halo?: string } };

// Draws the map into (x, y, w, h) with visited countries filled, city dots, and edges that
// fade out into the poster. Returns a function mapping a city to its point on the poster.
function drawMap(ctx: Ctx, data: PosterData, x: number, y: number, w: number, h: number, style: MapStyle) {
  const frame = mapFrame(data.visitedCodes, w / h);
  const scale = w / frame.w;
  const toPoster = (lng: number, lat: number) => {
    const point = project(lng, lat);
    return { x: x + (point.x - frame.x) * scale, y: y + (point.y - frame.y) * scale };
  };
  const ratio = posterWidth / W;
  const layer = document.createElement("canvas");
  layer.width = Math.ceil(w * ratio);
  layer.height = Math.ceil(h * ratio);
  const mapCtx = layer.getContext("2d")!;
  mapCtx.scale(ratio, ratio);
  mapCtx.save();
  mapCtx.scale(scale, scale);
  mapCtx.translate(-frame.x, -frame.y);
  mapCtx.lineJoin = "round";
  mapCtx.lineWidth = 0.8 / scale;
  for (const shape of shapePaths) {
    mapCtx.fillStyle = shape.code && data.visitedCodes.includes(shape.code) ? style.on : style.off;
    mapCtx.fill(shape.path);
    mapCtx.strokeStyle = style.stroke;
    mapCtx.stroke(shape.path);
  }
  mapCtx.restore();
  for (const city of data.cities) {
    if (city.lng === undefined || city.lat === undefined) continue;
    const point = project(city.lng, city.lat);
    const px = (point.x - frame.x) * scale;
    const py = (point.y - frame.y) * scale;
    if (px < 0 || py < 0 || px > w || py > h) continue;
    mapCtx.fillStyle = style.dot;
    mapCtx.beginPath();
    mapCtx.arc(px, py, 3.6, 0, Math.PI * 2);
    mapCtx.fill();
    mapCtx.font = style.labels.font;
    mapCtx.textAlign = "left";
    if (style.labels.halo) {
      mapCtx.lineJoin = "round";
      mapCtx.lineWidth = 3.5;
      mapCtx.strokeStyle = style.labels.halo;
      mapCtx.strokeText(city.name, px + 7, py + 4);
    }
    mapCtx.fillStyle = style.labels.color;
    mapCtx.fillText(city.name, px + 7, py + 4);
  }
  // Feather the edges so there's no rectangle around the map.
  mapCtx.globalCompositeOperation = "destination-in";
  mapCtx.setTransform(1, 0, 0, 1, 0, 0);
  const cx = layer.width / 2;
  const cy = layer.height / 2;
  mapCtx.translate(cx, cy);
  mapCtx.scale(1, layer.height / layer.width);
  const fade = mapCtx.createRadialGradient(0, 0, 0, 0, 0, layer.width * 0.58);
  fade.addColorStop(0, "#000");
  fade.addColorStop(0.62, "#000");
  fade.addColorStop(1, "rgba(0,0,0,0)");
  mapCtx.fillStyle = fade;
  mapCtx.fillRect(-cx, -layer.width, layer.width, layer.width * 2);
  ctx.drawImage(layer, x, y, w, h);
  return toPoster;
}

// ---------- templates ----------

// The numbers to show. Zeros are left out (a poster saying "00 trips" says nothing), except
// the country count, which is always at least one when the poster can be opened.
const statList = (data: PosterData) =>
  [
    { n: data.countryCount, value: pad(data.countryCount), label: plural(data.countryCount, "country", "countries") },
    { n: data.cityCount, value: pad(data.cityCount), label: plural(data.cityCount, "city", "cities") },
    { n: data.placeCount, value: pad(data.placeCount), label: plural(data.placeCount, "place", "places") },
    { n: data.tripCount, value: pad(data.tripCount), label: plural(data.tripCount, "trip", "trips") },
  ].filter((stat, index) => index === 0 || stat.n > 0);

function gridTemplate(ctx: Ctx, data: PosterData) {
  const ink = "#a9c6e3";
  ctx.fillStyle = "#05070d";
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(0, H);
  ctx.scale(648 / 672, 1);
  const bg = ctx.createRadialGradient(0, 0, 0, 0, 0, 672);
  [["0", "#dfe8f5"], ["0.22", "#4f84b8"], ["0.45", "#1d4a7a"], ["0.7", "#0b1a33"], ["1", "#05070d"]].forEach(([at, color]) => bg.addColorStop(Number(at), color));
  ctx.fillStyle = bg;
  ctx.fillRect(-20, -1000, 1200, 1000);
  ctx.restore();
  line(ctx, 33.5, 0, 33.5, H, "rgba(169,198,227,.25)");
  line(ctx, W - 33.5, 0, W - 33.5, H, "rgba(169,198,227,.25)");
  setFont(ctx, 300, 36);
  text(ctx, "Been there.", 34, 70, ink);
  setFont(ctx, 500, 12);
  text(ctx, posterSubtitle(data), W - 34, 52, ink, "right");
  text(ctx, [data.name.toUpperCase(), data.periodShort.toUpperCase()].filter(Boolean).join(" · "), W - 34, 68, ink, "right", 230);
  const stats = statList(data).slice(0, 3);
  const colW = (W - 68 - 16 * (stats.length - 1)) / stats.length;
  stats.forEach((stat, index) => {
    const x = 34 + index * (colW + 16);
    line(ctx, x, 96, x + colW, 96, "rgba(169,198,227,.35)");
    setFont(ctx, 500, 11);
    text(ctx, `(${index + 1}) ${stat.label}`, x, 112, ink);
    setFont(ctx, 300, 92);
    text(ctx, stat.value, x - 4, 196, ink);
  });
  drawMap(ctx, data, 40, 240, 460, 390, { on: "rgba(169,198,227,.85)", off: "rgba(169,198,227,.06)", stroke: "rgba(169,198,227,.55)", dot: "#ffffff", labels: { color: "#e8f1fb", font: `700 12px ${sans}` } });
  let y = 650;
  for (const [index, country] of data.countries.slice(0, 6).entries()) {
    line(ctx, 34, y, W - 34, y, "rgba(169,198,227,.25)");
    setFont(ctx, 500, 12.5);
    text(ctx, pad(index + 1), 34, y + 18, "rgba(169,198,227,.7)");
    setFont(ctx, 700, 12.5);
    text(ctx, country.name, 62, y + 18, ink, "left", 150);
    setFont(ctx, 500, 12.5);
    text(ctx, country.cities.join(" · "), 220, y + 18, ink, "left", 170);
    text(ctx, country.when, W - 34, y + 18, "rgba(169,198,227,.75)", "right");
    y += 27;
  }
  if (data.countries.length > 6) {
    setFont(ctx, 500, 12);
    text(ctx, `+${data.countries.length - 6} more`, 62, y + 18, "rgba(169,198,227,.7)");
  }
  setFont(ctx, 400, 11);
  ctx.globalAlpha = 0.75;
  wrap(ctx, data.places.join(" · "), 34, 900, W - 68, 16, 3, ink);
  ctx.globalAlpha = 1;
  grain(ctx, 0.12);
}

function beamsTemplate(ctx: Ctx, data: PosterData) {
  ctx.fillStyle = "#05070d";
  ctx.fillRect(0, 0, W, H);
  const beams: [number, number][] = [[150, 0.9], [120, 0.8], [110, 0.85], [80, 0.7], [70, 0.6], [50, 0.5], [40, 0.4], [30, 0.3], [20, 0.22], [10, 0.14], [0, 0.08], [0, 0.04]];
  const bw = W / beams.length;
  beams.forEach(([v, a], index) => {
    for (const [offset, share] of [[-6, 0.3], [0, 0.5], [6, 0.3]] as const) {
      const gradient = ctx.createLinearGradient(0, 0, 0, H);
      gradient.addColorStop(0, `rgba(${v},${v + 40},255,0)`);
      gradient.addColorStop(0.65, `rgba(${v},${v + 40},255,${a * share})`);
      gradient.addColorStop(1, `rgba(${v},${v + 40},255,${a * share * 0.6})`);
      ctx.fillStyle = gradient;
      ctx.fillRect(index * bw + offset, 0, bw, H);
    }
  });
  setFont(ctx, 600, 80);
  text(ctx, "Been", 38, 118, "#fff");
  text(ctx, "there.", 38, 188, "#fff");
  ctx.lineCap = "round";
  line(ctx, 432, 168, 498, 102, "#fff", 4);
  line(ctx, 456, 100, 500, 100, "#fff", 4);
  line(ctx, 500, 100, 500, 144, "#fff", 4);
  setFont(ctx, 600, 13);
  text(ctx, [posterSubtitle(data), data.name, data.periodShort.replace(" — ", " → ")].filter(Boolean).join(" · "), 40, 250, "rgba(255,255,255,.8)", "left", 460);
  const tiles = statList(data);
  const tileW = (460 - 10 * (tiles.length - 1)) / tiles.length;
  tiles.forEach((stat, index) => {
    const x = 40 + index * (tileW + 10);
    roundRect(ctx, x, 272, tileW, 96, 16);
    ctx.fillStyle = "rgba(255,255,255,.1)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.3)";
    ctx.lineWidth = 1;
    ctx.stroke();
    setFont(ctx, 600, 44);
    text(ctx, stat.value, x + 12, 330, "#fff");
    setFont(ctx, 600, 12);
    text(ctx, stat.label, x + 12, 352, "rgba(255,255,255,.8)");
  });
  drawMap(ctx, data, 30, 385, 480, 395, { on: "rgba(110,150,255,.95)", off: "rgba(255,255,255,.05)", stroke: "rgba(255,255,255,.35)", dot: "#ffffff", labels: { color: "#ffffff", font: `600 12px ${sans}` } });
  let y = 800;
  for (const country of data.countries.slice(0, 5)) {
    setFont(ctx, 700, 15);
    text(ctx, country.name, 40, y, "#fff", "left", 120);
    setFont(ctx, 500, 13);
    text(ctx, country.cities.join(" · "), 168, y, "rgba(255,255,255,.8)", "left", 230);
    setFont(ctx, 600, 11);
    text(ctx, country.when, W - 40, y, "rgba(255,255,255,.6)", "right");
    line(ctx, 40, y + 9, W - 40, y + 9, "rgba(255,255,255,.15)");
    y += 27;
  }
  grain(ctx, 0.14);
}

function blueTemplate(ctx: Ctx, data: PosterData) {
  ctx.fillStyle = "#1430d8";
  ctx.fillRect(0, 0, W, H);
  blob(ctx, 420, 120, 190, 220, "#c9cef5", 0.75);
  blob(ctx, 360, 800, 240, 200, "#dfe2fb", 0.85);
  blob(ctx, 160, 1000, 240, 150, "#e9ebfb", 0.6);
  setFont(ctx, 800, 13);
  setSpacing(ctx, 2);
  text(ctx, ["BEEN THERE.", posterSubtitle(data).toUpperCase(), data.name.toUpperCase()].filter(Boolean).join(" · "), 40, 58, "#fff", "left", 460);
  setSpacing(ctx, 0);
  let x = 40;
  for (const stat of statList(data).slice(0, 3)) {
    setFont(ctx, 300, 64);
    text(ctx, stat.value, x - 3, 132, "#fff");
    const numberW = ctx.measureText(stat.value).width;
    setFont(ctx, 700, 11);
    setSpacing(ctx, 1.5);
    text(ctx, stat.label.toUpperCase(), x, 150, "rgba(255,255,255,.85)");
    const labelW = ctx.measureText(stat.label.toUpperCase()).width;
    setSpacing(ctx, 0);
    x += Math.max(numberW, labelW) + 26;
  }
  const toPoster = drawMap(ctx, data, 40, 196, 460, 384, { on: "rgba(255,255,255,.92)", off: "rgba(255,255,255,.08)", stroke: "rgba(255,255,255,.55)", dot: "#1430d8", labels: { color: "#1430d8", font: `700 12px ${sans}`, halo: "rgba(255,255,255,.92)" } });
  // Notes on the first and the last country, joined to a city dot by a thin line.
  const notes = data.countries.length > 1 ? [data.countries[0], data.countries[data.countries.length - 1]] : data.countries.slice(0, 1);
  notes.forEach((country, index) => {
    const right = index === 1;
    const anchorX = right ? W - 40 : 40;
    const align: CanvasTextAlign = right ? "right" : "left";
    setFont(ctx, 800, 24);
    text(ctx, country.name.toUpperCase(), anchorX, 626, "#fff", align, 220);
    setFont(ctx, 600, 12);
    text(ctx, [country.when, country.cities.join(", ")].filter(Boolean).join(" · ").toUpperCase(), anchorX, 646, "rgba(255,255,255,.85)", align, 220);
    setFont(ctx, 400, 13);
    if (country.places.length) wrap(ctx, country.places.join(", "), anchorX, 668, 220, 18, 2, "#fff", align);
    const city = data.cities.find((entry) => country.cities.includes(entry.name) && entry.lng !== undefined && entry.lat !== undefined);
    if (city) {
      const point = toPoster(city.lng!, city.lat!);
      line(ctx, point.x, point.y, right ? W - 70 : 70, 604, "rgba(255,255,255,.8)");
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(point.x, point.y, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  line(ctx, 40, 892, W - 40, 892, "rgba(255,255,255,.5)");
  setFont(ctx, 700, 12);
  setSpacing(ctx, 0.8);
  wrap(ctx, data.countries.map((country, index) => [`${pad(index + 1)} ${country.name.toUpperCase()}`, ...country.cities.map((city) => city.toUpperCase())].join(" · ")).join("   "), 40, 914, W - 80, 18, 3, "#fff");
  setSpacing(ctx, 0);
  grain(ctx, 0.14);
}

function paleTemplate(ctx: Ctx, data: PosterData) {
  const ink = "#1b2aa0";
  ctx.fillStyle = "#e7ebf3";
  ctx.fillRect(0, 0, W, H);
  blob(ctx, 140, 320, 150, 300, "#3f7df5", 0.7, -0.2);
  blob(ctx, 420, 470, 190, 200, "#5a3fe0", 0.55);
  line(ctx, 45, 46, 45, 172, ink, 2);
  setFont(ctx, 800, 52);
  text(ctx, "BEEN", 60, 92, ink);
  text(ctx, "THERE.", 60, 140, ink);
  setFont(ctx, 700, 15);
  text(ctx, [posterSubtitle(data), data.name].filter(Boolean).join(" · "), 60, 168, ink, "left", 300);
  if (data.periodShort) {
    const [start, end] = data.periodShort.split(" — ");
    setFont(ctx, 700, 14);
    text(ctx, start, W - 44, 62, ink, "right");
    if (end) text(ctx, `— ${end}`, W - 44, 80, ink, "right");
  }
  setFont(ctx, 800, 150);
  text(ctx, pad(data.countryCount), 40, 362, ink);
  const bigW = ctx.measureText(pad(data.countryCount)).width;
  setFont(ctx, 700, 15);
  [plural(data.countryCount, "country", "countries"), data.cityCount ? `${pad(data.cityCount)} ${plural(data.cityCount, "city", "cities")}` : "", data.placeCount ? `${pad(data.placeCount)} ${plural(data.placeCount, "place", "places")}` : ""].filter(Boolean).forEach((entry, index) =>
    text(ctx, entry, 40 + bigW + 14, 306 + index * 20, ink),
  );
  drawMap(ctx, data, 150, 300, 380, 320, { on: ink, off: "rgba(27,42,160,.06)", stroke: "rgba(27,42,160,.35)", dot: "#ffffff", labels: { color: ink, font: `700 12px ${sans}`, halo: "#e7ebf3" } });
  let y = 660;
  for (const [index, country] of data.countries.slice(0, 6).entries()) {
    setFont(ctx, 800, 13);
    text(ctx, pad(index + 1), 44, y, ink);
    setFont(ctx, 800, 20);
    text(ctx, country.name.toUpperCase(), 70, y, ink, "left", 160);
    setFont(ctx, 600, 13);
    text(ctx, country.cities.join(" · "), 240, y, ink, "left", 170);
    setFont(ctx, 700, 12);
    if (country.places.length) text(ctx, `${country.places.length} ${plural(country.places.length, "place", "places")}`, W - 44, y, ink, "right");
    line(ctx, 44, y + 11, W - 44, y + 11, "rgba(27,42,160,.25)");
    y += 32;
  }
  setFont(ctx, 600, 11);
  ctx.globalAlpha = 0.75;
  wrap(ctx, data.places.join(" · "), 44, 892, W - 88, 16, 3, ink);
  ctx.globalAlpha = 1;
  grain(ctx, 0.1);
}

function glowTemplate(ctx: Ctx, data: PosterData) {
  const ink = "#1a3fd1";
  ctx.fillStyle = "#f4f7fd";
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(270, 380, 0, 270, 380, 340);
  glow.addColorStop(0, "#8fb0ff");
  glow.addColorStop(0.35, "#b9cdff");
  glow.addColorStop(0.62, "rgba(220,230,255,.6)");
  glow.addColorStop(0.8, "rgba(244,247,253,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  setFont(ctx, 500, 13);
  if (data.periodShort) text(ctx, data.periodShort, W / 2, 60, ink, "center");
  text(ctx, [data.name, "on EuroTour"].filter(Boolean).join(" "), W / 2, data.periodShort ? 78 : 64, ink, "center");
  logo(ctx, W / 2, 128, 46, ink);
  setFont(ctx, 300, 72);
  text(ctx, "Been there.", W / 2, 258, "#fff", "center");
  setFont(ctx, 400, 22);
  text(ctx, posterSubtitle(data), W / 2, 296, ink, "center");
  drawMap(ctx, data, 65, 320, 410, 350, { on: "#ffffff", off: "rgba(255,255,255,.18)", stroke: "rgba(26,63,209,.25)", dot: ink, labels: { color: ink, font: `600 12px ${sans}`, halo: "rgba(255,255,255,.9)" } });
  const stats = statList(data);
  const slot = (W - 100) / stats.length;
  stats.forEach((stat, index) => {
    const cx = 50 + slot * (index + 0.5);
    setFont(ctx, 300, 54);
    text(ctx, stat.value, cx, 748, ink, "center");
    setFont(ctx, 600, 11);
    setSpacing(ctx, 1.5);
    text(ctx, stat.label.toUpperCase(), cx, 768, ink, "center");
    setSpacing(ctx, 0);
  });
  setFont(ctx, 500, 12.5);
  wrap(ctx, data.cities.map((city) => city.name).join(" · "), W / 2, 812, W - 80, 18, 2, ink, "center");
  grain(ctx, 0.1);
}

function serifTemplate(ctx: Ctx, data: PosterData) {
  ctx.fillStyle = "#1f5ef0";
  ctx.fillRect(0, 0, W, H);
  // Two soft white arcs, as in the reference.
  for (const [cx, cy, r, a] of [[90, 50, 420, 0.85], [580, 1010, 470, 0.72]] as const) {
    const ring = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    for (let step = 0; step <= 12; step += 1) {
      const at = step / 12;
      // A bell around 72% of the radius: a broad, soft band of light.
      const strength = Math.exp(-Math.pow((at - 0.72) / 0.13, 2));
      ring.addColorStop(at, `rgba(255,255,255,${(a * strength).toFixed(3)})`);
    }
    ctx.fillStyle = ring;
    ctx.fillRect(0, 0, W, H);
  }
  logo(ctx, W / 2 - 46, 160, 20, "#fff");
  setFont(ctx, 500, 16, serif);
  text(ctx, "EuroTour", W / 2 - 30, 166, "#fff");
  setFont(ctx, 400, 64, serif);
  text(ctx, "Been there.", W / 2, 262, "#fff", "center");
  setFont(ctx, 400, 21, serif, "italic");
  const extra = [data.cityCount ? `${word(data.cityCount)} ${plural(data.cityCount, "city", "cities")}` : "", data.placeCount ? `${word(data.placeCount)} ${plural(data.placeCount, "place", "places")}` : ""].filter(Boolean).join(", ");
  wrap(ctx, extra ? `${posterSubtitle(data)} — ${extra}` : posterSubtitle(data), W / 2, 300, W - 70, 26, 2, "#fff", "center");
  drawMap(ctx, data, 80, 388, 380, 330, { on: "rgba(255,255,255,.95)", off: "rgba(255,255,255,.1)", stroke: "rgba(255,255,255,.35)", dot: "#1f5ef0", labels: { color: "#1f5ef0", font: `italic 400 14px ${serif}`, halo: "rgba(255,255,255,.92)" } });
  let y = 752;
  for (const country of data.countries.slice(0, 5)) {
    setFont(ctx, 400, 16, serif, "italic");
    text(ctx, country.name, 60, y, "#fff");
    const nameW = ctx.measureText(country.name).width;
    setFont(ctx, 400, 16, serif);
    if (country.cities.length) text(ctx, ` — ${country.cities.join(" · ")}`, 60 + nameW, y, "#fff", "left", 300 - nameW);
    text(ctx, country.when, W - 60, y, "rgba(255,255,255,.8)", "right");
    line(ctx, 60, y + 10, W - 60, y + 10, "rgba(255,255,255,.25)");
    y += 31;
  }
  setFont(ctx, 800, 15);
  setSpacing(ctx, 2);
  text(ctx, data.name.toUpperCase(), W / 2, 930, "#fff", "center");
  setSpacing(ctx, 0);
  setFont(ctx, 500, 11);
  if (data.periodShort) text(ctx, data.periodShort, W / 2, 947, "rgba(255,255,255,.7)", "center");
  grain(ctx, 0.12);
}

function notesTemplate(ctx: Ctx, data: PosterData) {
  ctx.fillStyle = "#bfe3ee";
  ctx.fillRect(0, 0, W, H);
  blob(ctx, 150, 410, 330, 250, "#1f86d6", 1, 0, 0.9);
  blob(ctx, 300, 590, 320, 260, "#22a3e0", 1, 0, 0.9);
  setFont(ctx, 500, 13, mono);
  if (data.periodNumeric) text(ctx, `// ${data.periodNumeric}`, 56, 72, "#1678c2");
  text(ctx, `// ${[lower(data.name), "eurotour"].filter(Boolean).join(" @ ")}`, 56, data.periodNumeric ? 92 : 72, "#1678c2");
  setFont(ctx, 800, 40);
  const label = "BEEN THERE.";
  const labelW = ctx.measureText(label).width;
  ctx.fillStyle = "#fff";
  ctx.fillRect(56, 300, labelW + 20, 46);
  text(ctx, label, 66, 338, "#1678c2");
  setFont(ctx, 500, 17, mono);
  const facts = statList(data).map((stat) => `${stat.n} ${stat.label}.`);
  [`${lower(posterSubtitle(data))}.`, facts.slice(0, 2).join(" "), facts.slice(2).join(" ")].filter(Boolean).forEach(
    (entry, index) => text(ctx, entry, 56, 382 + index * 27, "#fff"),
  );
  drawMap(ctx, data, 150, 470, 360, 300, { on: "rgba(255,255,255,.95)", off: "rgba(255,255,255,.12)", stroke: "rgba(255,255,255,.4)", dot: "#1678c2", labels: { color: "#0e5c97", font: `500 12px ${mono}`, halo: "rgba(255,255,255,.9)" } });
  setFont(ctx, 500, 13, mono);
  data.countries.slice(0, 6).forEach((country, index) =>
    text(ctx, `${pad(index + 1)} ${lower(country.name)} ${country.cities.join(" · ")}`, 56, 806 + index * 23, "#0e5c97", "left", W - 112),
  );
  grain(ctx, 0.12);
}

const drawers: Record<PosterTemplate, (ctx: Ctx, data: PosterData) => void> = {
  grid: gridTemplate,
  beams: beamsTemplate,
  blue: blueTemplate,
  pale: paleTemplate,
  glow: glowTemplate,
  serif: serifTemplate,
  notes: notesTemplate,
};

export function drawPoster(canvas: HTMLCanvasElement, template: PosterTemplate, data: PosterData) {
  canvas.width = posterWidth;
  canvas.height = posterHeight;
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(posterWidth / W, 0, 0, posterHeight / H, 0, 0);
  ctx.clearRect(0, 0, W, H);
  drawers[template](ctx, data);
}

// The serif and mono faces are only used here, so they load when the poster sheet opens.
let extraFonts: Promise<void> | null = null;
export function loadPosterFonts() {
  extraFonts ??= (async () => {
    if (!document.querySelector("link[data-poster-fonts]")) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "https://fonts.googleapis.com/css2?family=Newsreader:ital,wght@0,400;0,500;1,400&family=IBM+Plex+Mono:wght@500&display=swap";
      link.dataset.posterFonts = "1";
      document.head.appendChild(link);
      await new Promise((resolve) => {
        link.onload = resolve;
        link.onerror = resolve;
      });
    }
    await Promise.all(
      ["300 36px", "400 36px", "500 36px", "600 36px", "700 36px", "800 36px"].map((font) => document.fonts.load(`${font} "Inter Tight"`)).concat([
        document.fonts.load('400 36px "Newsreader"'),
        document.fonts.load('italic 400 36px "Newsreader"'),
        document.fonts.load('500 36px "Newsreader"'),
        document.fonts.load('500 36px "IBM Plex Mono"'),
      ]),
    ).catch(() => {});
  })();
  return extraFonts;
}
