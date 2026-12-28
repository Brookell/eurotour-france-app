// Fetches the fonts the app serves itself into app/fonts: only the icons it uses, plus the
// Latin parts of the text faces. Run it after using a new icon: npm run fonts
// (tests/icons.test.mjs fails until you do).
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const sourceFiles = (folder) =>
  readdirSync(new URL(folder, root), { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? (entry.name === "api" ? [] : sourceFiles(`${folder}${entry.name}/`)) : /\.tsx?$/.test(entry.name) ? [`${folder}${entry.name}`] : [],
  );
const readSource = () => sourceFiles("app/").map((file) => readFileSync(new URL(file, root), "utf8")).join("\n");

// Names that are certainly icons, from the ways the app writes them.
export function certainIcons() {
  const source = readSource();
  const patterns = [/<Icon name="([a-z0-9_]+)"/g, /\bicon: "([a-z0-9_]+)"/g, /\bicon="([a-z0-9_]+)"/g, /material-symbols-[a-z]+[^>]*>\s*([a-z0-9_]+)\s*</g];
  const choices = Array.from(source.matchAll(/(?:<Icon name=|material-symbols-[a-z]+[^>]*>\s*)\{([^}]*)\}/g), (match) => Array.from(match[1].matchAll(/[?:]\s*"([a-z0-9_]+)"/g), (name) => name[1])).flat();
  return new Set([...patterns.flatMap((pattern) => Array.from(source.matchAll(pattern), (match) => match[1])), ...choices]);
}

const browser = { headers: { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36" } };
async function get(url) {
  const response = await fetch(url, browser);
  if (!response.ok) throw new Error(`${response.status} ${url.slice(0, 120)}`);
  return response;
}
async function save(name, url) {
  const bytes = Buffer.from(await (await get(url)).arrayBuffer());
  if (bytes.subarray(0, 4).toString() !== "wOF2") throw new Error(`${name} is not a woff2 font`);
  writeFileSync(new URL(`app/fonts/${name}.woff2`, root), bytes);
  console.log(name, `${(bytes.length / 1024).toFixed(0)} KB`);
}

async function main() {
  const list = await (await get("https://raw.githubusercontent.com/google/material-design-icons/master/variablefont/MaterialSymbolsOutlined%5BFILL%2CGRAD%2Copsz%2Cwght%5D.codepoints")).text();
  const known = new Set(list.split("\n").map((line) => line.split(" ")[0]).filter(Boolean));
  const certain = [...certainIcons()];
  const unknown = certain.filter((name) => !known.has(name));
  if (unknown.length > 0) throw new Error(`No such icon: ${unknown.join(", ")}`);
  // Any other word in quotes that is also an icon's name: catches names kept in data or picked
  // by a condition, at the cost of a few extras.
  const quoted = new Set(Array.from(readSource().matchAll(/["'`>]([a-z0-9_]{2,})(?=["'`<])/g), (match) => match[1]));
  const icons = [...new Set([...certain, ...[...quoted].filter((name) => known.has(name))])].sort();
  console.log(`${icons.length} icons`);
  for (const [file, family, axes] of [
    ["icons-outlined", "Material+Symbols+Outlined", "opsz,wght,FILL,GRAD@20..48,400,0..1,0"],
    ["icons-rounded", "Material+Symbols+Rounded", "opsz,wght,FILL,GRAD@24,300..500,0..1,0"],
  ]) {
    const css = await (await get(`https://fonts.googleapis.com/css2?family=${family}:${axes}&icon_names=${icons.join(",")}&display=block`)).text();
    await save(file, css.match(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/)[1]);
  }
  const faces = [
    '/* Written by scripts/fonts.mjs. */',
    ...["Outlined", "Rounded"].map((style) => `@font-face {\n  font-family: "Material Symbols ${style}";\n  font-style: normal;\n  font-weight: ${style === "Rounded" ? "300 500" : "400"};\n  font-display: block;\n  src: url("./icons-${style.toLowerCase()}.woff2") format("woff2");\n}`),
  ];
  writeFileSync(new URL("app/fonts/icons.json", root), `${JSON.stringify(icons, null, 0).replaceAll('","', '",\n"')}\n`);

  const css = await (await get("https://fonts.googleapis.com/css2?family=Inter+Tight:wght@300..900&family=Newsreader:ital,wght@0,400..500;1,400&family=IBM+Plex+Mono:wght@500&display=swap")).text();
  for (const [, subset, face] of css.matchAll(/\/\* ([a-z-]+) \*\/\s*@font-face \{([^}]+)\}/g)) {
    if (subset !== "latin" && subset !== "latin-ext") continue;
    const family = face.match(/font-family: '([^']+)'/)[1].toLowerCase().replaceAll(" ", "-");
    const italic = face.includes("font-style: italic") ? "-italic" : "";
    const name = `${family}${italic}-${subset}`;
    await save(name, face.match(/url\(([^)]+)\)/)[1]);
    faces.push(`@font-face {\n${face.trim().replace(/^\s*/gm, "  ").replaceAll("'", '"').replace(/src: [^;]+;/, `src: url("./${name}.woff2") format("woff2");`)}\n}`);
  }
  writeFileSync(new URL("app/fonts/fonts.css", root), `${faces.join("\n")}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
