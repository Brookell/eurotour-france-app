// The trip replay: a short film of your trips, flown over a globe. Every frame is a pure
// function of time (`drawReplay(ctx, film, t)`), so the same code plays it on screen, jumps to
// any stop, and renders the exported video frame by frame. Designed at 540×960.
import { globeShapes, globeUnit } from "./globe-shapes";

export type ReplayStop = {
  // The city, or the country when the trip has no city. English, like the posters.
  title: string;
  country: string;
  code: string;
  color: string;
  // "Nov 2026", or empty when the trip has no month.
  when: string;
  // Missing when we don't know where the city is; the camera then goes to the country.
  lng?: number;
  lat?: number;
  photos: string[];
};

export type ReplayData = {
  name: string;
  period: string;
  countryCount: number;
  cityCount: number;
  // Every country you've been to, for the last shot.
  countries: { code: string; color: string }[];
  stops: ReplayStop[];
};

export const replayWidth = 540;
export const replayHeight = 960;
const W = replayWidth;
const H = replayHeight;
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const paper = "#ecebe8";
const ink = "#0f172a";
const land = "#eceefb";
const sans = '"Inter Tight", "PingFang SC", system-ui, sans-serif';

// ---------- small maths ----------

const rad = Math.PI / 180;
const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
// How far through [start, start + length] we are, 0–1.
const span = (t: number, start: number, length: number) => clamp((t - start) / length);
const easeOut = (t: number) => 1 - (1 - t) ** 4;
const easeIn = (t: number) => t ** 3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const easeBack = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

type Vec = [number, number, number];
const toVec = (lng: number, lat: number): Vec => [Math.cos(lat * rad) * Math.cos(lng * rad), Math.cos(lat * rad) * Math.sin(lng * rad), Math.sin(lat * rad)];
const toLngLat = ([x, y, z]: Vec) => ({ lng: Math.atan2(y, x) / rad, lat: Math.asin(clamp(z, -1, 1)) / rad });
const angleBetween = (a: Vec, b: Vec) => Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1));
function slerp(a: Vec, b: Vec, t: number): Vec {
  const angle = angleBetween(a, b);
  if (angle < 1e-5) return a;
  const p = Math.sin((1 - t) * angle) / Math.sin(angle);
  const q = Math.sin(t * angle) / Math.sin(angle);
  return [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q];
}

// ---------- the world ----------

type Shape = { code: string; rings: Float32Array[]; center: { lng: number; lat: number }; size: number };
let world: Shape[] | null = null;

function loadWorld(): Shape[] {
  world ??= globeShapes.map(([code, encoded]) => {
    let biggest = 0;
    let center = { lng: 0, lat: 0 };
    let size = 10;
    const rings = encoded.split(";").map((ring) => {
      const steps = ring.match(/-?\d+/g)!.map(Number);
      const points = new Float32Array((steps.length / 2) * 3);
      let x = 0;
      let y = 0;
      let [west, east, south, north] = [999, -999, 999, -999];
      for (let index = 0; index < steps.length; index += 2) {
        x += steps[index];
        y += steps[index + 1];
        const [lng, lat] = [x / globeUnit, y / globeUnit];
        points.set(toVec(lng, lat), (index / 2) * 3);
        west = Math.min(west, lng);
        east = Math.max(east, lng);
        south = Math.min(south, lat);
        north = Math.max(north, lat);
      }
      // The country's main landmass decides where the camera looks and how close it goes.
      const width = (east - west) * Math.cos(((south + north) / 2) * rad);
      if (width * (north - south) > biggest) {
        biggest = width * (north - south);
        center = { lng: (west + east) / 2, lat: (south + north) / 2 };
        size = Math.max(width, north - south);
      }
      return points;
    });
    return { code, rings, center, size };
  });
  return world;
}

// ---------- the timeline ----------

