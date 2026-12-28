import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { certainIcons } from "../scripts/fonts.mjs";

// The icon font holds only the icons the app uses. An icon it doesn't have would show up as a
// clipped English word, so a new one means running "npm run fonts" once.
test("the icon font has every icon the app uses", () => {
  const included = new Set(JSON.parse(readFileSync(new URL("../app/fonts/icons.json", import.meta.url), "utf8")));
  const used = [...certainIcons()];
  assert.ok(used.length > 50, "found suspiciously few icons in the source");
  assert.deepEqual(used.filter((name) => !included.has(name)), [], 'run "npm run fonts"');
});

test("nothing loads fonts from another site", () => {
  for (const file of ["app/globals.css", "app/fonts/fonts.css", "app/layout.tsx", "app/poster-canvas.ts"]) {
    assert.doesNotMatch(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), /fonts\.(googleapis|gstatic)\.com/, file);
  }
});
