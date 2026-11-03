// Builds photo-review.html: every place, grouped by country, with the photo it uses.
// For your eyes only (it's git-ignored and never deployed). Run: npm run photos:review
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");

// Same CSV rules as the app: commas, double quotes around fields, "" for a literal quote.
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field);
      if (row.some((v) => v.trim())) rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  row.push(field);
  if (row.some((v) => v.trim())) rows.push(row);
  return rows;
}

function table(path) {
  if (!existsSync(new URL(path, root))) return [];
  const [header, ...rows] = parseCsv(read(path).replace(/^\uFEFF/, ""));
  return rows.map((row) => Object.fromEntries(header.map((name, i) => [name.trim(), (row[i] ?? "").trim()])));
}

const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);

// Country order and names straight from the app.
const countries = [...read("app/sharing.ts").matchAll(/\{ code: "([A-Z]{2})", en: "([^"]+)", zh: "([^"]+)" \}/g)].map(([, code, en, zh]) => ({ code, en, zh }));

const photos = new Map(table("content/place-photos.csv").map((row) => [row.id, row]));
// Every place: the original ones are all in the photo sheet; the newer ones also live in new-places.csv.
const places = new Map();
for (const row of photos.values()) places.set(row.id, { id: row.id, country: row.country, name: row.name, zh: row.name_zh });
for (const row of table("content/new-places.csv")) {
  if (!places.has(row.id)) places.set(row.id, { id: row.id, country: row.country, name: row.name, zh: row.name_zh, city: row.city_zh });
  else places.get(row.id).city = row.city_zh;
}

// Local photos (/places/x.jpg) live in public/places/ — point the page there.
const imageSrc = (url) => (url.startsWith("/places/") ? `public${url}` : url);

const sections = countries
  .map((country) => {
    const list = [...places.values()].filter((place) => place.country === country.code);
    if (list.length === 0) return "";
    const cards = list
      .map((place) => {
        const photo = photos.get(place.id);
        const url = photo?.photo_url ?? "";
        const credit = photo?.credit_url ?? "";
        const search = `${place.id} ${place.name} ${place.zh ?? ""} ${place.city ?? ""} ${country.zh} ${country.en}`.toLowerCase();
        return `<article class="card" data-id="${escape(place.id)}" data-search="${escape(search)}">
  <div class="photo">${url ? `<img loading="lazy" src="${escape(imageSrc(url))}" alt="" onerror="this.parentElement.classList.add('broken')">` : ""}<span class="none">${url ? "图片加载失败" : "还没有图片"}</span></div>
  <div class="body">
    <p class="name">${escape(place.zh || place.name)}</p>
    <p class="en">${escape(place.name)}${place.city ? ` · ${escape(place.city)}` : ""}</p>
    <button class="id" title="点一下复制 ID">${escape(place.id)}</button>
    <div class="row">
      <label><input type="checkbox" class="flag"> 需要换</label>
      ${credit ? `<a href="${escape(credit)}" target="_blank" rel="noreferrer">原图页面</a>` : url.startsWith("/places/") ? `<span class="own">自己的照片</span>` : ""}
    </div>
  </div>
</article>`;
      })
      .join("\n");
    return `<section id="${country.code}"><h2>${escape(country.zh)} <small>${escape(country.en)} · ${list.length} 个地点</small></h2><div class="grid">${cards}</div></section>`;
  })
  .join("\n");

const nav = countries
  .filter((country) => [...places.values()].some((place) => place.country === country.code))
  .map((country) => `<a href="#${country.code}">${escape(country.zh)}</a>`)
  .join("");