// `zoom` is how far the camera has moved in (above 1) or out (below 1) by the time it leaves a stop,
// `drift` how many degrees it slides sideways meanwhile.
type Camera = { at: Vec; radius: number; focusX: number; focusY: number; tilt: number; zoom?: number; drift?: number };
type Stop = ReplayStop & { at: Vec; exact: boolean; images: ImageBitmap[]; camera: Camera; fly: number; start: number; arrive: number; end: number; look: "iris" | "card" | "fan" | "map" };
export type ReplayFilm = { data: ReplayData; stops: Stop[]; duration: number; introEnd: number; outroStart: number; marks: number[]; grain: CanvasImageSource; wide: Camera };

const horizon = 330;
const focusY = 585;
// The closer the camera, the lower it looks, so the horizon always sits at the same height and
// the words above it have clean paper behind them.
const lowTilt = (radius: number, above = focusY - horizon) => Math.asin(clamp(1 - above / radius, 0, 0.97)) / rad;
const pushIn = 1.07;
// Stops without a photo are all globe, so the shot itself changes from one to the next.
const mapShots = [
  { size: 1, zoom: 1.3, drift: 0 },
  { size: 1.35, zoom: 0.74, drift: 0 },
  { size: 1.2, zoom: 1.04, drift: 3.4 },
];

async function loadPhoto(src: string): Promise<ImageBitmap | null> {
  try {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.src = src;
    await Promise.race([image.decode(), new Promise((_, reject) => setTimeout(() => reject(new Error("slow")), 8000))]);
    // Shrunk to the size it's shown at, so playing stays smooth on phones.
    const scale = Math.min(1, 1500 / Math.max(image.naturalWidth, image.naturalHeight));
    return await createImageBitmap(image, { resizeWidth: Math.round(image.naturalWidth * scale), resizeHeight: Math.round(image.naturalHeight * scale), resizeQuality: "high" });
  } catch {
    // No signal, or a host that doesn't allow it: that stop just shows the map.
    return null;
  }
}

function makeGrain() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d")!;
  const pixels = context.createImageData(256, 256);
  // A fixed sequence, so every render of the film has the same grain.
  let seed = 7;
  for (let index = 0; index < pixels.data.length; index += 4) {
    seed = (seed * 16807) % 2147483647;
    const value = (seed / 2147483647) * 255;
    pixels.data[index] = pixels.data[index + 1] = pixels.data[index + 2] = value;
    pixels.data[index + 3] = 255;
  }
  context.putImageData(pixels, 0, 0);
  return canvas;
}

export async function loadReplay(data: ReplayData): Promise<ReplayFilm> {
  const shapes = loadWorld();
  const [images] = await Promise.all([
    Promise.all(data.stops.map(async (stop) => (await Promise.all(stop.photos.slice(0, 3).map(loadPhoto))).filter((image): image is ImageBitmap => image !== null))),
    Promise.all(["500 24px", "600 24px", "700 24px", "800 90px", "900 90px"].map((font) => document.fonts.load(`${font} "Inter Tight"`))).catch(() => {}),
  ]);

  // Short trips lists take their time; long ones move faster, so the film stays under a minute.
  const count = data.stops.length;
  const pace = count <= 8 ? 1 : Math.max(0.5, 8 / count);
  const introEnd = 2.5;
  let clock = introEnd;
  let before: Vec | null = null;
  const stops = data.stops.map((stop, index): Stop => {
    const shape = shapes.find((item) => item.code === stop.code);
    const exact = stop.lng !== undefined && stop.lat !== undefined;
    const spot = exact ? { lng: stop.lng!, lat: stop.lat! } : (shape?.center ?? { lng: 10, lat: 50 });
    const at = toVec(spot.lng, spot.lat);
    const radius = clamp(300 / ((shape?.size ?? 3) * rad), 1050, 2700);
    const distance = before ? angleBetween(before, at) / rad : 40;
    const fly = (index === 0 ? 1.5 : clamp(0.95 + distance / 22, 1, 1.7)) * Math.max(0.7, pace);
    // Take turns, so no two stops in a row reveal their photo the same way.
    const photos = images[index];
    const look = photos.length === 0 ? "map" : index % 3 === 0 ? "iris" : photos.length > 1 && index % 3 === 2 ? "fan" : "card";
    const hold = (look === "map" ? 1.6 : look === "iris" ? 2.1 : 1.9) * pace;
    const start = clock;
    clock += fly + hold;
    before = at;
    const shot = look === "map" ? mapShots[index % mapShots.length] : { size: 1, zoom: pushIn, drift: 0 };
    const near = clamp(radius * shot.size, 1050, 2900);
    return { ...stop, at, exact, images: photos, look, fly, start, arrive: start + fly, end: clock, camera: { at, radius: near, focusX: W / 2, focusY, tilt: lowTilt(near), zoom: shot.zoom, drift: shot.drift } };
  });
  const outroStart = clock;

  // The last shot frames everywhere you've been: centred between the stops, wide enough for all.
  const sum = stops.reduce<Vec>((total, stop) => [total[0] + stop.at[0], total[1] + stop.at[1], total[2] + stop.at[2]], [0, 0, 0]);
  const length = Math.hypot(...sum) || 1;
  const middle: Vec = stops.length ? [sum[0] / length, sum[1] / length, sum[2] / length] : toVec(10, 50);
  const reach = Math.max(9, ...stops.map((stop) => angleBetween(middle, stop.at) / rad));
  const wideRadius = clamp(205 / Math.sin(Math.min(60, reach + 3) * rad), 380, 1000);
  const wide: Camera = { at: middle, radius: wideRadius, focusX: W / 2, focusY: 640, tilt: lowTilt(wideRadius, 640 - 400) };

  return { data, stops, introEnd, outroStart, duration: outroStart + 4.2, marks: [0, ...stops.map((stop) => stop.start + stop.fly * 0.35), outroStart + 0.3], grain: makeGrain(), wide };
}

