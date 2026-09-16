# EuroTour France

EuroTour France is a mobile-first travel companion for exchange students in France. It is built around a simple idea: students do not just need a list of famous places. They need to know what is nearby, what is affordable, what works on a rainy Tuesday, and what is worth saving for the weekend.

The app helps exchange students discover student-friendly places across French cities, save ideas into practical lists, check in at places they have visited, and build a small travel profile along the way.

## What It Does

- Starts with a smooth onboarding flow for name, exchange school, exchange city, and interests
- Recommends places based on the student's exchange city
- Supports bilingual UI in English and Chinese
- Lets students search by city, category, and practical student scenarios
- Adds quick filters such as free, student deal, rainy day, weekend, and near school
- Shows student-focused place details: estimated cost, best visit length, booking tips, and transport advice
- Opens places directly in Google Maps
- Saves places into grouped lists: want to go, weekend plan, near school, and been there
- Supports check-ins for places already visited
- Includes profile achievements, travel titles, weekly quests, and progress tracking
- Keeps the experience browse-first, with account-style actions only when saving personal activity

## Why This Exists

Exchange students often explore a city in small gaps between classes, grocery runs, paperwork, and weekend train plans. EuroTour France is designed for that rhythm.

It focuses on questions like:

- What can I do near my exchange city?
- Is this place student-budget friendly?
- Is it better for a rainy day or a weekend?
- Do I need to book ahead?
- Can I save this into an actual plan instead of losing it in screenshots?

## Screens And Flows

- `Onboarding`: one question per screen, with smooth step transitions
- `Home`: personalized recommendations based on exchange city
- `Search`: keyword search, city filters, category filters, and student scenario filters
- `Saved`: grouped travel lists for planning
- `Detail`: place summary, Google Maps link, check-in, list actions, and student practical info
- `Profile`: exchange identity, achievements, quests, check-ins, and progress

## Tech Stack

- React 19
- Vinext
- Vite
- Tailwind CSS
- Cloudflare-ready project shape
- Drizzle-ready database scaffolding
- Google Places proxy routes prepared for future API integration

## Getting Started

```bash
npm install
npm run dev
```

Then open:

```bash
http://localhost:3000
```

## Useful Commands

```bash
npm run dev
npm run lint
npm run build
npm test
```

## Google Places Setup

The app includes API route scaffolding for Google Places search, details, and photos.

Create a local `.env` file from the example:

```bash
cp .env.example .env
```

Then add:

```bash
GOOGLE_PLACES_API_KEY=your_key_here
```

The current prototype also works with local curated place data, so a Google key is optional during early UI development.

## Project Structure

```text
app/
  page.tsx                    Main app experience
  api/google-places/          Google Places proxy routes
docs/
  google-places.md            API setup notes
db/
  schema.ts                   Database schema starting point
tests/
  rendered-html.test.mjs      Basic render verification
```

## Product Direction

Planned next steps:

- Real authentication for saving personal activity
- Persistent saved lists, check-ins, reviews, and profile progress
- Google Places-backed live search and photos
- School-aware nearby recommendations
- Lightweight route planning for weekend trips
- More structured student reviews, including budget, queue time, and booking advice

## License

This is currently a student project prototype. Add a license before distributing or accepting external contributions.
