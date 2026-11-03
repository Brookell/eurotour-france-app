// Prints the production usage summary from scripts/stats.sql as readable tables.
// Usage: npm run stats (needs `npx wrangler login` once on this computer).
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const sql = readFileSync(new URL("./stats.sql", import.meta.url), "utf8")
  .split("\n")
  .filter((line) => !line.trim().startsWith("--"))
  .join("\n");

const output = execFileSync(
  "npx",
  ["wrangler", "d1", "execute", "eurotour-db", "--remote", "--config", "deploy/wrangler.production.json", "--json", "--command", sql],
  { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
);

const titles = [
  "Last 14 days (visitors = browsers per day, new users = finished setup)",
  "All time",
  "Top exchange cities of new users",
  "Latest places shared publicly",
  "Latest reviews",
];
JSON.parse(output).forEach((result, index) => {
  console.log(`\n${titles[index] ?? `Query ${index + 1}`}`);
  if (result.results.length === 0) console.log("  (nothing yet)");
  else console.table(result.results);
});