// ---------- the camera ----------

// Where the camera is `e` of the way through its time at a stop; at 1 it's ready to leave.
function settled(camera: Camera, e: number): Camera {
  const radius = camera.radius * mix(1, camera.zoom ?? pushIn, e);
  const { lng, lat } = toLngLat(camera.at);
  return { ...camera, at: camera.drift ? toVec(lng + camera.drift * e, lat) : camera.at, radius, tilt: lowTilt(radius) };
}

function flight(from: Camera, to: Camera, t: number): Camera {
  const e = easeInOut(t);
  const distance = angleBetween(from.at, to.at) / rad;
  // Pull up on the way and come back down: the further the hop, the higher.
  const lift = 1 - clamp(distance / 34, 0.06, 0.58) * Math.sin(Math.PI * e);
  const radius = Math.exp(mix(Math.log(from.radius), Math.log(to.radius), e)) * lift;
  const y = mix(from.focusY, to.focusY, e);
  const tiltFrom = mix(from.tilt, to.tilt, e);
  return { at: slerp(from.at, to.at, e), radius, focusX: mix(from.focusX, to.focusX, e), focusY: y, tilt: mix(tiltFrom, lowTilt(radius, y - horizon), Math.sin(Math.PI * e)) };
}

function cameraAt(film: ReplayFilm, t: number): Camera {
  const { stops, introEnd, outroStart, wide } = film;
  const first = stops[0]?.camera ?? wide;
  // Opening: the whole globe rises into frame, spinning to a stop over Europe.
  const spin = (time: number): Camera => {
    const e = easeOut(span(time, 0, introEnd + 0.4));
    return { at: toVec(mix(-150, 4, e), mix(12, 34, e)), radius: 205, focusX: W / 2, focusY: mix(H + 260, 610, easeOut(span(time, 0, 1.5))), tilt: 0 };
  };
  if (t < introEnd) return spin(t);
  const current = stops.findLast((stop) => t >= stop.start);
  if (t >= outroStart || !current) {
    const last = stops.at(-1);
    const from = last ? settled(last.camera, 1) : spin(introEnd);
    const e = span(t, outroStart, 1.7);
    const pulled = flight(from, wide, e);
    // Keep breathing out slowly while the numbers count up.
    return { ...pulled, radius: pulled.radius * mix(1, 0.965, span(t, outroStart + 1, 3.2)) };
  }
  const index = stops.indexOf(current);
  if (t < current.arrive) {
    const from = index === 0 ? spin(introEnd) : settled(stops[index - 1].camera, 1);
    return flight(from, index === 0 ? first : current.camera, span(t, current.start, current.fly));
  }
  return settled(current.camera, span(t, current.arrive, current.end - current.arrive));
}