const html = `<!doctype html>
<html lang="zh">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>EuroTour 地点图片检查</title>
<style>
  :root { color-scheme: light; --sky: #0ea5e9; --ink: #0f2137; --muted: #64748b; --line: #e2e8f0; --bg: #f1f7fd; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 14px/1.5 -apple-system, BlinkMacSystemFont, "PingFang SC", "Segoe UI", sans-serif; }
  header { position: sticky; top: 0; z-index: 2; background: rgba(241,247,253,.95); backdrop-filter: blur(8px); border-bottom: 1px solid var(--line); padding: 12px 16px; }
  h1 { margin: 0 0 8px; font-size: 20px; }
  .tools { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  input[type=search] { flex: 1 1 220px; padding: 8px 12px; border: 1px solid var(--line); border-radius: 999px; font: inherit; }
  .btn { border: 0; border-radius: 999px; padding: 8px 14px; background: var(--sky); color: #fff; font: inherit; font-weight: 600; cursor: pointer; }
  .btn.ghost { background: #fff; color: var(--ink); border: 1px solid var(--line); }
  nav { display: flex; gap: 6px; overflow-x: auto; padding-top: 8px; }
  nav a { flex: none; padding: 3px 10px; border-radius: 999px; background: #fff; color: var(--ink); text-decoration: none; border: 1px solid var(--line); font-size: 12px; }
  main { padding: 16px; max-width: 1400px; margin: 0 auto; }
  .help { background: #fff; border: 1px solid var(--line); border-radius: 16px; padding: 14px 16px; margin-bottom: 20px; }
  .help h3 { margin: 0 0 6px; font-size: 15px; }
  .help ol { margin: 6px 0 0; padding-left: 20px; }
  .help code { background: #f1f5f9; padding: 1px 6px; border-radius: 6px; }
  section { margin-bottom: 28px; scroll-margin-top: 130px; }
  h2 { font-size: 18px; margin: 0 0 10px; }
  h2 small { color: var(--muted); font-weight: 500; font-size: 13px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 12px; }
  .card { background: #fff; border: 1px solid var(--line); border-radius: 14px; overflow: hidden; }
  .card.flagged { outline: 3px solid #f43f5e; }
  .photo { position: relative; aspect-ratio: 4 / 3; background: #e2e8f0; }
  .photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .photo .none { display: none; position: absolute; inset: 0; place-items: center; color: var(--muted); font-size: 12px; }
  .photo:not(:has(img)) .none, .photo.broken .none { display: grid; }
  .photo.broken img { display: none; }
  .body { padding: 8px 10px 10px; }
  .name { margin: 0; font-weight: 700; }
  .en { margin: 0; color: var(--muted); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .id { margin-top: 6px; border: 0; background: #f1f5f9; border-radius: 6px; padding: 2px 6px; font: 11px ui-monospace, Menlo, monospace; color: #334155; cursor: pointer; }
  .row { display: flex; justify-content: space-between; align-items: center; margin-top: 6px; font-size: 12px; }
  .row a { color: var(--sky); }
  .own { color: #16a34a; }
  .hidden { display: none; }
  .toast { position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%); background: var(--ink); color: #fff; padding: 8px 16px; border-radius: 999px; opacity: 0; transition: opacity .2s; pointer-events: none; }
  .toast.show { opacity: 1; }
</style>
</head>
<body>
<header>
  <h1>EuroTour 地点图片检查 <small style="color:var(--muted);font-weight:500;font-size:13px">共 ${places.size} 个地点 · 只在你电脑上，不会上线</small></h1>
  <div class="tools">
    <input type="search" id="q" placeholder="搜索地点、城市、国家或 ID">
    <button class="btn ghost" id="onlyFlagged">只看需要换的</button>
    <button class="btn" id="copy">复制需要换的清单</button>
  </div>
  <nav>${nav}</nav>
</header>
<main>
  <div class="help">
    <h3>怎么换图片</h3>
    <p style="margin:0">最简单：在不满意的地点上勾「需要换」，点上面的<b>「复制需要换的清单」</b>，把清单发给我，我来找图换好。</p>
    <p style="margin:8px 0 0">想自己换：</p>
    <ol>
      <li><b>用自己拍的照片</b>：把照片放进项目里的 <code>public/places/</code> 文件夹，文件名用地点 ID（卡片上的灰色小字），比如 <code>it-navigli.jpg</code>。然后打开 <code>content/place-photos.csv</code>，找到这个 ID 那一行，把 <code>photo_url</code> 改成 <code>/places/it-navigli.jpg</code>，<code>credit_url</code> 留空。</li>
      <li><b>用网上的图</b>：只用 Wikimedia Commons（commons.wikimedia.org）上的图，别的网站的图大多有版权。在 <code>content/place-photos.csv</code> 里把那一行的 <code>photo_url</code> 换成新图片地址，<code>credit_url</code> 换成那张图的页面地址。</li>
    </ol>
    <p style="margin:8px 0 0;color:var(--muted)">改完告诉我，我帮你上线。想刷新这个页面的内容，在项目文件夹运行 <code>npm run photos:review</code>。勾选会记在这个浏览器里。</p>
  </div>
  ${sections}
</main>
<div class="toast" id="toast"></div>
<script>
  const key = "eurotour-photo-review-flags";
  let flags = {};
  try { flags = JSON.parse(localStorage.getItem(key) || "{}"); } catch (e) {}
  const save = () => { try { localStorage.setItem(key, JSON.stringify(flags)); } catch (e) {} };
  const toast = (text) => { const t = document.getElementById("toast"); t.textContent = text; t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 1600); };
  const cards = [...document.querySelectorAll(".card")];
  for (const card of cards) {
    const box = card.querySelector(".flag");
    box.checked = !!flags[card.dataset.id];
    card.classList.toggle("flagged", box.checked);
    box.addEventListener("change", () => { flags[card.dataset.id] = box.checked; if (!box.checked) delete flags[card.dataset.id]; card.classList.toggle("flagged", box.checked); save(); });
    card.querySelector(".id").addEventListener("click", () => { navigator.clipboard?.writeText(card.dataset.id); toast("已复制 " + card.dataset.id); });
  }
  let onlyFlagged = false;
  const filter = () => {
    const q = document.getElementById("q").value.trim().toLowerCase();
    for (const card of cards) {
      const show = (!q || card.dataset.search.includes(q)) && (!onlyFlagged || flags[card.dataset.id]);
      card.classList.toggle("hidden", !show);
    }
    for (const section of document.querySelectorAll("section")) section.classList.toggle("hidden", !section.querySelector(".card:not(.hidden)"));
  };
  document.getElementById("q").addEventListener("input", filter);
  document.getElementById("onlyFlagged").addEventListener("click", (e) => { onlyFlagged = !onlyFlagged; e.target.textContent = onlyFlagged ? "显示全部" : "只看需要换的"; filter(); });
  document.getElementById("copy").addEventListener("click", () => {
    const list = cards.filter((c) => flags[c.dataset.id]).map((c) => c.dataset.id + "  " + c.querySelector(".name").textContent + " / " + c.querySelector(".en").textContent);
    if (!list.length) { toast("还没有勾选需要换的"); return; }
    navigator.clipboard?.writeText("这些地点的图片需要换：\\n" + list.join("\\n"));
    toast("已复制 " + list.length + " 个地点");
  });
</script>
</body>
</html>`;

writeFileSync(new URL("photo-review.html", root), html);
console.log(`photo-review.html: ${places.size} places, ${[...places.keys()].filter((id) => photos.get(id)?.photo_url).length} with photos`);
