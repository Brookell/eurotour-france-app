import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// On iPhone, a text field on top of or inside a frosted-glass layer (backdrop-filter) can take
// the tap but never draw what you type, and paste doesn't work. These checks keep the fixes in
// place so the "can't type" bug can't quietly come back.

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const sources = ["page.tsx", "transfer-sheet.tsx", "christmas-page.tsx", "stats/page.tsx"].map((file) => ({
  file,
  text: readFileSync(new URL(`../app/${file}`, import.meta.url), "utf8"),
}));

// The body of one CSS rule, e.g. ruleBody(".profile-field").
function ruleBody(selector) {
  const start = css.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `${selector} rule is missing from globals.css`);
  return css.slice(start, css.indexOf("}", start));
}

test("text field styles never use backdrop-filter", () => {
  for (const selector of [".profile-field", ".profile-field:focus", ".glass-field", ".glass-field:focus"]) {
    assert.doesNotMatch(ruleBody(selector), /backdrop-filter/, `${selector} must not use backdrop-filter`);
  }
});

test("frosted glass switches off while a field has focus", () => {
  assert.match(css, /html:has\(input:focus, textarea:focus\) \*[\s\S]*?backdrop-filter: none !important/);
});

test("fields stay selectable so typing and paste work", () => {
  assert.match(css, /input,\s*textarea \{[^}]*user-select: text/);
});

test("the page itself doesn't set touch-action", () => {
  const rootRule = css.slice(css.indexOf("html,\nbody {"), css.indexOf("}", css.indexOf("html,\nbody {")));
  assert.doesNotMatch(rootRule, /touch-action/);
});

test("pop-up backdrops and sheets aren't blurred", () => {
  for (const { file, text } of sources) {
    for (const [className] of text.matchAll(/className="[^"]*"/g)) {
      const isScrim = /absolute inset-0 bg-slate-950/.test(className);
      const isSheet = /\bsheet-up\b/.test(className);
      if (isScrim || isSheet) assert.doesNotMatch(className, /backdrop-blur/, `${file}: ${className}`);
    }
  }
});

test("text fields are never placed inside a blurred element by class", () => {
  // A field's own class must not blur, and glass-card wrappers holding fields drop their blur.
  for (const { file, text } of sources) {
    for (const match of text.matchAll(/<(input|textarea)\b[^>]*className=(?:"([^"]*)"|\{`([^`]*)`\})/g)) {
      const className = match[2] ?? match[3] ?? "";
      assert.doesNotMatch(className, /backdrop-blur|glass-(btn|card|ghost)/, `${file}: ${className}`);
    }
  }
  assert.match(css, /\.glass-card:has\(input, textarea\) \{[^}]*backdrop-filter: none/);
});