// Turns a point on the globe into a point on screen. `height` lifts it off the ground.
function projector(camera: Camera) {
  const { lng, lat } = toLngLat(camera.at);
  const cy = camera.focusY + camera.radius * Math.sin(camera.tilt * rad);
  const cx = camera.focusX;
  const look = (lat - camera.tilt) * rad;
  const [sinLng, cosLng, sinLat, cosLat] = [Math.sin(lng * rad), Math.cos(lng * rad), Math.sin(look), Math.cos(look)];
  const project = (x: number, y: number, z: number, height = 1) => {
    const east = -x * sinLng + y * cosLng;
    const depthFlat = x * cosLng + y * sinLng;
    const north = z * cosLat - depthFlat * sinLat;
    const depth = z * sinLat + depthFlat * cosLat;
    return { x: cx + east * camera.radius * height, y: cy - north * camera.radius * height, depth, east, north };
  };
  return { cx, cy, radius: camera.radius, project };
}
type View = ReturnType<typeof projector>;

// ---------- drawing ----------

// A country's outline as seen from the camera, worked out once per frame and used for its fill,
// its border and its colour. Rings that fall outside the frame are left out.
function outline(shape: Shape, view: View) {
  const path = new Path2D();
  let empty = true;
  for (const ring of shape.rings) {
    const points: number[] = [];
    let visible = false;
    let [left, right, top, bottom] = [1e9, -1e9, 1e9, -1e9];
    for (let index = 0; index < ring.length; index += 3) {
      const point = view.project(ring[index], ring[index + 1], ring[index + 2]);
      let { x, y } = point;
      if (point.depth >= 0) visible = true;
      else {
        // Behind the edge of the globe: slide it to the edge.
        const length = Math.hypot(point.east, point.north) || 1;
        x = view.cx + (point.east / length) * view.radius;
        y = view.cy - (point.north / length) * view.radius;
      }
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      points.push(x, y);
    }
    if (!visible || right < 0 || left > W || bottom < 0 || top > H) continue;
    empty = false;
    path.moveTo(points[0], points[1]);
    for (let index = 2; index < points.length; index += 2) path.lineTo(points[index], points[index + 1]);
    path.closePath();
  }
  return empty ? null : path;
}

function drawSky(ctx: Ctx, view: View) {
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, W, H);
  // Blue air above the edge of the globe, fading into the paper.
  const depth = clamp(view.radius * 0.34, 80, 240);
  const glow = ctx.createRadialGradient(view.cx, view.cy, view.radius, view.cx, view.cy, view.radius + depth);
  glow.addColorStop(0, "rgba(58, 84, 255, 0.85)");
  glow.addColorStop(0.18, "rgba(95, 116, 255, 0.5)");
  glow.addColorStop(0.5, "rgba(151, 165, 255, 0.2)");
  glow.addColorStop(1, "rgba(194, 202, 255, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
}

