# Content you can edit

## `place-photos.csv` — photos for the built-in places

One row per built-in place. Open it in Excel, Numbers or Google Sheets, edit, and save
as CSV (UTF-8). The app reads it directly; no code changes needed.

| Column | What it is |
| --- | --- |
| `id` | The place's ID. **Don't change it** — it links the row to the place. |
| `country` | Two-letter country code (for sorting only). |
| `name` / `name_zh` | The place's name, for your reference (changing it here doesn't rename the place). |
| `photo_url` | The photo the app shows. |
| `credit_url` | The photo's source page, listed under "图片来源 / Photo credits" in the app's privacy note. Leave empty for your own photos. |

### Replacing a photo

- **With an image on the web:** paste its direct link (ending in `.jpg`, `.png`, `.webp`…)
  into `photo_url`, and put the page where you found it into `credit_url`.
- **With your own photo:** copy the file into `public/places/` (for example
  `public/places/eiffel-tower.jpg`) and set `photo_url` to `/places/eiffel-tower.jpg`.
  Use `credit_url` if the photo needs a credit, or leave it empty for your own.

Only use photos you're allowed to use. The current ones come from Wikimedia Commons,
which is why each row links back to the photo's page there.

If a place has no row (or an empty `photo_url`), the app shows a coloured icon instead.

## Place text

The names, descriptions and tips for built-in places are in `app/examples.ts`
(and the French originals in `app/page.tsx`).

## christmas.csv (Christmas special)

One row per entry; open it in a spreadsheet. Each row needs `city` / `city_zh` (shown on the card) and `country` (ISO code such as `FR`, `AT`, `FI`, from the list in `app/sharing.ts`). The list is filtered by country; a new country appears in the filter on its own.

- `type`: `market` (市集), `show` (演出), `free` (免费活动)
- `startDate`, `endDate`: `yyyy-mm-dd`, or leave empty when unknown. Don't guess.
- `closedDates`: days inside the range when it is shut, e.g. `2026-12-25` (separate several with `;`)
- `openingHours`, `priceNote`, `address`, `mapUrl`, `noteEn`: leave empty when unknown
- `price`: `free`, `paid` or `unknown`
- `officialUrl` (https) and `lastVerified` (`yyyy-mm-dd`) are required; rows without them are skipped
- `verified`: `true` only after checking against the official page; otherwise `false`, and the app shows 待核实
- `photo`: an image from the official source page, saved in `public/christmas/` (e.g. `/christmas/aix-marche-noel.jpg`); `photoCredit`: the © line shown on the card

The on/off switch is `christmasSpecial` in `app/christmas.ts` (`enabled`, and `hideAfter`, after which it hides itself).