function drawGlobe(ctx: Ctx, film: ReplayFilm, view: View, t: number) {
  const shapes = loadWorld();
  ctx.save();
  ctx.beginPath();
  ctx.arc(view.cx, view.cy, view.radius, 0, Math.PI * 2);
  ctx.clip();
  const sea = ctx.createRadialGradient(view.cx - view.radius * 0.25, view.cy - view.radius * 0.55, view.radius * 0.1, view.cx, view.cy, view.radius);
  sea.addColorStop(0, "#3d57ff");
  sea.addColorStop(0.55, "#2340ff");
  sea.addColorStop(1, "#1a31d6");
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, W, H);

  const paths = new Map(shapes.map((shape) => [shape, outline(shape, view)]));
  const all = new Path2D();
  for (const path of paths.values()) if (path) all.addPath(path);
  // The outline in the same colour closes hairline gaps between neighbours.
  ctx.fillStyle = land;
  ctx.strokeStyle = land;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = "round";
  ctx.fill(all);
  ctx.stroke(all);
  // Borders between the app's countries, only once we're close enough for them to help.
  const borders = clamp((view.radius - 260) / 400);
  if (borders > 0) {
    ctx.strokeStyle = `rgba(95, 116, 255, ${0.45 * borders})`;
    ctx.lineWidth = 1;
    for (const [shape, path] of paths) if (shape.code && path) ctx.stroke(path);
  }

  // Each country floods with its colour from the city you landed in.
  const lit = new Set<string>();
  const light = (code: string, color: string, center: { x: number; y: number } | null, progress: number) => {
    const shape = shapes.find((item) => item.code === code);
    const path = shape && paths.get(shape);
    if (!path || progress <= 0) return;
    ctx.save();
    if (center && progress < 1) {
      ctx.beginPath();
      ctx.arc(center.x, center.y, Math.max(0.1, easeInOut(progress) * shape.size * rad * view.radius * 1.5), 0, Math.PI * 2);
      ctx.clip();
    }
    ctx.globalAlpha = center ? 1 : progress;
    ctx.fillStyle = color;
    ctx.fill(path, "evenodd");
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.6;
    ctx.stroke(path);
    ctx.restore();
  };
  for (const stop of film.stops) {
    if (t < stop.arrive - 0.15 || lit.has(stop.code)) continue;
    lit.add(stop.code);
    light(stop.code, stop.color, view.project(...stop.at), span(t, stop.arrive - 0.15, 1.1));
  }
  // Countries without a stop of their own join in for the last shot.
  film.data.countries.forEach((country, index) => {
    if (!lit.has(country.code)) light(country.code, country.color, null, span(t, film.outroStart + 0.8 + index * 0.05, 0.5));
  });

  // Soft shade towards the edge, so it reads as a ball.
  const shade = ctx.createRadialGradient(view.cx, view.cy, view.radius * 0.72, view.cx, view.cy, view.radius);
  shade.addColorStop(0, "rgba(15, 26, 102, 0)");
  shade.addColorStop(0.8, "rgba(15, 26, 102, 0.1)");
  shade.addColorStop(1, "rgba(15, 26, 102, 0.34)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

// The path between two stops, arching above the ground; drawn up to `progress`.
function drawRoute(ctx: Ctx, view: View, from: Vec, to: Vec, progress: number, strength: number) {
  const angle = angleBetween(from, to);
  if (progress <= 0 || angle < 0.002) return;
  const steps = 48;
  const lift = clamp(angle * 0.32, 0.012, 0.16);
  const points: { x: number; y: number }[] = [];
  for (let index = 0; index <= steps; index += 1) {
    const s = (index / steps) * progress;
    const [x, y, z] = slerp(from, to, s);
    const point = view.project(x, y, z, 1 + lift * Math.sin(Math.PI * s));
    if (point.depth > -0.05) points.push(point);
  }
  if (points.length < 2) return;
  const trace = () => {
    ctx.beginPath();
    points.forEach((point, index) => (index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y)));
  };
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.globalAlpha = strength;
  trace();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
  ctx.lineWidth = 5;
  ctx.stroke();
  trace();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.stroke();
  if (progress < 1) {
    const head = points[points.length - 1];
    ctx.beginPath();
    ctx.arc(head.x, head.y, 6, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(head.x, head.y, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = ink;
    ctx.fill();
  }
  ctx.restore();
}

function drawDot(ctx: Ctx, view: View, stop: Stop, t: number, size: number) {
  const point = view.project(...stop.at);
  if (point.depth < 0) return;
  const pop = easeBack(span(t, stop.arrive - 0.1, 0.45));
  if (pop <= 0) return;
  // A ring that spreads once on arrival.
  const ring = span(t, stop.arrive - 0.05, 1);
  if (ring > 0 && ring < 1) {
    ctx.beginPath();
    ctx.arc(point.x, point.y, 6 + easeOut(ring) * 60, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.85 * (1 - ring)})`;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(point.x, point.y, Math.max(0, size * pop), 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(point.x, point.y, Math.max(0, size * 0.52 * pop), 0, Math.PI * 2);
  ctx.fillStyle = ink;
  ctx.fill();
}

function drawCover(ctx: Ctx, image: ImageBitmap, x: number, y: number, width: number, height: number, zoom = 1) {
  const scale = Math.max(width / image.width, height / image.height) * zoom;
  const [w, h] = [image.width * scale, image.height * scale];
  ctx.drawImage(image, x + (width - w) / 2, y + (height - h) / 2, w, h);
}

function drawCard(ctx: Ctx, image: ImageBitmap, x: number, y: number, width: number, height: number, turn: number, scale: number, zoom: number) {
  if (scale <= 0.01) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn * rad);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.roundRect(-width / 2, -height / 2, width, height, 22);
  ctx.save();
  ctx.shadowColor = "rgba(8, 14, 60, 0.45)";
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.restore();
  ctx.clip();
  drawCover(ctx, image, -width / 2, -height / 2, width, height, zoom);
  ctx.restore();
}

function setType(ctx: Ctx, weight: number, size: number, tracking: number) {
  ctx.font = `${weight} ${size}px ${sans}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${(size * tracking).toFixed(2)}px`;
}

// The biggest size (up to `max`) at which the words fit the width.
function fitType(ctx: Ctx, words: string, weight: number, max: number, width: number, tracking: number) {
  setType(ctx, weight, max, tracking);
  const size = Math.min(max, (max * width) / Math.max(1, ctx.measureText(words).width));
  setType(ctx, weight, size, tracking);
  return size;
}

// Words that come in one letter at a time, in one of three ways, and leave together.
function drawLetters(ctx: Ctx, words: string, x: number, y: number, size: number, tracking: number, color: string, enter: number, leave: number, way: number) {
  const letters = [...words];
  ctx.save();
  ctx.fillStyle = color;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  // Letters rise from behind a line, so clip at the baseline.
  ctx.beginPath();
  ctx.rect(0, y - size * 1.05, W, size * 1.32);
  ctx.clip();
  letters.forEach((letter, index) => {
    // Measured from the start each time, so kerning and spacing stay right.
    const left = x + ctx.measureText(letters.slice(0, index).join("")).width;
    const delay = (index / Math.max(1, letters.length)) * 0.45;
    const e = easeOut(clamp((enter - delay) / 0.55));
    const out = easeIn(clamp((leave - (index / Math.max(1, letters.length)) * 0.25) / 0.75));
    if (e <= 0 || out >= 1) return;
    ctx.save();
    const width = ctx.measureText(letter).width;
    if (way === 0) ctx.translate(0, (1 - e) * size * 1.2);
    else if (way === 1) ctx.translate((1 - e) * 120, 0);
    ctx.globalAlpha *= way === 1 ? e : 1;
    ctx.translate(left + width / 2, y - size * 0.35);
    // The third way flips each letter in, like a station board.
    if (way === 2) ctx.scale(1, Math.max(0.001, Math.sin((e * Math.PI) / 2)));
    ctx.translate(0, -out * size * 1.3);
    ctx.fillText(letter, -width / 2, size * 0.35);
    ctx.restore();
  });
  ctx.restore();
}

const titleTop = 214;
const margin = 36;

function drawStopWords(ctx: Ctx, stop: Stop, index: number, t: number, onPhoto: boolean) {
  const begin = stop.arrive - 0.45;
  const enter = span(t, begin, 0.85);
  const leave = span(t, stop.end - 0.05, 0.4);
  if (enter <= 0 || leave >= 1) return;
  const color = onPhoto ? "#ffffff" : ink;
  const size = fitType(ctx, stop.title, 900, 112, W - margin * 2, -0.055);
  drawLetters(ctx, stop.title, margin - size * 0.04, titleTop, size, -0.055, color, enter, leave, index % 3);

  // Country and month, on one line under the name.
  const line = easeOut(span(t, begin + 0.35, 0.55)) * (1 - leave);
  if (line <= 0) return;
  ctx.save();
  ctx.globalAlpha *= line;
  ctx.translate((1 - line) * -24, 0);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  const y = titleTop + 46;
  let x = margin;
  if (stop.country !== stop.title) {
    setType(ctx, 700, 19, -0.01);
    const width = ctx.measureText(stop.country).width + 28;
    ctx.fillStyle = onPhoto ? "#ffffff" : stop.color;
    ctx.beginPath();
    ctx.roundRect(x, y - 24, width, 34, 17);
    ctx.fill();
    ctx.fillStyle = onPhoto ? ink : "#ffffff";
    ctx.fillText(stop.country, x + 14, y);
    x += width + 12;
  }
  if (stop.when) {
    setType(ctx, 600, 19, -0.01);
    ctx.fillStyle = onPhoto ? "rgba(255, 255, 255, 0.92)" : "#475569";
    ctx.fillText(stop.when, x, y);
  }
  ctx.restore();
}

function drawStopPhotos(ctx: Ctx, stop: Stop, index: number, view: View, t: number) {
  const open = stop.arrive + 0.42;
  const close = stop.end - 0.12;
  if (stop.look === "map" || t < open || t > stop.end + 0.5) return;
  const spot = view.project(...stop.at);
  const zoom = mix(1.12, 1, span(t, open, stop.end - open));
  const out = easeIn(span(t, close, 0.5));

  if (stop.look === "iris") {
    // The photo opens out of the city dot until it fills the frame, then closes back into it.
    const full = Math.hypot(W, H);
    const radius = full * easeInOut(span(t, open, 0.85)) * (1 - easeInOut(span(t, close, 0.55)));
    if (radius <= 0.5) return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(mix(spot.x, W / 2, 0.2), spot.y, radius, 0, Math.PI * 2);
    ctx.clip();
    drawCover(ctx, stop.images[0], 0, 0, W, H, zoom);
    const shade = ctx.createLinearGradient(0, 0, 0, 380);
    shade.addColorStop(0, "rgba(8, 14, 40, 0.62)");
    shade.addColorStop(0.65, "rgba(8, 14, 40, 0.34)");
    shade.addColorStop(1, "rgba(8, 14, 40, 0)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, 380);
    // The same words in white, revealed exactly where the photo is.
    drawStopWords(ctx, stop, index, t, true);
    ctx.restore();
    return;
  }

  // Cards fly out of the city dot to their place, and drop away when we leave.
  const fly = (delay: number) => easeBack(span(t, open + delay, 0.6));
  const place = (image: ImageBitmap, x: number, y: number, width: number, height: number, turn: number, delay: number) => {
    const e = fly(delay);
    if (e <= 0) return;
    drawCard(ctx, image, mix(spot.x, x, e), mix(spot.y, y, e) + out * 420, width, height, turn * e + out * turn * 2, clamp(e, 0, 1.1), zoom);
  };
  if (stop.look === "card") {
    const side = index % 2 === 0 ? 1 : -1;
    place(stop.images[0], W / 2 + side * 14, 790, 372, 250, side * 2.4, 0);
  } else {
    place(stop.images[1], W / 2 + 92, 806, 236, 300, 7, 0.14);
    place(stop.images[0], W / 2 - 84, 782, 248, 316, -5, 0);
  }
}

function drawOpening(ctx: Ctx, film: ReplayFilm, t: number) {
  const leave = span(t, film.introEnd - 0.15, 0.45);
  if (leave >= 1) return;
  const lines = ["Been", "There"];
  setType(ctx, 900, 132, -0.06);
  lines.forEach((line, index) => drawLetters(ctx, line, margin - 6, 210 + index * 112, 132, -0.06, ink, span(t, 0.25 + index * 0.16, 0.95), leave, index));
  const small = easeOut(span(t, 0.95, 0.6)) * (1 - leave);
  if (small <= 0) return;
  ctx.save();
  ctx.globalAlpha = small;
  setType(ctx, 700, 20, -0.01);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#475569";
  ctx.fillText([film.data.name, film.data.period].filter(Boolean).join("   "), margin, 96);
  ctx.restore();
}

function drawEnding(ctx: Ctx, film: ReplayFilm, t: number) {
  const begin = film.outroStart + 0.75;
  if (t < begin) return;
  const { countryCount, cityCount } = film.data;
  const rows = [
    { value: countryCount, label: countryCount === 1 ? "country" : "countries" },
    { value: cityCount, label: cityCount === 1 ? "city" : "cities" },
  ].filter((row) => row.value > 0);
  rows.forEach((row, index) => {
    const start = begin + index * 0.22;
    const number = String(Math.round(row.value * easeOut(span(t, start, 1.2))));
    const e = easeOut(span(t, start, 0.7));
    if (e <= 0) return;
    const y = 178 + index * 104;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y - 104, W, 130);
    ctx.clip();
    ctx.translate(0, (1 - e) * 130);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = ink;
    setType(ctx, 900, 120, -0.06);
    ctx.fillText(number, margin - 5, y);
    // The label sits after the final number, so it doesn't shift while counting.
    const width = ctx.measureText(String(row.value)).width;
    setType(ctx, 800, 40, -0.04);
    ctx.fillText(row.label, margin + width + 10, y);
    ctx.restore();
  });
  const sign = easeOut(span(t, begin + 0.9, 0.7));
  if (sign > 0) {
    ctx.save();
    ctx.globalAlpha = sign;
    const floor = ctx.createLinearGradient(0, H - 230, 0, H);
    floor.addColorStop(0, "rgba(26, 49, 214, 0)");
    floor.addColorStop(0.7, "rgba(26, 49, 214, 0.92)");
    floor.addColorStop(1, "rgba(26, 49, 214, 1)");
    ctx.fillStyle = floor;
    ctx.fillRect(0, H - 230, W, 230);
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "left";
    setType(ctx, 900, 34, -0.05);
    ctx.fillText("Been There", margin, H - 44);
    setType(ctx, 700, 18, -0.01);
    ctx.textAlign = "right";
    ctx.fillText([film.data.name, film.data.period].filter(Boolean).join("   "), W - margin, H - 46);
    ctx.restore();
  }
}

// Draws the frame at `t` seconds, filling a canvas of any size with the same shape.
export function drawReplay(ctx: Ctx, film: ReplayFilm, t: number) {
  const scale = ctx.canvas.width / W;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.globalAlpha = 1;
  const camera = cameraAt(film, t);
  const view = projector(camera);
  drawSky(ctx, view);
  drawGlobe(ctx, film, view, t);

  const current = film.stops.findLast((stop) => t >= stop.start);
  const ending = t >= film.outroStart;
  film.stops.forEach((stop, index) => {
    if (index === 0 || t < stop.start) return;
    // Older hops fade back while you travel, and all return for the last shot.
    const strength = ending ? mix(0.35, 0.9, span(t, film.outroStart, 1)) : stop === current ? 1 : 0.35;
    drawRoute(ctx, view, film.stops[index - 1].at, stop.at, easeInOut(span(t, stop.start + 0.05, stop.fly - 0.1)), strength);
  });
  const dot = ending ? mix(6.5, 4.5, span(t, film.outroStart, 1)) : 6.5;
  for (const stop of film.stops) if (stop.exact && t >= stop.start) drawDot(ctx, view, stop, t, stop === current ? dot : 4.5);

  drawOpening(ctx, film, t);
  // The stop we're leaving is still clearing the frame while the next flight begins.
  film.stops.forEach((stop, index) => {
    if (t < stop.start || t > stop.end + 0.6) return;
    drawStopWords(ctx, stop, index, t, false);
    drawStopPhotos(ctx, stop, index, view, t);
  });
  if (ending) drawEnding(ctx, film, t);

  // One sheet of grain over everything, like the rest of the app.
  ctx.save();
  ctx.globalCompositeOperation = "overlay";
  ctx.globalAlpha = 0.17;
  for (let x = 0; x < W; x += 180) for (let y = 0; y < H; y += 180) ctx.drawImage(film.grain, x, y, 180, 180);
  ctx.restore();
}
