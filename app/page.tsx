"use client";

/* eslint-disable @next/next/no-img-element */
import { createPortal } from "react-dom";
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  aspectsForCategory,
  countries,
  countryName,
  limits,
  normalizeCategory,
  popularCountries,
  spotCategories,
  type AspectRatings,
  type CountryCode,
  type RatingAspect,
  type ReviewStats,
  type SharedReply,
  type SharedReview,
  type SharedSpot,
  type SpotCategory,
} from "./sharing";
import { chineseNames, europeExamples } from "./examples";
import { placeImages } from "./place-images";
import { localizeCity, registerCityNames } from "./cities";
import { cityCoords } from "./city-coords";
import { europeMapShapes, europeMapViewBox } from "./europe-map";
import { popularSights, sightName, sightNameZh } from "./popular-places";
import { ChristmasBanner, ChristmasPage, showChristmas } from "./christmas-page";
import { loadGsap, useBatchReveal } from "./batch-reveal";
import { isMorphing, morphPhoto, pageChanging, rememberTaps, returnPhoto, tappedPhoto } from "./photo-morph";
import { TransferSheet } from "./transfer-sheet";
import { PosterSheet } from "./poster-sheet";
import type { PosterData } from "./poster-canvas";
import { enableOffline } from "./offline";
import { boardColumns, WhereNextBoard, WhereNextTile, type NextCity } from "./where-next";
import type { ReplayData, ReplayStop } from "./replay-film";

// The replay brings its own world map, so it loads once the app is up rather than with it.
const loadReplayPlayer = () => import("./replay-player");
const ReplayPlayer = lazy(() => loadReplayPlayer().then((module) => ({ default: module.ReplayPlayer })));

type Page = "home" | "feed" | "search" | "trips" | "tripEdit" | "saved" | "detail" | "share" | "profile" | "country" | "myReviews" | "christmas";
type Lang = "en" | "zh";
type SavedListId = "want" | "weekend" | "nearSchool" | "visited";
type LoadStatus = "loading" | "ready" | "error";
type PageTransition = "fade" | "expand" | "slide" | "back";

// 0 = bottom-nav tabs, deeper pages stack on top of them.
const pageDepth: Record<Page, number> = { home: 0, feed: 0, search: 1, trips: 0, saved: 0, profile: 0, country: 1, myReviews: 1, detail: 2, share: 2, tripEdit: 1, christmas: 1 };

type Place = {
  id: string;
  name: string;
  city: string;
  country: string;
  category: SpotCategory;
  area: string;
  image?: string;
  // Where the photo comes from (shown as a small "photo source" link).
  imageCredit?: string;
  // Chinese name shown under the original name; built-in places only.
  nameZh?: string;
  tags: string[];
  price: string;
  summary: string;
  address: string;
  hours: string;
  tip: string;
  studentDeal?: string;
  // The student's own category name when they picked "Other".
  categoryLabel?: string;
  // URL of the sharer's profile photo, for shared places.
  authorAvatar?: string;
  // A themed collection the sharer put it in.
  collection?: string;
  // "private": added by this student only for themselves; lives in this browser.
  source: "example" | "shared" | "private";
  author?: string;
  visitedMonth?: string;
  createdAt?: string;
};

// A private journal entry. Lives only in this browser, like saved places.
type Trip = {
  id: string;
  country: string;
  city: string;
  month: string;
  placeIds: string[];
  customPlaces: string[];
  thoughts: string;
  // Optional 1-5 rating of the whole trip; 0 means not rated.
  rating?: number;
  createdAt: string;
};

type CityPicks = { on: string[]; off: string[] };

type ShareDraft = { country: CountryCode; city: string; name: string };

type StoredState = {
  onboarded: boolean;
  lang: Lang;
  profileName: string;
  exchangeSchool: string;
  exchangeCity: string;
  wishCountries: string[];
  savedLists: Record<SavedListId, string[]>;
  visited: string[];
  myReviewIds: string[];
  mySpotIds: string[];
  visitedCountries: string[];
  // Per country: cities you lit up yourself (on), and ones from your records you switched off.
  visitedCities: Record<string, CityPicks>;
  trips: Trip[];
  avatar: string;
};

// Hand-written French places kept as examples until students share their own. Not verified.
const seedPlaces: Omit<Place, "country" | "source" | "category">[] = [
  {
    id: "orsay",
    name: "Musée d'Orsay",
    city: "Paris",
    area: "7th Arrondissement",
    tags: ["Art", "Museum"],
    price: "Free under 26 EU",
    summary:
      "A luminous former railway station filled with Impressionist masterpieces. Go before noon on weekdays, start from the top floor, and keep two hours free for the clock view.",
    address: "1 Rue de la Légion d'Honneur, 75007 Paris",
    hours: "Tue-Sun 09:30-18:00, late night Thu",
    tip: "Reserve online and bring student ID.",
  },
  {
    id: "buttes",
    name: "Parc des Buttes-Chaumont",
    city: "Paris",
    area: "19th Arrondissement",
    tags: ["Nature", "Photo Spot", "Free"],
    price: "Free Entry",
    summary:
      "A hilly park with lake views, bridges, and one of the best sunset picnic spots in Paris. It feels local, roomy, and much less scripted than the central parks.",
    address: "1 Rue Botzaris, 75019 Paris",
    hours: "Daily 07:00-21:00",
    tip: "Bring snacks from Belleville.",
  },
  {
    id: "traboules",
    name: "Traboules of Lyon",
    city: "Lyon",
    area: "Vieux Lyon",
    tags: ["History", "Architecture"],
    price: "Self-guided",
    summary:
      "Secret passageways crossing old Lyon courtyards and staircases. Perfect for a rainy afternoon and a short weekend trip by TGV from Paris.",
    address: "Vieux Lyon, 69005 Lyon",
    hours: "Best in daylight hours",
    tip: "Use a mapped route; some doors close early.",
  },
  {
    id: "calanques",
    name: "Calanques National Park",
    city: "Marseille",
    area: "Cassis route",
    tags: ["Nature", "Weekend Trip", "Budget"],
    price: "Train + bus",
    summary:
      "Turquoise cliffs and hiking trails near Marseille. Start early, check fire-risk closures, and pack water because the best coves have few shops.",
    address: "Parc national des Calanques, Marseille",
    hours: "Access varies by season",
    tip: "Check closures before leaving.",
  },
  {
    id: "shakespeare",
    name: "Shakespeare and Company",
    city: "Paris",
    area: "Latin Quarter",
    tags: ["Books", "Photo Spot", "Classic"],
    price: "Free to browse",
    summary:
      "A tiny English-language bookshop with old-world charm near Notre-Dame. Go early if you want quiet browsing and skip peak weekend queues.",
    address: "37 Rue de la Bûcherie, 75005 Paris",
    hours: "Daily 10:00-20:00",
    tip: "Photos are best outside.",
  },
  {
    id: "charite",
    name: "La Vieille Charité",
    city: "Marseille",
    area: "Le Panier",
    tags: ["Museum", "Architecture"],
    price: "Student discounts",
    summary:
      "A calm courtyard and museum complex in Marseille's oldest neighborhood. It is a good quiet reset after the port and pairs well with Le Panier cafés.",
    address: "2 Rue de la Charité, 13002 Marseille",
    hours: "Tue-Sun 09:00-18:00",
    tip: "Combine with Le Panier walk.",
  },
  {
    id: "louvre",
    name: "Louvre Museum",
    city: "Paris",
    area: "1st Arrondissement",
    tags: ["Art", "Museum", "Classic"],
    price: "Free under 26 EU",
    summary:
      "The essential Paris museum, but best treated as a focused visit. Pick one wing, book a timed slot, and avoid trying to see everything in one afternoon.",
    address: "Rue de Rivoli, 75001 Paris",
    hours: "Mon, Wed-Sun 09:00-18:00, late night Fri",
    tip: "Enter through Carrousel du Louvre when the pyramid queue is long.",
  },
  {
    id: "pompidou",
    name: "Centre Pompidou",
    city: "Paris",
    area: "Beaubourg",
    tags: ["Art", "Museum", "Modern"],
    price: "Student discounts",
    summary:
      "A bold modern art center with city views from the escalators. Good for contemporary exhibitions and an easy stop before dinner in Le Marais.",
    address: "Place Georges-Pompidou, 75004 Paris",
    hours: "Wed-Mon 11:00-21:00",
    tip: "Check temporary exhibitions before choosing your ticket.",
  },
  {
    id: "bouchon",
    name: "Bouchon Lyonnais",
    city: "Lyon",
    area: "Presqu'île",
    tags: ["Food", "Classic", "Budget"],
    price: "Lunch menu deals",
    summary:
      "Traditional Lyon food is filling, social, and usually best at lunch. Look for small menus and local crowds instead of picture-heavy tourist boards.",
    address: "Presqu'île, 69002 Lyon",
    hours: "Lunch and dinner, varies by restaurant",
    tip: "Reserve for dinner; lunch is easier on a student budget.",
  },
  {
    id: "confluence",
    name: "Musée des Confluences",
    city: "Lyon",
    area: "Confluence",
    tags: ["Museum", "Architecture", "Science"],
    price: "Student discounts",
    summary:
      "A science and anthropology museum in a striking riverside building. It pairs well with a walk around the redeveloped Confluence district.",
    address: "86 Quai Perrache, 69002 Lyon",
    hours: "Tue-Sun 10:30-18:30",
    tip: "Go near sunset for the best river views outside.",
  },
  {
    id: "mucem",
    name: "Mucem",
    city: "Marseille",
    area: "Vieux-Port",
    tags: ["Museum", "Architecture", "Sea View"],
    price: "Student discounts",
    summary:
      "A Mediterranean culture museum connected to Fort Saint-Jean by a footbridge. The rooftop and sea-facing paths are worth visiting even on a short trip.",
    address: "1 Esplanade J4, 13002 Marseille",
    hours: "Wed-Mon 10:00-18:00",
    tip: "Walk there from Vieux-Port for the nicest approach.",
  },
  {
    id: "vieux-nice",
    name: "Vieux Nice",
    city: "Nice",
    area: "Old Town",
    tags: ["Food", "Photo Spot"],
    price: "Free to wander",
    summary:
      "Narrow lanes, gelato, socca stands, and colorful facades close to the beach. It is an easy first walk when arriving in Nice.",
    address: "Vieux Nice, 06300 Nice",
    hours: "Best from morning to early evening",
    tip: "Try socca near Cours Saleya before the stalls close.",
  },
  {
    id: "promenade",
    name: "Promenade des Anglais",
    city: "Nice",
    area: "Seafront",
    tags: ["Nature", "Free", "Photo Spot"],
    price: "Free",
    summary:
      "A long seaside walk for sunset, running, or a cheap reset after classes. The light is strongest near golden hour.",
    address: "Promenade des Anglais, 06000 Nice",
    hours: "Always open",
    tip: "Bring a jacket in winter; the sea wind can be sharp.",
  },
  {
    id: "petite-france",
    name: "La Petite France",
    city: "Strasbourg",
    area: "Grande Île",
    tags: ["History", "Photo Spot"],
    price: "Free",
    summary:
      "Canals, half-timbered houses, and bridges that make Strasbourg feel different from the rest of France. Very walkable for a day trip.",
    address: "La Petite France, 67000 Strasbourg",
    hours: "Always open",
    tip: "Morning is calmer before tour groups arrive.",
  },
  {
    id: "strasbourg-cathedral",
    name: "Strasbourg Cathedral",
    city: "Strasbourg",
    area: "City Center",
    tags: ["Architecture", "History", "Classic"],
    price: "Free entry",
    summary:
      "A dramatic Gothic cathedral at the center of Strasbourg. The surrounding streets are full of affordable bakeries and student-friendly cafés.",
    address: "Place de la Cathédrale, 67000 Strasbourg",
    hours: "Daily, hours vary",
    tip: "Check the astronomical clock schedule before going.",
  },
  {
    id: "cite-vin",
    name: "Cité du Vin",
    city: "Bordeaux",
    area: "Bassins à Flot",
    tags: ["Museum", "Architecture", "Food"],
    price: "Student discounts",
    summary:
      "A wine culture museum with immersive exhibits and a viewpoint over Bordeaux. Interesting even if you are more into design and culture than wine.",
    address: "134 Quai de Bacalan, 33300 Bordeaux",
    hours: "Daily 10:00-18:00, varies by season",
    tip: "Take tram B and combine with the riverfront walk.",
  },
  {
    id: "darwin",
    name: "Darwin Ecosystem",
    city: "Bordeaux",
    area: "Right Bank",
    tags: ["Food", "Art"],
    price: "Free to enter",
    summary:
      "A creative campus with street art, cafés, events, and a skate vibe. It is a good low-pressure place to hang out with friends.",
    address: "87 Quai des Queyries, 33100 Bordeaux",
    hours: "Daily, venue hours vary",
    tip: "Check event listings before crossing the river.",
  },
];

const seedCategories: Record<string, SpotCategory> = {
  orsay: "Museum",
  buttes: "Nature",
  traboules: "City Walk",
  calanques: "Nature",
  shakespeare: "Landmark",
  charite: "Museum",
  louvre: "Museum",
  pompidou: "Museum",
  bouchon: "City Walk",
  confluence: "Museum",
  mucem: "Museum",
  "vieux-nice": "City Walk",
  promenade: "City Walk",
  "petite-france": "City Walk",
  "strasbourg-cathedral": "Landmark",
  "cite-vin": "Museum",
  darwin: "City Walk",
};

const examplePlaces: Place[] = [
  ...seedPlaces.map((place): Place => ({ ...place, country: "FR", category: seedCategories[place.id] ?? "City Walk", source: "example" })),
  ...europeExamples.map(
    (place): Place => ({
      id: place.id,
      name: place.name,
      city: place.city.en,
      country: place.country,
      category: place.category,
      area: countryName(place.country, "en"),
      tags: place.tags,
      price: place.price.en,
      summary: place.summary.en,
      address: "",
      hours: "",
      tip: place.tip.en,
      source: "example",
    }),
  ),
].map((place) => ({ ...place, image: placeImages[place.id]?.src, imageCredit: placeImages[place.id]?.credit, nameZh: chineseNames[place.id] }));
registerCityNames(europeExamples.map((place) => place.city));

// A share without a Chinese name may still be a place we know, e.g. "Big Ben" -> 大本钟.
function knownChineseName(name: string) {
  const key = name.trim().toLowerCase();
  const example = europeExamples.find((place) => place.name.toLowerCase() === key);
  return (example && chineseNames[example.id]) ?? sightNameZh(name.trim()) ?? "";
}

function sharedSpotToPlace(spot: SharedSpot): Place {
  return {
    id: spot.id,
    name: spot.name,
    nameZh: spot.nameZh || knownChineseName(spot.name) || undefined,
    city: spot.city,
    country: spot.country,
    category: normalizeCategory(spot.category),
    categoryLabel: spot.categoryLabel || undefined,
    authorAvatar: spot.authorAvatar || undefined,
    collection: spot.collection || undefined,
    area: countryName(spot.country, "en"),
    tags: spot.tags,
    price: spot.cost,
    summary: spot.tip,
    address: spot.address,
    hours: "",
    tip: "",
    studentDeal: spot.studentDeal,
    source: "shared",
    author: spot.author,
    visitedMonth: spot.visitedMonth,
    createdAt: spot.createdAt,
    image: spot.image || undefined,
    imageCredit: spot.imageFile ? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(spot.imageFile)}` : undefined,
  };
}

// Common exchange cities across Europe, for the "where's your exchange" picker and "use my location".
const exchangeCities: { name: string; country: CountryCode; lat: number; lng: number }[] = [
  { name: "Aix-en-Provence", country: "FR", lat: 43.5297, lng: 5.4474 },
  { name: "Paris", country: "FR", lat: 48.8566, lng: 2.3522 },
  { name: "Lyon", country: "FR", lat: 45.764, lng: 4.8357 },
  { name: "Marseille", country: "FR", lat: 43.2965, lng: 5.3698 },
  { name: "Nice", country: "FR", lat: 43.7102, lng: 7.262 },
  { name: "Strasbourg", country: "FR", lat: 48.5734, lng: 7.7521 },
  { name: "Bordeaux", country: "FR", lat: 44.8378, lng: -0.5792 },
  { name: "Toulouse", country: "FR", lat: 43.6047, lng: 1.4442 },
  { name: "Montpellier", country: "FR", lat: 43.6108, lng: 3.8767 },
  { name: "Lille", country: "FR", lat: 50.6292, lng: 3.0573 },
  { name: "Grenoble", country: "FR", lat: 45.1885, lng: 5.7245 },
  { name: "Nantes", country: "FR", lat: 47.2184, lng: -1.5536 },
  { name: "Rennes", country: "FR", lat: 48.1173, lng: -1.6778 },
  { name: "Dijon", country: "FR", lat: 47.322, lng: 5.0415 },
  { name: "Reims", country: "FR", lat: 49.2583, lng: 4.0317 },
  { name: "Berlin", country: "DE", lat: 52.52, lng: 13.405 },
  { name: "Munich", country: "DE", lat: 48.1351, lng: 11.582 },
  { name: "Hamburg", country: "DE", lat: 53.5511, lng: 9.9937 },
  { name: "Frankfurt", country: "DE", lat: 50.1109, lng: 8.6821 },
  { name: "Heidelberg", country: "DE", lat: 49.3988, lng: 8.6724 },
  { name: "Cologne", country: "DE", lat: 50.9375, lng: 6.9603 },
  { name: "Stuttgart", country: "DE", lat: 48.7758, lng: 9.1829 },
  { name: "Düsseldorf", country: "DE", lat: 51.2277, lng: 6.7735 },
  { name: "Leipzig", country: "DE", lat: 51.3397, lng: 12.3731 },
  { name: "Dresden", country: "DE", lat: 51.0504, lng: 13.7373 },
  { name: "Freiburg", country: "DE", lat: 47.999, lng: 7.8421 },
  { name: "Aachen", country: "DE", lat: 50.7753, lng: 6.0839 },
  { name: "Göttingen", country: "DE", lat: 51.5413, lng: 9.9158 },
  { name: "Münster", country: "DE", lat: 51.9607, lng: 7.6261 },
  { name: "Milan", country: "IT", lat: 45.4642, lng: 9.19 },
  { name: "Rome", country: "IT", lat: 41.9028, lng: 12.4964 },
  { name: "Bologna", country: "IT", lat: 44.4949, lng: 11.3426 },
  { name: "Turin", country: "IT", lat: 45.0703, lng: 7.6869 },
  { name: "Florence", country: "IT", lat: 43.7696, lng: 11.2558 },
  { name: "Naples", country: "IT", lat: 40.8518, lng: 14.2681 },
  { name: "Padua", country: "IT", lat: 45.4064, lng: 11.8768 },
  { name: "Venice", country: "IT", lat: 45.4408, lng: 12.3155 },
  { name: "Pisa", country: "IT", lat: 43.7228, lng: 10.4017 },
  { name: "Genoa", country: "IT", lat: 44.4056, lng: 8.9463 },
  { name: "Siena", country: "IT", lat: 43.3188, lng: 11.3308 },
  { name: "Trento", country: "IT", lat: 46.0748, lng: 11.1217 },
  { name: "Madrid", country: "ES", lat: 40.4168, lng: -3.7038 },
  { name: "Barcelona", country: "ES", lat: 41.3874, lng: 2.1686 },
  { name: "Valencia", country: "ES", lat: 39.4699, lng: -0.3763 },
  { name: "Seville", country: "ES", lat: 37.3891, lng: -5.9845 },
  { name: "Granada", country: "ES", lat: 37.1773, lng: -3.5986 },
  { name: "Salamanca", country: "ES", lat: 40.9701, lng: -5.6635 },
  { name: "Bilbao", country: "ES", lat: 43.263, lng: -2.935 },
  { name: "Málaga", country: "ES", lat: 36.7213, lng: -4.4214 },
  { name: "Zaragoza", country: "ES", lat: 41.6488, lng: -0.8891 },
  { name: "Santiago de Compostela", country: "ES", lat: 42.8782, lng: -8.5448 },
  { name: "Lisbon", country: "PT", lat: 38.7223, lng: -9.1393 },
  { name: "Porto", country: "PT", lat: 41.1579, lng: -8.6291 },
  { name: "Coimbra", country: "PT", lat: 40.2033, lng: -8.4103 },
  { name: "Braga", country: "PT", lat: 41.5454, lng: -8.4265 },
  { name: "Amsterdam", country: "NL", lat: 52.3676, lng: 4.9041 },
  { name: "Rotterdam", country: "NL", lat: 51.9244, lng: 4.4777 },
  { name: "Utrecht", country: "NL", lat: 52.0907, lng: 5.1214 },
  { name: "Leiden", country: "NL", lat: 52.1601, lng: 4.497 },
  { name: "Groningen", country: "NL", lat: 53.2194, lng: 6.5665 },
  { name: "Maastricht", country: "NL", lat: 50.8514, lng: 5.691 },
  { name: "Eindhoven", country: "NL", lat: 51.4416, lng: 5.4697 },
  { name: "Delft", country: "NL", lat: 52.0116, lng: 4.3571 },
  { name: "Brussels", country: "BE", lat: 50.8503, lng: 4.3517 },
  { name: "Ghent", country: "BE", lat: 51.0543, lng: 3.7174 },
  { name: "Leuven", country: "BE", lat: 50.8798, lng: 4.7005 },
  { name: "Antwerp", country: "BE", lat: 51.2194, lng: 4.4025 },
  { name: "Liège", country: "BE", lat: 50.6326, lng: 5.5797 },
  { name: "Zurich", country: "CH", lat: 47.3769, lng: 8.5417 },
  { name: "Geneva", country: "CH", lat: 46.2044, lng: 6.1432 },
  { name: "Lausanne", country: "CH", lat: 46.5197, lng: 6.6323 },
  { name: "Basel", country: "CH", lat: 47.5596, lng: 7.5886 },
  { name: "Bern", country: "CH", lat: 46.948, lng: 7.4474 },
  { name: "St. Gallen", country: "CH", lat: 47.4245, lng: 9.3767 },
  { name: "London", country: "GB", lat: 51.5072, lng: -0.1276 },
  { name: "Edinburgh", country: "GB", lat: 55.9533, lng: -3.1883 },
  { name: "Manchester", country: "GB", lat: 53.4808, lng: -2.2426 },
  { name: "Glasgow", country: "GB", lat: 55.8642, lng: -4.2518 },
  { name: "Oxford", country: "GB", lat: 51.752, lng: -1.2577 },
  { name: "Cambridge", country: "GB", lat: 52.2053, lng: 0.1218 },
  { name: "Bristol", country: "GB", lat: 51.4545, lng: -2.5879 },
  { name: "Vienna", country: "AT", lat: 48.2082, lng: 16.3738 },
  { name: "Graz", country: "AT", lat: 47.0707, lng: 15.4395 },
  { name: "Innsbruck", country: "AT", lat: 47.2692, lng: 11.4041 },
  { name: "Salzburg", country: "AT", lat: 47.8095, lng: 13.055 },
  { name: "Linz", country: "AT", lat: 48.3069, lng: 14.2858 },
  { name: "Prague", country: "CZ", lat: 50.0755, lng: 14.4378 },
  { name: "Brno", country: "CZ", lat: 49.1951, lng: 16.6068 },
  { name: "Budapest", country: "HU", lat: 47.4979, lng: 19.0402 },
  { name: "Debrecen", country: "HU", lat: 47.5316, lng: 21.6273 },
  { name: "Szeged", country: "HU", lat: 46.253, lng: 20.1414 },
  { name: "Warsaw", country: "PL", lat: 52.2297, lng: 21.0122 },
  { name: "Kraków", country: "PL", lat: 50.0647, lng: 19.945 },
  { name: "Wrocław", country: "PL", lat: 51.1079, lng: 17.0385 },
  { name: "Gdańsk", country: "PL", lat: 54.352, lng: 18.6466 },
  { name: "Poznań", country: "PL", lat: 52.4064, lng: 16.9252 },
  { name: "Athens", country: "GR", lat: 37.9838, lng: 23.7275 },
  { name: "Thessaloniki", country: "GR", lat: 40.6401, lng: 22.9444 },
  { name: "Zagreb", country: "HR", lat: 45.815, lng: 15.9819 },
  { name: "Split", country: "HR", lat: 43.5081, lng: 16.4402 },
  { name: "Copenhagen", country: "DK", lat: 55.6761, lng: 12.5683 },
  { name: "Aarhus", country: "DK", lat: 56.1629, lng: 10.2039 },
  { name: "Stockholm", country: "SE", lat: 59.3293, lng: 18.0686 },
  { name: "Uppsala", country: "SE", lat: 59.8586, lng: 17.6389 },
  { name: "Lund", country: "SE", lat: 55.7047, lng: 13.191 },
  { name: "Gothenburg", country: "SE", lat: 57.7089, lng: 11.9746 },
  { name: "Oslo", country: "NO", lat: 59.9139, lng: 10.7522 },
  { name: "Bergen", country: "NO", lat: 60.3913, lng: 5.3221 },
  { name: "Trondheim", country: "NO", lat: 63.4305, lng: 10.3951 },
  { name: "Helsinki", country: "FI", lat: 60.1699, lng: 24.9384 },
  { name: "Tampere", country: "FI", lat: 61.4978, lng: 23.761 },
  { name: "Turku", country: "FI", lat: 60.4518, lng: 22.2666 },
  { name: "Reykjavík", country: "IS", lat: 64.1466, lng: -21.9426 },
  { name: "Valletta", country: "MT", lat: 35.8989, lng: 14.5146 },
  { name: "Ljubljana", country: "SI", lat: 46.0569, lng: 14.5058 },
  { name: "Bratislava", country: "SK", lat: 48.1486, lng: 17.1077 },
  { name: "Sofia", country: "BG", lat: 42.6977, lng: 23.3219 },
  { name: "Bucharest", country: "RO", lat: 44.4268, lng: 26.1025 },
  { name: "Cluj-Napoca", country: "RO", lat: 46.7712, lng: 23.6236 },
  { name: "Tallinn", country: "EE", lat: 59.437, lng: 24.7536 },
  { name: "Tartu", country: "EE", lat: 58.378, lng: 26.729 },
  { name: "Riga", country: "LV", lat: 56.9496, lng: 24.1052 },
  { name: "Vilnius", country: "LT", lat: 54.6872, lng: 25.2797 },
  { name: "Kaunas", country: "LT", lat: 54.8985, lng: 23.9036 },
  { name: "Luxembourg City", country: "LU", lat: 49.6116, lng: 6.1319 },
  { name: "Dublin", country: "IE", lat: 53.3498, lng: -6.2603 },
  { name: "Cork", country: "IE", lat: 51.8985, lng: -8.4756 },
  { name: "Galway", country: "IE", lat: 53.2707, lng: -9.0568 },
  { name: "Istanbul", country: "TR", lat: 41.0082, lng: 28.9784 },
  { name: "Ankara", country: "TR", lat: 39.9334, lng: 32.8597 },
  { name: "Izmir", country: "TR", lat: 38.4237, lng: 27.1428 },
];

// Cities people typed in themselves because theirs wasn't listed. Kept in this browser,
// next to the rest of the profile.
const customCitiesKey = "eurotour:custom-cities";
type ExchangeCity = { name: string; country: string };

function customExchangeCities(): ExchangeCity[] {
  if (typeof window === "undefined") return [];
  try {
    const saved = JSON.parse(window.localStorage.getItem(customCitiesKey) ?? "[]");
    return Array.isArray(saved) ? saved.filter((city) => typeof city?.name === "string" && typeof city?.country === "string") : [];
  } catch {
    return [];
  }
}

function allExchangeCities(): ExchangeCity[] {
  return [...exchangeCities, ...customExchangeCities()];
}

const copy = {
  en: {
    exchangeCity: "Your city",
    onboardingTitle: "Set up your exchange in Europe",
    yourName: "My name",
    nameQuestion: "What should we call you?",
    schoolPlaceholder: "Your exchange school",
    cityQuestion: "Which city do you live in?",
    wishQuestion: "Which countries do you want to explore?",
    next: "Next",
    back: "Back",
    startExploring: "Start exploring",
    skipForNow: "Skip for now",
    moreCities: "More",
    useLocation: "Use my location",
    locating: "Locating...",
    locationUnavailable: "Could not access your location",
    homeSearch: "Search museums, cafés, viewpoints...",
    weekend: "For your weekend",
    nearExchange: "Near my exchange city",
    seeAll: "See all",
    popular: "Popular among students",
    searchPlaceholder: "Search",
    allCities: "All",
    results: "results",
    spots: "spots",
    noResults: "No places found",
    showMoreResults: "Show more ({n} left)",
    collapseResults: "Collapse",
    noResultsHint: "Try another keyword, city, or category.",
    reviewOne: "review",
    reviewMany: "reviews",
    publicNotice: "Everyone using the app can see what you post. Please don't include personal details.",
    beFirstReview: "Been here? Be the first to leave a tip.",
    loadingReviews: "Loading reviews...",
    loadFailed: "Couldn't load. Check your connection.",
    retry: "Retry",
    whyGo: "Why students go",
    address: "Address",
    openMap: "Open map",
    openingHours: "Opening hours",
    notes: "Reviews",
    latest: "Latest",
    writeReview: "Write a review",
    writeReviewTitle: "Write Review",
    realTip: "Share a real student tip",
    yourExperience: "My experience",
    reviewPlaceholder: "What surprised you? Any tips for students?",
    addTags: "Add quick tags",
    publish: "Publish review",
    profile: "Profile",
    language: "Language",
    languageHint: "Switch the whole app language",
    editProfile: "Edit profile",
    displayName: "Display name",
    exchangeSchool: "Exchange school",
    exchangeCityLabel: "Your city",
    saveChanges: "Save changes",
    changeAvatar: "Tap to change photo",
    removeAvatar: "Remove photo",
    avatarFailed: "Couldn't use that image. Try another one.",
    schoolOptional: "Exchange school (optional)",
    savedList: "Saved places",
    emptyVisited: "Nothing checked in yet",
    exportAll: "Export to Google Maps",
    exportCountry: "Export this country",
    viewMode: "View",
    viewCards: "Cards",
    viewList: "List",
    planRoute: "Route",
    routeLimit: "Google Maps routes take up to {n} stops, so the first {n} are used.",
    exportTitle: "File downloaded",
    exportCount: "{n} places, ready for Google My Maps",
    exportStep1: "On a computer, open Google My Maps and create a new map (phones can't import).",
    exportStep2: "Click “Import” and choose the file you just downloaded.",
    exportStep3: "Use the “Address” column for positions and “Name” for titles. The map then shows up under Saved in the Google Maps app.",
    openMyMaps: "Open My Maps",
    cityRoute: "Route this city",
    removedFromSaved: "Removed {name}",
    undo: "Undo",
    emptyVisitedHint: "Been somewhere? Open the place and tap the check-in icon at the top right.",
    emptySaved: "No saved places yet",
    emptySavedHint: "Tap the heart on a place to keep it here.",
    emptyList: "This list is empty",
    emptyListHint: "Save places from Home or Search to build it.",
    allSaved: "All saved",
    wantToGo: "Want to go",
    weekendPlan: "Weekend plan",
    nearSchool: "Near school",
    beenThere: "Been there",
    addToList: "Add to list",
    checkIn: "Check in",
    checkedIn: "Checked in",
    checkedInToast: "Checked in. Nice one!",
    loadingPlaces: "Finding student-friendly places",
    loadingHint: "Gathering tips from other students...",
    saved: "Saved",
    reviews: "Reviews",
    cities: "Cities",
    checkIns: "Check-ins",
    travelLevel: "Travel level",
    nextTitle: "Next title",
    badgeWall: "Honor titles",
    statCountries: "Countries",
    report: "Report",
    reportPlace: "Report this place",
    reportTitle: "Report this",
    reportReasons: { wrong: "Wrong info", spam: "Spam or ads", offensive: "Offensive", other: "Something else" },
    reportSend: "Send",
    reportSending: "Sending…",
    reportThanks: "Got it, thank you. We'll take a look.",
    reportFailed: "Couldn't send that. Please try again in a bit.",
    feedbackTitle: "Send feedback",
    feedbackThanks: "Thanks! Every message gets read.",
    privacyTitle: "Privacy",
    privacyPoints: [
      { title: "Stays on your phone", body: "Your photo, exchange city, saved places, check-ins, countries, trip journal and any places you keep to yourself live only in this browser. We can't see them. Signing out or clearing browser data deletes them." },
      { title: "Public", body: "Places you share publicly (with their photo), reviews, and the nickname you type can be seen by everyone. Your profile photo shows next to your public shares and updates when you change it. Photos are shrunk on your phone first, which also removes hidden data such as where they were taken." },
      { title: "Moving devices (transfer code)", body: "When you get a transfer code, this browser's Been There data is parked on our server for at most 15 minutes. It is deleted as soon as the code is used on the new device, or when it expires. No account, and it isn't tied to your name or device." },
      { title: "What our server keeps", body: "The shares, reviews, reports and feedback you send, plus a scrambled (hashed) version of your IP address to stop spam. Never the IP itself." },
      { title: "Usage counts", body: "To know if Been There is useful, we count visits (once a day per browser). When you finish setup we also note the name and exchange city you entered then, which only the Been There team can see. No saved places, no journal, no cookies." },
      { title: "Other services", body: "Fonts load from Google Fonts and place photos from Wikimedia Commons, so they see your IP when the page loads. Map buttons open Google Maps. No ads, no tracking cookies, nothing sold." },
      { title: "Delete something you posted", body: "Send us feedback saying which place or review, and we'll remove it." },
    ],
    teamPickAuthor: "Been There team",
    teamPickBadge: "Team pick",
    installTitle: "Add Been There to your home screen",
    installWechatHint: "WeChat can't add it to your home screen, so open it in your browser first.",
    installStepsIos: [
      { icon: "ios_share", text: "Tap the Share button (bottom of Safari, top right in Chrome)" },
      { icon: "add_box", text: "Scroll down and choose “Add to Home Screen”" },
      { icon: "check_circle", text: "Tap “Add”. Been There is now on your home screen" },
    ],
    installStepsAndroid: [
      { icon: "more_vert", text: "Tap the ⋮ menu in the top right of your browser" },
      { icon: "add_to_home_screen", text: "Choose “Add to Home screen” or “Install app”" },
      { icon: "check_circle", text: "Confirm. Been There is now on your home screen" },
    ],
    installStepsWechat: [
      { icon: "more_horiz", text: "Tap ··· in the top right corner" },
      { icon: "open_in_browser", text: "Choose “Open in browser”" },
      { icon: "add_to_home_screen", text: "Then add it to your home screen from there" },
    ],
    installBeforeSetup: "Add it first, then open Been There from the home screen icon to set up. On iPhone, browser data doesn't carry over by itself.",
    installAfterSetup: "On iPhone the home-screen app keeps its own data. After adding it, get a transfer code from Profile → Move my data to bring what you have here.",
    welcomeInstallTitle: "Add to home screen first",
    installLater: "Maybe later",
    installDone: "I've added it",
    installGotIt: "Got it",
    installNow: "Add now",
    welcomeTagline: "Where exchange students swap their best European weekends.",
    welcomeFeatureDiscover: "Places other students actually loved",
    welcomeFeaturePlan: "Save places and keep a trip journal",
    welcomeFeatureMap: "Light up every country you visit",
    welcomeStart: "Get started",
    addCity: "Add my city",
    addCityPlaceholder: "Your city",
    addCityConfirm: "Add",
    fillMissing: "Almost there. Still needed: {list}",
    tipTooShort: "my review",
    claimDone: "Claimed! You can now edit your share.",
    moreTitle: "More",
    moreHint: "Extra tools for particular cases. You'll only need these if we've sent you something.",
    claimTitle: "Claim a share",
    claimHint: "Got a claim link from us? Paste it here to edit a share you posted earlier.",
    claimPlaceholder: "Paste the link",
    claimButton: "Claim",
    claimInvalid: "That doesn't look like a claim link. Paste the whole link.",
    claimWrong: "This link doesn't match any share. Ask us for a new one.",
    claimNetwork: "Couldn't connect. Try again in a moment.",
    customCategory: "your own category",
    customCategoryPlaceholder: "Name it, e.g. Café, Bar, Beach",
    editPlaceTitle: "Edit place",
    editingPublic: "Public: everyone sees your changes",
    editingPrivate: "Only you can see this place",
    notYours: "Only the phone that shared this place can edit it.",
    editPlace: "Edit",
    yourPlace: "You added this",
    deletePlaceAsk: "Delete this place from your phone?",
    deleteSharedAsk: "Delete this place for everyone? Its photo and reviews go with it.",
    quickVisitedTitle: "Been to any of these?",
    quickVisitedHint: "Tap the ones you've visited. They light up your map.",
    quickWantTitle: "Want to go to any of these?",
    quickWantHint: "Tap to add them to your list.",
    quickHide: "Hide",
    quickShow: "Show",
    quickVisitedCount: "{n} checked in",
    quickWantCount: "{n} on your list",
    visibilityPublic: "Public",
    visibilityPublicHint: "Everyone sees it, like the places already in Been There",
    visibilityPrivate: "Only me",
    visibilityPrivateHint: "Saved on this phone; nobody else can see it",
    placePhoto: "Photo",
    photoShort: "a photo",
    photoRequired: "Add a photo of the place first.",
    alreadyHere: "This place may already be on Been There. Add your review there instead:",
    alreadyHereHint: "Not the same place? Just carry on.",
    goReview: "Review ›",
    changePhoto: "Change",
    addPhoto: "Add a photo",
    photoProcessing: "Getting the photo ready…",
    removePhoto: "Remove photo",
    cropTitle: "Crop photo",
    cropDone: "Done",
    cropHint: "Drag a corner to crop, or inside the frame to move it.",
    cropReset: "Whole photo",
    cropHintSquare: "Drag the square to move it, or a corner to resize it.",
    cropResetSquare: "Reset",
    photoFailed: "That photo couldn't be read. Try another one, or a screenshot of it.",
    photoHeic: "This photo is in HEIC/HEIF format, which this browser can't open. Pick a JPEG photo, send a screenshot of it, or switch your camera to JPEG (\"Most compatible\").",
    photoRejected: "The photo couldn't be uploaded. Try a different photo, or publish without one and add it later.",
    privateNotice: "Only you can see this place. It stays on this phone and goes away if you sign out or clear the browser.",
    savePrivateSpot: "Save for myself",
    privateStorageFull: "There's no room left on this phone for more private places. Try a smaller photo or none.",
    privateBadge: "Only you can see this",
    privatePlaceNote: "This place is only on your phone. Reviews are for public places.",
    deletePlace: "Delete this place",
    deletePlaceConfirm: "Delete",
    allMedals: "All",
    myReviewsTitle: "My reviews",
    myReviewsCount: "{n} written",
    myReviewsEmpty: "No reviews yet",
    myReviewsEmptyHint: "Tap “Write a review” on any place. Everything you write shows up here.",
    myReviewsError: "Couldn't load your reviews just now.",
    myReviewsGone: "This place is no longer listed",
    countryWish: "Want to go",
    countryWished: "On my list",
    countryPageCount: "{places} places · {cities} cities",
    countryHighlights: "Don't miss",
    countryStudentSays: "What others shared",
    countryBeFirst: "No shares yet. I'll go first",
    countryMore: "More by type",
    countryPlacesCount: "{n} places",
    medalsEarned: "Earned",
    medalsInProgress: "Almost there",
    medalsNotStarted: "Waiting for you",
    medalsEarnedCount: "{n} earned so far",
    medalsNoneYet: "Your first one is only a tap away.",
    medalNext: "Up next",
    medalToGo: "{n} to go",
    weeklyQuest: "Getting started",
    progress: "progress",
    completed: "Completed",
    lockHint: "Keep exploring to unlock",
    achievementDetail: "Title details",
    unlockRule: "Unlock rule",
    currentProgress: "Current progress",
    close: "Close",
    cancel: "Cancel",
    signOut: "Sign out",
    signOutTitle: "Sign out on this device?",
    signOutBody: "This clears your name, saved places, check-ins, visited countries and trip journal from this device, and takes you back to the start. Places and reviews you've already published stay public.",
    signOutConfirm: "Sign out",
    unlocked: "Unlocked",
    locked: "Locked",
    titles: {
      starter: "First Steps",
      sharer: "Trailblazer",
      critic: "Honest Reviewer",
      globetrotter: "Border Hopper",
      storyteller: "Storyteller",
      collector: "Europe Collector",
      nordic: "Northern Lights",
      sunny: "Sun Chaser",
      tiny: "Tiny Nation Hunter",
      schengen: "Schengen Pro",
      museum: "Museum Nerd",
      wild: "Into the Wild",
      local: "City Insider",
      checker: "Check-in Machine",
      seasons: "All-Season Traveller",
      perfect: "Perfect Day",
    },
    quests: {
      saveTwo: "Save 2 new places",
      reviewOne: "Write your first review",
      checkOne: "Tap I've been here on a place",
    },
    titleDetails: {
      starter: "Your exchange adventure starts with the first place you want to see.",
      sharer: "Tell other students about a place you loved.",
      critic: "Honest ratings help everyone decide where to spend their weekend.",
      globetrotter: "A while into your exchange and already crossing borders.",
      storyteller: "Write down your trips while the memories are fresh.",
      collector: "A real shortlist for the rest of your exchange.",
      nordic: "Fjords, saunas and cinnamon buns. Bring a warm coat.",
      sunny: "Wherever the sun is, that's where you'll be this weekend.",
      tiny: "Some countries fit in an afternoon. You collect them anyway.",
      schengen: "Your passport barely gets a rest.",
      museum: "Audio guide on, phone on silent, three hours gone.",
      wild: "Lakes, cliffs and hiking boots over another city day.",
      local: "You know this city better than some locals.",
      checker: "If you didn't check in, did you even go?",
      seasons: "Rain, snow or heatwave, you still went.",
      perfect: "One of those trips you'll talk about for years.",
    },
    titleRules: {
      starter: "Save 1 place",
      sharer: "Share 1 place",
      critic: "Write 5 reviews",
      globetrotter: "Visit 5 countries",
      storyteller: "Record 3 trips",
      collector: "Save 10 places",
      nordic: "Visit 2 Nordic countries",
      sunny: "Visit 3 Mediterranean countries",
      tiny: "Visit 2 microstates (Monaco, Vatican…)",
      schengen: "Visit 10 countries",
      museum: "Check in at 3 museums or galleries",
      wild: "Check in at 3 nature spots",
      local: "Check in at 3 places in one city",
      checker: "Check in 10 times",
      seasons: "Record trips in 4 different months",
      perfect: "Give a trip 5 stars",
    },
    navHome: "Home",
    navSearch: "Search",
    navFeed: "Feed",
    navSaved: "Saved",
    navReviews: "Reviews",
    navProfile: "Profile",
    navTrips: "Trips",
    myTrips: "My trips",
    journal: "Journal",
    openCountry: "Open",
    litUp: "Lit up on your map",
    myFootprints: "My footprints",
    placesInTrip: "{n} places",
    checkedInHere: "Places I checked in",
    worthVisiting: "Worth visiting",
    sheetTrips: "{n} trips",
    sheetCheckIns: "{n} check-ins",
    firstTripHere: "Log your first trip in {country}",
    seeAllPlaces: "All {n}",
    europeMap: "My Europe map",
    europeMapHint: "Tap a country to light it up once you've been there.",
    mapLit: "lit up",
    mapCity: "1 city",
    mapCities: "{n} cities",
    myTripsHint: "Your private travel journal. Only you can see it.",
    addTrip: "Add a trip",
    editTrip: "Edit trip",
    noTrips: "No trips yet",
    noTripsHint: "Write down where you went and how it felt, while you still remember.",
    tripCountry: "Country",
    tripCity: "City or region",
    tripMonth: "When",
    tripPlaces: "Places you went",
    tripPlaceSearch: "Search or type a place",
    addTypedPlace: "Add “{name}”",
    remove: "Remove",
    add: "Add",
    tripThoughts: "My review",
    tripRating: "Rate this trip",
    tripRatingHint: "Optional · tap again to clear",
    saveTrip: "Save trip",
    deleteTrip: "Delete trip",
    deleteTripConfirm: "Delete this trip? This can't be undone.",
    privateNote: "Private · only on this device",
    shareThisPlace: "Share",
    showMore: "More",
    showLess: "Less",
    edit: "Edit",
    profileBio: "Exchange at Aix-Marseille University",
    namePlaceholder: "e.g. Lin",
    allCountries: "All",
    wishTitle: "Picked for you",
    wishPromptTitle: "Where do you want to go next?",
    wishPromptHint: "Pick countries and we'll show what other students shared there.",
    wishEmpty: "No one has shared places in these countries yet.",
    visitedQuestion: "Where have you already traveled?",
    visitedNone: "Not yet, skip",
    yourTrips: "My trips",
    editCountries: "Edit",
    tripsPromptTitle: "Where have you been so far?",
    tripsPromptHint: "You've been on exchange for a while and probably seen a lot. Pick the countries and share what's worth it.",
    pickCountries: "Pick countries",
    moreCountries: "More countries ({n})",
    fewerCountries: "Show fewer",
    doneCountries: "Done",
    shareFromCountry: "Share a place",
    countriesVisited: "{n} countries visited",
    yourRating: "My rating",
    ratingRequired: "Rate every item to publish.",
    ratingSummary: "Student ratings",
    tapToRate: "Tap to rate",
    aspects: {
      overall: "Overall",
      value: "Value for money",
      scenery: "Views & photos",
      food: "Food",
      atmosphere: "Atmosphere",
      access: "Easy to get to",
      crowd: "Not too crowded",
    },
    aspectHints: {
      overall: "Would you tell a friend to go?",
      value: "Worth what you paid? Free and great = 5.",
      scenery: "Views, architecture, photo spots",
      food: "Taste and portions",
      atmosphere: "Vibe and how it feels to be there",
      access: "By public transport from the center",
      crowd: "5 = calm, 1 = packed",
    },
    unnamedStudent: "Exchange student",
    you: "You",
    photosComingSoon: "Photo upload coming soon",
    shareShort: "Share",
    sharePlaceTitle: "Share a Place",
    shareIntro: "Tell other exchange students about somewhere you went in Europe.",
    country: "Country",
    city: "City",
    cityPlaceholder: "e.g. Prague",
    placeName: "Place name",
    placeNamePlaceholder: "e.g. Letná Beer Garden",
    placeNameZh: "Chinese name (optional)",
    placeNameZhPlaceholder: "e.g. 莱特纳公园啤酒花园",
    category: "Category",
    yourTip: "My review",
    nickname: "My nickname",
    publishSpot: "Publish place",
    publishing: "Publishing...",
    errorMissing: "Please fill in the required fields.",
    errorRateLimited: "You've posted a lot in the last hour. Please try again later.",
    errorGeneric: "Couldn't publish. Please try again.",
    latestShared: "Latest shares & reviews",
    collectionsTitle: "Fun collections",
    addToCollection: "Add to a collection (optional)",
    newCollection: "New collection",
    newCollectionPlaceholder: "e.g. Best kebabs",
    newCollectionHint: "Public places in it show up as a collection on everyone's home page.",
    collectionCount: "{n} places",
    refresh: "Refresh",
    inFeedOn: "Post to Feed",
    inFeedOff: "Not in Feed",
    inFeedOnHint: "Also shows in the Feed",
    inFeedOffHint: "Shows on this place only, not in the Feed.",
    updatesTitle: "What's new",
    noticesTitle: "For you",
    noticesEmpty: "When someone reviews a place you shared or replies to your review, it shows up here.",
    noticeReviewed: "reviewed {place}, which you shared",
    noticeReplied: "replied to your review of {place}",
    reply: "Reply",
    send: "Send",
    replyPlaceholder: "Reply to {name}…",
    replyNeedsName: "Add a nickname in Profile first.",
    reviewedBadge: "Review",
    greeting: "Hi, {name}",
    greetingNoName: "Hi there!",
    heroQuestion: "Where's your next trip?",
    exploreByCountry: "Explore by country",
    allTab: "All",
    justNow: "just now",
    minutesAgo: "{n} min ago",
    hoursAgo: "{n}h ago",
    daysAgo: "{n}d ago",
    photoCredit: "Photo credits",
    photoCreditsHint: "Place photos come from Wikimedia Commons. Tap one to see its photographer and licence.",
    reviewTags: {
      worthIt: "Worth it",
      crowded: "Crowded",
      cheap: "Cheap",
      photos: "Good for photos",
      weekdays: "Better weekdays",
    },
  },
  zh: {
    exchangeCity: "所在城市",
    onboardingTitle: "设置你的欧洲交换旅程",
    yourName: "我的名字",
    nameQuestion: "我们应该怎么称呼你？",
    schoolPlaceholder: "你的交换学校",
    cityQuestion: "你住在哪个城市？",
    wishQuestion: "你想探索哪些国家？",
    next: "下一步",
    back: "上一步",
    startExploring: "开始探索",
    skipForNow: "暂时跳过",
    moreCities: "更多",
    useLocation: "使用当前位置",
    locating: "定位中...",
    locationUnavailable: "无法获取你的位置",
    homeSearch: "搜索博物馆、咖啡馆、观景点...",
    weekend: "本周末推荐",
    nearExchange: "我的交换城市附近",
    seeAll: "查看全部",
    popular: "交换生热门",
    searchPlaceholder: "搜索",
    allCities: "全部",
    results: "搜索结果",
    spots: "个地点",
    noResults: "没有找到相关地点",
    showMoreResults: "显示更多（还有 {n} 个）",
    collapseResults: "收起",
    noResultsHint: "可以换一个关键词、城市或分类试试。",
    reviewOne: "条点评",
    reviewMany: "条点评",
    publicNotice: "你发布的内容所有用户都能看到，请不要填写个人信息。",
    beFirstReview: "去过这里？来写第一条点评吧。",
    loadingReviews: "正在加载点评...",
    loadFailed: "加载失败，请检查网络。",
    retry: "重试",
    whyGo: "为什么值得去",
    address: "地址",
    openMap: "打开地图",
    openingHours: "开放时间",
    notes: "评论",
    latest: "最新",
    writeReview: "写评论",
    writeReviewTitle: "写评论",
    realTip: "分享真实学生体验",
    yourExperience: "我的体验",
    reviewPlaceholder: "有什么惊喜？给其他学生什么建议？",
    addTags: "添加快速标签",
    publish: "发布评论",
    profile: "个人页",
    language: "语言",
    languageHint: "切换整个应用的显示语言",
    editProfile: "编辑资料",
    displayName: "显示名称",
    exchangeSchool: "交换学校",
    exchangeCityLabel: "所在城市",
    saveChanges: "保存修改",
    changeAvatar: "点击更换头像",
    removeAvatar: "移除头像",
    avatarFailed: "这张图片用不了，换一张试试。",
    schoolOptional: "交换学校（选填）",
    savedList: "收藏清单",
    emptyVisited: "还没有打卡记录",
    exportAll: "导出到 Google 地图",
    exportCountry: "导出这个国家",
    viewMode: "显示方式",
    viewCards: "卡片",
    viewList: "列表",
    planRoute: "规划路线",
    routeLimit: "Google 地图路线最多 {n} 个地点，只会带上前 {n} 个。",
    exportTitle: "文件已下载",
    exportCount: "共 {n} 个地点，可以导入 Google My Maps",
    exportStep1: "在电脑上打开 Google My Maps，新建一张地图（手机上不能导入）。",
    exportStep2: "点「导入」，选择刚下载的文件。",
    exportStep3: "位置选「Address」列，标题选「Name」列。之后在 Google 地图 App 的「已保存」里就能看到这张地图。",
    openMyMaps: "打开 My Maps",
    cityRoute: "这座城市的路线",
    removedFromSaved: "已取消收藏 {name}",
    undo: "撤销",
    emptyVisitedHint: "去过一个地方后，打开它的详情页，点右上角的打卡图标。",
    emptySaved: "还没有收藏地点",
    emptySavedHint: "点击地点卡片上的爱心，就会出现在这里。",
    emptyList: "这个清单还是空的",
    emptyListHint: "可以从首页或搜索页收藏地点来填充它。",
    allSaved: "全部收藏",
    wantToGo: "想去",
    weekendPlan: "周末计划",
    nearSchool: "学校附近",
    beenThere: "已去过",
    addToList: "加入清单",
    checkIn: "打卡",
    checkedIn: "已打卡",
    checkedInToast: "已打卡，又多去了一个地方！",
    loadingPlaces: "正在寻找适合学生的地点",
    loadingHint: "正在整理同学们的分享...",
    saved: "收藏",
    reviews: "点评",
    cities: "城市",
    checkIns: "打卡",
    travelLevel: "旅程等级",
    nextTitle: "下一称号",
    badgeWall: "荣誉称号",
    statCountries: "国家",
    report: "举报",
    reportPlace: "举报这个地点",
    reportTitle: "举报这条内容",
    reportReasons: { wrong: "信息不对", spam: "广告或刷屏", offensive: "冒犯或不当", other: "其他" },
    reportSend: "提交",
    reportSending: "提交中…",
    reportThanks: "收到了，谢谢！我们会尽快处理。",
    reportFailed: "没发出去，稍后再试一下。",
    feedbackTitle: "意见反馈",
    feedbackThanks: "谢谢！每条反馈我们都会看。",
    privacyTitle: "隐私说明",
    privacyPoints: [
      { title: "只存在你手机里的", body: "头像、交换城市、收藏、打卡、去过的国家、旅途日记，以及你设为「仅自己可见」的地点，都只存在这个浏览器里，我们看不到。退出登录或清除浏览器数据就会删除。" },
      { title: "公开的", body: "你公开分享的地点（包括照片）、点评，以及你填的昵称，所有人都能看到。你的头像会显示在你公开的分享旁边，换头像后也会跟着更新。照片会先在手机上压缩，同时去掉拍摄地点等隐藏信息。" },
      { title: "迁移数据", body: "生成迁移码时，这个浏览器里的 Been There 数据会暂存在服务器上，最多 15 分钟；在新设备上输入码之后立刻删除，过期没用也会删除。不需要账号，也不会和你的名字或设备绑定。" },
      { title: "服务器上存的", body: "你提交的分享、点评、举报和反馈，以及 IP 地址加密后的哈希值（不是 IP 本身），只用来防止刷屏。" },
      { title: "使用统计", body: "为了知道 Been There 有没有人用，我们会统计访问次数（每个浏览器每天只算一次）。完成设置时，还会记下你当时填的名字和交换城市，只有 Been There 团队能看到。不包含收藏、日记，也不用 cookie。" },
      { title: "第三方服务", body: "字体来自 Google Fonts，地点照片来自 Wikimedia Commons，打开页面时它们会看到你的 IP。地图按钮会打开 Google 地图。没有广告，不用追踪 cookie，不卖任何数据。" },
      { title: "想删除发过的内容", body: "在「意见反馈」里告诉我们是哪个地点或哪条点评，我们会删掉。" },
    ],
    teamPickAuthor: "Been There 小编",
    teamPickBadge: "小编推荐",
    installTitle: "把 Been There 添加到主屏幕",
    installWechatHint: "微信里没法直接添加到桌面，先在浏览器里打开。",
    installStepsIos: [
      { icon: "ios_share", text: "点「分享」按钮（Safari 在底部，Chrome 在右上角）" },
      { icon: "add_box", text: "往下滑，选「添加到主屏幕」" },
      { icon: "check_circle", text: "点「添加」，桌面上就有 Been There 了" },
    ],
    installStepsAndroid: [
      { icon: "more_vert", text: "点浏览器右上角的 ⋮ 菜单" },
      { icon: "add_to_home_screen", text: "选「添加到主屏幕」或「安装应用」" },
      { icon: "check_circle", text: "确认添加，桌面上就有 Been There 了" },
    ],
    installStepsWechat: [
      { icon: "more_horiz", text: "点右上角的 ···" },
      { icon: "open_in_browser", text: "选「在浏览器中打开」" },
      { icon: "add_to_home_screen", text: "再从浏览器添加到主屏幕" },
    ],
    installBeforeSetup: "建议先添加，再从桌面图标打开 Been There 完成设置。在 iPhone 上，浏览器里的数据不会自动带到桌面 App 里。",
    installAfterSetup: "在 iPhone 上，桌面 App 和浏览器的数据是分开的。添加后，在「我的 → 迁移数据」生成迁移码，把现在的数据带过去。",
    welcomeInstallTitle: "先添加到桌面",
    installLater: "以后再说",
    installDone: "我已添加",
    installGotIt: "知道了",
    installNow: "一键添加",
    welcomeTagline: "交换生的欧洲周末，从这里起飞。",
    welcomeFeatureDiscover: "看看同学们真心推荐的地方",
    welcomeFeaturePlan: "收藏想去的地方，记下每段旅途",
    welcomeFeatureMap: "去过一个国家，就点亮一个",
    welcomeStart: "开始",
    addCity: "添加我的城市",
    addCityPlaceholder: "输入城市名",
    addCityConfirm: "添加",
    fillMissing: "还差一点：{list}",
    tipTooShort: "我的评价",
    claimDone: "认领成功！现在可以编辑你的分享了。",
    moreTitle: "其他",
    moreHint: "一些特定情况才用得上的功能，收到我们发给你的东西时再来这里。",
    claimTitle: "认领分享",
    claimHint: "收到了认领链接？把整条链接粘贴到这里，就能编辑你以前发的分享。",
    claimPlaceholder: "粘贴链接",
    claimButton: "认领",
    claimInvalid: "这不像认领链接，请粘贴完整的链接。",
    claimWrong: "这条链接对不上任何分享，可以找我们要一条新的。",
    claimNetwork: "网络连不上，稍后再试。",
    customCategory: "自定义分类",
    customCategoryPlaceholder: "写一个分类，比如：咖啡馆、酒吧、海滩",
    editPlaceTitle: "编辑地点",
    editingPublic: "公开地点：修改后所有人都会看到",
    editingPrivate: "仅自己可见的地点",
    notYours: "只有分享这个地点的那台手机才能编辑它。",
    editPlace: "编辑",
    yourPlace: "这是你添加的",
    deletePlaceAsk: "从你的手机上删除这个地点？",
    deleteSharedAsk: "要删除这个地点吗？所有人都将看不到它，照片和点评也会一起删除。",
    quickVisitedTitle: "这些地方你去过吗？",
    quickVisitedHint: "去过的点一下，会自动点亮你的地图",
    quickWantTitle: "这些地方想去吗？",
    quickWantHint: "点一下就加入想去清单",
    quickHide: "收起",
    quickShow: "展开",
    quickVisitedCount: "已打卡 {n} 个",
    quickWantCount: "已加入 {n} 个",
    visibilityPublic: "公开",
    visibilityPublicHint: "所有人都能看到，和 Been There 里的地点一样展示",
    visibilityPrivate: "仅自己可见",
    visibilityPrivateHint: "只存在你的手机里，别人看不到",
    placePhoto: "照片",
    photoShort: "照片",
    photoRequired: "请先添加一张这个地点的照片。",
    alreadyHere: "Been There 里可能已经有这个地点了，可以直接去那里写评论：",
    alreadyHereHint: "不是同一个地方？照常填写就行。",
    goReview: "去评论 ›",
    changePhoto: "更换",
    addPhoto: "添加照片",
    photoProcessing: "正在处理照片…",
    removePhoto: "删除照片",
    cropTitle: "裁剪照片",
    cropDone: "完成",
    cropHint: "拖动四个角裁剪任意比例，拖动框内移动位置",
    cropReset: "用整张",
    cropHintSquare: "拖动方框移动位置，拖动四个角调整大小",
    cropResetSquare: "还原",
    photoFailed: "这张照片读不出来，换一张试试，或者用它的截图。",
    photoHeic: "这张照片是 HEIC/HEIF 格式，这个浏览器打不开。可以换一张 JPG 照片、用这张照片的截图，或者在相机设置里把照片格式改成「兼容性最佳 / JPEG」。",
    photoRejected: "照片没能上传。换一张照片试试，或者先不放照片发布，之后再编辑加上。",
    privateNotice: "只有你自己能看到这个地点。它保存在这台手机上，退出登录或清除浏览器数据就会删除。",
    savePrivateSpot: "保存给自己",
    privateStorageFull: "手机上的空间不够保存更多私密地点了，试试换一张小一点的照片，或者不放照片。",
    privateBadge: "仅自己可见",
    privatePlaceNote: "这个地点只在你的手机上。点评功能只对公开地点开放。",
    deletePlace: "删除这个地点",
    deletePlaceConfirm: "删除",
    allMedals: "全部",
    myReviewsTitle: "我的点评",
    myReviewsCount: "写过 {n} 条",
    myReviewsEmpty: "还没写过点评",
    myReviewsEmptyHint: "在任意地点页点「写点评」，写过的都会出现在这里。",
    myReviewsError: "暂时加载不出来你的点评。",
    myReviewsGone: "这个地点已经下架了",
    countryWish: "想去",
    countryWished: "已在想去",
    countryPageCount: "{places} 个地点 · {cities} 座城市",
    countryHighlights: "不能错过",
    countryStudentSays: "大家的分享",
    countryBeFirst: "暂无分享，我先来",
    countryMore: "按类型看更多",
    countryPlacesCount: "{n} 个地点",
    medalsEarned: "已获得",
    medalsInProgress: "快拿到了",
    medalsNotStarted: "等你解锁",
    medalsEarnedCount: "已经拿到 {n} 枚",
    medalsNoneYet: "第一枚，点一下就能拿到。",
    medalNext: "下一枚",
    medalToGo: "还差 {n} 步",
    weeklyQuest: "新手任务",
    progress: "进度",
    completed: "已完成",
    lockHint: "继续探索即可解锁",
    achievementDetail: "称号详情",
    unlockRule: "解锁条件",
    currentProgress: "当前进度",
    close: "关闭",
    cancel: "取消",
    signOut: "退出登录",
    signOutTitle: "要在这台设备上退出吗？",
    signOutBody: "这会清除这台设备上的姓名、收藏、打卡、去过的国家和旅途日记，并回到开始页面。你已经发布的地点和点评会继续公开显示。",
    signOutConfirm: "退出",
    unlocked: "已解锁",
    locked: "未解锁",
    titles: {
      starter: "启程者",
      sharer: "分享先锋",
      critic: "点评达人",
      globetrotter: "跨国旅人",
      storyteller: "旅途记录者",
      collector: "欧洲收藏家",
      nordic: "北欧之光",
      sunny: "地中海晒太阳",
      tiny: "迷你国家猎人",
      schengen: "申根通",
      museum: "博物馆控",
      wild: "大自然的孩子",
      local: "城市通",
      checker: "打卡狂魔",
      seasons: "四季旅人",
      perfect: "完美一天",
    },
    quests: {
      saveTwo: "收藏 2 个新地点",
      reviewOne: "写下第一条点评",
      checkOne: "在地点页点一次「我去过」",
    },
    titleDetails: {
      starter: "从第一个想去的地方开始你的交换旅程。",
      sharer: "把你喜欢的地方告诉其他同学。",
      critic: "真实的评分能帮大家决定周末去哪儿。",
      globetrotter: "交换有一阵子了，你已经跨越了好几个国家。",
      storyteller: "趁还记得，把旅途写下来。",
      collector: "为剩下的交换时光攒一份真正想去的清单。",
      nordic: "峡湾、桑拿和肉桂卷。记得带件厚外套。",
      sunny: "哪里有太阳，周末就往哪里跑。",
      tiny: "有的国家一个下午就能逛完，但也要集齐。",
      schengen: "护照基本没歇过。",
      museum: "耳机一戴，手机静音，三个小时就没了。",
      wild: "比起逛城市，更想去湖边和悬崖上走走。",
      local: "你比一些本地人还熟这座城市。",
      checker: "没打卡，等于没去过。",
      seasons: "下雨下雪还是热浪，你都出发了。",
      perfect: "那种以后会讲好多年的旅行。",
    },
    titleRules: {
      starter: "收藏 1 个地点",
      sharer: "分享 1 个地点",
      critic: "写 5 条点评",
      globetrotter: "去过 5 个国家",
      storyteller: "记录 3 段旅途",
      collector: "收藏 10 个地点",
      nordic: "去过 2 个北欧国家",
      sunny: "去过 3 个地中海国家",
      tiny: "去过 2 个迷你国家（摩纳哥、梵蒂冈……）",
      schengen: "去过 10 个国家",
      museum: "在 3 个博物馆或美术馆打卡",
      wild: "在 3 个自然风光打卡",
      local: "在同一座城市打卡 3 个地方",
      checker: "打卡 10 次",
      seasons: "在 4 个不同月份记录旅途",
      perfect: "给一段旅途打 5 星",
    },
    navHome: "首页",
    navSearch: "搜索",
    navFeed: "动态",
    navSaved: "收藏",
    navReviews: "评论",
    navProfile: "我的",
    navTrips: "旅途",
    myTrips: "我的旅途",
    journal: "旅途日记",
    openCountry: "展开",
    litUp: "已在地图上点亮",
    myFootprints: "我的足迹",
    placesInTrip: "{n} 个地方",
    checkedInHere: "打卡过的地方",
    worthVisiting: "这里值得去",
    sheetTrips: "{n} 段日记",
    sheetCheckIns: "{n} 次打卡",
    firstTripHere: "记录在{country}的第一段旅途",
    seeAllPlaces: "全部 {n} 个",
    europeMap: "我的欧洲地图",
    europeMapHint: "点一下去过的国家，把它点亮。",
    mapLit: "已点亮",
    mapCity: "去过 1 个城市",
    mapCities: "去过 {n} 个城市",
    myTripsHint: "你的私人旅行日记，只有你自己看得到。",
    addTrip: "记录一段旅途",
    editTrip: "编辑旅途",
    noTrips: "还没有记录旅途",
    noTripsHint: "趁还记得，把去过的地方和当时的感受写下来。",
    tripCountry: "国家",
    tripCity: "城市或地区",
    tripMonth: "时间",
    tripPlaces: "去过的地方",
    tripPlaceSearch: "搜索或输入一个地方",
    addTypedPlace: "添加「{name}」",
    remove: "移除",
    add: "添加",
    tripThoughts: "我的评价",
    tripRating: "这趟旅程打几分",
    tripRatingHint: "选填 · 再点一次可取消",
    saveTrip: "保存旅途",
    deleteTrip: "删除这段旅途",
    deleteTripConfirm: "确定删除这段旅途吗？删除后无法恢复。",
    privateNote: "私密 · 仅保存在本机",
    shareThisPlace: "分享",
    showMore: "展开",
    showLess: "收起",
    edit: "编辑",
    profileBio: "交换于艾克斯马赛大学",
    namePlaceholder: "例如：Lily",
    allCountries: "全部",
    wishTitle: "为你推荐",
    wishPromptTitle: "接下来想去哪儿？",
    wishPromptHint: "选几个想去的国家，这里会推荐同学们在那里的分享。",
    wishEmpty: "这些国家还没有同学分享地点。",
    visitedQuestion: "你已经去过哪些国家？",
    visitedNone: "还没去过，跳过",
    yourTrips: "我的旅行",
    editCountries: "修改",
    tripsPromptTitle: "到目前为止去过哪些地方？",
    tripsPromptHint: "交换有一阵子了，你应该已经去过不少地方。选出国家，分享哪些值得去。",
    pickCountries: "选择国家",
    moreCountries: "更多国家（{n}）",
    fewerCountries: "收起",
    doneCountries: "完成",
    shareFromCountry: "分享一个地点",
    countriesVisited: "去过 {n} 个国家",
    yourRating: "我的评分",
    ratingRequired: "每一项都打分后才能发布。",
    ratingSummary: "同学评分",
    tapToRate: "点击打分",
    aspects: {
      overall: "总体推荐",
      value: "性价比",
      scenery: "景色/拍照",
      food: "食物",
      atmosphere: "氛围",
      access: "交通便利",
      crowd: "人少程度",
    },
    aspectHints: {
      overall: "会推荐朋友去吗？",
      value: "花的钱值不值？免费又好玩就给 5 分。",
      scenery: "风景、建筑、适合拍照的地方",
      food: "味道和分量",
      atmosphere: "整体感觉和氛围",
      access: "从市中心坐公共交通方不方便",
      crowd: "5 = 很清静，1 = 人挤人",
    },
    unnamedStudent: "交换生",
    you: "我",
    photosComingSoon: "上传照片即将推出",
    shareShort: "分享",
    sharePlaceTitle: "分享地点",
    shareIntro: "把你在欧洲去过的好地方告诉其他交换生。",
    country: "国家",
    city: "城市",
    cityPlaceholder: "例如：布拉格",
    placeName: "地点名称",
    placeNamePlaceholder: "例如：Letná Beer Garden",
    placeNameZh: "中文名称（选填）",
    placeNameZhPlaceholder: "例如：莱特纳公园啤酒花园",
    category: "分类",
    yourTip: "我的评价",
    nickname: "我的昵称",
    publishSpot: "发布地点",
    publishing: "发布中...",
    errorMissing: "请填写必填项。",
    errorRateLimited: "你一小时内发布得有点多，请稍后再试。",
    errorGeneric: "发布失败，请重试。",
    latestShared: "最新分享与点评",
    collectionsTitle: "趣味合集",
    addToCollection: "加入合集（可选）",
    newCollection: "新建合集",
    newCollectionPlaceholder: "例如：最好吃的烤肉卷",
    newCollectionHint: "公开分享后，这个合集会出现在所有人的首页上。",
    collectionCount: "{n} 个地点",
    refresh: "刷新",
    inFeedOn: "发到动态",
    inFeedOff: "不发动态",
    inFeedOnHint: "同时显示在动态页",
    inFeedOffHint: "只显示在这个地点下面，不会出现在动态页。",
    updatesTitle: "最新更新",
    noticesTitle: "和你有关",
    noticesEmpty: "有人评论你分享的地点、或回复你的评论时，会显示在这里。",
    noticeReviewed: "评论了你分享的 {place}",
    noticeReplied: "回复了你在 {place} 的评论",
    reply: "回复",
    send: "发送",
    replyPlaceholder: "回复 {name}…",
    replyNeedsName: "先在「我的」里填一个昵称再回复。",
    reviewedBadge: "点评",
    greeting: "你好，{name}",
    greetingNoName: "你好！",
    heroQuestion: "下段旅程去哪儿？",
    exploreByCountry: "按国家探索",
    allTab: "全部",
    justNow: "刚刚",
    minutesAgo: "{n} 分钟前",
    hoursAgo: "{n} 小时前",
    daysAgo: "{n} 天前",
    photoCredit: "图片来源",
    photoCreditsHint: "地点照片来自 Wikimedia Commons，点开可以看到摄影师和授权信息。",
    reviewTags: {
      worthIt: "值得去",
      crowded: "人很多",
      cheap: "便宜",
      photos: "适合拍照",
      weekdays: "工作日更好",
    },
  },
} as const;

const filterCopy: Record<Lang, Record<string, string>> = {
  en: {
    All: "All",
    Museum: "Museums & galleries",
    Landmark: "Landmarks",
    Nature: "Nature",
    "Student Friendly": "Student Friendly",
    "City Walk": "Old towns",
    Viewpoint: "Viewpoints",
    Other: "Other",
    Free: "Free",
    "Rainy Day": "Rainy day",
    "Weekend Trip": "Weekend trip",
    "Photo Spot": "Photo spot",
    "Book Ahead": "Book ahead",
  },
  zh: {
    All: "全部",
    Museum: "博物馆·美术馆",
    Landmark: "地标古迹",
    Nature: "自然风光",
    "Student Friendly": "学生友好",
    "City Walk": "老城街区",
    Viewpoint: "观景点",
    Other: "其他",
    Free: "免费",
    "Rainy Day": "雨天适合",
    "Weekend Trip": "周末短途",
    "Photo Spot": "适合拍照",
    "Book Ahead": "需要预约",
  },
};

const searchFilters = ["All", ...spotCategories];

const placeCopy: Record<string, Partial<Record<Lang, Partial<Place>>>> = {
  louvre: {
    zh: {
      area: "巴黎第一区",
      tags: ["艺术", "博物馆", "经典"],
      price: "欧盟26岁以下免费",
      summary: "巴黎必去的博物馆，但最好有目标地去看：选一个展馆、预约一个时段，别想一个下午把所有东西看完。",
      hours: "周一、周三至周日 09:00-18:00，周五夜场",
      tip: "金字塔入口排队长的时候，从卡鲁塞尔商廊（Carrousel du Louvre）进去。",
    },
  },
  pompidou: {
    zh: {
      area: "博堡区",
      tags: ["艺术", "博物馆", "现代"],
      price: "有学生优惠",
      summary: "大胆前卫的现代艺术中心，坐外挂的扶梯上去就能看到城市风景。适合看当代艺术展，看完顺路去玛黑区吃晚饭。",
      hours: "周三至周一 11:00-21:00",
      tip: "买票前先看看现在有哪些临时展。",
    },
  },
  bouchon: {
    zh: {
      area: "半岛区",
      tags: ["美食", "经典", "省钱"],
      price: "午餐套餐划算",
      summary: "里昂传统菜分量足、氛围热闹，通常午餐时去最好。找菜单简短、本地人多的店，别选门口挂满菜品照片的游客店。",
      hours: "午餐和晚餐，各店不同",
      tip: "晚餐要订位；午餐对学生的预算更友好。",
    },
  },
  confluence: {
    zh: {
      area: "汇流区",
      tags: ["博物馆", "建筑", "科学"],
      price: "有学生优惠",
      summary: "建在河边、造型很抢眼的科学与人类学博物馆。看完可以在改造过的汇流新区走一走。",
      hours: "周二至周日 10:30-18:30",
      tip: "傍晚去，外面的河景最好看。",
    },
  },
  mucem: {
    zh: {
      area: "老港",
      tags: ["博物馆", "建筑", "海景"],
      price: "有学生优惠",
      summary: "地中海文明博物馆，有一座步行桥连到圣让堡。就算行程很短，屋顶和临海的步道也值得去走走。",
      hours: "周三至周一 10:00-18:00",
      tip: "从老港走过去，这条路线最好看。",
    },
  },
  "vieux-nice": {
    zh: {
      area: "老城",
      tags: ["美食", "拍照"],
      price: "免费逛",
      summary: "窄巷、意式冰淇淋、鹰嘴豆饼（socca）小摊和彩色外墙，离海滩很近。刚到尼斯时很适合先来这里走一圈。",
      hours: "上午到傍晚最好",
      tip: "在萨雷亚广场（Cours Saleya）附近趁摊位收摊前尝尝 socca。",
    },
  },
  promenade: {
    zh: {
      area: "海滨",
      tags: ["自然", "免费", "拍照"],
      price: "免费",
      summary: "很长的海滨步道，适合看日落、跑步，或者下课后花很少钱放空一下。黄金时刻的光线最好。",
      hours: "全天开放",
      tip: "冬天带件外套，海风会很冷。",
    },
  },
  "petite-france": {
    zh: {
      area: "大岛区",
      tags: ["历史", "拍照"],
      price: "免费",
      summary: "运河、半木结构老房子和一座座小桥，让斯特拉斯堡和法国其他地方很不一样。很适合步行，一日游刚好。",
      hours: "全天开放",
      tip: "上午人少，旅行团还没到。",
    },
  },
  "strasbourg-cathedral": {
    zh: {
      area: "市中心",
      tags: ["建筑", "历史", "经典"],
      price: "免费参观",
      summary: "位于斯特拉斯堡市中心、气势很强的哥特式大教堂。周围街道有很多实惠的面包店和适合学生的咖啡馆。",
      hours: "每天开放，时间不固定",
      tip: "去之前查一下天文钟的演示时间。",
    },
  },
  "cite-vin": {
    zh: {
      area: "浮船坞区",
      tags: ["博物馆", "建筑", "美食"],
      price: "有学生优惠",
      summary: "葡萄酒文化博物馆，有沉浸式展览和俯瞰波尔多的观景台。就算你更喜欢设计和文化而不是葡萄酒，也会觉得有意思。",
      hours: "每天 10:00-18:00，随季节变化",
      tip: "坐 B 线电车去，顺便沿河边走走。",
    },
  },
  darwin: {
    zh: {
      area: "右岸",
      tags: ["美食", "艺术"],
      price: "免费进入",
      summary: "一个创意园区，有街头艺术、咖啡馆、活动，还有滑板的氛围。适合和朋友轻松地待一会儿。",
      hours: "每天开放，各场所时间不同",
      tip: "过河之前先看看有什么活动。",
    },
  },
  orsay: {
    zh: {
      area: "巴黎第七区",
      tags: ["艺术", "博物馆"],
      price: "欧盟26岁以下免费",
      summary: "由老火车站改造而成的印象派艺术殿堂。建议工作日上午去，先从顶层开始看，并留出两小时欣赏大钟景观。",
      hours: "周二至周日 09:30-18:00，周四夜场",
      tip: "提前官网预约，并带好学生证。",
    },
  },
  buttes: {
    zh: {
      area: "巴黎第十九区",
      tags: ["自然", "适合拍照", "免费"],
      price: "免费入园",
      summary: "有湖、山坡、桥和日落野餐点的本地公园。比市中心公园更松弛，也更有附近居民的生活感。",
      hours: "每日 07:00-21:00",
      tip: "可以先在 Belleville 买好零食。",
    },
  },
  traboules: {
    zh: {
      area: "里昂老城",
      tags: ["历史", "建筑"],
      price: "自助游览",
      summary: "穿过里昂老城庭院和楼梯的秘密通道。适合雨天闲逛，也很适合从巴黎坐 TGV 做一次周末短途。",
      hours: "建议白天前往",
      tip: "提前找好路线，有些门会比较早关闭。",
    },
  },
  calanques: {
    zh: {
      area: "卡西斯方向",
      tags: ["自然", "周末短途", "预算友好"],
      price: "火车加公交",
      summary: "马赛附近的蓝绿色海湾和徒步路线。一定要早出发，提前查看火灾风险关闭信息，并带足饮用水。",
      hours: "开放情况随季节变化",
      tip: "出发前务必确认当日是否开放。",
    },
  },
  shakespeare: {
    zh: {
      area: "拉丁区",
      tags: ["书店", "适合拍照", "经典"],
      price: "免费逛店",
      summary: "巴黎圣母院附近的小型英文书店，很有旧世界气质。想安静逛书建议早去，周末高峰可以避开。",
      hours: "每日 10:00-20:00",
      tip: "外立面最适合拍照。",
    },
  },
  charite: {
    zh: {
      area: "篮筐区",
      tags: ["博物馆", "建筑"],
      price: "学生优惠",
      summary: "位于马赛老城区的安静庭院和博物馆建筑群。逛完老港后很适合来这里降噪，再顺路走 Le Panier。",
      hours: "周二至周日 09:00-18:00",
      tip: "可以和 Le Panier 街区一起安排。",
    },
  },
};

for (const place of europeExamples) {
  placeCopy[place.id] = {
    zh: {
      city: place.city.zh,
      area: countryName(place.country, "zh"),
      tags: place.tags.map((tag) => filterCopy.zh[tag] ?? tag),
      price: place.price.zh,
      summary: place.summary.zh,
      tip: place.tip.zh,
    },
  };
}

const frenchCitiesZh: Record<string, string> = {
  Paris: "巴黎",
  Lyon: "里昂",
  Marseille: "马赛",
  Nice: "尼斯",
  Strasbourg: "斯特拉斯堡",
  Bordeaux: "波尔多",
};

function localizePlace(place: Place, lang: Lang): Place {
  if (place.source === "example" && place.country === "FR" && lang === "zh") {
    return { ...place, ...(placeCopy[place.id]?.zh ?? {}), city: frenchCitiesZh[place.city] ?? placeCopy[place.id]?.zh?.city ?? localizeCity(place.city, "zh") };
  }
  if (place.source === "shared" || place.source === "private") {
    // Student-written text stays as written; only our own labels are translated.
    return {
      ...place,
      city: localizeCity(place.city, lang),
      area: countryName(place.country, lang),
      tags: place.tags.map((tag) => filterCopy[lang][tag] ?? tag),
    };
  }
  return { ...place, ...(placeCopy[place.id]?.[lang] ?? {}) };
}

// D1 returns "YYYY-MM-DD HH:MM:SS" in UTC, which Safari can't parse without the ISO "T" and "Z".
function formatDate(value: string, lang: Lang) {
  const date = new Date(value.includes("T") ? value : `${value.replace(" ", "T")}Z`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(lang === "zh" ? "zh-CN" : "en-GB");
}

const lastVisitKey = "eurotour:last-visit";

// Fire and forget: usage counts must never get in the way of using the app.
function sendEvent(event: { type: "visit" | "join"; city?: string; name?: string; lang: Lang }) {
  fetch("/api/events", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(event),
    keepalive: true,
  }).catch(() => {});
}

// The "add my city" field appears because someone tapped to add one, so put the cursor there.
const focusOnMount = (node: HTMLInputElement | null) => node?.focus();

// Second line under a place's name: "罗马斗兽场 · 罗马 · 意大利" in Chinese, "Rome · Italy" in English.
// Expects a place already passed through localizePlace so the city is translated.
function placeSubtitle(place: Place, lang: Lang) {
  const parts = [lang === "zh" ? place.nameZh : "", place.city, countryName(place.country, lang)].filter(Boolean);
  return parts.filter((part, index) => parts.indexOf(part) === index).join(" · ");
}

function timeAgo(value: string, lang: Lang) {
  const c = copy[lang];
  const date = new Date(value.includes("T") ? value : `${value.replace(" ", "T")}Z`);
  const minutes = Math.max(0, Math.round((Date.now() - date.getTime()) / 60000));
  if (Number.isNaN(minutes) || minutes < 1) return c.justNow;
  if (minutes < 60) return c.minutesAgo.replace("{n}", String(minutes));
  if (minutes < 60 * 24) return c.hoursAgo.replace("{n}", String(Math.round(minutes / 60)));
  if (minutes < 60 * 24 * 30) return c.daysAgo.replace("{n}", String(Math.round(minutes / 1440)));
  return formatDate(value, lang);
}

function reviewSummary(stats: ReviewStats | undefined, lang: Lang) {
  const count = stats?.count ?? 0;
  // No reviews yet: say nothing rather than "no reviews".
  if (count === 0) return "";
  const reviews = `${count} ${count === 1 ? copy[lang].reviewOne : copy[lang].reviewMany}`;
  return stats?.rating ? `★ ${stats.rating.toFixed(1)} · ${reviews}` : reviews;
}

// The rating aspects for a place come from its category; example places use their first category tag.
function placeAspects(place: Place) {
  return aspectsForCategory(place.category);
}

function averageAspects(reviews: SharedReview[]): AspectRatings {
  const totals: Partial<Record<RatingAspect, number[]>> = {};
  for (const review of reviews) {
    for (const [aspect, score] of Object.entries(review.aspects) as [RatingAspect, number][]) {
      (totals[aspect] ??= []).push(score);
    }
  }
  return Object.fromEntries(
    Object.entries(totals).map(([aspect, scores]) => [aspect, Math.round((scores.reduce((sum, score) => sum + score, 0) / scores.length) * 10) / 10]),
  ) as AspectRatings;
}

// "Name, address or city, Country": what Google Maps needs to find a place without coordinates.
function mapsQuery(place: Place) {
  return `${place.name}, ${place.address || place.city}, ${countryName(place.country, "en")}`;
}

function googleMapsSearchUrl(place: Place) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery(place))}`;
}

const storageKey = "eurotour:v1";
// No background on <main>: the page colour comes from <body>, so fixed grain layers placed
// behind a page (negative z-index) show through without each page needing its own stacking
// context, which would trap pop-up sheets underneath the bottom nav.
const mainBackground = "min-h-screen text-slate-900";

const defaultState: StoredState = {
  onboarded: false,
  // New visitors start in Chinese; the toggle switches to English.
  lang: "zh",
  profileName: "",
  exchangeSchool: "",
  exchangeCity: "Paris",
  wishCountries: [],
  savedLists: { want: [], weekend: [], nearSchool: [], visited: [] },
  visited: [],
  myReviewIds: [],
  mySpotIds: [],
  visitedCountries: [],
  visitedCities: {},
  trips: [],
  avatar: "",
};

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isTrip(value: unknown): value is Trip {
  const trip = value as Partial<Trip> | null;
  return (
    !!trip &&
    typeof trip.id === "string" &&
    typeof trip.country === "string" &&
    typeof trip.city === "string" &&
    typeof trip.month === "string" &&
    isStringArray(trip.placeIds) &&
    isStringArray(trip.customPlaces) &&
    typeof trip.thoughts === "string" &&
    (trip.rating === undefined || typeof trip.rating === "number") &&
    typeof trip.createdAt === "string"
  );
}

function loadStoredState(): StoredState {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return defaultState;
    const stored = JSON.parse(raw) as Partial<StoredState> | null;
    if (!stored || typeof stored !== "object") return defaultState;
    const savedLists = { ...defaultState.savedLists };
    for (const listId of Object.keys(savedLists) as SavedListId[]) {
      const list = stored.savedLists?.[listId];
      if (isStringArray(list)) savedLists[listId] = list;
    }
    return {
      onboarded: stored.onboarded === true,
      lang: stored.lang === "en" ? "en" : "zh",
      profileName: typeof stored.profileName === "string" ? stored.profileName : "",
      exchangeSchool: typeof stored.exchangeSchool === "string" ? stored.exchangeSchool : "",
      exchangeCity:
        typeof stored.exchangeCity === "string" && allExchangeCities().some((city) => city.name === stored.exchangeCity)
          ? stored.exchangeCity
          : defaultState.exchangeCity,
      wishCountries: isStringArray(stored.wishCountries)
        ? stored.wishCountries.filter((code) => countries.some((item) => item.code === code))
        : [],
      savedLists,
      visited: isStringArray(stored.visited) ? stored.visited : [],
      myReviewIds: isStringArray(stored.myReviewIds) ? stored.myReviewIds : [],
      mySpotIds: isStringArray(stored.mySpotIds) ? stored.mySpotIds : [],
      trips: Array.isArray(stored.trips) ? stored.trips.filter(isTrip) : [],
      avatar: typeof stored.avatar === "string" && stored.avatar.startsWith("data:image/") ? stored.avatar : "",
      visitedCountries: isStringArray(stored.visitedCountries)
        ? stored.visitedCountries.filter((code) => countries.some((item) => item.code === code))
        : [],
      visitedCities:
        stored.visitedCities && typeof stored.visitedCities === "object"
          ? Object.fromEntries(
              Object.entries(stored.visitedCities as Record<string, Partial<CityPicks>>)
                .filter(([code, picks]) => countries.some((item) => item.code === code) && picks && typeof picks === "object")
                .map(([code, picks]) => [code, { on: isStringArray(picks.on) ? picks.on : [], off: isStringArray(picks.off) ? picks.off : [] }]),
            )
          : {},
    };
  } catch {
    return defaultState;
  }
}

// Places a student keeps to themselves, photos included. Stored under their own key so a
// full browser storage only stops new private places, never the rest of the profile.
const privatePlacesKey = "eurotour:private-places";

function loadPrivatePlaces(): Place[] {
  try {
    const saved = JSON.parse(window.localStorage.getItem(privatePlacesKey) ?? "[]");
    return Array.isArray(saved)
      ? saved.filter((place) => place && typeof place.id === "string" && typeof place.name === "string").map((place) => ({ ...place, source: "private" as const }))
      : [];
  } catch {
    return [];
  }
}

// Secret keys the server handed back when this phone published a place; holding one is what
// lets you edit or delete that share later.
const editKeysKey = "eurotour:edit-keys";

function loadEditKeys(): Record<string, string> {
  try {
    const saved = JSON.parse(window.localStorage.getItem(editKeysKey) ?? "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}

// A claim link (…/#claim=spot-12.KEY) hands this phone the edit key of an older share, so its
// author can edit it and have their avatar on it like any newer share. It works opened as a
// link, or pasted under Profile → More (the home-screen app has no address bar).
function parseClaim(text: string) {
  const match = text.match(/claim=(spot-\d+)\.([A-Za-z0-9_-]{20,})/);
  return match ? { id: match[1], key: match[2] } : null;
}

function readClaim() {
  return window.location.hash.startsWith("#claim=") ? parseClaim(window.location.hash) : null;
}

function saveEditKeys(keys: Record<string, string>) {
  try {
    window.localStorage.setItem(editKeysKey, JSON.stringify(keys));
  } catch {
    // Without storage the share just can't be edited later.
  }
}

function savePrivatePlaces(places: Place[]) {
  try {
    window.localStorage.setItem(privatePlacesKey, JSON.stringify(places));
    return true;
  } catch {
    return false;
  }
}

// Most phones send JPEG; many Android phones save HEIC/HEIF, which browsers other than
// Safari can't open. Tell those apart so the error can say what to do.
class PhotoFormatError extends Error {}

const maxPhotoChars = 450_000;

function loadPhoto(file: File): Promise<HTMLImageElement> {
  const looksHeic = /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(looksHeic ? new PhotoFormatError("heic") : new Error("image"));
    };
    img.src = url;
  });
}

type PhotoRect = { x: number; y: number; width: number; height: number };

// Turns (part of) a photo into an upload: longest side 1200px, JPEG, stepping quality and size
// down until it fits comfortably under the server limit. Re-drawing it on a canvas also drops
// the photo's hidden data, such as where it was taken.
function encodePhoto(image: HTMLImageElement, rect: PhotoRect = { x: 0, y: 0, width: image.width, height: image.height }) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  let dataUrl = "";
  for (const side of [1200, 1000, 800]) {
    const scale = Math.min(1, side / Math.max(rect.width, rect.height));
    canvas.width = Math.max(1, Math.round(rect.width * scale));
    canvas.height = Math.max(1, Math.round(rect.height * scale));
    context.drawImage(image, rect.x, rect.y, rect.width, rect.height, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.78, 0.65, 0.5]) {
      dataUrl = canvas.toDataURL("image/jpeg", quality);
      if (dataUrl.length <= maxPhotoChars) return dataUrl;
    }
  }
  return dataUrl;
}

// Each country's cover on the trip page: a photo of one of your places there, or your own
// photo. Kept under its own key (like private places) so a full storage never blocks the rest.
type TripCover = { placeId?: string; photo?: string };
const tripCoversKey = "eurotour:trip-covers";

function loadTripCovers(): Record<string, TripCover> {
  if (typeof window === "undefined") return {};
  try {
    const saved = JSON.parse(window.localStorage.getItem(tripCoversKey) ?? "{}") as Record<string, TripCover>;
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}

function saveTripCovers(covers: Record<string, TripCover>) {
  try {
    window.localStorage.setItem(tripCoversKey, JSON.stringify(covers));
    return true;
  } catch {
    return false;
  }
}

// A cover only needs to fill a phone-wide banner, so it is kept smaller than a place photo,
// which also keeps "迁移数据" well under its size limit.
// The trip cover banner's shape (full phone width × 14rem), width ÷ height.
const coverRatio = 16 / 9;

function encodeCover(image: HTMLImageElement, rect: PhotoRect = { x: 0, y: 0, width: image.width, height: image.height }) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  let dataUrl = "";
  for (const side of [1000, 800, 640]) {
    const scale = Math.min(1, side / Math.max(rect.width, rect.height));
    canvas.width = Math.max(1, Math.round(rect.width * scale));
    canvas.height = Math.max(1, Math.round(rect.height * scale));
    context.drawImage(image, rect.x, rect.y, rect.width, rect.height, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.72, 0.6]) {
      dataUrl = canvas.toDataURL("image/jpeg", quality);
      if (dataUrl.length <= 200_000) return dataUrl;
    }
  }
  return dataUrl;
}

function saveStoredState(state: StoredState) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // Storage can be full or blocked (private mode); the app keeps working in memory.
  }
}

async function postJson<T>(url: string, body: unknown, method = "POST"): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = (await response.json().catch(() => ({}))) as T & { error?: string };
    return response.ok ? { ok: true, data } : { ok: false, error: data.error ?? "failed" };
  } catch {
    return { ok: false, error: "network" };
  }
}

const subscribeToNothing = () => () => {};

// Every background picture the app uses. They're fetched and decoded together before the app
// first shows; the Image objects are kept so the browser holds on to the decoded pictures and
// switching pages never has to wait for one.
const backdropImages = ["home-band", "home-flow", "bg-feed", "bg-trips", "bg-saved", "bg-profile", "xmas-red"].map((name) => `/style/${name}.webp`);
const keptBackdrops: HTMLImageElement[] = [];
let backdropsLoading: Promise<void> | null = null;
function loadBackdrops() {
  backdropsLoading ??= Promise.all(
    backdropImages.map((src) => {
      const image = new Image();
      image.src = src;
      keptBackdrops.push(image);
      return image.decode().catch(() => {});
    }),
  ).then(() => {});
  return backdropsLoading;
}

export default function Home() {
  // localStorage only exists in the browser, so render an empty shell on the server
  // and mount the app once we are on the client.
  const isClient = useSyncExternalStore(subscribeToNothing, () => true, () => false);
  // Bumping the session remounts App, so every piece of state starts over from storage.
  const [session, setSession] = useState(0);
  // Show the app only once every background picture is downloaded and decoded, so no band of
  // grain pops in after the page is already showing. A slow network waits at most 4 seconds.
  const [backdropsReady, setBackdropsReady] = useState(false);
  useEffect(() => {
    let done = false;
    const show = () => {
      if (done) return;
      done = true;
      setBackdropsReady(true);
    };
    loadBackdrops().then(show);
    const timer = window.setTimeout(show, 4000);
    return () => window.clearTimeout(timer);
  }, []);
  if (!isClient || !backdropsReady) return <main className={mainBackground} />;
  const signOut = (lang: Lang) => {
    // There are no accounts: signing out forgets this device's profile, but keeps the language.
    saveStoredState({ ...defaultState, lang });
    savePrivatePlaces([]);
    saveEditKeys({});
    setSession((current) => current + 1);
    window.scrollTo({ top: 0 });
  };
  return <App key={session} onSignOut={signOut} />;
}

function App({ onSignOut }: { onSignOut: (lang: Lang) => void }) {
  const [initial] = useState(loadStoredState);
  const [page, setPage] = useState<Page>("home");
  const [transition, setTransition] = useState<PageTransition>("fade");
  const [returnTo, setReturnTo] = useState<Page>("home");
  const scrollMemory = useRef<Partial<Record<Page, number>>>({});
  const pendingScroll = useRef(0);
  const [lang, setLang] = useState<Lang>(initial.lang);
  const [onboarded, setOnboarded] = useState(initial.onboarded);
  // First-time visitors see the welcome screen before setup; returning users never do.
  const [welcomed, setWelcomed] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [activeFilter, setActiveFilter] = useState("All");
  const [country, setCountry] = useState("All");
  // The country page opened from the home flag strip.
  const [countryPage, setCountryPage] = useState<CountryCode>("FR");
  const [searchQuery, setSearchQuery] = useState("");
  const [exchangeCity] = useState(initial.exchangeCity);
  const [profileName, setProfileName] = useState(initial.profileName);
  const [exchangeSchool, setExchangeSchool] = useState(initial.exchangeSchool);
  const [wishCountries, setWishCountries] = useState<string[]>(initial.wishCountries);
  const [selected, setSelected] = useState<Place>(examplePlaces[0]);
  const [savedLists, setSavedLists] = useState<Record<SavedListId, string[]>>(initial.savedLists);
  const [visited, setVisited] = useState<string[]>(initial.visited);
  const [myReviewIds, setMyReviewIds] = useState<string[]>(initial.myReviewIds);
  const [mySpotIds, setMySpotIds] = useState<string[]>(initial.mySpotIds);
  const [avatar, setAvatar] = useState(initial.avatar);

  // Android Chrome offers a real "install" prompt; keep it for the guide's one-tap button.
  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  // Suggest adding Been There to the home screen only once someone has set up and had a few
  // seconds on Home: asking before they've seen anything is a wall, not a welcome. (The
  // welcome page still has its own "add to home screen" card for anyone who wants it first.)
  // On iPhone the home-screen app has its own storage, so the guide points to the transfer code.
  useEffect(() => {
    if (!onboarded || page !== "home" || !shouldSuggestInstall()) return;
    const timer = setTimeout(() => setInstallOpen(true), 4000);
    return () => clearTimeout(timer);
  }, [onboarded, page]);

  // Anonymous usage counts (see /api/events): one "visit" per browser per day.
  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    try {
      if (window.localStorage.getItem(lastVisitKey) === today) return;
      window.localStorage.setItem(lastVisitKey, today);
    } catch {
      return;
    }
    sendEvent({ type: "visit", lang: initial.lang });
  }, [initial.lang]);
  const [visitedCountries, setVisitedCountries] = useState<string[]>(initial.visitedCountries);
  const [visitedCities, setVisitedCities] = useState<Record<string, CityPicks>>(initial.visitedCities);
  const [shareDraft, setShareDraft] = useState<ShareDraft>({ country: "FR", city: "", name: "" });
  const [trips, setTrips] = useState<Trip[]>(initial.trips);
  const [editingTripId, setEditingTripId] = useState<string | null>(null);
  const [newTripCountry, setNewTripCountry] = useState("FR");
  const [focusCountry, setFocusCountry] = useState<string | null>(null);
  const [sharedPlaces, setSharedPlaces] = useState<Place[]>([]);
  const [sharedStatus, setSharedStatus] = useState<LoadStatus>("loading");
  // Warm up the animation library so scroll reveals are ready before their lists paint.
  useEffect(() => {
    loadGsap();
    // After the first screen has settled, so it never competes with it for the connection.
    const timer = window.setTimeout(() => {
      loadReplayPlayer().then(enableOffline, enableOffline);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, []);
  const [reloadKey, setReloadKey] = useState(0);
  // The collection sheet open on the home page, so "back" from a place returns to it.
  const [openCollection, setOpenCollection] = useState<string | null>(null);
  const [reviewText, setReviewText] = useState("");
  const saved = useMemo(() => Array.from(new Set(Object.values(savedLists).flat())), [savedLists]);
  // "Want to go" = the heart. Older weekend / near-school lists count as want-to-go too.
  const wanted = useMemo(() => Array.from(new Set([...savedLists.want, ...savedLists.weekend, ...savedLists.nearSchool])), [savedLists]);
  const [privatePlaces, setPrivatePlaces] = useState<Place[]>(loadPrivatePlaces);
  const [claim] = useState(readClaim);
  const [editKeys, setEditKeys] = useState<Record<string, string>>(() => {
    const keys = loadEditKeys();
    return claim ? { ...keys, [claim.id]: claim.key } : keys;
  });
  const [claimToast, setClaimToast] = useState(Boolean(claim));
  // The place being edited in the share form, or null when sharing a new one.
  const [editingPlace, setEditingPlace] = useState<Place | null>(null);
  const places = useMemo(() => [...privatePlaces, ...sharedPlaces, ...examplePlaces], [privatePlaces, sharedPlaces]);
  const customCollections = useMemo(() => customCollectionNames(places), [places]);

  useEffect(() => {
    saveStoredState({ onboarded, lang, profileName, exchangeSchool, exchangeCity, wishCountries, savedLists, visited, myReviewIds, mySpotIds, visitedCountries, visitedCities, trips, avatar });
  }, [onboarded, lang, profileName, exchangeSchool, exchangeCity, wishCountries, savedLists, visited, myReviewIds, mySpotIds, visitedCountries, visitedCities, trips, avatar]);

  // New reviews on places this phone shared and replies to reviews it wrote. Checked when
  // the app opens and on every refresh; the phone's own reviews and replies are left out.
  const [notices, setNotices] = useState<Notice[]>([]);
  const ownedSpotIds = useMemo(() => [...new Set([...mySpotIds, ...Object.keys(editKeys)])], [mySpotIds, editKeys]);
  useEffect(() => {
    if (ownedSpotIds.length === 0 && myReviewIds.length === 0) return;
    let cancelled = false;
    const query = new URLSearchParams({ spots: ownedSpotIds.join(","), reviews: myReviewIds.join(",") });
    fetch(`/api/notifications?${query}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((data: { items: Notice[] }) => {
        if (cancelled) return;
        const mine = new Set([...myReviewIds.map((id) => `review-${id}`), ...loadMyReplies().map((id) => `reply-${id}`)]);
        setNotices(data.items.filter((item) => !mine.has(item.id)));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [reloadKey, ownedSpotIds, myReviewIds]);

  // Notices about places this phone knows, and how far they've been read.
  const [noticesSeen, setNoticesSeen] = useState(() => readStoredText(noticesSeenKey));
  const knownNotices = useMemo(() => {
    const byId = new Map(places.map((place) => [place.id, place]));
    return notices.flatMap((notice) => {
      const place = byId.get(notice.placeId);
      return place ? [{ ...notice, place }] : [];
    });
  }, [notices, places]);
  const hasUnreadNotices = knownNotices.some((notice) => notice.createdAt > noticesSeen);
  const markNoticesRead = () => {
    const newest = knownNotices[0]?.createdAt;
    if (!newest) return;
    setNoticesSeen(newest);
    try {
      window.localStorage.setItem(noticesSeenKey, newest);
    } catch {
      // Then they just show as unread again next time.
    }
  };

  // The newest reviews anywhere, shown in the home feed next to new shares.
  const [latestReviews, setLatestReviews] = useState<SharedReview[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/reviews?latest=1")
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((data: { reviews: SharedReview[] }) => {
        if (!cancelled) setLatestReviews(data.reviews);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/spots")
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((data: { spots: SharedSpot[] }) => {
        if (cancelled) return;
        setSharedPlaces(data.spots.map(sharedSpotToPlace));
        setSharedStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setSharedStatus("error");
      })
      .finally(() => {
        if (!cancelled) setRefreshing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const retryShared = () => {
    setSharedStatus("loading");
    setReloadKey((key) => key + 1);
  };

  const filteredPlaces = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return places.filter((place) => {
      const countryMatches = country === "All" || place.country === country;
      const filterMatches = activeFilter === "All" || place.category === activeFilter;
      const localized = localizePlace(place, lang);
      const searchableText = [
        place.name,
        place.city,
        place.area,
        place.address,
        place.summary,
        place.tip,
        place.studentDeal ?? "",
        place.nameZh ?? "",
        countryName(place.country, "en"),
        countryName(place.country, "zh"),
        ...place.tags,
        localized.name,
        localized.city,
        localized.area,
        localized.address,
        localized.summary,
        localized.tip,
        ...localized.tags,
      ]
        .join(" ")
        .toLowerCase();
      const queryMatches = query.length === 0 || searchableText.includes(query);
      return countryMatches && filterMatches && queryMatches;
    });
  }, [activeFilter, country, lang, places, searchQuery]);

  const countryOptions = useMemo(
    () => countries.map((item) => item.code).filter((code) => places.some((place) => place.country === code)),
    [places],
  );

  const toggleSaved = (id: string) => {
    setSavedLists((current) =>
      [current.want, current.weekend, current.nearSchool].some((list) => list.includes(id))
        ? {
            ...current,
            want: current.want.filter((item) => item !== id),
            weekend: current.weekend.filter((item) => item !== id),
            nearSchool: current.nearSchool.filter((item) => item !== id),
          }
        : { ...current, want: [...current.want, id] },
    );
  };

  // Keep a claimed key, drop it from the address bar, and put this phone's avatar on the share.
  useEffect(() => {
    if (!claim) return;
    saveEditKeys(editKeys);
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    if (avatar) {
      postJson("/api/spot-avatar", { avatar, spots: [{ id: claim.id, editKey: claim.key }] }).then((result) => {
        if (result.ok) setReloadKey((key) => key + 1);
      });
    }
    const timer = setTimeout(() => setClaimToast(false), 4000);
    return () => clearTimeout(timer);
    // Runs once, for the claim link the app was opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A pasted claim link: check the key with the server first, then keep it like a link would.
  const claimShare = async (text: string): Promise<"done" | "invalid" | "wrong" | "network"> => {
    const found = parseClaim(text);
    if (!found) return "invalid";
    const check = await postJson("/api/spots", { id: found.id, editKey: found.key, checkOnly: true }, "PATCH");
    if (!check.ok) return check.error === "network" ? "network" : "wrong";
    const next = { ...editKeys, [found.id]: found.key };
    setEditKeys(next);
    saveEditKeys(next);
    if (avatar) {
      postJson("/api/spot-avatar", { avatar, spots: [{ id: found.id, editKey: found.key }] }).then((result) => {
        if (result.ok) setReloadKey((key) => key + 1);
      });
    }
    return "done";
  };

  // A new profile photo also goes onto everything this phone has shared, so other people
  // see it there too (the edit keys prove the shares are yours).
  const updateAvatar = (next: string) => {
    if (next === avatar) return;
    setAvatar(next);
    const owned = Object.entries(editKeys).map(([id, editKey]) => ({ id, editKey }));
    if (owned.length === 0) return;
    postJson("/api/spot-avatar", { avatar: next, spots: owned }).then((result) => {
      if (result.ok) setReloadKey((key) => key + 1);
    });
  };

  // One-tap "been there": check in and light the country on the map.
  const toggleQuickVisited = (place: Place) => {
    if (!visited.includes(place.id)) {
      setVisitedCountries((current) => (current.includes(place.country) ? current : [...current, place.country]));
    }
    toggleVisited(place.id);
  };

  const toggleVisited = (id: string) => {
    setVisited((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
    setSavedLists((current) => ({
      ...current,
      visited: current.visited.includes(id) ? current.visited.filter((item) => item !== id) : [...current.visited, id],
    }));
  };

  // "Where next": cities with photos that you haven't been to, shuffled each time it opens.
  // Kept here, so coming back from a place finds the board on the same city.
  const [nextCities, setNextCities] = useState<NextCity[]>([]);
  const [nextIndex, setNextIndex] = useState<number | null>(null);
  const findNext = () => {
    const found = new Map<string, Place[]>();
    for (const place of places) {
      if (!place.image || !isCity(place.city)) continue;
      const city = localizeCity(place.city.trim(), "en");
      if (/\p{Script=Han}/u.test(city) || city.length > boardColumns || countryName(place.country, "en").length > boardColumns) continue;
      found.set(`${place.country}:${city}`, [...(found.get(`${place.country}:${city}`) ?? []), place]);
    }
    const been = new Set(countries.flatMap(({ code }) => citiesIn(code, { trips, places, visitedPlaceIds: visited, visitedCities }).map((city) => `${code}:${city.toLowerCase()}`)));
    const cities = [...found]
      .filter(([key]) => !been.has(`${key.slice(0, 3)}${key.slice(3).toLowerCase()}`))
      .map(([key, inCity]): NextCity => {
        const code = key.slice(0, 2);
        const city = key.slice(3);
        return {
          key,
          city,
          country: countryName(code, "en"),
          label: `${localizeCity(city, lang)} ${countryName(code, lang)}`,
          places: inCity.slice(0, 6).map((place) => {
            const shown = localizePlace(place, lang);
            return { id: place.id, image: place.image!, title: shown.name, subtitle: placeSubtitle(shown, lang) };
          }),
        };
      });
    for (let index = cities.length - 1; index > 0; index -= 1) {
      const other = Math.floor(Math.random() * (index + 1));
      [cities[index], cities[other]] = [cities[other], cities[index]];
    }
    setNextCities(cities);
    setNextIndex(cities.length > 0 ? 0 : null);
  };

  // Going deeper (tab -> place -> review) expands or slides in; coming back reverses it;
  // switching tabs fades. Each page keeps its scroll position for when you come back.
  const navigateTo = (nextPage: Page) => {
    if (nextPage === page) return;
    pageChanging();
    scrollMemory.current[page] = window.scrollY;
    const from = pageDepth[page];
    const to = pageDepth[nextPage];
    if (from === 0 && to > 0) setReturnTo(page);
    if (nextPage === "country" || nextPage === "myReviews" || nextPage === "search" || nextPage === "christmas") setHubPage(nextPage);
    else if (to === 0) setHubPage(null);
    pendingScroll.current = to <= from ? (scrollMemory.current[nextPage] ?? 0) : 0;
    setTransition(to > from ? (nextPage === "detail" ? "expand" : "slide") : to < from ? "back" : "fade");
    setPage(nextPage);
  };

  // A page between a tab and a place (a country page, my reviews) that "back" should return to.
  const [hubPage, setHubPage] = useState<Page | null>(null);
  const goBack = () => {
    const leave = () => navigateTo(hubPage && page !== hubPage ? hubPage : returnTo);
    // Leaving a place: its photo shrinks back into the card it came from.
    const hero = page === "detail" ? document.querySelector<HTMLElement>(".detail-hero") : null;
    if (!morphPhoto(hero, leave, () => returnPhoto(selected.id, cardPosition.current))) leave();
  };
  // Which of the place's photos on the page was tapped, when it's shown more than once.
  const cardPosition = useRef(0);
  useEffect(rememberTaps, []);

  useLayoutEffect(() => {
    window.scrollTo({ top: pendingScroll.current, behavior: "instant" });
  }, [page, selected.id]);

  const openPlace = (place: Place) => {
    const open = () => {
      setSelected(place);
      navigateTo("detail");
    };
    const card = tappedPhoto(place.id);
    cardPosition.current = card?.position ?? 0;
    if (!morphPhoto(card?.photo ?? null, open, () => document.querySelector<HTMLElement>(".detail-hero"))) open();
  };

  // Returns false when the phone has no room left to store it.
  const handleSavedPrivate = (place: Place) => {
    const next = [place, ...privatePlaces];
    if (!savePrivatePlaces(next)) return false;
    setPrivatePlaces(next);
    openPlace(place);
    return true;
  };

  const handleShared = (spot: SharedSpot, editKey?: string, reviewId?: string) => {
    // The sharer's words went in as the place's first review; remember it as theirs.
    if (reviewId) setMyReviewIds((current) => [...current, reviewId]);
    if (editKey) {
      const next = { ...editKeys, [spot.id]: editKey };
      saveEditKeys(next);
      setEditKeys(next);
    }
    const place = sharedSpotToPlace(spot);
    setSharedPlaces((current) => [place, ...current]);
    setMySpotIds((current) => [...current, spot.id]);
    openPlace(place);
  };

  const handleReviewed = (review: SharedReview) => {
    setMyReviewIds((current) => [...current, review.id]);
    setReviewText("");
    // Refresh averages in the background; the detail page loads its own reviews.
    setReloadKey((key) => key + 1);
  };

  const openShare = (countryCode: CountryCode = "FR", city = "", name = "") => {
    setEditingPlace(null);
    setShareDraft({ country: countryCode, city, name });
    navigateTo("share");
  };

  const openEdit = (place: Place) => {
    setEditingPlace(place);
    navigateTo("share");
  };

  // After an edit, swap the place everywhere it is shown and go back to its page.
  const handleEdited = (place: Place) => {
    if (place.source === "private") {
      const next = privatePlaces.map((item) => (item.id === place.id ? place : item));
      if (!savePrivatePlaces(next)) return false;
      setPrivatePlaces(next);
    } else {
      setSharedPlaces((current) => current.map((item) => (item.id === place.id ? place : item)));
    }
    setEditingPlace(null);
    setSelected(place);
    navigateTo("detail");
    return true;
  };

  const deleteOwnPlace = async (place: Place) => {
    if (place.source === "private") {
      const next = privatePlaces.filter((item) => item.id !== place.id);
      savePrivatePlaces(next);
      setPrivatePlaces(next);
    } else {
      const result = await postJson("/api/spots", { id: place.id, editKey: editKeys[place.id] }, "DELETE");
      if (!result.ok) return false;
      setSharedPlaces((current) => current.filter((item) => item.id !== place.id));
      const rest = Object.fromEntries(Object.entries(editKeys).filter(([id]) => id !== place.id));
      saveEditKeys(rest);
      setEditKeys(rest);
    }
    goBack();
    return true;
  };

  const openTripEditor = (tripId: string | null, countryCode = "FR") => {
    setEditingTripId(tripId);
    setNewTripCountry(countryCode);
    navigateTo("tripEdit");
  };

  const saveTrip = (trip: Trip) => {
    setTrips((current) => (current.some((item) => item.id === trip.id) ? current.map((item) => (item.id === trip.id ? trip : item)) : [trip, ...current]));
    setVisitedCountries((current) => (current.includes(trip.country) ? current : [...current, trip.country]));
    // Land on that country's page so the new entry is right there.
    setFocusCountry(trip.country);
    navigateTo("trips");
  };

  const deleteTrip = (tripId: string) => {
    setTrips((current) => current.filter((item) => item.id !== tripId));
    navigateTo("trips");
  };

  return (
    <main className={mainBackground}>
      {/* Room for the bottom nav, which only exists after setup. */}
      <div className={`mx-auto min-h-screen w-full max-w-md overflow-hidden ${onboarded ? "pb-[calc(7rem+env(safe-area-inset-bottom))]" : ""}`}>
        <SwipeBack />
        <BackdropStack page={onboarded ? page : null} />
        <PageVeil key={`veil-${onboarded ? (page === "detail" ? `detail-${selected.id}` : page) : welcomed ? "onboarding" : "welcome"}`} page={onboarded ? page : null} />
        <div key={page === "detail" ? `detail-${selected.id}` : page} className={onboarded ? `page-${transition}` : undefined}>
          {!onboarded && !welcomed && (
            <WelcomeScreen lang={lang} setLang={setLang} onStart={() => setWelcomed(true)} onShowInstall={() => setInstallOpen(true)} />
          )}
          {!onboarded && welcomed && (
            <OnboardingPage
              lang={lang}
              setLang={setLang}
              profileName={profileName}
              setProfileName={setProfileName}
              wishCountries={wishCountries}
              setWishCountries={setWishCountries}
              visitedCountries={visitedCountries}
              setVisitedCountries={setVisitedCountries}
              onDone={() => {
                setOnboarded(true);
                sendEvent({ type: "join", city: "", name: profileName.trim(), lang });
              }}
            />
          )}
          {onboarded && page === "home" && (
            <DiscoveryPage
              lang={lang}
              setLang={setLang}
              profileName={profileName}
              litCount={visitedCountries.length}
              onOpenTrips={() => navigateTo("trips")}
              onBrowseCountry={(code) => {
                setCountryPage(code as CountryCode);
                navigateTo("country");
              }}
              allPlaces={places}
              onOpenSearch={() => navigateTo("search")}
              openCollection={openCollection}
              setOpenCollection={setOpenCollection}
              wishCountries={wishCountries}
              setWishCountries={setWishCountries}
              onOpenPlace={openPlace}
              onSave={toggleSaved}
              saved={wanted}
              onOpenChristmas={() => navigateTo("christmas")}
              nextCities={nextCities}
              nextIndex={nextIndex}
              setNextIndex={setNextIndex}
              onFindNext={findNext}
            />
          )}
          {onboarded && page === "christmas" && showChristmas() && (
            <ChristmasPage lang={lang} onBack={goBack} />
          )}
          {onboarded && page === "myReviews" && (
            <MyReviewsPage lang={lang} reviewIds={myReviewIds} places={places} onBack={goBack} onOpenPlace={openPlace} />
          )}
          {onboarded && page === "country" && (
            <CountryPage
              lang={lang}
              code={countryPage}
              places={places}
              saved={wanted}
              wishCountries={wishCountries}
              setWishCountries={setWishCountries}
              onBack={goBack}
              onOpenPlace={openPlace}
              onSave={toggleSaved}
              onShare={(city) => openShare(countryPage, city)}
            />
          )}
          {onboarded && page === "feed" && (
            <FeedPage
              lang={lang}
              sharedPlaces={sharedPlaces}
              allPlaces={places}
              sharedStatus={sharedStatus}
              latestReviews={latestReviews}
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                setReloadKey((key) => key + 1);
              }}
              onRetry={retryShared}
              onShare={() => openShare()}
              onOpenPlace={openPlace}
              onSave={toggleSaved}
              saved={wanted}
              notices={knownNotices}
              noticesSeen={noticesSeen}
              onNoticesOpened={markNoticesRead}
              onOpenChristmas={() => navigateTo("christmas")}
            />
          )}
          {onboarded && page === "search" && (
            <SearchPage
              lang={lang}
              onBack={goBack}
              country={country}
              setCountry={setCountry}
              countryOptions={countryOptions}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              activeFilter={activeFilter}
              setActiveFilter={setActiveFilter}
              places={filteredPlaces}
              onOpenPlace={openPlace}
              onSave={toggleSaved}
              saved={wanted}
              visited={visited}
              onToggleVisited={toggleQuickVisited}
            />
          )}
          {onboarded && page === "saved" && (
            <SavedPage
              lang={lang}
              wanted={wanted}
              allPlaces={places}
              onOpenPlace={openPlace}
              onSave={toggleSaved}
              onGoHome={() => navigateTo("home")}
              priorityCountries={[...wishCountries, ...visitedCountries]}
            />
          )}
          {onboarded && page === "detail" && (
            <DetailPage
              key={selected.id}
              lang={lang}
              place={selected}
              saved={wanted.includes(selected.id)}
              onSave={() => toggleSaved(selected.id)}
              visited={visited.includes(selected.id)}
              onToggleVisited={() => toggleQuickVisited(selected)}
              isOwner={selected.source === "private" || Boolean(editKeys[selected.id])}
              onEdit={() => openEdit(selected)}
              onDelete={() => deleteOwnPlace(selected)}
              reviewText={reviewText}
              setReviewText={setReviewText}
              profileName={profileName}
              setProfileName={setProfileName}
              onReviewed={handleReviewed}
              onBack={goBack}
            />
          )}
          {onboarded && page === "share" && (
            <SharePage
              key={editingPlace?.id ?? "new"}
              lang={lang}
              initialDraft={shareDraft}
              editing={editingPlace}
              editKey={editingPlace ? editKeys[editingPlace.id] : undefined}
              onEdited={handleEdited}
              profileName={profileName}
              setProfileName={setProfileName}
              onShared={handleShared}
              onSavedPrivate={handleSavedPrivate}
              avatar={avatar}
              onBack={goBack}
              customCollections={customCollections}
              existingPlaces={places}
              onOpenPlace={openPlace}
            />
          )}
          {onboarded && page === "trips" && (
            <TripsPage
              lang={lang}
              profileName={profileName}
              trips={trips}
              places={places}
              visitedCountries={visitedCountries}
              setVisitedCountries={setVisitedCountries}
              visitedPlaceIds={visited}
              visitedCities={visitedCities}
              setVisitedCities={setVisitedCities}
              initialCountry={focusCountry}
              onCountryClosed={() => setFocusCountry(null)}
              onBrowseCountry={(code) => {
                setCountry(code);
                navigateTo("search");
              }}
              onAdd={(countryCode) => openTripEditor(null, countryCode)}
              onEdit={(tripId) => openTripEditor(tripId)}
              onOpenPlace={(place, fromCountry) => {
                // Coming back from a place finds the country page it was opened from.
                setFocusCountry(fromCountry ?? null);
                openPlace(place);
              }}
              onShare={openShare}
              onMarkVisited={toggleQuickVisited}
            />
          )}
          {onboarded && page === "tripEdit" && (
            <TripEditor
              key={editingTripId ?? "new"}
              lang={lang}
              trip={trips.find((trip) => trip.id === editingTripId) ?? null}
              defaultCountry={newTripCountry}
              places={places}
              onSave={saveTrip}
              onDelete={deleteTrip}
              onCancel={() => navigateTo("trips")}
            />
          )}
          {onboarded && page === "profile" && (
            <ProfilePage
              lang={lang}
              savedPlaces={places.filter((place) => saved.includes(place.id))}
              visitedPlaces={places.filter((place) => visited.includes(place.id))}
              reviewCount={myReviewIds.length}
              shareCount={mySpotIds.length}
              tripCount={trips.length}
              trips={trips}
              visitedCountries={visitedCountries}
              profileName={profileName}
              setProfileName={setProfileName}
              exchangeSchool={exchangeSchool}
              setExchangeSchool={setExchangeSchool}
              avatar={avatar}
              setAvatar={updateAvatar}
              onOpenCountries={() => navigateTo("trips")}
              onOpenSaved={() => navigateTo("saved")}
              onOpenReviews={() => navigateTo("myReviews")}
              onShowInstall={() => setInstallOpen(true)}
              onSignOut={() => onSignOut(lang)}
              onClaim={claimShare}
              makePosterData={() => buildPosterData(profileName, visitedCountries, trips, places, visited, visitedCities)}
            />
          )}
        </div>
      </div>
      {onboarded && <BottomNav lang={lang} page={pageDepth[page] === 0 ? page : returnTo} setPage={navigateTo} dots={{ feed: hasUnreadNotices }} />}
      {claimToast && (
        <div className="page-fade pointer-events-none fixed inset-x-0 top-6 z-[80] flex justify-center px-5" role="status">
          <span className="flex items-center gap-1.5 rounded-full bg-slate-900/90 px-4 py-2.5 text-sm font-bold text-white shadow-nav">
            <Icon name="verified" filled /> {copy[lang].claimDone}
          </span>
        </div>
      )}
      {installOpen && <InstallGuide lang={lang} installPrompt={installPrompt} beforeSetup={!onboarded} onClose={() => setInstallOpen(false)} />}
    </main>
  );
}

// Poster-style page header: a big English title with an optional action beside it.
function PosterHeader({ title, action, light = false }: { title: string; action?: React.ReactNode; light?: boolean }) {
  return (
    <header className={`flex items-end justify-between gap-3 pt-2 ${light ? "text-white" : "text-slate-900"}`}>
      <h1 className="min-w-0 text-[3.6rem] font-black leading-[0.84] tracking-[-0.06em]">{title}</h1>
      {action}
    </header>
  );
}

// Soft grain cloud behind a page, from public/style.
// Swipe back: put a finger on the left edge of the screen and pull right. An arrow follows the
// finger; let go far enough (or flick) and it presses the back button of whatever is on top
// (the page, or a full-screen sheet), so every page keeps its own idea of "back" (the share
// form goes back a step, the trip editor cancels, a sheet closes). Back buttons opt in with
// `data-back`; on pages without one the gesture does nothing.
function SwipeBack() {
  const [drag, setDrag] = useState<{ y: number; dx: number } | null>(null);
  useEffect(() => {
    const edge = 24;
    const distance = 90;
    let start: { x: number; y: number; time: number } | null = null;
    let active = false;
    let last = 0;
    const backButton = () =>
      [...document.querySelectorAll<HTMLButtonElement>("[data-back]")].filter((button) => !button.disabled && button.getClientRects().length > 0).at(-1) ?? null;
    const onStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (event.touches.length !== 1 || touch.clientX > edge || !backButton()) return;
      start = { x: touch.clientX, y: touch.clientY, time: Date.now() };
      active = false;
      last = 0;
    };
    const onMove = (event: TouchEvent) => {
      if (!start) return;
      const touch = event.touches[0];
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (!active) {
        // Mostly vertical: it's a scroll, not a swipe back.
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
          start = null;
          return;
        }
        if (dx < 10) return;
        active = true;
      }
      event.preventDefault();
      last = dx;
      setDrag({ y: touch.clientY, dx });
    };
    const onEnd = () => {
      if (start && active) {
        const flick = last > 40 && Date.now() - start.time < 250;
        if (last > distance || flick) backButton()?.click();
      }
      start = null;
      active = false;
      setDrag(null);
    };
    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: false });
    document.addEventListener("touchend", onEnd);
    document.addEventListener("touchcancel", onEnd);
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onEnd);
    };
  }, []);
  if (!drag) return null;
  const progress = Math.min(1, drag.dx / 90);
  return (
    <div
      className={`pointer-events-none fixed left-0 z-[90] grid h-11 w-11 place-items-center rounded-full shadow-nav transition-colors ${progress >= 1 ? "bg-sky-500 text-white" : "bg-white/90 text-slate-900"}`}
      style={{ top: drag.y - 22, transform: `translateX(${progress * 36 - 8}px) scale(${0.7 + progress * 0.3})`, opacity: 0.35 + progress * 0.65 }}
      aria-hidden="true"
    >
      <Icon name="arrow_back_ios_new" />
    </div>
  );
}

// The background for each page, shared by the whole app: every picture sits in its own fixed
// layer and the current page's one is faded in, so switching pages cross-fades the grain
// instead of swapping it in one frame. Pages without one (place, country…) show plain grey.
const pageBackdropImage: Partial<Record<Page, "home-flow" | "bg-feed" | "bg-trips" | "bg-saved" | "bg-profile">> = {
  home: "home-flow",
  feed: "bg-feed",
  share: "bg-feed",
  trips: "bg-trips",
  tripEdit: "bg-trips",
  saved: "bg-saved",
  profile: "bg-profile",
  search: "home-flow",
};
const stackedBackdrops = ["home-flow", "bg-feed", "bg-trips", "bg-saved", "bg-profile"] as const;

function BackdropStack({ page }: { page: Page | null }) {
  const active = page ? pageBackdropImage[page] : undefined;
  return (
    <div className="pointer-events-none fixed inset-y-0 left-1/2 -z-[1] w-full max-w-md -translate-x-1/2" aria-hidden="true">
      {stackedBackdrops.map((image) => (
        <div
          key={image}
          className="absolute inset-0 transition-opacity duration-700 ease-out"
          style={{
            opacity: image === active ? 1 : 0,
            backgroundImage: `url(/style/${image}.webp)`,
            backgroundSize: "cover",
            backgroundPosition: "center top",
            backgroundRepeat: "no-repeat",
          }}
        />
      ))}
    </div>
  );
}

// When a page opens, a sheet of its own background covers it and fades away, so the content
// emerges gradually instead of appearing all at once. The veil is a separate layer above the
// page (not a wrapper around it), so frosted glass underneath keeps working while it fades.
function PageVeil({ page }: { page: Page | null }) {
  const image = page ? pageBackdropImage[page] : undefined;
  return (
    <div
      className="page-veil pointer-events-none fixed inset-y-0 left-1/2 z-40 w-full max-w-md -translate-x-1/2 bg-[#ecebe8]"
      style={image ? { backgroundImage: `url(/style/${image}.webp)`, backgroundSize: "cover", backgroundPosition: "center top", backgroundRepeat: "no-repeat" } : undefined}
      aria-hidden="true"
    />
  );
}

// One fixed layer of grain behind the page: it always fills the screen, whatever the length of
// the content, and the content scrolls over it. Kept to the app column on wide screens.
function PageBackdrop({ image }: { image: "bg-feed" | "bg-trips" | "bg-saved" | "bg-profile" | "home-flow" }) {
  return (
    <div
      className="pointer-events-none fixed inset-y-0 left-1/2 -z-[1] w-full max-w-md -translate-x-1/2"
      style={{ backgroundImage: `url(/style/${image}.webp)`, backgroundSize: "cover", backgroundPosition: "center top", backgroundRepeat: "no-repeat" }}
      aria-hidden="true"
    />
  );
}

function Icon({ name, filled = false }: { name: string; filled?: boolean }) {
  return (
    <span
      className="material-symbols-outlined"
      style={{ fontVariationSettings: filled ? "'FILL' 1" : "'FILL' 0" }}
    >
      {name}
    </span>
  );
}

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type InstallPlatform = "standalone" | "wechat" | "ios" | "android" | "desktop";

// Where the person is opening Been There from decides how "add to home screen" works.
function installPlatform(): InstallPlatform {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (window.matchMedia("(display-mode: standalone)").matches || nav.standalone) return "standalone";
  const ua = nav.userAgent;
  if (/MicroMessenger/i.test(ua)) return "wechat";
  if (/iPhone|iPad|iPod/i.test(ua) || (nav.platform === "MacIntel" && nav.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

const installGuideKey = "eurotour:install-guide";
const installSnoozeDays = 7;

// "done" never asks again; "later" waits a week.
function shouldSuggestInstall() {
  const platform = installPlatform();
  if (platform === "standalone" || platform === "desktop") return false;
  try {
    const saved = window.localStorage.getItem(installGuideKey);
    if (saved === "done") return false;
    return !saved || Date.now() - Number(saved) > installSnoozeDays * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

function rememberInstallChoice(choice: "done" | "later") {
  try {
    window.localStorage.setItem(installGuideKey, choice === "done" ? "done" : String(Date.now()));
  } catch {
    // Without storage the guide may come back; that's fine.
  }
}

function InstallGuide({
  lang,
  installPrompt,
  beforeSetup = false,
  onClose,
}: {
  lang: Lang;
  installPrompt: InstallPromptEvent | null;
  beforeSetup?: boolean;
  onClose: () => void;
}) {
  const c = copy[lang];
  const platform = installPlatform();
  const close = (choice: "done" | "later") => {
    rememberInstallChoice(choice);
    onClose();
  };
  const installNow = () => {
    installPrompt?.prompt();
    installPrompt?.userChoice.then((result) => close(result.outcome === "accepted" ? "done" : "later")).catch(() => onClose());
  };
  const steps =
    platform === "wechat" ? c.installStepsWechat : platform === "android" ? c.installStepsAndroid : c.installStepsIos;
  const oneTap = platform === "android" && installPrompt;
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center">
      <button className="absolute inset-0 bg-slate-950/35" onClick={() => close("later")} aria-label={c.installLater} />
      <section className="sheet-up relative w-full max-w-md rounded-t-[2rem] bg-[#ecebe8] px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-5 shadow-nav" role="dialog" aria-modal="true" aria-label={c.installTitle}>
        <span className="mx-auto mb-4 block h-1.5 w-10 rounded-full bg-slate-900/15" aria-hidden="true" />
        <div className="flex items-center gap-3.5">
          <img src="/apple-touch-icon.png" alt="" className="h-14 w-14 shrink-0 rounded-[1rem] shadow-soft" />
          <div>
            <h2 className="text-[1.5rem] font-black leading-tight tracking-[-0.04em]">{c.installTitle}</h2>
            {platform === "wechat" && <p className="mt-1 text-sm leading-5 text-slate-500">{c.installWechatHint}</p>}
          </div>
        </div>
        {platform !== "wechat" && (
          <p className="glass-card mt-4 flex items-start gap-2 rounded-2xl p-3 text-xs font-semibold leading-5 text-slate-700">
            <Icon name="tips_and_updates" /> {beforeSetup ? c.installBeforeSetup : c.installAfterSetup}
          </p>
        )}
        {!oneTap && (
          <ol className="mt-5 space-y-2.5">
            {steps.map((step, index) => (
              <li key={step.text} className="flex items-center gap-3 py-1 text-sm font-semibold leading-5 text-slate-800">
                <span className="w-8 shrink-0 text-[1.4rem] font-black tabular-nums tracking-[-0.04em] text-sky-500">{String(index + 1).padStart(2, "0")}</span>
                <span className="flex-1">{step.text}</span>
                <span className="text-sky-500">
                  <Icon name={step.icon} />
                </span>
              </li>
            ))}
          </ol>
        )}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button className="glass-btn rounded-full py-3 text-sm font-bold text-slate-600" onClick={() => close("later")}>
            {c.installLater}
          </button>
          {oneTap ? (
            <button className="flex items-center justify-center gap-1 rounded-full bg-sky-500 py-3 text-sm font-bold text-white shadow-blue" onClick={installNow}>
              <Icon name="add_to_home_screen" /> {c.installNow}
            </button>
          ) : (
            <button className="rounded-full bg-sky-500 py-3 text-sm font-bold text-white shadow-blue" onClick={() => close("done")}>
              {platform === "wechat" ? c.installGotIt : c.installDone}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

// Rows of European cities that drift sideways behind the welcome title, in alternating
// directions. One row is solid blue; the rest are a quiet grey.
const welcomeCityRows = [
  ["Paris", "Roma", "Praha", "Wien", "Lisboa"],
  ["Berlin", "Madrid", "Amsterdam", "Budapest"],
  ["Barcelona", "Firenze", "Kraków", "Oslo", "Porto"],
  ["København", "Athína", "Bruxelles", "Zürich"],
  ["Venezia", "Dublin", "Stockholm", "Lyon", "Milano"],
];

function WelcomeScreen({
  lang,
  setLang,
  onStart,
  onShowInstall,
}: {
  lang: Lang;
  setLang: (lang: Lang) => void;
  onStart: () => void;
  onShowInstall: () => void;
}) {
  const [transferOpen, setTransferOpen] = useState(false);
  const c = copy[lang];
  const platform = installPlatform();
  const canInstall = platform !== "standalone" && platform !== "desktop";
  const features = [
    { icon: "travel_explore", label: c.welcomeFeatureDiscover },
    { icon: "route", label: c.welcomeFeaturePlan },
    { icon: "public", label: c.welcomeFeatureMap },
  ];
  return (
    <div
      className="flex min-h-[100svh] flex-col px-5 pb-8 pt-5"
      style={{ backgroundImage: "url(/style/home-band.webp), url(/style/home-flow.webp)", backgroundSize: "100% auto, 100% auto", backgroundPosition: "center 6rem, center 30rem", backgroundRepeat: "no-repeat, no-repeat" }}
    >
      <header className="welcome-rise flex items-center justify-between border-b-[1.5px] border-slate-900 pb-2">
        <span className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.08em]">
          <img src="/apple-touch-icon.png" alt="" className="h-6 w-6 rounded-md" />
          BEEN THERE
        </span>
        <LanguageToggle lang={lang} setLang={setLang} />
      </header>

      <div className="-mx-5 mt-6 select-none space-y-1 overflow-hidden" aria-hidden="true">
        {welcomeCityRows.map((row, index) => {
          const line = row.join(" · ") + " · ";
          return (
            <div
              key={index}
              className={`welcome-ticker whitespace-nowrap text-[2.75rem] font-black leading-[1.02] tracking-[-0.05em] ${index === 2 ? "text-sky-500" : "text-slate-900/[0.09]"}`}
              style={{ animationDuration: `${38 + index * 7}s`, animationDirection: index % 2 ? "reverse" : "normal" } as React.CSSProperties}
            >
              {line}
              {line}
            </div>
          );
        })}
      </div>

      <div className="mt-auto">
        <h1 className="welcome-rise text-[4rem] font-black leading-[0.84] tracking-[-0.06em]" style={{ animationDelay: "120ms" }}>
          Hello,
          <br />
          Europe.
        </h1>
        <p className="welcome-rise mt-4 text-[0.95rem] font-semibold leading-snug text-slate-700" style={{ animationDelay: "220ms" }}>
          {c.welcomeTagline}
        </p>
        <ol className="welcome-rise mt-5 space-y-2.5" style={{ animationDelay: "320ms" }}>
          {features.map((feature, index) => (
            <li key={feature.icon} className="flex items-baseline gap-3 text-sm font-semibold text-slate-700">
              <span className="w-7 shrink-0 text-lg font-black tabular-nums tracking-[-0.04em] text-sky-500">{String(index + 1).padStart(2, "0")}</span>
              {feature.label}
            </li>
          ))}
        </ol>
        {canInstall && (
          <button
            className="welcome-rise glass-card mt-6 flex w-full items-center gap-3 rounded-[1.5rem] p-3 text-left transition active:scale-[0.99]"
            style={{ animationDelay: "380ms" }}
            onClick={onShowInstall}
          >
            <img src="/apple-touch-icon.png" alt="" className="h-11 w-11 shrink-0 rounded-xl" />
            <span className="min-w-0 flex-1 text-sm font-bold text-slate-800">{c.welcomeInstallTitle}</span>
            <span className="text-sky-600">
              <Icon name="add_to_home_screen" />
            </span>
          </button>
        )}
        <button
          className={`welcome-rise ${canInstall ? "mt-3" : "mt-7"} flex w-full items-center justify-center gap-2 rounded-full bg-sky-500 py-4 text-base font-bold text-white shadow-blue transition active:scale-[0.98]`}
          style={{ animationDelay: "420ms" }}
          onClick={onStart}
        >
          {c.welcomeStart} <Icon name="arrow_forward" />
        </button>
        {/* Already used Been There in Safari or on another phone: bring that data here first. */}
        <button className="welcome-rise mt-2 w-full py-2.5 text-sm font-bold text-slate-500" style={{ animationDelay: "480ms" }} onClick={() => setTransferOpen(true)}>
          {lang === "zh" ? "用过 Been There？输入迁移码" : "Used Been There before? Enter a transfer code"}
        </button>
        {transferOpen && <TransferSheet lang={lang} startWith="receive" onClose={() => setTransferOpen(false)} />}
      </div>
    </div>
  );
}

function OnboardingPage({
  lang,
  setLang,
  profileName,
  setProfileName,
  wishCountries,
  setWishCountries,
  visitedCountries,
  setVisitedCountries,
  onDone,
}: {
  lang: Lang;
  setLang: (lang: Lang) => void;
  profileName: string;
  setProfileName: (value: string) => void;
  wishCountries: string[];
  setWishCountries: (value: string[]) => void;
  visitedCountries: string[];
  setVisitedCountries: (value: string[]) => void;
  onDone: () => void;
}) {
  const c = copy[lang];
  const [step, setStep] = useState(0);
  const [stepDirection, setStepDirection] = useState<"forward" | "back">("forward");
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const totalSteps = 3;
  const goNext = () => {
    if (step === totalSteps - 1) {
      onDone();
      return;
    }
    setStepDirection("forward");
    setStep((current) => current + 1);
  };
  const goBack = () => {
    setStepDirection("back");
    setStep((current) => Math.max(0, current - 1));
  };

  const questions = [c.nameQuestion, c.visitedQuestion, c.wishQuestion];
  return (
    <div className="relative flex min-h-[100svh] flex-col px-5 pb-8 pt-5">
      <PageBackdrop image="bg-trips" />
      <header className="flex items-center gap-3">
        <button
          data-back
          className="glass-btn grid h-10 w-10 shrink-0 place-items-center rounded-full text-slate-900 transition active:scale-90 disabled:opacity-0"
          disabled={step === 0}
          onClick={goBack}
          aria-label={c.back}
        >
          <Icon name="arrow_back_ios_new" />
        </button>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/50">
          <div className="h-full rounded-full bg-sky-500 transition-all duration-500 ease-out" style={{ width: `${((step + 1) / totalSteps) * 100}%` }} />
        </div>
        <span className="shrink-0 text-sm font-black tabular-nums text-slate-900">
          {step + 1}/{totalSteps}
        </span>
        <LanguageToggle lang={lang} setLang={setLang} />
      </header>
      <div key={`heading-${step}`} className={`onboarding-copy ${stepDirection === "forward" ? "onboarding-copy-forward" : "onboarding-copy-back"}`}>
        <h1 className="mt-10 text-[2.1rem] font-black leading-[1.05] tracking-[-0.04em]">{questions[step]}</h1>
      </div>
      <div key={`step-${step}`} className={`onboarding-step mt-6 ${stepDirection === "forward" ? "onboarding-step-forward" : "onboarding-step-back"}`}>
        {step === 0 && (
          <div>
            <input className="profile-field text-lg" aria-label={c.yourName} placeholder={c.namePlaceholder} value={profileName} onChange={(event) => setProfileName(event.target.value)} />
            <button type="button" className="mt-4 text-xs font-bold text-slate-500 underline underline-offset-2" onClick={() => setPrivacyOpen(true)}>
              {c.privacyTitle}
            </button>
          </div>
        )}
        {privacyOpen && <PrivacySheet lang={lang} onClose={() => setPrivacyOpen(false)} />}
        {step === 1 && <CountryChips lang={lang} selected={visitedCountries} onChange={setVisitedCountries} />}
        {step === 2 && <CountryChips lang={lang} selected={wishCountries} onChange={setWishCountries} />}
      </div>
      <div className="mt-auto pt-8">
        <button className="w-full rounded-full bg-sky-500 py-4 text-base font-bold text-white shadow-blue transition active:scale-[0.98]" onClick={goNext}>
          {step === totalSteps - 1 ? c.startExploring : c.next}
        </button>
        <button className="mt-2 w-full py-2.5 text-sm font-bold text-slate-400" onClick={onDone}>
          {c.skipForNow}
        </button>
      </div>
    </div>
  );
}

// Team picks that fill the feed until students have shared a few places of their own.
const teamPickIds = ["cz-charles-bridge", "it-colosseum", "pt-belem-tower", "gr-oia", "hu-szimpla-kert", "nl-keukenhof"];
const minimumFeedPosts = 4;

// What's new, newest first: a short title and a few words each. Add an entry at the top for
// a release worth mentioning; the bell shows a dot until it's opened once after that.
const appUpdates = [
  { id: "2026-12-25-replay", icon: "play_circle", title: { zh: "旅程回放", en: "Trip replay" }, body: { zh: "在「旅途」的地图上点回放，看着你的旅程飞过地球，还能存成视频。", en: "Tap Replay on the Trips map to fly through your trips, and save it as a video." } },
  { id: "2026-12-25-next", icon: "flight_takeoff", title: { zh: "下一站去哪", en: "Where next" }, body: { zh: "点首页标题旁的问号，翻出一座你还没去过的城市。", en: "Tap the question mark on the home page for a city you haven't been to." } },
  { id: "2026-11-21-posters", icon: "ios_share", title: { zh: "旅途海报", en: "Trip posters" }, body: { zh: "在「旅途」右上角点分享按钮，生成你的 Been there. 海报，有 7 种样式可选。", en: "Tap the share button at the top of Trips to make your Been there. poster, in 7 styles." } },
  { id: "2026-11-21-swipe-back", icon: "swipe_right", title: { zh: "左滑返回", en: "Swipe back" }, body: { zh: "从屏幕左边缘往右滑，就能回到上一页。", en: "Swipe in from the left edge to go back." } },
  { id: "2026-11-21-map-zoom", icon: "zoom_in", title: { zh: "地图可以放大", en: "Zoom the map" }, body: { zh: "两指捏合放大欧洲地图，小国家也能点到。", en: "Pinch the Europe map to zoom in and reach small countries." } },
  { id: "2026-11-21-famous", icon: "where_to_vote", title: { zh: "一键加上去过的名胜", en: "Add famous sights in one tap" }, body: { zh: "「我的旅行」里每个国家都有推荐，点一下就记为去过。", en: "Each country in My trips suggests famous sights to tick off." } },
  { id: "2026-11-20-transfer", icon: "move_up", title: { zh: "迁移数据", en: "Move my data" }, body: { zh: "换手机或添加到桌面时，在「我的 → 迁移数据」用迁移码带走你的数据。", en: "Take your data to a new phone or the home-screen app with a transfer code." } },
  { id: "2026-11-20-new-look", icon: "auto_awesome", title: { zh: "新的样子", en: "A new look" }, body: { zh: "新 logo、颗粒感的蓝色背景和玻璃质感的卡片。", en: "A new logo, grainy blue backgrounds and glass cards." } },
] as const;

const updatesSeenKey = "eurotour:updates-seen";
const noticesSeenKey = "eurotour:notices-seen";
const myRepliesKey = "eurotour:my-replies";

// Someone reviewed a place you shared, or replied to your review.
type Notice = { kind: "review" | "reply"; id: string; placeId: string; author: string; text: string; createdAt: string };

function readStoredText(key: string) {
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

// Replies this phone wrote, so they don't come back as notifications to itself.
function loadMyReplies(): string[] {
  try {
    const parsed: unknown = JSON.parse(readStoredText(myRepliesKey) || "[]");
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function rememberMyReply(id: string) {
  try {
    window.localStorage.setItem(myRepliesKey, JSON.stringify([...loadMyReplies(), id].slice(-200)));
  } catch {
    // Worst case it shows up once as a notification.
  }
}

function readUpdatesSeen() {
  try {
    return window.localStorage.getItem(updatesSeenKey) ?? "";
  } catch {
    return "";
  }
}

// The home page bell: what's new in the app. A dot shows until the latest entry is seen.
function UpdatesButton({ lang }: { lang: Lang }) {
  const c = copy[lang];
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(readUpdatesSeen);
  const latest = appUpdates[0].id;
  const hasNew = seen !== latest;
  const openSheet = () => {
    setOpen(true);
    setSeen(latest);
    try {
      window.localStorage.setItem(updatesSeenKey, latest);
    } catch {
      // Then the dot just shows again next time.
    }
  };
  return (
    <>
      <button
        className="glass-ghost relative grid h-9 w-9 place-items-center rounded-full text-slate-800 transition active:scale-90"
        onClick={openSheet}
        aria-label={c.updatesTitle}
        title={c.updatesTitle}
      >
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z" fill={hasNew ? "currentColor" : "none"} fillOpacity={hasNew ? 0.15 : 0} />
          <path d="M10 20.5a2 2 0 0 0 4 0" />
        </svg>
        {hasNew && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-rose-500" aria-hidden="true" />}
      </button>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center">
          <button className="absolute inset-0 bg-slate-950/35" onClick={() => setOpen(false)} aria-label={c.close} />
          <section className="sheet-up relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-[2rem] bg-[#ecebe8] p-5 pb-8 shadow-nav sm:rounded-[2rem]" role="dialog" aria-modal="true" aria-label={c.updatesTitle}>
            <h2 className="text-lg font-extrabold">{c.updatesTitle}</h2>
            <ul className="mt-4 space-y-3">
              {appUpdates.map((item) => (
                <li key={item.id} className="flex items-center gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sky-50 text-sky-500">
                    <Icon name={item.icon} />
                  </span>
                  <p className="min-w-0 text-sm text-slate-700">
                    <span className="font-bold">{item.title[lang]}</span>
                    <span className="text-slate-400"> · {item.body[lang]}</span>
                  </p>
                </li>
              ))}
            </ul>
            <button className="mt-5 w-full rounded-full bg-sky-500 py-3 text-sm font-bold text-white" onClick={() => setOpen(false)}>
              {c.close}
            </button>
          </section>
        </div>
      )}
    </>
  );
}

// The Feed page bell: new reviews on your shares and replies to your reviews.
function NoticesButton({
  lang,
  notices,
  seenUpTo,
  onOpened,
  onOpenPlace,
}: {
  lang: Lang;
  notices: (Notice & { place: Place })[];
  // createdAt of the newest notice already seen.
  seenUpTo: string;
  onOpened: () => void;
  onOpenPlace: (place: Place) => void;
}) {
  const c = copy[lang];
  const [open, setOpen] = useState(false);
  // What was unread when the sheet opened, so it stays highlighted while it's open.
  const [unreadAtOpen, setUnreadAtOpen] = useState("");
  const hasNew = notices.some((notice) => notice.createdAt > seenUpTo);
  const shown = notices;
  return (
    <>
      <button
        className="relative glass-ghost grid h-9 w-9 place-items-center rounded-full text-slate-900 transition active:scale-90"
        onClick={() => {
          setUnreadAtOpen(seenUpTo);
          setOpen(true);
          onOpened();
        }}
        aria-label={c.noticesTitle}
        title={c.noticesTitle}
      >
        <Icon name="notifications" filled={hasNew} />
        {hasNew && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-rose-500" aria-hidden="true" />}
      </button>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center">
          <button className="absolute inset-0 bg-slate-950/35" onClick={() => setOpen(false)} aria-label={c.close} />
          <section className="sheet-up relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-[2rem] bg-[#ecebe8] p-5 pb-8 shadow-nav sm:rounded-[2rem]" role="dialog" aria-modal="true" aria-label={c.noticesTitle}>
            <h2 className="text-lg font-extrabold">{c.noticesTitle}</h2>
            {shown.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">{c.noticesEmpty}</p>
            ) : (
              <ul className="mt-3 space-y-1">
                  {shown.slice(0, 20).map((notice) => {
                    const placeName = localizePlace(notice.place, lang).name;
                    const unread = notice.createdAt > unreadAtOpen;
                    const hue = [...notice.author].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360;
                    return (
                      <li key={notice.id}>
                        <button
                          className={`flex w-full items-start gap-3 rounded-2xl p-2 text-left transition active:scale-[0.98] ${unread ? "bg-sky-50" : ""}`}
                          onClick={() => {
                            setOpen(false);
                            onOpenPlace(notice.place);
                          }}
                        >
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-extrabold text-white" style={{ background: `hsl(${hue} 70% 55%)` }}>
                            {notice.author.trim().slice(0, 1).toUpperCase() || "?"}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm text-slate-700">
                              <span className="font-bold">{notice.author}</span>{" "}
                              {(notice.kind === "review" ? c.noticeReviewed : c.noticeReplied).replace("{place}", placeName)}
                            </span>
                            <span className="mt-0.5 block truncate text-xs text-slate-400">
                              “{notice.text}” · {timeAgo(notice.createdAt, lang)}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
            )}
            <button className="mt-5 w-full rounded-full bg-sky-500 py-3 text-sm font-bold text-white" onClick={() => setOpen(false)}>
              {c.close}
            </button>
          </section>
        </div>
      )}
    </>
  );
}

const posterTipKey = "eurotour:poster-tip";

function DiscoveryPage({
  lang,
  setLang,
  profileName,
  litCount,
  onOpenTrips,
  onBrowseCountry,
  allPlaces,
  onOpenSearch,
  openCollection,
  setOpenCollection,
  wishCountries,
  setWishCountries,
  onOpenPlace,
  onSave,
  saved,
  onOpenChristmas,
  nextCities,
  nextIndex,
  setNextIndex,
  onFindNext,
}: {
  lang: Lang;
  setLang: (lang: Lang) => void;
  profileName: string;
  litCount: number;
  // The "where next" board: its shuffled cities, and which one is up (null = closed).
  nextCities: NextCity[];
  nextIndex: number | null;
  setNextIndex: (index: number | null) => void;
  onFindNext: () => void;
  onOpenTrips: () => void;
  onBrowseCountry: (countryCode: string) => void;
  allPlaces: Place[];
  onOpenSearch: () => void;
  openCollection: string | null;
  setOpenCollection: (id: string | null) => void;
  wishCountries: string[];
  setWishCountries: (codes: string[]) => void;
  onOpenPlace: (place: Place) => void;
  onSave: (id: string) => void;
  saved: string[];
  onOpenChristmas: () => void;
}) {
  const c = copy[lang];
  const name = profileName.trim();
  // A one-time pointer to the trip posters; gone for good once tapped or closed.
  const [showPosterTip, setShowPosterTip] = useState(() => {
    try {
      return window.localStorage.getItem(posterTipKey) !== "seen";
    } catch {
      return false;
    }
  });
  const hidePosterTip = () => {
    setShowPosterTip(false);
    try {
      window.localStorage.setItem(posterTipKey, "seen");
    } catch {
      // Then it shows again next time; harmless.
    }
  };

  return (
    // The flowing grain is a fixed layer that fills the screen however long the page is; only
    // the band behind the title scrolls with the page.
    <div
      className="relative space-y-5 bg-no-repeat px-5 pt-4"
      style={{ backgroundImage: "url(/style/home-band.webp)", backgroundSize: "100% auto", backgroundPosition: "center 3.5rem", backgroundRepeat: "no-repeat" }}
    >
      <header>
        <div className="flex items-center justify-between border-b-[1.5px] border-slate-900 pb-2">
          <span className="text-[11px] font-semibold tracking-[0.08em]">BEEN THERE</span>
          <div className="flex items-center gap-2">
            <UpdatesButton lang={lang} />
            <LanguageToggle lang={lang} setLang={setLang} />
          </div>
        </div>
        <div className="mt-6 flex items-end justify-between">
          <h1 className="text-[4.25rem] font-black leading-[0.84] tracking-[-0.06em]">
            Where
            <br />
            next.
          </h1>
          <WhereNextTile label={lang === "zh" ? "帮我选下一站" : "Pick my next stop"} onOpen={onFindNext} />
        </div>
        {/* A small personal line: who you are and how far you've got. */}
        {(name || litCount > 0) && (
          <p className="mt-4 w-fit rounded-full bg-white/75 px-3 py-1 text-sm font-bold text-slate-800">
            {lang === "zh"
              ? [name, litCount > 0 ? `已点亮 ${litCount} 个国家` : "下一站去哪？"].filter(Boolean).join("，")
              : [name, litCount > 0 ? `${litCount} ${litCount === 1 ? "country" : "countries"} lit up` : "where to first?"].filter(Boolean).join(" · ")}
          </p>
        )}
      </header>

      <button
        className="glass-btn flex w-full items-center gap-2 rounded-full bg-white/70! px-4 py-3 text-left text-sm font-semibold text-slate-600 transition active:scale-[0.99]"
        onClick={onOpenSearch}
      >
        <span className="text-sky-500"><Icon name="search" /></span>
        {c.searchPlaceholder}
      </button>

      {showPosterTip && (
        <div className="glass-card flex items-center gap-3 rounded-[1.5rem] py-2.5 pl-3 pr-2">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sky-500 text-white">
            <Icon name="ios_share" />
          </span>
          <button className="min-w-0 flex-1 text-left" onClick={() => { hidePosterTip(); onOpenTrips(); }}>
            <span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-sky-600">{lang === "zh" ? "新功能" : "New"}</span>
            <span className="block truncate text-sm font-bold text-slate-900">{lang === "zh" ? "生成你的 Been there. 旅途海报 →" : "Make your Been there. trip poster →"}</span>
          </button>
          <button className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400" onClick={hidePosterTip} aria-label={c.close}>
            <Icon name="close" />
          </button>
        </div>
      )}

      {showChristmas() && <ChristmasBanner lang={lang} onOpen={onOpenChristmas} />}

      <WishList
        lang={lang}
        wishCountries={wishCountries}
        setWishCountries={setWishCountries}
        places={allPlaces}
        saved={saved}
        onSave={onSave}
        onOpenPlace={onOpenPlace}
      />

      <CountryStrip lang={lang} places={allPlaces} onBrowseCountry={onBrowseCountry} />

      <Collections lang={lang} places={allPlaces} onOpenPlace={onOpenPlace} openId={openCollection} setOpenId={setOpenCollection} />

      {nextIndex !== null &&
        nextCities.length > 0 &&
        createPortal(
          <WhereNextBoard
            lang={lang}
            cities={nextCities}
            start={nextIndex}
            onLand={setNextIndex}
            saved={saved}
            onSave={onSave}
            onOpenPlace={(id) => {
              const place = allPlaces.find((item) => item.id === id);
              if (place) onOpenPlace(place);
            }}
            onClose={() => setNextIndex(null)}
          />,
          document.body,
        )}
    </div>
  );
}

// The social tab: new shares and new reviews from everyone, newest first.
function FeedPage({
  lang,
  sharedPlaces,
  allPlaces,
  sharedStatus,
  latestReviews,
  refreshing,
  onRefresh,
  onRetry,
  onShare,
  onOpenPlace,
  onSave,
  saved,
  notices,
  noticesSeen,
  onNoticesOpened,
  onOpenChristmas,
}: {
  lang: Lang;
  onOpenChristmas: () => void;
  sharedPlaces: Place[];
  allPlaces: Place[];
  sharedStatus: LoadStatus;
  latestReviews: SharedReview[];
  refreshing: boolean;
  onRefresh: () => void;
  onRetry: () => void;
  onShare: () => void;
  onOpenPlace: (place: Place) => void;
  onSave: (id: string) => void;
  saved: string[];
  notices: (Notice & { place: Place })[];
  noticesSeen: string;
  onNoticesOpened: () => void;
}) {
  const c = copy[lang];
  // New shares and new reviews in one list, newest first. A review only shows when its place
  // is one this phone knows (a hidden share's reviews drop out with it).
  const placeById = new Map(allPlaces.map((place) => [place.id, place]));
  const feed = [
    // New shares have no description: their first review stands in for them in the feed.
    ...sharedPlaces.filter((place) => place.summary.trim()).map((place) => ({ kind: "share" as const, key: place.id, at: place.createdAt ?? "", place })),
    ...latestReviews.flatMap((review) => {
      const place = placeById.get(review.placeId);
      return place && place.source !== "private" ? [{ kind: "review" as const, key: `review-${review.id}`, at: review.createdAt, place, review }] : [];
    }),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 30);
  const teamPicks = teamPickIds
    .map((id) => allPlaces.find((place) => place.id === id))
    .filter((place): place is Place => Boolean(place))
    .slice(0, Math.max(0, minimumFeedPosts - feed.length));
  // Posts fade in and rise in staggered batches as they scroll into view.
  const feedListRef = useRef<HTMLDivElement | null>(null);
  useBatchReveal(feedListRef, sharedStatus === "ready" ? `${feed.length}-${teamPicks.length}` : undefined);
  return (
    <div className="relative min-h-screen space-y-4 px-5 pb-8 pt-5">
      <PosterHeader
        title="Latest."
        action={
        <div className="flex shrink-0 items-center gap-2 pb-1">
          <button
            className="glass-ghost grid h-9 w-9 place-items-center rounded-full text-slate-900 transition active:scale-90 disabled:opacity-60"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label={c.refresh}
            title={c.refresh}
          >
            <span className={refreshing ? "animate-spin" : ""}>
              <Icon name="refresh" />
            </span>
          </button>
          <NoticesButton lang={lang} notices={notices} seenUpTo={noticesSeen} onOpened={onNoticesOpened} onOpenPlace={onOpenPlace} />
          <button
            className="glass-ghost grid h-9 w-9 place-items-center rounded-full text-sky-600 transition active:scale-90"
            onClick={() => onShare()}
            aria-label={c.shareShort}
            title={c.shareShort}
          >
            <Icon name="add" />
          </button>
        </div>
        }
      />
      {/* Something fresh at the top while the season lasts, so the feed never feels stale. */}
      {showChristmas() && <ChristmasBanner lang={lang} onOpen={onOpenChristmas} />}
      {sharedStatus === "loading" ? (
        <LoadingState title={c.loadingPlaces} hint={c.loadingHint} />
      ) : sharedStatus === "error" ? (
        <section className="glass-card rounded-[2rem] p-6 text-center">
          <p className="text-sm font-bold text-slate-500">{c.loadFailed}</p>
          <button className="mt-3 rounded-full bg-sky-500 px-4 py-2 text-sm font-bold text-white shadow-blue" onClick={onRetry}>
            {c.retry}
          </button>
        </section>
      ) : (
        <div ref={feedListRef} className="space-y-3">
          {feed.map((item) =>
            item.kind === "review" ? (
              <ReviewPost key={item.key} lang={lang} review={item.review} place={item.place} onOpen={() => onOpenPlace(item.place)} />
            ) : (
              <SharePost
                key={item.key}
                lang={lang}
                place={item.place}
                saved={saved.includes(item.place.id)}
                onOpen={() => onOpenPlace(item.place)}
                onSave={() => onSave(item.place.id)}
              />
            ),
          )}
          {teamPicks.map((place) => (
            <SharePost
              key={place.id}
              lang={lang}
              place={place}
              saved={saved.includes(place.id)}
              onOpen={() => onOpenPlace(place)}
              onSave={() => onSave(place.id)}
              teamPick
            />
          ))}
        </div>
      )}

    </div>
  );
}

// In Chinese, a place's Chinese name when it has one (so "Eiffel Tower" reads 埃菲尔铁塔).
function placeTitle(place: Place, lang: Lang) {
  return lang === "zh" && place.nameZh ? place.nameZh : localizePlace(place, lang).name;
}

// The app's own places in a country, best known first (by their place in the popular-sights
// list), for "been to these?" suggestions.
function famousFirst(code: string, places: Place[]) {
  const famous = (popularSights[code as CountryCode] ?? []).map(([en, zh]) => [en.toLowerCase(), zh] as const);
  const fame = (place: Place) => {
    const name = place.name.toLowerCase();
    const rank = famous.findIndex(([en, zh]) => name.includes(en) || en.includes(name) || (place.nameZh ?? "").includes(zh));
    return rank === -1 ? famous.length : rank;
  };
  return places
    .filter((place) => place.country === code && place.source === "example")
    .map((place, index) => ({ place, rank: fame(place), index }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ place }) => place);
}

function YourTrips({
  lang,
  visitedCountries,
  setVisitedCountries,
  places,
  trips,
  visitedPlaceIds,
  onAdd,
  onMarkVisited,
  onOpenPlace,
  onOpenCountry,
}: {
  lang: Lang;
  visitedCountries: string[];
  setVisitedCountries: (codes: string[]) => void;
  places: Place[];
  trips: Trip[];
  visitedPlaceIds: string[];
  onAdd: (countryCode?: string) => void;
  onMarkVisited: (place: Place) => void;
  onOpenPlace: (place: Place) => void;
  onOpenCountry: (countryCode: string) => void;
}) {
  const c = copy[lang];
  const [picking, setPicking] = useState(false);

  if (picking || visitedCountries.length === 0) {
    return (
      <section>
        <h2 className="text-[1.6rem] font-black leading-none tracking-[-0.04em]">
          {c.tripsPromptTitle}
        </h2>
        <p className="mt-1 text-sm leading-6 text-slate-500">{c.tripsPromptHint}</p>
        {picking ? (
          <>
            <div className="mt-4">
              <CountryChips lang={lang} selected={visitedCountries} onChange={setVisitedCountries} />
            </div>
            <button className="mt-4 w-full rounded-full bg-sky-500 py-3 text-sm font-bold text-white shadow-blue" onClick={() => setPicking(false)}>
              {c.doneCountries}
            </button>
          </>
        ) : (
          <button className="mt-4 rounded-full bg-sky-500 px-5 py-2.5 text-sm font-bold text-white shadow-blue" onClick={() => setPicking(true)}>
            {c.pickCountries}
          </button>
        )}
      </section>
    );
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-[1.6rem] font-black leading-none tracking-[-0.04em]">
          {c.yourTrips}
        </h2>
        <button className="flex items-center gap-1 text-sm font-semibold text-sky-600" onClick={() => setPicking(true)}>
          <Icon name="edit" /> {c.editCountries}
        </button>
      </div>
      <div className="-mx-5 -mb-4 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-6 no-scrollbar">
        {countries
          .filter((item) => visitedCountries.includes(item.code))
          .map((item) => {
            // What you yourself recorded in this country, newest trip first, no repeats.
            const countryTrips = trips.filter((trip) => trip.country === item.code);
            const seen = new Set<string>();
            const mine: { key: string; place?: Place; name?: string }[] = [];
            for (const trip of countryTrips) {
              for (const id of trip.placeIds) {
                const place = places.find((entry) => entry.id === id);
                if (place && !seen.has(id)) {
                  seen.add(id);
                  mine.push({ key: id, place });
                }
              }
              for (const name of trip.customPlaces) {
                if (!seen.has(`custom:${name}`)) {
                  seen.add(`custom:${name}`);
                  mine.push({ key: `custom:${name}`, name: sightName(name, lang) });
                }
              }
            }
            for (const place of places) {
              if (place.country === item.code && visitedPlaceIds.includes(place.id) && !seen.has(place.id)) {
                seen.add(place.id);
                mine.push({ key: place.id, place });
              }
            }
            // Famous sights to offer, leaving out ones already in your list.
            const suggestions = famousFirst(item.code, places)
              .filter((place) => !seen.has(place.id))
              .slice(0, mine.length === 0 ? 3 : 2);
            return (
              <article key={item.code} className="glass-card flex w-[72%] max-w-[270px] shrink-0 snap-start flex-col overflow-hidden rounded-[1.8rem]">
                <button
                  className="flex items-center justify-between px-4 py-4 text-left text-white"
                  style={flagHeader(item.code)}
                  onClick={() => onOpenCountry(item.code)}
                  aria-label={`${item[lang]} · ${c.openCountry}`}
                >
                  <h3 className="text-xl font-extrabold">{item[lang]}</h3>
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-white/20">
                    <Icon name="open_in_full" />
                  </span>
                </button>
                <FlagBand code={item.code} />
                <div className="flex flex-1 flex-col gap-1 p-3">
                  {/* Only places you added yourself: ones in your trips here, and ones you checked in at. */}
                  {mine.slice(0, 3).map((entry) =>
                    entry.place ? (
                      <button key={entry.key} className="flex items-center gap-2 rounded-2xl p-1.5 text-left transition active:scale-[0.98]" onClick={() => onOpenPlace(entry.place!)}>
                        <PlaceImage place={localizePlace(entry.place, lang)} className="h-10 w-10 shrink-0 rounded-xl object-cover" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-bold">{placeTitle(entry.place, lang)}</span>
                          <span className="block truncate text-[11px] text-slate-500">{localizePlace(entry.place, lang).city}</span>
                        </span>
                      </button>
                    ) : (
                      <span key={entry.key} className="flex items-center gap-2 p-1.5">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/60 text-slate-400">
                          <Icon name="place" />
                        </span>
                        <span className="min-w-0 truncate text-sm font-bold">{entry.name}</span>
                      </span>
                    ),
                  )}
                  {mine.length > 3 && (
                    <button className="px-1.5 text-left text-xs font-bold text-slate-500" onClick={() => onOpenCountry(item.code)}>
                      {lang === "zh" ? `还有 ${mine.length - 3} 个` : `${mine.length - 3} more`}
                    </button>
                  )}
                  {mine.length === 0 && suggestions.length === 0 && (
                    <button className="flex items-center gap-2 rounded-2xl p-2 text-left text-sm font-bold text-sky-600 transition active:scale-[0.98]" onClick={() => onAdd(item.code)}>
                      <Icon name="add" /> {lang === "zh" ? "加上你在这里去过的地方" : "Add places you went here"}
                    </button>
                  )}
                  {/* The best-known sights here that aren't in your list yet: tap one to add it. */}
                  {suggestions.length > 0 && (
                    <div className={mine.length > 0 ? "mt-1.5" : ""}>
                      <p className="px-1.5 text-[11px] font-bold text-slate-600">{lang === "zh" ? "去过这些吗？点一下加上" : "Been to these? Tap to add"}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5 px-1">
                        {suggestions.map((place) => {
                          const shown = localizePlace(place, lang);
                          return (
                            <button
                              key={place.id}
                              className="glass-btn flex max-w-full items-center gap-1.5 rounded-full py-1 pl-1 pr-3 text-xs font-bold text-slate-700 transition active:scale-95"
                              onClick={() => onMarkVisited(place)}
                              aria-label={lang === "zh" ? `去过 ${placeTitle(place, lang)}` : `Been to ${shown.name}`}
                            >
                              <PlaceImage place={shown} className="h-6 w-6 shrink-0 rounded-full object-cover" />
                              <span className="truncate">{placeTitle(place, lang)}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
      </div>
    </section>
  );
}

// The flag color used behind white text on each country's cards, picked dark enough to read.
const flagColors: Record<string, { base: string }> = {
  FR: { base: "#0055A4" },
  DE: { base: "#DD0000" },
  IT: { base: "#009246" },
  ES: { base: "#AA151B" },
  CH: { base: "#DA291C" },
  // Dutch orange rather than the flag's blue, which is how people picture the Netherlands.
  NL: { base: "#E3611A" },
  PT: { base: "#046A38" },
  BE: { base: "#EF3340" },
  GB: { base: "#0A1A4F" },
  AT: { base: "#ED2939" },
  CZ: { base: "#11457E" },
  HU: { base: "#436F4D" },
  PL: { base: "#DC143C" },
  GR: { base: "#0D5EAF" },
  HR: { base: "#171796" },
  DK: { base: "#C8102E" },
  SE: { base: "#006AA7" },
  NO: { base: "#BA0C2F" },
  FI: { base: "#002F6C" },
  IS: { base: "#02529C" },
  MT: { base: "#CF142B" },
  SI: { base: "#005DA4" },
  SK: { base: "#0B4EA2" },
  BG: { base: "#00966E" },
  RO: { base: "#002B7F" },
  EE: { base: "#0072CE" },
  LV: { base: "#9E3039" },
  LT: { base: "#006A44" },
  LU: { base: "#EF3340" },
  LI: { base: "#002B7F" },
  MC: { base: "#CE1126" },
  SM: { base: "#2F7FB8" },
  VA: { base: "#A88A00" },
  IE: { base: "#169B62" },
  TR: { base: "#E30A17" },
};
const defaultFlag = { base: "#0EA5E9" };

function flagHeader(code: string) {
  const { base } = flagColors[code] ?? defaultFlag;
  return { background: `linear-gradient(135deg, ${base}, ${base}d0)` };
}

type FlagDesign =
  | { kind: "vertical" | "horizontal"; colors: string[]; weights?: number[] }
  | { kind: "nordic"; field: string; cross: string; inner?: string }
  | { kind: "uk" | "swiss" | "greece" | "czech" | "turkey" | "croatia" | "slovakia" | "slovenia" };

// Simplified but recognisable flags: right stripe direction and proportions, crosses where they belong.
const flagDesigns: Record<string, FlagDesign> = {
  FR: { kind: "vertical", colors: ["#0055A4", "#FFFFFF", "#EF4135"] },
  IT: { kind: "vertical", colors: ["#009246", "#FFFFFF", "#CE2B37"] },
  BE: { kind: "vertical", colors: ["#000000", "#FDDA24", "#EF3340"] },
  IE: { kind: "vertical", colors: ["#169B62", "#FFFFFF", "#FF883E"] },
  RO: { kind: "vertical", colors: ["#002B7F", "#FCD116", "#CE1126"] },
  MT: { kind: "vertical", colors: ["#FFFFFF", "#CF142B"] },
  VA: { kind: "vertical", colors: ["#FFE000", "#FFFFFF"] },
  PT: { kind: "vertical", colors: ["#046A38", "#DA291C"], weights: [2, 3] },
  DE: { kind: "horizontal", colors: ["#000000", "#DD0000", "#FFCE00"] },
  NL: { kind: "horizontal", colors: ["#AE1C28", "#FFFFFF", "#21468B"] },
  AT: { kind: "horizontal", colors: ["#ED2939", "#FFFFFF", "#ED2939"] },
  HU: { kind: "horizontal", colors: ["#CD2A3E", "#FFFFFF", "#436F4D"] },
  PL: { kind: "horizontal", colors: ["#FFFFFF", "#DC143C"] },
  HR: { kind: "croatia" },
  SI: { kind: "slovenia" },
  SK: { kind: "slovakia" },
  BG: { kind: "horizontal", colors: ["#FFFFFF", "#00966E", "#D62612"] },
  EE: { kind: "horizontal", colors: ["#0072CE", "#000000", "#FFFFFF"] },
  LT: { kind: "horizontal", colors: ["#FDB913", "#006A44", "#C1272D"] },
  LU: { kind: "horizontal", colors: ["#EF3340", "#FFFFFF", "#00A3E0"] },
  LI: { kind: "horizontal", colors: ["#002B7F", "#CE1126"] },
  MC: { kind: "horizontal", colors: ["#CE1126", "#FFFFFF"] },
  SM: { kind: "horizontal", colors: ["#FFFFFF", "#5EB6E4"] },
  ES: { kind: "horizontal", colors: ["#AA151B", "#F1BF00", "#AA151B"], weights: [1, 2, 1] },
  LV: { kind: "horizontal", colors: ["#9E3039", "#FFFFFF", "#9E3039"], weights: [2, 1, 2] },
  DK: { kind: "nordic", field: "#C8102E", cross: "#FFFFFF" },
  SE: { kind: "nordic", field: "#006AA7", cross: "#FECC00" },
  FI: { kind: "nordic", field: "#FFFFFF", cross: "#002F6C" },
  NO: { kind: "nordic", field: "#BA0C2F", cross: "#FFFFFF", inner: "#00205B" },
  IS: { kind: "nordic", field: "#02529C", cross: "#FFFFFF", inner: "#DC1E35" },
  GB: { kind: "uk" },
  CH: { kind: "swiss" },
  GR: { kind: "greece" },
  CZ: { kind: "czech" },
  TR: { kind: "turkey" },
};

// The colours of a flag in order, with their share of the band, taken from the same designs
// as the flag icons so the two always agree.
function flagPalette(code: string): { color: string; weight: number }[] {
  const design = flagDesigns[code];
  if (!design) return [{ color: defaultFlag.base, weight: 1 }];
  switch (design.kind) {
    case "vertical":
    case "horizontal":
      return design.colors.map((color, index) => ({ color, weight: design.weights?.[index] ?? 1 }));
    // Cross flags read left to right as field | cross | field, so they don't look like tricolours.
    case "nordic":
      return [
        { color: design.field, weight: 3 },
        { color: design.cross, weight: 1 },
        ...(design.inner ? [{ color: design.inner, weight: 1 }, { color: design.cross, weight: 1 }] : []),
        { color: design.field, weight: 3 },
      ];
    case "uk":
      return [
        { color: "#012169", weight: 3 },
        { color: "#FFFFFF", weight: 1 },
        { color: "#C8102E", weight: 1.5 },
        { color: "#FFFFFF", weight: 1 },
        { color: "#012169", weight: 3 },
      ];
    case "swiss":
      return [{ color: "#DA291C", weight: 3 }, { color: "#FFFFFF", weight: 1 }, { color: "#DA291C", weight: 3 }];
    case "greece":
      return Array.from({ length: 9 }, (_, index) => ({ color: index % 2 === 0 ? "#0D5EAF" : "#FFFFFF", weight: 1 }));
    case "czech":
      return [{ color: "#FFFFFF", weight: 1 }, { color: "#D7141A", weight: 1 }, { color: "#11457E", weight: 1 }];
    case "turkey":
      return [{ color: "#E30A17", weight: 3 }, { color: "#FFFFFF", weight: 1 }, { color: "#E30A17", weight: 3 }];
    case "croatia":
      return [{ color: "#FF0000", weight: 1 }, { color: "#FFFFFF", weight: 1 }, { color: "#171796", weight: 1 }];
    case "slovakia":
      return [{ color: "#FFFFFF", weight: 1 }, { color: "#0B4EA2", weight: 1 }, { color: "#EE1C25", weight: 1 }];
    case "slovenia":
      return [{ color: "#FFFFFF", weight: 1 }, { color: "#005DA4", weight: 1 }, { color: "#ED1C24", weight: 1 }];
  }
}

function FlagBand({ code }: { code: string }) {
  return (
    <span className="flex h-2" aria-hidden="true">
      {flagPalette(code).map((part, index) => (
        <span key={index} style={{ background: part.color, flexGrow: part.weight }} />
      ))}
    </span>
  );
}

function FlagShapes({ design }: { design: FlagDesign }) {
  switch (design.kind) {
    case "vertical":
    case "horizontal": {
      const weights = design.weights ?? design.colors.map(() => 1);
      const total = weights.reduce((sum, weight) => sum + weight, 0);
      const length = design.kind === "vertical" ? 30 : 20;
      const sizes = weights.map((weight) => (weight / total) * length);
      const starts = sizes.map((_, index) => sizes.slice(0, index).reduce((sum, size) => sum + size, 0));
      return (
        <>
          {design.colors.map((color, index) =>
            design.kind === "vertical" ? (
              <rect key={index} x={starts[index]} y={0} width={sizes[index] + 0.05} height={20} fill={color} />
            ) : (
              <rect key={index} x={0} y={starts[index]} width={30} height={sizes[index] + 0.05} fill={color} />
            ),
          )}
        </>
      );
    }
    case "nordic":
      return (
        <>
          <rect width={30} height={20} fill={design.field} />
          <rect x={8} width={5} height={20} fill={design.cross} />
          <rect y={7.5} width={30} height={5} fill={design.cross} />
          {design.inner && (
            <>
              <rect x={9.25} width={2.5} height={20} fill={design.inner} />
              <rect y={8.75} width={30} height={2.5} fill={design.inner} />
            </>
          )}
        </>
      );
    case "uk":
      return (
        <>
          <rect width={30} height={20} fill="#012169" />
          <path d="M0,0 30,20 M30,0 0,20" stroke="#FFFFFF" strokeWidth={4} />
          <path d="M0,0 30,20 M30,0 0,20" stroke="#C8102E" strokeWidth={1.4} />
          <path d="M15,0 V20 M0,10 H30" stroke="#FFFFFF" strokeWidth={6} />
          <path d="M15,0 V20 M0,10 H30" stroke="#C8102E" strokeWidth={3.4} />
        </>
      );
    case "swiss":
      return (
        <>
          <rect width={30} height={20} fill="#DA291C" />
          <rect x={13.5} y={4} width={3} height={12} fill="#FFFFFF" />
          <rect x={9} y={8.5} width={12} height={3} fill="#FFFFFF" />
        </>
      );
    case "greece":
      return (
        <>
          {Array.from({ length: 9 }, (_, index) => (
            <rect key={index} y={(index * 20) / 9} width={30} height={20 / 9 + 0.05} fill={index % 2 === 0 ? "#0D5EAF" : "#FFFFFF"} />
          ))}
          <rect width={11.1} height={11.1} fill="#0D5EAF" />
          <rect x={4.45} width={2.2} height={11.1} fill="#FFFFFF" />
          <rect y={4.45} width={11.1} height={2.2} fill="#FFFFFF" />
        </>
      );
    case "czech":
      return (
        <>
          <rect width={30} height={10} fill="#FFFFFF" />
          <rect y={10} width={30} height={10} fill="#D7141A" />
          <path d="M0,0 15,10 0,20Z" fill="#11457E" />
        </>
      );
    // These three share their stripes with other flags; the coat of arms is what tells them apart.
    case "croatia":
      return (
        <>
          <FlagShapes design={{ kind: "horizontal", colors: ["#FF0000", "#FFFFFF", "#171796"] }} />
          <rect x={11.6} y={4.6} width={6.8} height={9} rx={0.8} fill="#FFFFFF" stroke="#171796" strokeWidth={0.4} />
          {Array.from({ length: 20 }, (_, index) => {
            const column = index % 4;
            const row = Math.floor(index / 4);
            return (column + row) % 2 === 0 ? (
              <rect key={index} x={11.8 + column * 1.6} y={4.8 + row * 1.6} width={1.6} height={1.6} fill="#FF0000" />
            ) : null;
          })}
        </>
      );
    case "slovakia":
      return (
        <>
          <FlagShapes design={{ kind: "horizontal", colors: ["#FFFFFF", "#0B4EA2", "#EE1C25"] }} />
          <path d="M7,4 H15 V11 Q15,15.5 11,17 Q7,15.5 7,11Z" fill="#EE1C25" stroke="#FFFFFF" strokeWidth={0.6} />
          <path d="M11,6 V14 M9,8.2 H13 M8.4,10.6 H13.6" stroke="#FFFFFF" strokeWidth={0.9} />
          <path d="M7.6,13.6 Q9.2,12.2 11,13.4 Q12.8,12.2 14.4,13.6 Q13.6,15.6 11,16.6 Q8.4,15.6 7.6,13.6Z" fill="#0B4EA2" />
        </>
      );
    case "slovenia":
      return (
        <>
          <FlagShapes design={{ kind: "horizontal", colors: ["#FFFFFF", "#005DA4", "#ED1C24"] }} />
          <path d="M6,3.2 H11.5 V8.4 Q11.5,11.2 8.75,12.2 Q6,11.2 6,8.4Z" fill="#005DA4" stroke="#ED1C24" strokeWidth={0.5} />
          <path d="M6.5,9.4 L7.8,7.3 L8.75,8.5 L9.7,7.3 L11,9.4Z" fill="#FFFFFF" />
        </>
      );
    case "turkey":
      return (
        <>
          <rect width={30} height={20} fill="#E30A17" />
          <circle cx={11} cy={10} r={5} fill="#FFFFFF" />
          <circle cx={12.3} cy={10} r={4} fill="#E30A17" />
          <path d="M18.2,10 15.4,10.9 17.1,8.5 17.1,11.5 15.4,9.1Z" fill="#FFFFFF" />
        </>
      );
  }
}

function Flag({ code, className = "h-3 w-[18px]", round = false }: { code: string; className?: string; round?: boolean }) {
  const design = flagDesigns[code];
  if (!design) return null;
  return (
    <svg
      className={`shrink-0 overflow-hidden ring-1 ring-slate-200 ${round ? "rounded-full" : "rounded-[3px]"} ${className}`}
      viewBox="0 0 30 20"
      preserveAspectRatio={round ? "xMidYMid slice" : "none"}
      aria-hidden="true"
    >
      <FlagShapes design={design} />
    </svg>
  );
}


function WishList({
  lang,
  wishCountries,
  setWishCountries,
  places,
  saved,
  onSave,
  onOpenPlace,
}: {
  lang: Lang;
  wishCountries: string[];
  setWishCountries: (codes: string[]) => void;
  places: Place[];
  saved: string[];
  onSave: (id: string) => void;
  onOpenPlace: (place: Place) => void;
}) {
  const c = copy[lang];
  const [picking, setPicking] = useState(false);
  const [activeCountry, setActiveCountry] = useState<string>("all");
  const tabCountry = activeCountry !== "all" && wishCountries.includes(activeCountry) ? activeCountry : "all";
  // Shared places come first in `places`, so students' tips lead and examples fill in after.
  // "All" takes one place from each country in turn so the carousel doesn't start with one country.
  const byCountry = wishCountries.map((code) => places.filter((place) => place.country === code));
  const wishPlaces =
    tabCountry === "all"
      ? Array.from({ length: Math.max(0, ...byCountry.map((list) => list.length)) }, (_, index) => byCountry.map((list) => list[index])).flat().filter(Boolean)
      : places.filter((place) => place.country === tabCountry);

  if (picking || wishCountries.length === 0) {
    return (
      <section>
        <h2 className="text-[1.6rem] font-black leading-none tracking-[-0.04em]">
          {c.wishPromptTitle}
        </h2>
        <p className="mt-1 text-sm leading-6 text-slate-500">{c.wishPromptHint}</p>
        {picking ? (
          <>
            <div className="mt-4">
              <CountryChips lang={lang} selected={wishCountries} onChange={setWishCountries} />
            </div>
            <button className="mt-4 w-full rounded-full bg-sky-500 py-3 text-sm font-bold text-white shadow-blue" onClick={() => setPicking(false)}>
              {c.doneCountries}
            </button>
          </>
        ) : (
          <button className="mt-4 rounded-full bg-sky-500 px-5 py-2.5 text-sm font-bold text-white shadow-blue" onClick={() => setPicking(true)}>
            {c.pickCountries}
          </button>
        )}
      </section>
    );
  }

  return (
    <section className="space-y-3">
      <h2 className="text-[1.6rem] font-black leading-none tracking-[-0.04em]">{c.wishTitle}</h2>
      <div className="-mx-5 flex gap-1.5 overflow-x-auto px-5 no-scrollbar">
        {["all", ...countries.filter((item) => wishCountries.includes(item.code)).map((item) => item.code)].map((code) => {
          const active = tabCountry === code;
          return (
            <button
              key={code}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition active:scale-95 ${active ? "bg-slate-900 text-white" : "glass-btn text-slate-700"}`}
              onClick={() => setActiveCountry(code)}
              aria-pressed={active}
            >
              {code !== "all" && <Flag code={code} className="h-3 w-3" round />}
              {code === "all" ? c.allTab : countryName(code, lang)}
            </button>
          );
        })}
        <button
          className="glass-btn grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full text-sky-600 transition active:scale-95"
          onClick={() => setPicking(true)}
          aria-label={c.editCountries}
          title={c.editCountries}
        >
          <Icon name="add" />
        </button>
      </div>
      {wishPlaces.length === 0 ? (
        <p className="glass-card rounded-[1.7rem] p-4 text-sm font-semibold text-slate-500">{c.wishEmpty}</p>
      ) : (
        <div className="-mx-5 -mb-2 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-3 no-scrollbar">
          {wishPlaces.slice(0, 10).map((place) => (
            <FeatureCard
              soft
              key={place.id}
              lang={lang}
              place={place}
              saved={saved.includes(place.id)}
              onOpen={() => onOpenPlace(place)}
              onSave={() => onSave(place.id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

const softPhotoFeather: React.CSSProperties = {
  WebkitMaskImage: "linear-gradient(to right, transparent 0%, #000 12%, #000 88%, transparent 100%), linear-gradient(to bottom, transparent 0%, #000 14%, #000 58%, transparent 98%)",
  maskImage: "linear-gradient(to right, transparent 0%, #000 12%, #000 88%, transparent 100%), linear-gradient(to bottom, transparent 0%, #000 14%, #000 58%, transparent 98%)",
  WebkitMaskComposite: "source-in",
  maskComposite: "intersect",
};

// Magazine-style card: the photo fills the card and the text sits on a dark gradient.
function FeatureCard({
  lang,
  place,
  saved,
  onOpen,
  onSave,
  soft = false,
}: {
  lang: Lang;
  place: Place;
  saved: boolean;
  onOpen: () => void;
  onSave: () => void;
  soft?: boolean;
}) {
  const displayPlace = localizePlace(place, lang);
  if (soft) {
    // Home picks: the photo feathers into the page and the text sits on the background, no card box.
    return (
      <article className="relative w-[62%] max-w-[250px] shrink-0 snap-start">
        <button className="block w-full text-left" onClick={onOpen} aria-label={displayPlace.name}>
          <span className="block h-[170px]" style={softPhotoFeather}>
            <PlaceImage place={displayPlace} className="h-full w-full object-cover" />
          </span>
          <span className="relative -mt-7 block px-1 text-slate-900">
            <span className="block truncate text-[1.35rem] font-black leading-tight tracking-[-0.03em]">{displayPlace.name}</span>
            {/* On its own light strip: the page's blue can run right behind it. */}
            <span className="-ml-0.5 mt-1 flex w-fit max-w-full items-center gap-1.5 rounded-full bg-white/75 py-0.5 pl-1 pr-2.5 text-[11px] font-semibold text-slate-700">
              <Flag code={place.country} className="h-3 w-3 shrink-0" round />
              <span className="truncate">
                {placeSubtitle(displayPlace, lang)}
              </span>
            </span>
          </span>
        </button>
        <button
          className={`glass-btn absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-full ${saved ? "text-rose-500" : "text-slate-700"}`}
          onClick={onSave}
          aria-label="Save"
        >
          <Icon name="favorite" filled={saved} />
        </button>
      </article>
    );
  }
  return (
    <article className="relative h-[176px] w-[62%] max-w-[250px] shrink-0 snap-start overflow-hidden rounded-[1.5rem] bg-slate-200 shadow-soft">
      <button className="absolute inset-0 text-left" onClick={onOpen} aria-label={displayPlace.name}>
        <PlaceImage place={displayPlace} className="h-full w-full object-cover" />
        <span className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-900/15 to-transparent" />
        <span className="absolute inset-x-3.5 bottom-3 text-white">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-white/85">
            <Flag code={place.country} className="h-3 w-3 ring-white/40" round />
            <span className="truncate">{displayPlace.city} · {countryName(place.country, lang)}</span>
          </span>
          <span className="mt-0.5 block truncate text-lg font-extrabold leading-tight">{displayPlace.name}</span>
          {lang === "zh" && place.nameZh && <span className="block truncate text-[11px] font-semibold text-white/75">{place.nameZh}</span>}
        </span>
      </button>
      <button
        className={`absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-white/90 ${saved ? "text-rose-500" : "text-slate-500"}`}
        onClick={onSave}
        aria-label="Save"
      >
        <Icon name="favorite" filled={saved} />
      </button>
    </article>
  );
}

// Round flags for countries that have places; tapping one opens search for that country.
// A hello in the local language, to give each country page a bit of its own voice.
const localGreetings: Record<string, string> = {
  FR: "Bonjour", DE: "Hallo", IT: "Ciao", ES: "¡Hola", CH: "Grüezi", NL: "Hallo", PT: "Olá", BE: "Bonjour · Hallo",
  GB: "Hello", AT: "Servus", CZ: "Ahoj", HU: "Szia", PL: "Cześć", GR: "Γειά σου", HR: "Bok", DK: "Hej", SE: "Hej",
  NO: "Hei", FI: "Moi", IS: "Halló", MT: "Bonġu", SI: "Živjo", SK: "Ahoj", BG: "Здравей", RO: "Bună", EE: "Tere",
  LV: "Sveiki", LT: "Labas", LU: "Moien", LI: "Hoi", MC: "Bonjour", SM: "Ciao", VA: "Salve", IE: "Dia duit", TR: "Merhaba",
};

// A soft glow in the country's header colour, so the page under the hello carries the same tint
// instead of the default blue. The grain shape is reused from the home art as a mask.
function CountryGlow({ code }: { code: string }) {
  const { base } = flagColors[code] ?? defaultFlag;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[15.5rem] -z-[1] h-[1400px]" aria-hidden="true">
      <div className="absolute inset-x-0 top-0 h-56" style={{ background: `linear-gradient(to bottom, ${base}40, transparent)` }} />
      <div
        className="absolute inset-0 opacity-60"
        style={{
          background: base,
          WebkitMaskImage: "url(/style/home-flow.webp)",
          maskImage: "url(/style/home-flow.webp)",
          WebkitMaskSize: "100% auto",
          maskSize: "100% auto",
          WebkitMaskRepeat: "no-repeat",
          maskRepeat: "no-repeat",
          WebkitMaskPosition: "center -6rem",
          maskPosition: "center -6rem",
        }}
      />
    </div>
  );
}

// The country hero: a hello in the local language, stacked in the flag's colours.
// Shared by the country page (from Home) and the country sheet (from Trips).
function GreetingHero({ lang, code, top, subtitle }: { lang: Lang; code: string; top: React.ReactNode; subtitle?: React.ReactNode }) {
  const greeting = localGreetings[code] ?? "Hello";
  // The greeting is drawn in the flag's other colours, stacked like retro poster lettering.
  const base = (flagColors[code] ?? defaultFlag).base.toLowerCase();
  const accents = [...new Set(flagPalette(code).map((part) => part.color.toLowerCase()))].filter((color) => color !== base && color !== "#ffffff");
  const stack = (accents.length > 0 ? accents : ["rgba(15,23,42,0.35)"]).slice(0, 2);
  const greetingShadow = stack.map((color, index) => `${(index + 1) * 4}px ${(index + 1) * 4}px 0 ${color}`).join(", ");
  const greetingLines = greeting.split(" · ");
  const longest = Math.max(...greetingLines.map((line) => line.length));
  const greetingSize = longest <= 5 ? "3.75rem" : longest <= 8 ? "3.1rem" : "2.6rem";
  return (
    <header className="relative h-[15.5rem] overflow-hidden text-white" style={flagHeader(code)}>
      {/* Faint outlined rows of the greeting, as a poster-like texture. */}
      <div className="pointer-events-none absolute -inset-x-10 -top-6 -rotate-6 select-none space-y-1 opacity-90" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5].map((row) => (
          <p key={row} className="greeting-outline whitespace-nowrap text-4xl" style={{ marginLeft: `${(row % 2) * -3}rem` }}>
            {Array.from({ length: 4 }, () => greetingLines[0]).join("  ")}
          </p>
        ))}
      </div>
      <div className="absolute inset-x-5 top-5 flex items-center justify-between">{top}</div>
      <p className="greeting-art absolute inset-x-5 top-[4.25rem] -rotate-3" style={{ fontSize: greetingSize, textShadow: greetingShadow }}>
        {greetingLines.map((line, index) => (
          <span key={line} className="block">
            {line}
            {index === greetingLines.length - 1 ? "!" : ""}
          </span>
        ))}
      </p>
      <div className="absolute inset-x-5 bottom-5 flex items-center gap-2.5">
        <Flag code={code} className="h-9 w-9 shrink-0 ring-2 ring-white/70" round />
        <div className="min-w-0">
          {/* The big name is always the English one; the subtitle carries the Chinese name. */}
          <h1 className="text-2xl font-extrabold leading-none">{countryName(code, "en")}</h1>
          {(lang === "zh" || subtitle) && (
            <p className="mt-1 truncate text-xs font-semibold text-white/75">
              {lang === "zh" && countryName(code, "zh")}
              {lang === "zh" && subtitle && " · "}
              {subtitle}
            </p>
          )}
        </div>
      </div>
      <span className="absolute inset-x-0 bottom-0">
        <FlagBand code={code} />
      </span>
    </header>
  );
}

function CountryPage({
  lang,
  code,
  places,
  saved,
  wishCountries,
  setWishCountries,
  onBack,
  onOpenPlace,
  onSave,
  onShare,
}: {
  lang: Lang;
  code: CountryCode;
  places: Place[];
  saved: string[];
  wishCountries: string[];
  setWishCountries: (codes: string[]) => void;
  onBack: () => void;
  onOpenPlace: (place: Place) => void;
  onSave: (id: string) => void;
  onShare: (city: string) => void;
}) {
  const c = copy[lang];
  const [city, setCity] = useState("all");
  const [openCategory, setOpenCategory] = useState<string | null>(null);
  const inCountry = places.filter((place) => place.country === code);
  // Cities with the most places first; each chip filters the whole page.
  const cities = [...new Set(inCountry.map((place) => place.city))]
    .map((name) => ({ name, count: inCountry.filter((place) => place.city === name).length }))
    .sort((a, b) => b.count - a.count);
  const shown = city === "all" ? inCountry : inCountry.filter((place) => place.city === city);
  const highlights = shown.slice(0, 5);
  const rest = shown.slice(5);
  const studentShares = shown.filter((place) => place.source === "shared");
  const wished = wishCountries.includes(code);
  return (
    <div className="relative pb-6">
      <CountryGlow code={code} />
      <GreetingHero
        lang={lang}
        code={code}
        top={
          <>
          <button data-back className="glass-btn grid h-10 w-10 place-items-center rounded-full text-white" onClick={onBack} aria-label={c.close}>
            <Icon name="arrow_back_ios_new" />
          </button>
          <button
            className={`flex items-center gap-1 rounded-full px-3.5 py-2 text-xs font-bold backdrop-blur transition active:scale-95 ${wished ? "bg-white text-rose-500" : "bg-white/20 text-white"}`}
            onClick={() => setWishCountries(wished ? wishCountries.filter((item) => item !== code) : [...wishCountries, code])}
            aria-pressed={wished}
          >
            <Icon name="favorite" filled={wished} /> {wished ? c.countryWished : c.countryWish}
          </button>
          </>
        }
        subtitle={<>{c.countryPageCount.replace("{places}", String(inCountry.length)).replace("{cities}", String(cities.length))}</>}
      />

      {cities.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto px-5 pt-5 no-scrollbar">
          {[{ name: "all", count: inCountry.length }, ...cities].map((item) => {
            const active = city === item.name;
            return (
              <button
                key={item.name}
                className={`flex shrink-0 items-center gap-1 rounded-full px-3.5 py-2 text-xs font-bold transition active:scale-95 ${active ? "bg-slate-900 text-white" : "bg-white/80 text-slate-600 shadow-soft"}`}
                onClick={() => setCity(item.name)}
                aria-pressed={active}
              >
                {item.name === "all" ? c.allTab : localizePlace(inCountry.find((place) => place.city === item.name) ?? inCountry[0], lang).city}
                <span className={active ? "text-white/60" : "text-slate-400"}>{item.count}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="space-y-7 px-5 pt-5">
        {highlights.length > 0 && (
          <section>
            <h2 className="text-[1.6rem] font-black leading-none tracking-[-0.04em]">
              {c.countryHighlights}
            </h2>
            <div className="-mx-5 -mb-4 mt-3 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-6 no-scrollbar">
              {highlights.map((place) => (
                <FeatureCard
                  key={place.id}
                  lang={lang}
                  place={place}
                  saved={saved.includes(place.id)}
                  onOpen={() => onOpenPlace(place)}
                  onSave={() => onSave(place.id)}
                />
              ))}
            </div>
          </section>
        )}

        <section>
          <h2 className="text-[1.6rem] font-black leading-none tracking-[-0.04em]">
            {c.countryStudentSays}
          </h2>
          {studentShares.length > 0 ? (
            <div className="mt-3 space-y-3">
              {studentShares.slice(0, 3).map((place) => (
                <SharePost
                  key={place.id}
                  lang={lang}
                  place={place}
                  saved={saved.includes(place.id)}
                  onOpen={() => onOpenPlace(place)}
                  onSave={() => onSave(place.id)}
                />
              ))}
            </div>
          ) : (
            <button
              className="mt-3 flex w-full items-center gap-4 rounded-[1.75rem] border-2 border-dashed border-sky-200 bg-white/60 p-4 text-left transition active:scale-[0.99]"
              onClick={() => onShare(city === "all" ? "" : city)}
            >
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-sky-500 text-white shadow-blue">
                <Icon name="add_location_alt" />
              </span>
              <span className="min-w-0">
                <span className="block text-base font-bold text-slate-800">{c.countryBeFirst}</span>
              </span>
            </button>
          )}
        </section>

        {rest.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-bold">{c.countryMore}</h2>
            {spotCategories
              .map((category) => ({ category, items: rest.filter((place) => place.category === category) }))
              .filter((group) => group.items.length > 0)
              .map(({ category, items }) => (
                <div key={category} className="overflow-hidden rounded-[1.5rem] bg-white shadow-soft">
                  {/* Collapsed by default so a big country doesn't turn into one endless list. */}
                  <button
                    className="flex w-full items-center gap-3 p-3 text-left"
                    onClick={() => setOpenCategory(openCategory === category ? null : category)}
                    aria-expanded={openCategory === category}
                  >
                    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br text-white ${categoryArt[category].gradient}`}>
                      <Icon name={categoryArt[category].icon} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-slate-800">{filterCopy[lang][category]}</span>
                      <span className="block text-xs text-slate-400">{c.countryPlacesCount.replace("{n}", String(items.length))}</span>
                    </span>
                    {openCategory !== category && (
                      <span className="flex -space-x-2">
                        {items.slice(0, 3).map((place) => (
                          <PlaceImage key={place.id} place={place} className="h-8 w-8 rounded-full object-cover ring-2 ring-white" />
                        ))}
                      </span>
                    )}
                    <span className={`text-slate-400 transition-transform duration-300 ${openCategory === category ? "rotate-180" : ""}`}>
                      <Icon name="expand_more" />
                    </span>
                  </button>
                  {openCategory === category && (
                  <ul className="page-fade divide-y divide-slate-100 border-t border-slate-100">
                    {items.map((place) => {
                      const displayPlace = localizePlace(place, lang);
                      return (
                        <li key={place.id} className="flex items-center gap-3 p-2.5">
                          <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => onOpenPlace(place)}>
                            <PlaceImage place={displayPlace} className="h-14 w-14 shrink-0 rounded-xl object-cover" />
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-bold text-slate-800">{displayPlace.name}</span>
                              <span className="block truncate text-xs text-slate-500">{placeSubtitle(displayPlace, lang)}</span>
                            </span>
                          </button>
                          <button
                            aria-label={c.navSaved}
                            className={`grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-50 ${saved.includes(place.id) ? "text-rose-500" : "text-slate-400"}`}
                            onClick={() => onSave(place.id)}
                          >
                            <Icon name="favorite" filled={saved.includes(place.id)} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  )}
                </div>
              ))}
          </section>
        )}
      </div>
    </div>
  );
}

function CountryStrip({ lang, places, onBrowseCountry }: { lang: Lang; places: Place[]; onBrowseCountry: (code: string) => void }) {
  const c = copy[lang];
  const ordered = [
    ...countries.filter((item) => popularCountries.includes(item.code)),
    ...countries.filter((item) => !popularCountries.includes(item.code)),
  ].filter((item) => places.some((place) => place.country === item.code));
  return (
    <section className="space-y-3">
      <h2 className="text-[1.6rem] font-black leading-none tracking-[-0.04em]">
        {c.exploreByCountry}
      </h2>
      <div className="-mx-5 flex gap-2.5 overflow-x-auto px-5 pb-1 no-scrollbar">
        {ordered.map((item) => (
          <button key={item.code} className="flex min-w-14 shrink-0 flex-col items-center gap-1.5 transition active:scale-95" onClick={() => onBrowseCountry(item.code)}>
            <span className="grid h-12 w-12 place-items-center rounded-full shadow-[0_10px_22px_-12px_rgba(15,26,102,0.55)]">
              <Flag code={item.code} className="h-12 w-12 opacity-95 !ring-0" round />
            </span>
            <span className="whitespace-nowrap rounded-full bg-white/75 px-1.5 text-center text-[11px] font-bold text-slate-800">{item[lang]}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

// Themed lists picked by the Been There team from the built-in places. Add a theme by adding
// an entry; ids that don't match a place are skipped.
const collections = [
  {
    id: "ugly",
    word: "Weird.",
    cover: "cz-dancing-house",
    icon: "psychology_alt",
    color: "#f59e0b",
    title: { zh: "怪东西合集", en: "Weird & wonderful" },
    hint: { zh: "长得奇奇怪怪的建筑和雕塑，不亲眼看看不甘心。", en: "Buildings and sculptures that look like nothing else. You have to see them once." },
    placeIds: ["be-atomium", "cz-dancing-house", "it-pisa-tower", "es-casa-batllo", "es-park-guell", "es-arts-sciences", "hr-zadar", "si-metelkova", "be-manneken-pis"],
  },
  {
    id: "adult",
    word: "After dark.",
    cover: "fr-moulin-rouge",
    icon: "local_bar",
    color: "#e11d48",
    title: { zh: "成人合集", en: "Grown-ups only" },
    hint: { zh: "红灯区、情趣博物馆、歌舞秀、酒吧和赌场。18 岁以下请绕道。", en: "Red-light districts, sex museums, cabarets, bars and a casino. Adults only." },
    placeIds: [
      "nl-de-wallen", "nl-sexmuseum", "nl-red-light-secrets", "de-reeperbahn", "fr-moulin-rouge", "fr-crazy-horse",
      "es-erotic-museum", "cz-sex-machines-museum", "hu-szimpla-kert", "ie-temple-bar", "ie-guinness", "mc-casino",
    ],
  },
  {
    id: "spooky",
    word: "Spooky.",
    cover: "fr-paris-catacombs",
    icon: "skull",
    color: "#7c3aed",
    title: { zh: "阴森合集", en: "Spooky Europe" },
    hint: { zh: "骨头教堂、地下墓穴、闹鬼森林和吸血鬼城堡，胆小慎入。", en: "Bone chapels, catacombs, haunted woods and Dracula's castle. Not for the faint-hearted." },
    placeIds: ["fr-paris-catacombs", "cz-sedlec", "it-capuchin-crypt", "gb-mary-kings-close", "ro-hoia-baciu", "lt-hill-of-witches", "ro-bran-castle"],
  },
  {
    id: "arts",
    word: "Bookish.",
    cover: "it-libreria-acqua-alta",
    icon: "menu_book",
    color: "#db2777",
    title: { zh: "文艺合集", en: "Bookish Europe" },
    hint: { zh: "最美书店和老图书馆，带上一本书慢慢逛。", en: "Beautiful bookshops and old libraries. Bring a book and take your time." },
    placeIds: [
      "fr-shakespeare-and-company", "it-libreria-acqua-alta", "nl-boekhandel-dominicanen", "pt-livraria-lello", "ro-carturesti-carusel",
      "cz-strahov-library", "ie-book-of-kells", "pt-coimbra-university", "at-melk", "fi-oodi",
    ],
  },
  {
    id: "sports",
    word: "Sporty.",
    cover: "es-camp-nou",
    icon: "sports_soccer",
    color: "#16a34a",
    title: { zh: "体育合集", en: "Sports grounds" },
    hint: { zh: "传奇球场和大赛场地，不看比赛也能去参观导览。", en: "Legendary stadiums and courts. Many offer tours on non-match days." },
    placeIds: [
      "es-camp-nou", "es-santiago-bernabeu", "gb-wembley-stadium", "gb-old-trafford", "gb-wimbledon",
      "fr-roland-garros", "de-allianz-arena", "it-san-siro", "mc-grand-prix-circuit", "no-holmenkollen",
    ],
  },
] as const;

// "photo" (出片合集) was retired; places still tagged with it just don't show in a collection.
const builtInCollectionIds = new Set<string>([...collections.map((item) => item.id), "photo"]);

// Collections students made, named on their places, biggest first.
function customCollectionNames(places: Place[]) {
  const counts = new Map<string, number>();
  for (const place of places) {
    if (place.collection && !builtInCollectionIds.has(place.collection)) counts.set(place.collection, (counts.get(place.collection) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
}

// Typing the name of a built-in collection picks that one instead of making a copy.
function collectionValueFor(name: string) {
  const typed = name.trim().replace(/\s+/g, " ");
  const builtIn = collections.find((item) => [item.title.zh, item.title.en].some((title) => title.toLowerCase() === typed.toLowerCase()));
  return builtIn ? builtIn.id : typed;
}

// The open collection is kept by the App, so coming back from a place reopens it.
function Collections({
  lang,
  places,
  onOpenPlace,
  openId,
  setOpenId,
}: {
  lang: Lang;
  places: Place[];
  onOpenPlace: (place: Place) => void;
  openId: string | null;
  setOpenId: (id: string | null) => void;
}) {
  const c = copy[lang];
  const placeById = new Map(places.map((place) => [place.id, place]));
  const builtIn = collections.map((item) => ({
    ...item,
    // The team's picks first, then places students added to this collection.
    places: [
      ...item.placeIds.map((id) => placeById.get(id)).filter((place): place is Place => Boolean(place)),
      ...places.filter((place) => place.collection === item.id),
    ],
  }));
  const madeByStudents = customCollectionNames(places).map((name) => ({
    id: `custom:${name}`,
    icon: "folder_special",
    color: "#0d9488",
    title: { zh: name, en: name },
    hint: { zh: "同学自己建的合集", en: "A collection made by students" },
    word: name,
    cover: "",
    places: places.filter((place) => place.collection === name),
  }));
  const lists = [...builtIn, ...madeByStudents];
  const open = lists.find((item) => item.id === openId);
  // Rows fade in and rise as they reach 85% of the sheet, in staggered batches.
  const sheetRef = useRef<HTMLElement | null>(null);
  const listRef = useRef<HTMLOListElement | null>(null);
  useBatchReveal(listRef, open?.id, sheetRef);
  // A bouncing arrow at the bottom says there's more below, until the reader starts scrolling.
  const [showMore, setShowMore] = useState(true);
  const [openedId, setOpenedId] = useState(open?.id);
  if (openedId !== open?.id) {
    setOpenedId(open?.id);
    setShowMore(true);
  }
  return (
    <section className="space-y-3">
      <h2 className="text-[1.6rem] font-black leading-none tracking-[-0.04em]">
        {c.collectionsTitle}
      </h2>
      {/* Poster carousel: each collection's cover photo feathers into the page, a big word below. */}
      <div className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-2 no-scrollbar">
        {lists.map((item) => {
          const cover = (item.cover && placeById.get(item.cover)) || item.places[0];
          return (
            <button key={item.id} className="w-[62%] max-w-[240px] shrink-0 snap-start text-left transition active:scale-[0.98]" onClick={() => setOpenId(item.id)}>
              <span className="block h-[230px] bg-slate-300" style={softPhotoFeather}>
                {cover && <PlaceImage place={localizePlace(cover, lang)} className="h-full w-full object-cover" />}
              </span>
              <span className="relative -mt-9 block truncate px-1 text-[2.3rem] font-black leading-none tracking-[-0.05em] text-slate-900">{item.word}</span>
              <span className="mt-1 block truncate px-1 text-xs font-semibold text-slate-500">
                {item.title[lang]} · {c.collectionCount.replace("{n}", String(item.places.length))}
              </span>
            </button>
          );
        })}
      </div>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center">
          <button className="absolute inset-0 bg-slate-950/35" onClick={() => setOpenId(null)} aria-label={c.close} />
          <section
            ref={sheetRef}
            className="sheet-up relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-[2.25rem] bg-[#ecebe8] pb-10 shadow-nav no-scrollbar sm:rounded-[2.25rem]"
            role="dialog"
            aria-modal="true"
            aria-label={open.title[lang]}
            onScroll={(event) => {
              if (event.currentTarget.scrollTop > 40 && showMore) setShowMore(false);
            }}
          >
            {/* Cover photo that feathers into the sheet, then the big word over its lower edge. */}
            <div className="relative h-56">
              {(() => {
                const cover = (open.cover && placeById.get(open.cover)) || open.places[0];
                return cover ? (
                  <span className="absolute inset-0 block" style={softPhotoFeather}>
                    <PlaceImage place={localizePlace(cover, lang)} className="h-full w-full object-cover" />
                  </span>
                ) : null;
              })()}
              <button className="glass-btn absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full text-slate-900" onClick={() => setOpenId(null)} aria-label={c.close}>
                <Icon name="close" />
              </button>
            </div>
            <div className="relative -mt-12 px-5">
              <h2 className="text-[3rem] font-black leading-[0.9] tracking-[-0.06em] text-slate-900">{open.word}</h2>
              <p className="mt-2 text-xs font-bold text-slate-500">
                {open.title[lang]} · {c.collectionCount.replace("{n}", String(open.places.length))}
              </p>
            </div>
            <ol ref={listRef} className="mt-4 px-5">
              {open.places.map((place, index) => {
                const shown = localizePlace(place, lang);
                return (
                  <li key={place.id}>
                    <button className="flex w-full items-center gap-3.5 py-3 text-left transition active:scale-[0.98]" onClick={() => onOpenPlace(place)}>
                      <span className="w-8 shrink-0 text-[1.4rem] font-black tabular-nums tracking-[-0.04em] text-sky-500">{String(index + 1).padStart(2, "0")}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-base font-extrabold tracking-[-0.02em] text-slate-900">{shown.name}</span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                          <Flag code={place.country} className="h-3 w-3" round />
                          <span className="truncate">{placeSubtitle(shown, lang)}</span>
                        </span>
                      </span>
                      <PlaceImage place={shown} className="h-14 w-14 shrink-0 rounded-full object-cover" />
                    </button>
                  </li>
                );
              })}
            </ol>
            {showMore && (
              <div className="pointer-events-none sticky bottom-4 flex justify-center">
                <button
                  className="glass-btn scroll-hint pointer-events-auto grid h-11 w-11 place-items-center rounded-full text-slate-900"
                  onClick={() => sheetRef.current?.scrollBy({ top: sheetRef.current.clientHeight * 0.6, behavior: "smooth" })}
                  aria-label={lang === "zh" ? "往下看更多" : "Scroll for more"}
                >
                  <Icon name="keyboard_arrow_down" />
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </section>
  );
}

// A student's share shown as a post: who, when, what they said, then the place.
function SharePost({
  lang,
  place,
  saved,
  onOpen,
  onSave,
  teamPick = false,
}: {
  lang: Lang;
  place: Place;
  saved: boolean;
  onOpen: () => void;
  onSave: () => void;
  // A suggestion from the Been There team, shown while there are few student shares.
  // Signed as the team, never as a student.
  teamPick?: boolean;
}) {
  const c = copy[lang];
  const displayPlace = localizePlace(place, lang);
  const author = teamPick ? c.teamPickAuthor : (place.author ?? "");
  // A stable color per author so the same person always looks the same.
  const hue = [...author].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360;
  return (
    <article className="glass-card rounded-[1.75rem] p-4">
      <div className="flex items-center gap-2.5">
        {teamPick ? (
          <img src="/apple-touch-icon.png" alt="" className="h-9 w-9 shrink-0 rounded-full" />
        ) : place.authorAvatar ? (
          <img src={place.authorAvatar} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
        ) : (
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-extrabold text-white" style={{ background: `hsl(${hue} 70% 55%)` }}>
            {author.trim().slice(0, 1).toUpperCase() || "?"}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-slate-800">{author}</p>
          {teamPick ? (
            <p className="mt-0.5 inline-flex rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-600">{c.teamPickBadge}</p>
          ) : (
            place.createdAt && <p className="text-[11px] font-semibold text-slate-600">{timeAgo(place.createdAt, lang)}</p>
          )}
        </div>
        <button
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-50 ${saved ? "text-rose-500" : "text-slate-400"}`}
          onClick={onSave}
          aria-label="Save"
        >
          <Icon name="favorite" filled={saved} />
        </button>
      </div>
      <button className="mt-3 flex w-full gap-3 text-left" onClick={onOpen}>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-3 text-sm leading-6 text-slate-700">“{teamPick && displayPlace.tip ? displayPlace.tip : displayPlace.summary}”</span>
          <span className="mt-2 flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <Flag code={place.country} className="h-3 w-3" round />
            <span className="truncate">{displayPlace.name}</span>
          </span>
          <span className="mt-0.5 block truncate pl-[18px] text-[11px] font-semibold text-slate-600">
            {placeSubtitle(displayPlace, lang)}
          </span>
        </span>
        <PlaceImage place={displayPlace} className="h-24 w-24 shrink-0 rounded-2xl object-cover" />
      </button>
    </article>
  );
}

// A new review in the home feed: who wrote it, what they said, and which place it's about.
function ReviewPost({ lang, review, place, onOpen }: { lang: Lang; review: SharedReview; place: Place; onOpen: () => void }) {
  const c = copy[lang];
  const displayPlace = localizePlace(place, lang);
  const hue = [...review.author].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360;
  return (
    <article className="glass-card rounded-[1.75rem] p-4">
      <div className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-extrabold text-white" style={{ background: `hsl(${hue} 70% 55%)` }}>
          {review.author.trim().slice(0, 1).toUpperCase() || "?"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-slate-800">{review.author}</p>
          <p className="text-[11px] font-semibold text-slate-600">{timeAgo(review.createdAt, lang)}</p>
        </div>
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-600">
          <span className="material-symbols-outlined" style={{ fontSize: "14px" }}>rate_review</span> {c.reviewedBadge}
        </span>
      </div>
      <button className="mt-3 flex w-full gap-3 text-left" onClick={onOpen}>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-3 text-sm leading-6 text-slate-700">“{review.text}”</span>
          <span className="mt-2 flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <Flag code={place.country} className="h-3 w-3" round />
            <span className="truncate">{displayPlace.name}</span>
          </span>
          <span className="mt-0.5 block truncate pl-[18px] text-[11px] font-semibold text-slate-600">{placeSubtitle(displayPlace, lang)}</span>
        </span>
        {review.photo ? (
          <span className="relative h-24 w-24 shrink-0">
            <img src={review.photo} alt="" loading="lazy" className="h-full w-full rounded-2xl object-cover" />
            {reviewPhotoList(review).length > 1 && (
              <span className="absolute bottom-1.5 right-1.5 flex items-center gap-0.5 rounded-full bg-black/55 px-1.5 py-0.5 text-[10px] font-bold text-white">
                <span className="material-symbols-outlined" style={{ fontSize: "12px" }}>photo_library</span>
                {reviewPhotoList(review).length}
              </span>
            )}
          </span>
        ) : (
          <PlaceImage place={displayPlace} className="h-24 w-24 shrink-0 rounded-2xl object-cover" />
        )}
      </button>
    </article>
  );
}

const searchPageSize = 10;

function SearchPage({
  lang,
  country,
  setCountry,
  countryOptions,
  searchQuery,
  setSearchQuery,
  activeFilter,
  setActiveFilter,
  places,
  onOpenPlace,
  onSave,
  saved,
  visited,
  onToggleVisited,
  onBack,
}: {
  lang: Lang;
  country: string;
  setCountry: (country: string) => void;
  countryOptions: string[];
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  activeFilter: string;
  setActiveFilter: (filter: string) => void;
  places: Place[];
  onOpenPlace: (place: Place) => void;
  onSave: (id: string) => void;
  saved: string[];
  visited: string[];
  onToggleVisited: (place: Place) => void;
  onBack: () => void;
}) {
  const c = copy[lang];
  const allCountryOptions = ["All", ...countryOptions];
  const [isLoading, setIsLoading] = useState(false);
  const [visibleCount, setVisibleCount] = useState(searchPageSize);
  useEffect(() => {
    const startTimer = window.setTimeout(() => {
      setIsLoading(true);
      setVisibleCount(searchPageSize);
    }, 0);
    const endTimer = window.setTimeout(() => setIsLoading(false), 280);
    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(endTimer);
    };
  }, [searchQuery, country, activeFilter]);
  // One look with the rest of the app: the home backdrop behind, glass chips that scroll
  // sideways, and the results as frosted rows instead of a white panel.
  const chip = (active: boolean) =>
    `shrink-0 rounded-full px-3.5 py-2 text-xs font-bold transition active:scale-95 ${active ? "bg-[#2340ff] text-white shadow-blue" : "glass-btn text-slate-700"}`;
  return (
    <div className="space-y-4 px-5 pt-5">
      <div className="flex items-center gap-2">
        <button data-back className="glass-btn grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-900 transition active:scale-90" onClick={onBack} aria-label="Back">
          <Icon name="arrow_back_ios_new" />
        </button>
        <div className="min-w-0 flex-1">
          <SearchBox placeholder={c.searchPlaceholder} value={searchQuery} onChange={setSearchQuery} onClear={() => setSearchQuery("")} />
        </div>
      </div>
      <div className="-mx-5 space-y-2">
        <div className="flex gap-1.5 overflow-x-auto px-5 py-1 no-scrollbar">
          {allCountryOptions.map((item) => (
            <button key={item} className={chip(country === item)} onClick={() => setCountry(item)} aria-pressed={country === item}>
              {item === "All" ? (lang === "zh" ? "全部国家" : "All countries") : countryName(item, lang)}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5 overflow-x-auto px-5 py-1 no-scrollbar">
          {searchFilters.map((filter) => (
            <button key={filter} className={chip(activeFilter === filter)} onClick={() => setActiveFilter(filter)} aria-pressed={activeFilter === filter}>
              {filter === "All" ? (lang === "zh" ? "全部类型" : "All types") : filterCopy[lang][filter]}
            </button>
          ))}
        </div>
      </div>
      <section>
        <p className="px-1 text-sm font-bold text-slate-500">
          {places.length} {c.spots}
        </p>
        {isLoading ? (
          <div className="mt-3"><LoadingState title={c.loadingPlaces} hint={c.loadingHint} /></div>
        ) : places.length === 0 ? (
          <div className="mt-3"><EmptyState icon="travel_explore" title={c.noResults} hint={c.noResultsHint} /></div>
        ) : (
          <div className="mt-3 space-y-2.5">
            {places.slice(0, visibleCount).map((place) => {
              const displayPlace = localizePlace(place, lang);
              const isSaved = saved.includes(place.id);
              const isVisited = visited.includes(place.id);
              return (
                <div
                  role="button"
                  tabIndex={0}
                  key={place.id}
                  className="glass-card flex w-full items-center gap-3 rounded-[1.5rem] p-2.5 pr-3 text-left transition active:scale-[.99]"
                  onClick={() => onOpenPlace(place)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") onOpenPlace(place);
                  }}
                >
                  <PlaceImage place={displayPlace} className="h-20 w-20 shrink-0 rounded-2xl object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-extrabold tracking-[-0.02em] text-slate-900">{displayPlace.name}</span>
                    <span className="block truncate text-xs font-semibold text-slate-500">{placeSubtitle(displayPlace, lang)}</span>
                    <span className="mt-1 line-clamp-2 text-xs leading-5 text-slate-600">{displayPlace.summary}</span>
                  </span>
                  {/* Want to go (heart) and been there (check), stacked on the right. */}
                  <span className="flex shrink-0 flex-col gap-1 self-stretch justify-center">
                    <button
                      aria-label={lang === "zh" ? "想去" : "Want to go"}
                      aria-pressed={isSaved}
                      className={`grid h-9 w-9 place-items-center rounded-full ${isSaved ? "text-rose-500" : "text-slate-400"}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onSave(place.id);
                      }}
                    >
                      <Icon name="favorite" filled={isSaved} />
                    </button>
                    <button
                      aria-label={lang === "zh" ? "去过" : "Been there"}
                      aria-pressed={isVisited}
                      className={`grid h-9 w-9 place-items-center rounded-full transition ${isVisited ? "bg-[#2340ff] text-white shadow-blue" : "text-slate-400"}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onToggleVisited(place);
                      }}
                    >
                      <span className="material-symbols-rounded" style={{ fontSize: 22 }}>{isVisited ? "check" : "where_to_vote"}</span>
                    </button>
                  </span>
                </div>
              );
            })}
            {(places.length > visibleCount || visibleCount > searchPageSize) && (
              <div className="flex justify-center gap-2 pt-1">
                {places.length > visibleCount && (
                  <button
                    className="flex items-center gap-1 rounded-full bg-[#2340ff] px-4 py-2 text-xs font-bold text-white shadow-blue transition active:scale-95"
                    onClick={() => setVisibleCount((count) => count + searchPageSize)}
                  >
                    {c.showMoreResults.replace("{n}", String(places.length - visibleCount))} <Icon name="expand_more" />
                  </button>
                )}
                {visibleCount > searchPageSize && (
                  <button className="glass-btn flex items-center gap-1 rounded-full px-4 py-2 text-xs font-bold text-slate-700 transition active:scale-95" onClick={() => setVisibleCount(searchPageSize)}>
                    {c.collapseResults} <Icon name="expand_less" />
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const light = (max + min) / 2;
  if (max === min) return [0, 0, light];
  const d = max - min;
  const sat = light > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === rn ? (gn - bn) / d + (gn < bn ? 6 : 0) : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
  return [h / 6, sat, light];
}

function hslToRgb(h: number, sat: number, light: number): [number, number, number] {
  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
  const p = 2 * light - q;
  const channel = (t: number) => {
    const x = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    const v = x < 1 / 6 ? p + (q - p) * 6 * x : x < 1 / 2 ? q : x < 2 / 3 ? p + (q - p) * (2 / 3 - x) * 6 : p;
    return Math.round(v * 255);
  };
  return [channel(h + 1 / 3), channel(h), channel(h - 1 / 3)];
}

// The average colour of a photo, so a page can take on its tint. Needs the image host to allow
// CORS; if it doesn't, the canvas read throws and the page keeps its plain background.
function usePhotoTint(src: string | undefined) {
  const [tint, setTint] = useState<string | null>(null);
  useEffect(() => {
    if (!src) return;
    let cancelled = false;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      try {
        const size = 24;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext("2d");
        if (!context) return;
        context.drawImage(image, 0, 0, size, size);
        const { data } = context.getImageData(0, 0, size, size);
        let r = 0;
        let g = 0;
        let b = 0;
        let weight = 0;
        for (let index = 0; index < data.length; index += 4) {
          // Favour colourful pixels so the tint isn't just grey.
          const max = Math.max(data[index], data[index + 1], data[index + 2]);
          const min = Math.min(data[index], data[index + 1], data[index + 2]);
          const w = 1 + ((max - min) / 255) * 4;
          r += data[index] * w;
          g += data[index + 1] * w;
          b += data[index + 2] * w;
          weight += w;
        }
        // Lift the saturation and settle the lightness, so the wash reads as a colour, not grey.
        const [h, sat, light] = rgbToHsl(r / weight, g / weight, b / weight);
        const [tr, tg, tb] = hslToRgb(h, Math.min(1, sat * 1.8 + 0.15), Math.min(0.62, Math.max(0.45, light)));
        if (!cancelled) setTint(`${tr}, ${tg}, ${tb}`);
      } catch {
        // Cross-origin image without CORS: no tint.
      }
    };
    image.src = src;
    return () => {
      cancelled = true;
    };
  }, [src]);
  return src ? tint : null;
}

const detailPhotoFeather: React.CSSProperties = {
  WebkitMaskImage: "linear-gradient(to bottom, #000 45%, transparent 90%), linear-gradient(to right, transparent 0%, #000 6%, #000 94%, transparent 100%)",
  maskImage: "linear-gradient(to bottom, #000 45%, transparent 90%), linear-gradient(to right, transparent 0%, #000 6%, #000 94%, transparent 100%)",
  WebkitMaskComposite: "source-in",
  maskComposite: "intersect",
};

function DetailPage({
  lang,
  place,
  saved,
  onSave,
  visited,
  onToggleVisited,
  isOwner,
  onEdit,
  onDelete,
  reviewText,
  setReviewText,
  profileName,
  setProfileName,
  onReviewed,
  onBack,
}: {
  lang: Lang;
  place: Place;
  saved: boolean;
  // "Been here": shows on Trips (My trips and the map) and counts as a check-in.
  visited: boolean;
  onToggleVisited: () => void;
  onSave: () => void;
  // True on places this phone created: private ones, or public ones it holds the edit key for.
  isOwner: boolean;
  onEdit: () => void;
  onDelete: () => Promise<boolean>;
  reviewText: string;
  setReviewText: (value: string) => void;
  profileName: string;
  setProfileName: (value: string) => void;
  onReviewed: (review: SharedReview) => void;
  onBack: () => void;
}) {
  const c = copy[lang];
  const displayPlace = localizePlace(place, lang);
  const isExample = place.source === "example";
  const isPrivate = place.source === "private";
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const [reviews, setReviews] = useState<SharedReview[]>([]);
  const [reviewsStatus, setReviewsStatus] = useState<LoadStatus>("loading");
  const [reviewsKey, setReviewsKey] = useState(0);
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/reviews?placeId=${encodeURIComponent(place.id)}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((data: { reviews: SharedReview[] }) => {
        if (cancelled) return;
        setReviews(data.reviews);
        setReviewsStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setReviewsStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [place.id, reviewsKey]);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const aspectAverages = averageAspects(reviews);
  const ratedReviews = reviews.filter((review) => review.rating !== null);
  const detailStats: ReviewStats = {
    count: reviews.length,
    rating: ratedReviews.length ? Math.round((ratedReviews.reduce((sum, review) => sum + (review.rating ?? 0), 0) / ratedReviews.length) * 10) / 10 : null,
    aspects: aspectAverages,
  };
  const tint = usePhotoTint(displayPlace.image);
  return (
    <div className="relative pb-6">
      {/* A wash of the photo's own colour behind the page, fading out as you scroll down. */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 -z-[1] h-[1100px] transition-opacity duration-700"
        style={{
          opacity: tint ? 1 : 0,
          background: tint ? `linear-gradient(to bottom, rgba(${tint}, 0.55) 0px, rgba(${tint}, 0.32) 420px, rgba(${tint}, 0.12) 760px, transparent 1100px)` : undefined,
        }}
        aria-hidden="true"
      />
      {reportTarget && <ReportSheet lang={lang} target={reportTarget} onClose={() => setReportTarget(null)} />}
      <section className="relative h-[360px]">
        {/* The photo itself fades out (a mask, not an overlay), so there is no edge where it ends.
            Only the photo animates in; the glass buttons above it stay still. */}
        <span className="detail-hero absolute inset-0 block" style={detailPhotoFeather}>
          <PlaceImage place={displayPlace} className="h-full w-full object-cover" />
          <span className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-slate-900/35 to-transparent" />
        </span>
        <div className="detail-bar absolute left-5 right-5 top-5 flex items-center justify-between">
          <button data-back className="glass-icon" onClick={onBack} aria-label="Back">
            <Icon name="arrow_back_ios_new" />
          </button>
          <div className="flex gap-2">
            <button className={`glass-icon ${saved ? "text-rose-500" : "text-slate-700"}`} onClick={() => onSave()} aria-label="Save">
              <Icon name="favorite" filled={saved} />
            </button>
          </div>
        </div>
      </section>
      <header className="detail-rise relative -mt-12 px-5" style={{ "--d": "120ms" } as React.CSSProperties}>
        <h1 className="break-words text-[2.6rem] font-black leading-[0.9] tracking-[-0.05em]">{displayPlace.name}</h1>
        <p className="mt-2 flex items-center gap-1 text-sm font-medium text-slate-500">
          <span className="min-w-0 truncate">{placeSubtitle(displayPlace, lang)}</span>
          <a
            className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-sky-600 transition active:scale-90"
            style={{ fontSize: 18 }}
            href={googleMapsSearchUrl(place)}
            target="_blank"
            rel="noreferrer"
            aria-label={c.openMap}
            title={displayPlace.address || c.openMap}
          >
            <Icon name="location_on" />
          </a>
        </p>
        {/* A quiet toggle: tap when you've been here. */}
        <button
          className={`mt-3 inline-flex items-center gap-1 rounded-full py-1.5 pl-2.5 pr-3.5 text-xs font-bold transition active:scale-95 ${visited ? "bg-sky-500 text-white shadow-blue" : "glass-btn text-slate-700"}`}
          onClick={onToggleVisited}
          aria-pressed={visited}
        >
          <Icon name={visited ? "check" : "add"} /> {visited ? (lang === "zh" ? "去过了" : "Been here") : lang === "zh" ? "我去过" : "I've been here"}
        </button>
        {displayPlace.hours && (
          <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-slate-400">
            <Icon name="schedule" /> {displayPlace.hours}
          </p>
        )}
        {reviewsStatus === "ready" && !isPrivate && detailStats.count > 0 && <p className="mt-1 text-xs font-semibold text-sky-600">{reviewSummary(detailStats, lang)}</p>}
        {isPrivate && (
          <span className="mt-2 inline-flex items-center gap-1 rounded-full border-[1.5px] border-slate-900 px-2.5 py-0.5 text-xs font-semibold">
            <Icon name="lock" /> {c.privateBadge}
          </span>
        )}
      </header>
      <div className="detail-rise space-y-5 px-5 pt-5" style={{ "--d": "220ms" } as React.CSSProperties}>
        {isOwner && (
          <div className="glass-card rounded-[1.5rem] p-3">
            {confirmingDelete ? (
              <div>
                <p className="px-1 text-sm font-bold text-slate-700">{isPrivate ? c.deletePlaceAsk : c.deleteSharedAsk}</p>
                {deleteFailed && <p className="px-1 pt-1 text-xs font-bold text-rose-500">{c.errorGeneric}</p>}
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button className="rounded-full bg-sky-50 py-2.5 text-sm font-bold text-slate-600" onClick={() => setConfirmingDelete(false)}>
                    {c.cancel}
                  </button>
                  <button
                    className="rounded-full bg-rose-500 py-2.5 text-sm font-bold text-white"
                    onClick={() => {
                      setDeleteFailed(false);
                      onDelete().then((ok) => setDeleteFailed(!ok));
                    }}
                  >
                    {c.deletePlaceConfirm}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="flex flex-1 items-center gap-1.5 px-1 text-xs font-bold text-slate-500">
                  <Icon name="person" /> {c.yourPlace}
                </span>
                <button className="flex items-center gap-1 rounded-full bg-sky-500 px-3.5 py-2 text-xs font-bold text-white" onClick={onEdit}>
                  <Icon name="edit" /> {c.editPlace}
                </button>
                <button className="flex items-center gap-1 rounded-full bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-500" onClick={() => setConfirmingDelete(true)}>
                  <Icon name="delete" /> {c.deletePlaceConfirm}
                </button>
              </div>
            )}
          </div>
        )}
        {displayPlace.summary && <p className="whitespace-pre-line px-1 text-[0.95rem] leading-7 text-slate-700">{displayPlace.summary}</p>}
        {isPrivate ? (
          <p className="px-1 text-xs font-semibold leading-5 text-slate-400">{c.privatePlaceNote}</p>
        ) : (
          <>
          {ratedReviews.length > 0 && (
            <section className="glass-card rounded-[2rem] p-4">
              <SectionHeader title={c.ratingSummary} icon="star" />
              <div className="mt-3 space-y-2.5">
                {placeAspects(place)
                  .filter((aspect) => aspectAverages[aspect] !== undefined)
                  .map((aspect) => (
                    <div key={aspect} className="flex items-center gap-3">
                      <span className="w-28 shrink-0 text-xs font-bold text-slate-500">{c.aspects[aspect]}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-sky-50">
                        <div className="h-full rounded-full bg-amber-400" style={{ width: `${((aspectAverages[aspect] ?? 0) / 5) * 100}%` }} />
                      </div>
                      <span className="w-8 shrink-0 text-right text-xs font-bold text-slate-700">{aspectAverages[aspect]?.toFixed(1)}</span>
                    </div>
                  ))}
              </div>
            </section>
          )}
          <SectionHeader title={c.notes} icon="chat_bubble" />
          <ReviewComposer
            lang={lang}
            placeId={place.id}
            text={reviewText}
            setText={setReviewText}
            profileName={profileName}
            setProfileName={setProfileName}
            onPublished={(review) => {
              setReviews((current) => [review, ...current]);
              onReviewed(review);
            }}
          />
          {reviewsStatus === "loading" ? (
            <p className="px-1 text-sm font-semibold text-slate-400">{c.loadingReviews}</p>
          ) : reviewsStatus === "error" ? (
            <section className="glass-card rounded-[2rem] p-5 text-center">
              <p className="text-sm font-bold text-slate-500">{c.loadFailed}</p>
              <button
                className="mt-3 rounded-full bg-sky-500 px-4 py-2 text-sm font-bold text-white shadow-blue"
                onClick={() => {
                  setReviewsStatus("loading");
                  setReviewsKey((key) => key + 1);
                }}
              >
                {c.retry}
              </button>
            </section>
          ) : reviews.length === 0 ? null : (
            <div className="space-y-3">
              {reviews.map((review) => (
                <Comment
                  key={review.id}
                  name={review.author}
                  school={formatDate(review.createdAt, lang)}
                  rating={review.rating}
                  text={review.text}
                  photos={reviewPhotoList(review)}
                  tags={review.tags.map((tag) => c.reviewTags[tag])}
                  onReport={() => setReportTarget({ type: "review", id: review.id })}
                  reportLabel={c.report}
                  lang={lang}
                  replies={review.replies ?? []}
                  onReply={async (text) => {
                    if (!profileName.trim()) return c.replyNeedsName;
                    const result = await postJson<{ reply: SharedReply }>("/api/review-replies", { reviewId: review.id, text, author: profileName.trim() });
                    if (!result.ok) return publishErrorMessage(result.error, lang);
                    rememberMyReply(result.data.reply.id);
                    setReviews((current) =>
                      current.map((item) => (item.id === review.id ? { ...item, replies: [...(item.replies ?? []), result.data.reply] } : item)),
                    );
                    return "";
                  }}
                  onReportReply={(id) => setReportTarget({ type: "reply", id })}
                />
              ))}
            </div>
          )}
          {!isExample && (
            <button
              className="mx-auto flex items-center gap-1 text-xs font-semibold text-slate-400"
              onClick={() => setReportTarget({ type: "spot", id: place.id })}
            >
              <span className="material-symbols-outlined" style={{ fontSize: "14px" }}>flag</span>
              {c.reportPlace}
            </button>
          )}
          </>
        )}
      </div>
    </div>
  );
}

// Landmarks nearly every exchange student visits, so filling in "been there" or "want to go"
// takes a few taps instead of a search.
const famousPlaceIds = [
  "fr-eiffel-tower", "louvre", "fr-mont-saint-michel", "fr-versailles", "it-colosseum", "it-trevi-fountain",
  "it-st-marks-square", "it-florence-duomo", "it-pisa-tower", "es-sagrada-familia", "es-park-guell", "es-alhambra",
  "gb-westminster", "gb-tower-bridge", "gb-british-museum", "gb-edinburgh-castle", "de-brandenburg-gate",
  "de-neuschwanstein", "de-cologne-cathedral", "nl-rijksmuseum", "nl-anne-frank-house", "be-grand-place",
  "cz-charles-bridge", "cz-prague-castle", "at-schonbrunn", "at-hallstatt", "hu-parliament", "gr-acropolis",
  "gr-oia", "pt-belem-tower", "hr-dubrovnik-walls", "dk-nyhavn", "si-lake-bled", "ch-matterhorn", "ie-cliffs-of-moher",
];

function QuickPicks({
  lang,
  mode,
  places,
  selectedIds,
  priorityCountries,
  onToggle,
}: {
  lang: Lang;
  mode: "visited" | "want";
  places: Place[];
  selectedIds: string[];
  priorityCountries: string[];
  onToggle: (place: Place) => void;
}) {
  const c = copy[lang];
  const hiddenKey = `eurotour:quick-picks-hidden-${mode}`;
  const [hidden, setHidden] = useState(() => {
    try {
      return window.localStorage.getItem(hiddenKey) === "1";
    } catch {
      return false;
    }
  });
  // Countries you've been to or want to go to first, then everything else in the list's order.
  const picks = famousPlaceIds
    .map((id) => places.find((place) => place.id === id))
    .filter((place): place is Place => Boolean(place))
    .sort((a, b) => Number(priorityCountries.includes(b.country)) - Number(priorityCountries.includes(a.country)));
  const addedHere = picks.filter((place) => selectedIds.includes(place.id)).length;
  // Folding keeps the header, so the picks can be opened again.
  const setFolded = (folded: boolean) => {
    setHidden(folded);
    try {
      window.localStorage.setItem(hiddenKey, folded ? "1" : "0");
    } catch {
      // Fine: it just shows again next time.
    }
  };
  const icon = mode === "visited" ? "where_to_vote" : "favorite";
  return (
    <section className="glass-card rounded-[2rem] p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">{mode === "visited" ? c.quickVisitedTitle : c.quickWantTitle}</h2>
          {!hidden && <p className="mt-0.5 text-xs text-slate-500">{mode === "visited" ? c.quickVisitedHint : c.quickWantHint}</p>}
        </div>
        <button className="flex shrink-0 items-center gap-0.5 text-xs font-bold text-slate-400" onClick={() => setFolded(!hidden)} aria-expanded={!hidden}>
          {hidden ? c.quickShow : c.quickHide}
          <span className={`transition-transform ${hidden ? "" : "rotate-180"}`}>
            <Icon name="expand_more" />
          </span>
        </button>
      </div>
      {!hidden && (
      <>
      {/* Room above and below so the selected ring isn't cut off by the scroller. */}
      <div className="-mx-4 mt-2 flex gap-2.5 overflow-x-auto px-4 py-1.5 no-scrollbar">
        {picks.map((place) => {
          const on = selectedIds.includes(place.id);
          const displayPlace = localizePlace(place, lang);
          return (
            <button
              key={place.id}
              className={`relative h-36 w-28 shrink-0 overflow-hidden rounded-2xl text-left transition active:scale-95 ${on ? "ring-4 ring-sky-400" : ""}`}
              onClick={() => onToggle(place)}
              aria-pressed={on}
            >
              <PlaceImage place={displayPlace} className="h-full w-full object-cover" />
              <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
              <span className={`absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full ${on ? "bg-sky-500 text-white" : "bg-white/85 text-slate-500"}`}>
                <Icon name={on ? "check" : icon} filled={on} />
              </span>
              <span className="absolute inset-x-2 bottom-2 text-white">
                <span className="block text-xs font-bold leading-tight">{lang === "zh" && place.nameZh ? place.nameZh : displayPlace.name}</span>
                <span className="block truncate text-[10px] text-white/80">{displayPlace.city}</span>
              </span>
            </button>
          );
        })}
      </div>
      {addedHere > 0 && (
        <p className="mt-2 text-xs font-bold text-sky-600">{(mode === "visited" ? c.quickVisitedCount : c.quickWantCount).replace("{n}", String(addedHere))}</p>
      )}
      </>
      )}
    </section>
  );
}

function SavedPage({
  lang,
  wanted,
  allPlaces,
  onOpenPlace,
  onSave,
  onGoHome,
  priorityCountries,
}: {
  lang: Lang;
  wanted: string[];
  allPlaces: Place[];
  onOpenPlace: (place: Place) => void;
  onSave: (id: string) => void;
  onGoHome: () => void;
  priorityCountries: string[];
}) {
  const c = copy[lang];
  // Saved is only "want to go"; where you've been lives in Trips (My trips and the map).
  const activeList = "want";
  const activeIds = wanted;
  const savedPlaces = allPlaces.filter((place) => activeIds.includes(place.id));
  const [removed, setRemoved] = useState<{ id: string; name: string } | null>(null);
  // Countries folded shut; tap a country's header to fold or unfold it.
  const [collapsed, setCollapsed] = useState<string[]>([]);
  // One group per country, in the same order as the country lists elsewhere in the app;
  // inside a country, places in the same city sit together.
  const groups = countries
    .map((item) => {
      const inCountry = savedPlaces.filter((place) => place.country === item.code);
      const cities = [...new Set(inCountry.map((place) => place.city))].sort(
        (a, b) => inCountry.filter((place) => place.city === b).length - inCountry.filter((place) => place.city === a).length,
      );
      return { code: item.code, places: cities.flatMap((city) => inCountry.filter((place) => place.city === city)) };
    })
    .filter((group) => group.places.length > 0);
  useEffect(() => {
    if (!removed) return;
    const timer = setTimeout(() => setRemoved(null), 5000);
    return () => clearTimeout(timer);
  }, [removed]);
  const toggleSave = (place: Place) => {
    if (wanted.includes(place.id)) setRemoved({ id: place.id, name: localizePlace(place, lang).name });
    onSave(place.id);
  };
  // Country groups fade in and rise in batches as they scroll into view.
  const savedListRef = useRef<HTMLDivElement | null>(null);
  useBatchReveal(savedListRef, `${activeList}-${groups.length}`);
  return (
    <div className="relative space-y-5 px-5 pt-5">
      <div>
        <PosterHeader title="Saved." />
      </div>
      <QuickPicks
        lang={lang}
        mode="want"
        places={allPlaces}
        selectedIds={wanted}
        priorityCountries={priorityCountries}
        onToggle={(place) => onSave(place.id)}
      />

      {savedPlaces.length === 0 ? (
        <EmptyState
          icon="bookmark_add"
          title={c.emptySaved}
          hint={c.emptySavedHint}
          action={{ label: lang === "zh" ? "去首页看推荐" : "See picks on Home", onClick: onGoHome }}
        />
      ) : (
        <div ref={savedListRef} className="space-y-5">
          {groups.map((group) => {
            const open = !collapsed.includes(group.code);
            return (
              <section key={group.code} className="space-y-2">
                <button
                  className="flex w-full items-center gap-2 px-1 text-left"
                  onClick={() => setCollapsed((current) => (open ? [...current, group.code] : current.filter((code) => code !== group.code)))}
                  aria-expanded={open}
                >
                  <Flag code={group.code} className="h-6 w-6" round />
                  <span className="min-w-0 truncate text-lg font-bold">{countryName(group.code, lang)}</span>
                  <span className="shrink-0 text-sm font-bold text-slate-400">{group.places.length}</span>
                  <span className={`ml-auto text-slate-400 transition-transform duration-300 ${open ? "" : "-rotate-90"}`}>
                    <Icon name="expand_more" />
                  </span>
                </button>
                <div className="expand" data-open={open}>
                  <div>
                      <ul className="glass-card divide-y divide-white/60 overflow-hidden rounded-[1.5rem]">
                        {group.places.map((place) => {
                          const displayPlace = localizePlace(place, lang);
                          return (
                            <li key={place.id} className="flex items-center gap-3 px-3 py-2.5">
                              <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => onOpenPlace(place)}>
                                <PlaceImage place={displayPlace} className="h-11 w-11 shrink-0 rounded-xl object-cover" />
                                <span className="min-w-0">
                                  <span className="block truncate text-sm font-bold text-slate-800">{displayPlace.name}</span>
                                  <span className="block truncate text-xs text-slate-500">{placeSubtitle(displayPlace, lang)}</span>
                                </span>
                              </button>
                              <button
                                aria-label={c.navSaved}
                                className={`grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-50 ${wanted.includes(place.id) ? "text-rose-500" : "text-slate-400"}`}
                                onClick={() => toggleSave(place)}
                              >
                                <Icon name="favorite" filled={wanted.includes(place.id)} />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {removed && (
        <div className="page-fade fixed inset-x-0 bottom-28 z-[60] flex justify-center px-5">
          <div className="flex w-full max-w-md items-center justify-between gap-3 rounded-full bg-slate-900/90 py-2 pl-5 pr-2 text-sm text-white shadow-nav backdrop-blur">
            <span className="truncate">{c.removedFromSaved.replace("{name}", removed.name)}</span>
            <button
              className="shrink-0 rounded-full bg-white/15 px-4 py-2 text-sm font-bold"
              onClick={() => {
                onSave(removed.id);
                setRemoved(null);
              }}
            >
              {c.undo}
            </button>
          </div>
        </div>
      )}

    </div>
  );
}

function publishErrorMessage(error: string, lang: Lang) {
  const c = copy[lang];
  if (error === "rate_limited") return c.errorRateLimited;
  if (error === "rating") return c.ratingRequired;
  if (["missing", "country", "category", "placeId"].includes(error)) return c.errorMissing;
  if (error === "photo") return c.photoRejected;
  if (error === "photo_required") return c.photoRequired;
  return c.errorGeneric;
}

// Loose form of a name for comparing: no accents, case, spaces or punctuation.
function nameKey(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

// Words too common in place names to say two places are the same.
const genericNameWords = new Set(
  "museum musee museo museu castle chateau castello palace palais palazzo church eglise chiesa cathedral cathedrale square place piazza plaza garden gardens jardin bridge tower torre market marche mercado beach plage house maison street national parc park old town lake river".split(" "),
);

function nameWords(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 5 && !genericNameWords.has(word));
}

// Places that look like the one being added: same country, and the names match, one contains
// the other ("Sagrada Familia" finds "Sagrada Família"), or they share a distinctive word
// ("Tour Eiffel" finds "Eiffel Tower").
function similarPlaces(places: Place[], country: string, name: string, nameZh: string) {
  const typed = [nameKey(name), nameKey(nameZh)].filter((key) => key.length >= 3);
  if (typed.length === 0) return [];
  const typedWords = nameWords(name);
  return places
    .filter((place) => place.country === country && place.source !== "private")
    .filter((place) => {
      const known = [nameKey(place.name), nameKey(place.nameZh ?? "")].filter((key) => key.length >= 3);
      if (typed.some((key) => known.some((other) => other === key || other.includes(key) || key.includes(other)))) return true;
      const words = nameWords(place.name);
      return typedWords.some((word) => words.includes(word));
    })
    .slice(0, 3);
}

function SharePage({
  lang,
  initialDraft,
  editing,
  editKey,
  onEdited,
  profileName,
  setProfileName,
  onShared,
  onSavedPrivate,
  avatar,
  onBack,
  customCollections,
  existingPlaces,
  onOpenPlace,
}: {
  lang: Lang;
  initialDraft: ShareDraft;
  // When set, the form edits this place (yours) instead of sharing a new one.
  editing: Place | null;
  editKey?: string;
  onEdited: (place: Place) => boolean;
  profileName: string;
  setProfileName: (value: string) => void;
  onShared: (spot: SharedSpot, editKey?: string, reviewId?: string) => void;
  onSavedPrivate: (place: Place) => boolean;
  // Your profile photo, shown next to your public shares.
  avatar: string;
  onBack: () => void;
  // Collections other students already made, to pick from.
  customCollections: string[];
  // Every place the app knows, to spot a place that's already there.
  existingPlaces: Place[];
  onOpenPlace: (place: Place) => void;
}) {
  const c = copy[lang];
  const [countryCode, setCountryCode] = useState<CountryCode>((editing?.country as CountryCode) ?? initialDraft.country);
  const [city, setCity] = useState(editing?.city ?? initialDraft.city);
  const [name, setName] = useState(editing?.name ?? initialDraft.name);
  const [nameZh, setNameZh] = useState(editing?.nameZh ?? "");
  const [category, setCategory] = useState<SpotCategory | "">(editing?.category ?? "");
  const [categoryLabel, setCategoryLabel] = useState(editing?.categoryLabel ?? "");
  const [collection, setCollection] = useState(editing?.collection === "photo" ? "" : (editing?.collection ?? ""));
  const [newCollectionOpen, setNewCollectionOpen] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState("");
  // Students' collections to offer: everyone's, plus the one this place is in if it's new.
  const offeredCustom = [...new Set([...customCollections, ...(collection && !builtInCollectionIds.has(collection) ? [collection] : [])])];
  const createCollection = () => {
    const value = collectionValueFor(newCollectionName);
    if (!value) return;
    setCollection(value);
    setNewCollectionName("");
    setNewCollectionOpen(false);
  };
  const [tip, setTip] = useState(editing?.summary ?? "");
  // A newly picked photo; the place's current one shows until it is replaced or removed.
  const [photo, setPhoto] = useState("");
  const sameAs = editing ? [] : similarPlaces(existingPlaces, countryCode, name, nameZh);
  // A photo is required; editing keeps the current one until a new one is picked.
  const shownPhoto = photo || (editing?.image ?? "");
  const [visibility, setVisibility] = useState<"public" | "private">(editing?.source === "private" ? "private" : "public");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const isPublic = visibility === "public";
  const [showMissing, setShowMissing] = useState(false);
  // The form is four short steps instead of one long column.
  const [step, setStep] = useState(0);
  const steps = [
    { title: "Where.", needs: ["city"] as const },
    { title: "What.", needs: ["name", "photo"] as const },
    { title: "Which kind.", needs: ["category", "categoryLabel"] as const },
    { title: "How was it.", needs: ["tip", "nickname"] as const },
  ];
  // What still needs filling in, in the order the fields appear.
  const missing = {
    city: city.trim().length === 0,
    name: name.trim().length === 0,
    category: category === "",
    categoryLabel: category === "Other" && categoryLabel.trim().length === 0,
    tip: !editing && tip.trim().length < limits.tipMin,
    nickname: isPublic && profileName.trim().length === 0,
    photo: !shownPhoto,
  };
  const fieldLabels: Record<keyof typeof missing, string> = {
    city: c.city,
    name: c.placeName,
    category: c.category,
    categoryLabel: c.customCategory,
    tip: c.tipTooShort,
    nickname: c.nickname,
    photo: c.photoShort,
  };
  const missingLabels = [
    missing.city && c.city,
    missing.name && c.placeName,
    missing.category && c.category,
    missing.categoryLabel && c.customCategory,
    missing.tip && c.tipTooShort,
    missing.nickname && c.nickname,
    missing.photo && c.photoShort,
  ].filter(Boolean);
  const flag = (field: keyof typeof missing) => (showMissing && missing[field] ? "ring-2 ring-rose-300" : "");
  // Tapping the button with something missing explains what, instead of a silent grey button.
  const submit = () => {
    if (missingLabels.length > 0) {
      // Send them back to the first step that still has a gap.
      const firstGap = steps.findIndex((item) => item.needs.some((field) => missing[field]));
      if (firstGap >= 0) setStep(firstGap);
      setShowMissing(true);
      setError(c.fillMissing.replace("{list}", missingLabels.join(lang === "zh" ? "、" : ", ")));
      return;
    }
    if (editing) saveEdit();
    else if (isPublic) publish();
    else savePrivate();
  };

  // The fields as they'd be sent to the server.
  const fields = () => ({
    country: countryCode,
    city: city.trim(),
    name: name.trim(),
    nameZh: nameZh.trim(),
    category,
    categoryLabel: category === "Other" ? categoryLabel.trim() : "",
    collection,
    tip: tip.trim(),
    author: profileName.trim(),
  });

  const saveEdit = async () => {
    if (!editing || category === "") return;
    if (editing.source === "private") {
      const updated: Place = {
        ...editing,
        ...fields(),
        category,
        nameZh: nameZh.trim() || undefined,
        categoryLabel: category === "Other" ? categoryLabel.trim() : undefined,
        collection: collection || undefined,
        summary: tip.trim(),
        image: shownPhoto || undefined,
      };
      if (!onEdited(updated)) setError(c.privateStorageFull);
      return;
    }
    setSubmitting(true);
    setError("");
    const result = await postJson<{ spot: SharedSpot }>(
      "/api/spots",
      { id: editing.id, editKey, ...fields(), photo: photo || undefined },
      "PATCH",
    );
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error === "not_yours" ? c.notYours : publishErrorMessage(result.error, lang));
      return;
    }
    onEdited(sharedSpotToPlace(result.data.spot));
  };

  // A chosen photo opens the cropper first; what it hands back is what gets uploaded.
  const [cropFile, setCropFile] = useState<File | null>(null);
  const pickPhoto = (file: File | undefined) => {
    if (!file) return;
    setError("");
    setCropFile(file);
  };

  const savePrivate = () => {
    if (category === "") return;
    const place: Place = {
      id: `mine-${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim(),
      nameZh: nameZh.trim() || undefined,
      city: city.trim(),
      country: countryCode,
      category,
      categoryLabel: category === "Other" ? categoryLabel.trim() : undefined,
      collection: collection || undefined,
      area: countryName(countryCode, "en"),
      tags: [],
      price: "",
      summary: tip.trim(),
      address: "",
      hours: "",
      tip: "",
      source: "private",
      author: profileName.trim(),
      createdAt: new Date().toISOString(),
      image: photo || undefined,
    };
    if (!onSavedPrivate(place)) setError(c.privateStorageFull);
  };

  const publish = async () => {
    setSubmitting(true);
    setError("");
    const result = await postJson<{ spot: SharedSpot; editKey: string; reviewId?: string }>("/api/spots", {
      ...fields(),
      tip: "",
      review: tip.trim(),
      photo: photo || undefined,
      avatar: avatar || undefined,
    });
    setSubmitting(false);
    if (!result.ok) {
      setError(publishErrorMessage(result.error, lang));
      return;
    }
    onShared(result.data.spot, result.data.editKey, result.data.reviewId);
  };

  const current = steps[step];
  const goNext = () => {
    const gaps = current.needs.filter((field) => missing[field]);
    if (gaps.length > 0) {
      setShowMissing(true);
      setError(c.fillMissing.replace("{list}", missingLabels.filter((label) => gaps.some((field) => fieldLabels[field] === label)).join(lang === "zh" ? "、" : ", ")));
      return;
    }
    setShowMissing(false);
    setError("");
    setStep(step + 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const goBack = () => {
    setError("");
    setShowMissing(false);
    if (step === 0) onBack();
    else setStep(step - 1);
  };

  return (
    <div className="relative min-h-screen space-y-5 px-5 pb-8 pt-5">
      <div className="flex items-center gap-3">
        <button data-back className="glass-btn grid h-10 w-10 shrink-0 place-items-center rounded-full text-slate-900 transition active:scale-90" onClick={goBack} aria-label={c.close}>
          <Icon name="arrow_back_ios_new" />
        </button>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/50">
          <div className="h-full rounded-full bg-sky-500 transition-all duration-500 ease-out" style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
        </div>
        <span className="shrink-0 text-sm font-black tabular-nums text-slate-900">
          {step + 1}/{steps.length}
        </span>
      </div>
      <PosterHeader title={current.title} />
      {editing && (
        <p className="flex items-center gap-1.5 px-1 text-sm font-semibold text-slate-500">
          <Icon name={isPublic ? "public" : "lock"} /> {isPublic ? c.editingPublic : c.editingPrivate}
        </p>
      )}
      <div key={step} className="page-slide space-y-4">
        {step === 0 && (
          <>
          {/* Who can see it: everyone (published) or only you (kept on this phone). Fixed once shared. */}
          {!editing && (
          <div className="grid grid-cols-2 gap-2">
            {([
              { id: "public", icon: "public", title: c.visibilityPublic, hint: c.visibilityPublicHint },
              { id: "private", icon: "lock", title: c.visibilityPrivate, hint: c.visibilityPrivateHint },
            ] as const).map((option) => (
              <button
                key={option.id}
                className={`rounded-[1.5rem] border-2 p-3 text-left transition active:scale-[0.98] ${visibility === option.id ? "border-sky-500 bg-white/70 shadow-soft backdrop-blur" : "glass-btn border-transparent"}`}
                onClick={() => setVisibility(option.id)}
                aria-pressed={visibility === option.id}
              >
                <span className={`flex items-center gap-1.5 text-sm font-bold ${visibility === option.id ? "text-sky-600" : "text-slate-600"}`}>
                  <Icon name={option.icon} filled={visibility === option.id} /> {option.title}
                </span>
                <span className="mt-1 block text-[11px] leading-4 text-slate-500">{option.hint}</span>
              </button>
            ))}
          </div>
          )}
            <section className="glass-card space-y-4 rounded-[2rem] p-4">
            <CountryField lang={lang} label={`${c.country} *`} value={countryCode} onChange={setCountryCode} />
            <label className="block text-xs font-bold text-slate-500" data-missing={showMissing && missing.city}>
              {c.city} *
              <input className={`profile-field ${flag("city")}`} maxLength={limits.city} placeholder={c.cityPlaceholder} value={city} onChange={(event) => setCity(event.target.value)} />
            </label>
            </section>
          </>
        )}
        {step === 1 && (
          <>
            <section className="glass-card space-y-4 rounded-[2rem] p-4">
            <label className="block text-xs font-bold text-slate-500" data-missing={showMissing && missing.name}>
              {c.placeName} *
              <input className={`profile-field ${flag("name")}`} maxLength={limits.name} placeholder={c.placeNamePlaceholder} value={name} onChange={(event) => setName(event.target.value)} />
              {sameAs.length > 0 && (
                <span className="mt-2 block rounded-2xl bg-amber-50 p-3 font-normal">
                  <span className="block text-xs font-bold text-amber-700">{c.alreadyHere}</span>
                  {sameAs.map((place) => {
                    const shown = localizePlace(place, lang);
                    return (
                      <button
                        key={place.id}
                        type="button"
                        className="mt-2 flex w-full items-center gap-2.5 rounded-xl bg-white p-2 text-left shadow-soft transition active:scale-[0.98]"
                        onClick={() => onOpenPlace(place)}
                      >
                        <PlaceImage place={shown} className="h-10 w-10 shrink-0 rounded-lg object-cover" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold text-slate-800">{shown.name}</span>
                          <span className="block truncate text-[11px] text-slate-400">{placeSubtitle(shown, lang)}</span>
                        </span>
                        <span className="shrink-0 text-xs font-bold text-sky-600">{c.goReview}</span>
                      </button>
                    );
                  })}
                  <span className="mt-2 block text-[11px] text-amber-700/80">{c.alreadyHereHint}</span>
                </span>
              )}
            </label>
            <label className="block text-xs font-bold text-slate-500">
              {c.placeNameZh}
              <input
                className="profile-field"
                maxLength={limits.name}
                placeholder={knownChineseName(name) || c.placeNameZhPlaceholder}
                value={nameZh}
                onChange={(event) => setNameZh(event.target.value)}
              />
            </label>
            </section>
            <section className="glass-card rounded-[2rem] p-4" data-missing={showMissing && missing.photo}>
            <p className={`text-xs font-bold ${showMissing && missing.photo ? "text-rose-500" : "text-slate-500"}`}>{c.placePhoto} *</p>
            {/* The whole photo is the picker: tap it to add one, or tap again to change it. */}
            <label
              className={`relative mt-2 block cursor-pointer overflow-hidden rounded-[1.5rem] ${shownPhoto ? "" : `flex h-32 flex-col items-center justify-center gap-1 glass-field text-sky-600 ${flag("photo")}`}`}
            >
              {shownPhoto ? (
                <>
                  <img src={shownPhoto} alt="" className="aspect-square w-full object-cover" />
                  <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-black/50 px-3 py-1.5 text-xs font-bold text-white backdrop-blur">
                    <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>photo_camera</span>
                    {c.changePhoto}
                  </span>
                </>
              ) : (
                <>
                  <Icon name="add_a_photo" />
                  <span className="text-sm font-bold">{c.addPhoto}</span>
                </>
              )}
              <input
                className="sr-only"
                type="file"
                accept="image/*"
                onChange={(event) => {
                  pickPhoto(event.target.files?.[0]);
                  // Lets the same photo be picked again after cancelling the crop.
                  event.target.value = "";
                }}
              />
            </label>
            {cropFile && (
              <PhotoCropper
                lang={lang}
                shape="square"
                file={cropFile}
                onDone={(dataUrl) => {
                  setPhoto(dataUrl);
                  setCropFile(null);
                }}
                onCancel={() => setCropFile(null)}
                onError={(message) => {
                  setError(message);
                  setCropFile(null);
                }}
              />
            )}
            </section>
          </>
        )}
        {step === 2 && (
          <section className="glass-card space-y-5 rounded-[2rem] p-4">
          <div data-missing={showMissing && missing.category}>
            <p className={`text-xs font-bold ${showMissing && missing.category ? "text-rose-500" : "text-slate-500"}`}>{c.category} *</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {spotCategories.map((item) => (
                <button
                  key={item}
                  className={`rounded-full px-3 py-2 text-xs font-bold transition active:scale-95 ${category === item ? "bg-slate-900 text-white" : "glass-btn text-slate-700"}`}
                  onClick={() => setCategory(item)}
                  aria-pressed={category === item}
                >
                  {filterCopy[lang][item]}
                </button>
              ))}
            </div>
            {category === "Other" && (
              <input
                className={`profile-field mt-2 ${showMissing && missing.categoryLabel ? "ring-2 ring-rose-300" : ""}`}
                data-missing={showMissing && missing.categoryLabel}
                maxLength={limits.categoryLabel}
                placeholder={c.customCategoryPlaceholder}
                value={categoryLabel}
                onChange={(event) => setCategoryLabel(event.target.value)}
                aria-label={c.customCategory}
              />
            )}
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500">{c.addToCollection}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {collections.map((item) => (
                <button
                  key={item.id}
                  className={`flex items-center gap-1 rounded-full px-3 py-2 text-xs font-bold transition active:scale-95 ${collection === item.id ? "text-white shadow-soft" : "glass-btn text-slate-700"}`}
                  style={collection === item.id ? { background: item.color } : undefined}
                  onClick={() => setCollection((current) => (current === item.id ? "" : item.id))}
                  aria-pressed={collection === item.id}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>{item.icon}</span>
                  {item.title[lang]}
                </button>
              ))}
              {offeredCustom.map((name) => (
                <button
                  key={name}
                  className={`flex items-center gap-1 rounded-full px-3 py-2 text-xs font-bold transition active:scale-95 ${collection === name ? "bg-teal-600 text-white shadow-soft" : "glass-btn text-slate-700"}`}
                  onClick={() => setCollection((current) => (current === name ? "" : name))}
                  aria-pressed={collection === name}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>folder_special</span>
                  {name}
                </button>
              ))}
              {!newCollectionOpen && (
                <button
                  className="flex items-center gap-1 glass-btn rounded-full px-3 py-2 text-xs font-bold text-sky-600 transition active:scale-95"
                  onClick={() => setNewCollectionOpen(true)}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>add</span>
                  {c.newCollection}
                </button>
              )}
            </div>
            {newCollectionOpen && (
              <div className="mt-2 flex items-center gap-2">
                <input
                  className="profile-field !mt-0 min-w-0 flex-1"
                  maxLength={limits.collectionName}
                  placeholder={c.newCollectionPlaceholder}
                  value={newCollectionName}
                  onChange={(event) => setNewCollectionName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      createCollection();
                    }
                  }}
                  ref={focusOnMount}
                  aria-label={c.newCollection}
                />
                <button
                  className="shrink-0 rounded-full bg-sky-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40"
                  disabled={!newCollectionName.trim()}
                  onClick={createCollection}
                >
                  {c.cropDone}
                </button>
                <button
                  className="glass-btn shrink-0 rounded-full px-3 py-2.5 text-sm font-bold text-slate-500"
                  onClick={() => {
                    setNewCollectionOpen(false);
                    setNewCollectionName("");
                  }}
                >
                  {c.cancel}
                </button>
              </div>
            )}
            {collection && !builtInCollectionIds.has(collection) && <p className="mt-1.5 text-[11px] font-semibold text-slate-400">{c.newCollectionHint}</p>}
          </div>
          </section>
        )}
        {step === 3 && (
          <>
            <section className="glass-card space-y-4 rounded-[2rem] p-4">
            {/* New places: this becomes the first review. Editing only shows it for older places
                that still carry a written description. */}
            {(!editing || editing.summary.trim()) && (
              <label className="block text-xs font-bold text-slate-500" data-missing={showMissing && missing.tip}>
                {c.yourTip} {!editing && "*"}
                <textarea
                  className={`glass-field mt-2 min-h-20 w-full resize-none rounded-2xl p-3 text-sm font-normal text-slate-900 ${flag("tip")}`}
                  rows={3}
                  maxLength={limits.review}
                  value={tip}
                  onChange={(event) => setTip(event.target.value)}
                />
              </label>
            )}
              {isPublic && (
              <label className="block text-xs font-bold text-slate-500" data-missing={showMissing && missing.nickname}>
                {c.nickname} *
                <input
                  className={`profile-field ${flag("nickname")}`}
                  maxLength={limits.nickname}
                  placeholder={c.namePlaceholder}
                  value={profileName}
                  onChange={(event) => setProfileName(event.target.value)}
                />
              </label>
              )}
            </section>
            <p className="px-1 text-xs font-semibold leading-5 text-slate-500">{isPublic ? c.publicNotice : c.privateNotice}</p>
          </>
        )}
      </div>
      {error && <p className="px-1 text-sm font-bold text-rose-500" role="alert">{error}</p>}
      <div className="flex gap-2">
        {step > 0 && (
          <button className="glass-btn shrink-0 rounded-full px-6 py-4 font-bold text-slate-700 transition active:scale-[0.98]" onClick={goBack}>
            {lang === "zh" ? "上一步" : "Back"}
          </button>
        )}
        <button
          className="min-w-0 flex-1 rounded-full bg-sky-500 py-4 font-bold text-white shadow-blue transition active:scale-[0.98] disabled:opacity-50"
          disabled={submitting}
          onClick={step < steps.length - 1 ? goNext : submit}
        >
          {step < steps.length - 1 ? (lang === "zh" ? "下一步" : "Next") : submitting ? c.publishing : editing ? c.saveChanges : isPublic ? c.publishSpot : c.savePrivateSpot}
        </button>
      </div>
    </div>
  );
}

// Same projection as app/europe-map.ts (equirectangular, lon -25..45, lat 34..72).
const mapScale = 1000 / (70 * Math.cos((50 * Math.PI) / 180));
function projectToMap(lon: number, lat: number) {
  return { x: (lon + 25) * Math.cos((50 * Math.PI) / 180) * mapScale, y: (72 - lat) * mapScale };
}

// Too small to tap on the map, so they also get a dot.
const microstateDots: { code: CountryCode; lon: number; lat: number }[] = [
  { code: "MC", lon: 7.42, lat: 43.74 },
  { code: "SM", lon: 12.46, lat: 43.94 },
  { code: "VA", lon: 12.45, lat: 41.9 },
  { code: "LI", lon: 9.55, lat: 47.14 },
  { code: "MT", lon: 14.45, lat: 35.9 },
];

// One country filling with its colour from where you touched it (or draining back to there).
function MapFlood({ id, d, color, from, delay, drain, onDone }: { id: string; d: string; color: string; from?: { x: number; y: number }; delay: number; drain: boolean; onDone: () => void }) {
  const pathRef = useRef<SVGPathElement | null>(null);
  const circleRef = useRef<SVGCircleElement | null>(null);
  const ringRef = useRef<SVGCircleElement | null>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);
  const [startX, startY] = [from?.x, from?.y];
  useLayoutEffect(() => {
    const [path, circle, ring] = [pathRef.current, circleRef.current, ringRef.current];
    if (!path || !circle || !ring) return;
    const box = path.getBBox();
    const x = startX ?? box.x + box.width / 2;
    const y = startY ?? box.y + box.height / 2;
    // Far enough to reach the country's furthest corner.
    const reach = Math.hypot(Math.max(x - box.x, box.x + box.width - x), Math.max(y - box.y, box.y + box.height - y));
    for (const item of [circle, ring]) {
      item.setAttribute("cx", String(x));
      item.setAttribute("cy", String(y));
      item.setAttribute("r", "0");
    }
    const length = 520 + Math.min(420, reach * 2);
    let frame = 0;
    let began = 0;
    const tick = (now: number) => {
      began ||= now + delay;
      const t = Math.min(1, Math.max(0, (now - began) / length));
      const e = 1 - (1 - t) ** 3;
      circle.setAttribute("r", String(reach * (drain ? 1 - e : e)));
      ring.setAttribute("r", String(drain ? 0 : e * (reach * 0.6 + 40)));
      ring.setAttribute("opacity", String(t > 0 ? 1 - t : 0));
      if (t < 1) frame = requestAnimationFrame(tick);
      else done.current();
    };
    if (drain) circle.setAttribute("r", String(reach));
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [startX, startY, delay, drain]);
  return (
    <g pointerEvents="none" aria-hidden="true">
      <clipPath id={id}>
        <circle ref={circleRef} r={0} />
      </clipPath>
      <path ref={pathRef} d={d} fill={color} stroke="#ffffff" strokeWidth={1.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" clipPath={`url(#${id})`} />
      <circle ref={ringRef} r={0} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
    </g>
  );
}

// Your countries colour in one after another the first time the map shows after opening the app.
let mapIntroPlayed = false;

function EuropeMap({
  lang,
  visitedCountries,
  setVisitedCountries,
  trips,
  route,
  onReplay,
}: {
  lang: Lang;
  visitedCountries: string[];
  setVisitedCountries: (codes: string[]) => void;
  trips: Trip[];
  // Where you've been, in order: a dot for each city, joined by a line.
  route: { lng: number; lat: number }[];
  // Opens the trip replay; missing until a country is lit.
  onReplay?: () => void;
}) {
  const c = copy[lang];
  const [hover, setHover] = useState<{ code: string; x: number; y: number } | null>(null);
  // Zoom and pan, in map units: pinch with two fingers (or the + / − buttons), drag with one
  // finger once zoomed in. A drag never counts as a tap on a country.
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const svgRef = useRef<SVGSVGElement | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ startView: typeof view; startDistance: number; startMid: { x: number; y: number }; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const [mapWidth, mapHeight] = europeMapViewBox.split(" ").slice(2).map(Number);
  const clampView = (next: typeof view) => {
    const scale = Math.min(5, Math.max(1, next.scale));
    return {
      scale,
      x: Math.min(0, Math.max(mapWidth - mapWidth * scale, next.x)),
      y: Math.min(0, Math.max(mapHeight - mapHeight * scale, next.y)),
    };
  };
  // Screen point → map units, so a pinch zooms around the fingers.
  const toMap = (clientX: number, clientY: number) => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box) return { x: 0, y: 0 };
    return { x: ((clientX - box.left) / box.width) * mapWidth, y: ((clientY - box.top) / box.height) * mapHeight };
  };
  const zoomBy = (factor: number, around = { x: mapWidth / 2, y: mapHeight / 2 }) =>
    setView((current) => {
      const scale = Math.min(5, Math.max(1, current.scale * factor));
      const ratio = scale / current.scale;
      return clampView({ scale, x: around.x - (around.x - current.x) * ratio, y: around.y - (around.y - current.y) * ratio });
    });
  const startGesture = () => {
    const points = [...pointers.current.values()];
    const mid = points.length === 2 ? { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 } : points[0];
    const distance = points.length === 2 ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0;
    gesture.current = { startView: view, startDistance: distance, startMid: mid, moved: gesture.current?.moved ?? false };
  };
  const onPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (pointers.current.size === 0) dragged.current = false;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    startGesture();
  };
  const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!pointers.current.has(event.pointerId) || !gesture.current) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const points = [...pointers.current.values()];
    const { startView, startDistance, startMid } = gesture.current;
    const box = svgRef.current?.getBoundingClientRect();
    if (!box) return;
    const unitsPerPixel = mapWidth / box.width;
    if (points.length === 2 && startDistance > 0) {
      const mid = { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 };
      const scale = Math.min(5, Math.max(1, startView.scale * (Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) / startDistance)));
      const anchor = toMap(startMid.x, startMid.y);
      const ratio = scale / startView.scale;
      dragged.current = true;
      setView(
        clampView({
          scale,
          x: anchor.x - (anchor.x - startView.x) * ratio + (mid.x - startMid.x) * unitsPerPixel,
          y: anchor.y - (anchor.y - startView.y) * ratio + (mid.y - startMid.y) * unitsPerPixel,
        }),
      );
    } else if (points.length === 1 && startView.scale > 1) {
      const dx = points[0].x - startMid.x;
      const dy = points[0].y - startMid.y;
      if (Math.hypot(dx, dy) > 6) dragged.current = true;
      if (dragged.current) setView(clampView({ ...startView, x: startView.x + dx * unitsPerPixel, y: startView.y + dy * unitsPerPixel }));
    }
  };
  const onPointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size > 0) startGesture();
    else gesture.current = null;
  };
  const zoomed = view.scale > 1.01;
  // Countries whose colour is on the move right now, and where it spreads from.
  type Flood = { from?: { x: number; y: number }; delay: number; drain: boolean; key: number };
  const [floods, setFloods] = useState<Record<string, Flood>>(() => {
    if (mapIntroPlayed || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return {};
    return Object.fromEntries(visitedCountries.map((code, index) => [code, { delay: 350 + index * 110, drain: false, key: 0 }]));
  });
  const [intro] = useState(() => !mapIntroPlayed);
  useEffect(() => {
    mapIntroPlayed = true;
  }, []);
  const endFlood = (code: string) => setFloods((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== code)));
  const toggle = (code: string, from?: { x: number; y: number }) => {
    const lit = visitedCountries.includes(code);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setFloods((current) => ({ ...current, [code]: { from, delay: 0, drain: lit, key: (current[code]?.key ?? 0) + 1 } }));
      if (!lit) navigator.vibrate?.(10);
    }
    setVisitedCountries(lit ? visitedCountries.filter((item) => item !== code) : [...visitedCountries, code]);
  };
  // Cities come from the trip journal, e.g. two UK trips to London and Edinburgh.
  const citiesIn = (code: string) =>
    Array.from(new Set(trips.filter((trip) => trip.country === code && trip.city.trim()).map((trip) => localizeCity(trip.city.trim(), lang))));
  const tooltipFor = (code: string) => {
    const name = countryName(code, lang);
    if (!visitedCountries.includes(code)) return name;
    const visitedCities = citiesIn(code);
    if (visitedCities.length === 0) return `${name} · ${c.mapLit}`;
    const shown = visitedCities.slice(0, 3).join(lang === "zh" ? "、" : ", ");
    const count = (visitedCities.length === 1 ? c.mapCity : c.mapCities).replace("{n}", String(visitedCities.length));
    return `${name} · ${count}${lang === "zh" ? "：" : ": "}${shown}${visitedCities.length > 3 ? "…" : ""}`;
  };
  // Position the label next to the pointer (or the tap, on phones).
  const showAt = (code: string, event: React.MouseEvent<SVGElement>) => {
    const box = event.currentTarget.ownerSVGElement?.getBoundingClientRect();
    if (!box) return;
    setHover({ code, x: ((event.clientX - box.left) / box.width) * 100, y: ((event.clientY - box.top) / box.height) * 100 });
  };
  const fillFor = (code: string) => (visitedCountries.includes(code) && !floods[code] ? (flagColors[code] ?? defaultFlag).base : "#dbeafe");
  // The line through your cities: a gentle arch between each stop and the next.
  const points = route.map((stop) => projectToMap(stop.lng, stop.lat));
  const routePath = points
    .map((point, index) => {
      if (index === 0) return `M${point.x.toFixed(1)},${point.y.toFixed(1)}`;
      const before = points[index - 1];
      const lift = Math.hypot(point.x - before.x, point.y - before.y) * 0.22;
      return `Q${((point.x + before.x) / 2).toFixed(1)},${((point.y + before.y) / 2 - lift).toFixed(1)} ${point.x.toFixed(1)},${point.y.toFixed(1)}`;
    })
    .join("");
  const thin = 1 / view.scale ** 0.75;
  const interactive = (code: string) => ({
    role: "button",
    tabIndex: 0,
    "aria-label": countryName(code, lang),
    "aria-pressed": visitedCountries.includes(code),
    className: "cursor-pointer outline-none transition-[fill] duration-300 hover:opacity-80 focus-visible:opacity-70",
    onClick: (event: React.MouseEvent<SVGElement>) => {
      // The end of a drag or pinch isn't a tap.
      if (dragged.current) return;
      const point = toMap(event.clientX, event.clientY);
      toggle(code, { x: (point.x - view.x) / view.scale, y: (point.y - view.y) / view.scale });
      showAt(code, event);
    },
    onMouseMove: (event: React.MouseEvent<SVGElement>) => showAt(code, event),
    onMouseLeave: () => setHover(null),
    onBlur: () => setHover(null),
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggle(code);
      }
    },
  });
  return (
    <section className="glass-card rounded-[2rem] p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold">{c.europeMap}</h2>
          <p className="mt-1 text-xs font-semibold text-slate-500">{c.europeMapHint}</p>
        </div>
        {onReplay && (
          <button className="flex h-10 shrink-0 items-center gap-1 rounded-full bg-slate-900 pl-2.5 pr-4 text-sm font-bold text-white transition active:scale-95" onClick={onReplay}>
            <span className="material-symbols-rounded" style={{ fontSize: 22, fontVariationSettings: "'FILL' 1" }} aria-hidden="true">play_arrow</span>
            {lang === "zh" ? "回放" : "Replay"}
          </button>
        )}
      </div>
      <div className="relative mt-3">
      <svg
        ref={svgRef}
        className="w-full overflow-hidden rounded-[1.25rem] bg-sky-50/60"
        // Not zoomed: one-finger vertical swipes still scroll the page. Zoomed: the map takes them.
        style={{ touchAction: zoomed ? "none" : "pan-y" }}
        viewBox={europeMapViewBox}
        role="group"
        aria-label={c.europeMap}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
          {europeMapShapes.map((shape, index) =>
            shape.code ? (
              <path key={shape.code} d={shape.d} fill={fillFor(shape.code)} stroke="#ffffff" strokeWidth={1.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" {...interactive(shape.code)} />
            ) : (
              <path key={`n${index}`} d={shape.d} fill="#eef2f7" stroke="#ffffff" strokeWidth={1.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" aria-hidden="true" />
            ),
          )}
          {microstateDots.map((dot) => {
            const point = projectToMap(dot.lon, dot.lat);
            return <circle key={dot.code} cx={point.x} cy={point.y} r={7 / Math.sqrt(view.scale)} fill={visitedCountries.includes(dot.code) ? (flagColors[dot.code] ?? defaultFlag).base : "#dbeafe"} stroke="#ffffff" strokeWidth={2} vectorEffect="non-scaling-stroke" {...interactive(dot.code)} />;
          })}
          {Object.entries(floods).map(([code, flood]) => {
            const shape = europeMapShapes.find((item) => item.code === code);
            if (!shape) return null;
            return (
              <MapFlood
                key={`${code}-${flood.key}`}
                id={`flood-${code}`}
                d={shape.d}
                color={(flagColors[code] ?? defaultFlag).base}
                from={flood.from}
                delay={flood.delay}
                drain={flood.drain}
                onDone={() => endFlood(code)}
              />
            );
          })}
          {points.length > 0 && (
            <g className={intro ? "map-route" : undefined} pointerEvents="none" aria-hidden="true">
              {points.length > 1 && (
                <>
                  <path d={routePath} pathLength={1} fill="none" stroke="#ffffff" strokeOpacity={0.85} strokeWidth={6 * thin} strokeLinecap="round" strokeLinejoin="round" />
                  <path d={routePath} pathLength={1} fill="none" stroke="#0f172a" strokeWidth={2.6 * thin} strokeLinecap="round" strokeLinejoin="round" />
                </>
              )}
              {points.map((point, index) => (
                <circle key={index} cx={point.x} cy={point.y} r={5 * thin} fill="#ffffff" stroke="#0f172a" strokeWidth={2.6 * thin} style={{ "--i": index } as React.CSSProperties} />
              ))}
            </g>
          )}
        </g>
      </svg>
      <div className="absolute right-2 top-2 flex flex-col gap-1.5">
        <button className="glass-ghost grid h-8 w-8 place-items-center rounded-full text-slate-800 transition active:scale-90" onClick={() => zoomBy(1.6)} aria-label={lang === "zh" ? "放大" : "Zoom in"}>
          <Icon name="add" />
        </button>
        <button
          className="glass-ghost grid h-8 w-8 place-items-center rounded-full text-slate-800 transition active:scale-90 disabled:opacity-40"
          onClick={() => zoomBy(1 / 1.6)}
          disabled={!zoomed}
          aria-label={lang === "zh" ? "缩小" : "Zoom out"}
        >
          <Icon name="remove" />
        </button>
        {zoomed && (
          <button className="glass-ghost grid h-8 w-8 place-items-center rounded-full text-slate-800 transition active:scale-90" onClick={() => setView({ scale: 1, x: 0, y: 0 })} aria-label={lang === "zh" ? "还原" : "Reset"}>
            <Icon name="zoom_out_map" />
          </button>
        )}
      </div>
      {hover && (
        <span
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[130%] whitespace-nowrap rounded-full bg-slate-900/90 px-3 py-1.5 text-xs font-bold text-white shadow-soft"
          style={{ left: `${Math.min(80, Math.max(20, hover.x))}%`, top: `${hover.y}%` }}
          role="status"
        >
          {tooltipFor(hover.code)}
        </span>
      )}
      </div>
    </section>
  );
}

// Full-screen view of one country from "Your trips": your journal, check-ins and what's worth seeing.
function CountrySheet({
  lang,
  code,
  trips,
  places,
  visitedPlaceIds,
  cities,
  picks,
  onChangePicks,
  onClose,
  onAddTrip,
  onEditTrip,
  onOpenPlace,
  onShare,
  onBrowse,
  onMarkVisited,
  cover,
  onChangeCover,
}: {
  lang: Lang;
  code: string;
  trips: Trip[];
  places: Place[];
  visitedPlaceIds: string[];
  // Every city you went to here (English names), and what you lit up or switched off by hand.
  cities: string[];
  picks: CityPicks;
  onChangePicks: (picks: CityPicks) => void;
  onClose: () => void;
  onAddTrip: () => void;
  onEditTrip: (tripId: string) => void;
  onOpenPlace: (place: Place) => void;
  onShare: () => void;
  onBrowse: () => void;
  onMarkVisited: (place: Place) => void;
  cover: TripCover | null;
  onChangeCover: (cover: TripCover | null) => void;
}) {
  const c = copy[lang];
  const [pickingCover, setPickingCover] = useState(false);
  // Back from one of its places, the page is simply there rather than sliding up again.
  const [instant] = useState(isMorphing);
  const checkedIn = places.filter((place) => visitedPlaceIds.includes(place.id));
  // The full city list, and the field to add one, open in a sheet.
  const [citySheet, setCitySheet] = useState(false);
  const [newCity, setNewCity] = useState("");
  // A city's name in the app's language (a place here may know the Chinese name).
  const cityLabel = (city: string) => {
    const known = localizeCity(city, lang);
    if (lang === "en" || known !== city) return known;
    const place = places.find((entry) => sameCity(entry.city, city));
    return place ? localizePlace(place, "zh").city : city;
  };
  const isLit = (city: string) => cities.some((item) => sameCity(item, city));
  // Your cities, shortest name first, so the right-aligned column steps out neatly.
  const sortedCities = cities
    .map((city, index) => ({ city, index }))
    .sort((a, b) => [...cityLabel(a.city)].length - [...cityLabel(b.city)].length || a.index - b.index)
    .map(({ city }) => city);
  const toggleCity = (city: string) => {
    const without = (list: string[]) => list.filter((item) => !sameCity(item, city));
    if (isLit(city)) {
      const handAdded = picks.on.some((item) => sameCity(item, city));
      onChangePicks(handAdded ? { ...picks, on: without(picks.on) } : { ...picks, off: [...picks.off, city] });
    } else {
      const switchedOff = picks.off.some((item) => sameCity(item, city));
      onChangePicks(switchedOff ? { ...picks, off: without(picks.off) } : { ...picks, on: [...picks.on, city] });
    }
  };
  const addTypedCity = () => {
    // Store the English name when we know it (from the city list or a place here), so the
    // poster stays in one language.
    const typed = newCity.trim();
    const match = places.find((place) => localizePlace(place, "zh").city === typed);
    const name = match ? localizeCity(match.city, "en") : localizeCity(typed, "en");
    setNewCity("");
    if (name && !isLit(name)) toggleCity(name);
  };
  const flagInk = (flagColors[code] ?? defaultFlag).base;
  // Only counts that aren't zero; a row of zeros reads like a scolding.
  const stats = [
    { value: trips.length, label: c.sheetTrips, icon: "auto_stories" },
    { value: checkedIn.length, label: c.sheetCheckIns, icon: "where_to_vote" },
  ].filter((stat) => stat.value > 0);
  // The places you went here, from your trips (newest first) and check-ins, no repeats. A sight
  // typed by name is matched to a place in the app when it can be, for its photo.
  const been: { key: string; place?: Place; name?: string }[] = [];
  const seenPlaces = new Set<string>();
  const addBeen = (place: Place | undefined, name?: string) => {
    const key = place ? place.id : `custom:${name}`;
    if (seenPlaces.has(key) || (!place && !name)) return;
    seenPlaces.add(key);
    been.push({ key, place, name: place ? undefined : sightName(name!, lang) });
  };
  for (const trip of trips) {
    trip.placeIds.forEach((id) => addBeen(places.find((place) => place.id === id)));
    trip.customPlaces.forEach((custom) => {
      const key = custom.trim().toLowerCase();
      const english = sightName(custom, "en").toLowerCase();
      const match = places.find((place) => [key, english].includes(place.name.toLowerCase()) || (place.nameZh ?? "").toLowerCase() === key);
      if (match) addBeen(match);
      else addBeen(undefined, custom);
    });
  }
  checkedIn.forEach((place) => addBeen(place));
  // The cover: your own photo, the place you picked, or else the first place with a photo.
  const withPhoto = been.filter((entry) => entry.place?.image);
  const coverEntry = cover?.photo ? null : (withPhoto.find((entry) => entry.place!.id === cover?.placeId) ?? withPhoto[0] ?? null);
  const listed = been.filter((entry) => entry !== coverEntry);
  // Well-known sights here you haven't logged yet: one tap marks a place as been there.
  const notYet = famousFirst(code, places).filter((place) => !seenPlaces.has(place.id)).slice(0, been.length === 0 ? 6 : 4);
  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-[#ecebe8]" role="dialog" aria-modal="true" aria-label={countryName(code, lang)}>
      <div className={`${instant ? "" : "sheet-up"} relative mx-auto min-h-full w-full max-w-md overflow-hidden pb-12`}>
        <CountryGlow code={code} />
        <GreetingHero
          lang={lang}
          code={code}
          top={
            <>
              <button data-back className="glass-btn grid h-10 w-10 shrink-0 place-items-center self-start rounded-full text-white" onClick={onClose} aria-label={c.close}>
                <Icon name="arrow_back_ios_new" />
              </button>
              {/* Your cities here, one chip each, stacked down the right side: lit ones are
                  filled; tap to switch one on or off, or "+" to type one that isn't listed. */}
              {/* Every city you went to, down the right, shortest first, with "+" beside the
                  first one. Tapping any of them opens the city sheet. */}
              <div className="relative z-10 flex max-h-[11.5rem] flex-col items-end gap-1.5 self-start overflow-y-auto no-scrollbar">
                {[null, ...sortedCities].reduce<(string | null)[][]>((rows, city, index) => (index <= 1 ? [[...(rows[0] ?? []), city]] : [...rows, [city]]), []).map((row) => (
                  <div key={row.join("|") || "add"} className="flex shrink-0 items-center gap-1.5">
                    {row.map((city) =>
                      city === null ? (
                        <button
                          key="add"
                          className="glass-btn grid h-8 w-8 place-items-center rounded-full text-white transition active:scale-90"
                          onClick={() => setCitySheet(true)}
                          aria-label={lang === "zh" ? "添加去过的城市" : "Add a city"}
                        >
                          <span className="material-symbols-rounded" style={{ fontSize: 20 }}>add</span>
                        </button>
                      ) : (
                        <button
                          key={city}
                          className="rounded-full bg-white px-3.5 py-1.5 text-xs font-bold shadow-[0_6px_16px_-8px_rgba(0,0,0,.5)] transition active:scale-95"
                          style={{ color: flagInk }}
                          onClick={() => setCitySheet(true)}
                        >
                          {cityLabel(city)}
                        </button>
                      ),
                    )}
                  </div>
                ))}
              </div>
            </>
          }
          subtitle={cities.length === 0 && stats.length === 0 ? c.litUp : undefined}
        />

        <div className="space-y-7 px-5 pt-6">
          {/* This page is your record: the places you went here come first. */}
          <section>
            <div className="flex items-center justify-between">
              <h2 className="text-[1.6rem] font-black leading-none tracking-[-0.04em]">{lang === "zh" ? "去过的地方" : "Places I went"}</h2>
              {been.length > 0 && (
                <button
                  className="glass-btn grid h-9 w-9 place-items-center rounded-full text-sky-600 transition active:scale-95"
                  onClick={onAddTrip}
                  aria-label={lang === "zh" ? "记下去过的地方" : "Add places I went"}
                >
                  <Icon name="add" />
                </button>
              )}
            </div>
            {been.length > 0 ? (
              <>
                {(cover?.photo || coverEntry) && (
                  <div className="relative mt-2">
                    {cover?.photo ? (
                      <span className="-mx-5 block aspect-[16/9]" style={softPhotoFeather}>
                        <img src={cover.photo} alt="" className="h-full w-full object-cover" />
                      </span>
                    ) : (
                      <button className="block w-full text-left" onClick={() => onOpenPlace(coverEntry!.place!)}>
                        <span className="-mx-5 block h-56" style={softPhotoFeather}>
                          <PlaceImage place={localizePlace(coverEntry!.place!, lang)} className="h-full w-full object-cover" />
                        </span>
                        <span className="relative -mt-8 block pr-12">
                          <span className="block text-[1.9rem] font-black leading-[0.95] tracking-[-0.04em] text-slate-900">{localizePlace(coverEntry!.place!, lang).name}</span>
                          <span className="mt-1 block text-xs font-semibold text-slate-500">{placeSubtitle(localizePlace(coverEntry!.place!, lang), lang)}</span>
                        </span>
                      </button>
                    )}
                    {/* Change the cover: one of your places' photos, or one of your own. */}
                    <button
                      className={`glass-btn absolute right-0 grid h-10 w-10 place-items-center rounded-full text-slate-800 transition active:scale-90 ${cover?.photo ? "bottom-3" : "bottom-1"}`}
                      onClick={() => setPickingCover(true)}
                      aria-label={lang === "zh" ? "换封面" : "Change cover"}
                    >
                      <span className="material-symbols-rounded" style={{ fontSize: 21 }}>photo_library</span>
                    </button>
                  </div>
                )}
                {!cover?.photo && !coverEntry && (
                  <button
                    className="mt-3 flex h-28 w-full flex-col items-center justify-center gap-1 rounded-[1.5rem] border-2 border-dashed border-sky-200 text-sm font-bold text-sky-600 transition active:scale-[0.99]"
                    onClick={() => setPickingCover(true)}
                  >
                    <span className="material-symbols-rounded" style={{ fontSize: 26 }}>add_photo_alternate</span>
                    {lang === "zh" ? "加一张封面" : "Add a cover photo"}
                  </button>
                )}
                {listed.length > 0 && (
                  <ul className={`glass-card divide-y divide-white/60 overflow-hidden rounded-[1.5rem] ${cover?.photo || coverEntry ? "mt-5" : "mt-3"}`}>
                    {listed.map((entry) => {
                      if (!entry.place) {
                        return (
                          <li key={entry.key} className="flex items-center gap-3 p-2.5">
                            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-white/60 text-slate-400">
                              <Icon name="place" />
                            </span>
                            <span className="min-w-0 truncate text-sm font-bold text-slate-800">{entry.name}</span>
                          </li>
                        );
                      }
                      const displayPlace = localizePlace(entry.place, lang);
                      return (
                        <li key={entry.key}>
                          <button className="flex w-full items-center gap-3 p-2.5 text-left" onClick={() => onOpenPlace(entry.place!)}>
                            <PlaceImage place={displayPlace} className="h-14 w-14 shrink-0 rounded-xl object-cover" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-bold text-slate-800">{displayPlace.name}</span>
                              <span className="block truncate text-xs text-slate-500">{placeSubtitle(displayPlace, lang)}</span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            ) : (
              <button
                className="glass-card mt-3 flex w-full items-center gap-4 rounded-[1.75rem] p-4 text-left transition active:scale-[0.99]"
                onClick={onAddTrip}
              >
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-sky-500 text-white shadow-blue">
                  <Icon name="edit_note" />
                </span>
                <span className="block text-base font-bold text-slate-800">
                  {lang === "zh" ? `记下你在${countryName(code, lang)}去过的地方` : `Add the places you went in ${countryName(code, lang)}`}
                </span>
              </button>
            )}
          </section>

          {notYet.length > 0 && (
            <section>
              <h2 className="text-[1.6rem] font-black leading-none tracking-[-0.04em]">{lang === "zh" ? (been.length > 0 ? "还去过这些吗？" : "去过这些吗？") : been.length > 0 ? "Been to these too?" : "Been to these?"}</h2>
              <p className="mt-1 text-xs font-semibold text-slate-500">{lang === "zh" ? "点一下就算去过" : "Tap one to log it"}</p>
              <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-4">
                {notYet.map((place) => {
                  const shown = localizePlace(place, lang);
                  return (
                    <button key={place.id} className="group text-left transition active:scale-[0.97]" onClick={() => onMarkVisited(place)} aria-label={lang === "zh" ? `去过 ${placeTitle(place, lang)}` : `Been to ${shown.name}`}>
                      <span className="relative block h-28 overflow-hidden rounded-[1.25rem]">
                        <PlaceImage place={shown} className="h-full w-full object-cover" />
                        <span className="glass-btn absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full text-slate-700">
                          <span className="material-symbols-rounded" style={{ fontSize: 20 }}>check</span>
                        </span>
                      </span>
                      <span className="mt-1.5 block truncate text-sm font-extrabold tracking-[-0.01em] text-slate-900">{shown.name}</span>
                      <span className="block truncate text-[11px] font-semibold text-slate-500">{placeSubtitle(shown, lang).split(" · ").slice(0, 2).join(" · ")}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Trip notes, newest first, under the places. */}
          {trips.length > 0 && (
            <section>
              <h2 className="text-[1.6rem] font-black leading-none tracking-[-0.04em]">{c.myFootprints}</h2>
              <ol className="mt-3 border-l-[1.5px] border-slate-900/20 pl-5">
                {trips.map((trip) => (
                  <li key={trip.id} className="relative pb-4 last:pb-0">
                    <span className="absolute -left-[27px] top-4 h-3 w-3 rounded-full border-2 border-white bg-sky-500 shadow" />
                    <button className="glass-card block w-full rounded-[1.25rem] p-3.5 text-left transition active:scale-[0.99]" onClick={() => onEditTrip(trip.id)}>
                      <span className="text-[11px] font-bold uppercase tracking-wide text-sky-600">{trip.month ? formatMonth(trip.month, lang) : c.myFootprints}</span>
                      <span className="mt-0.5 flex items-center gap-2 text-base font-bold text-slate-800">
                        {trip.city ? localizeCity(trip.city, lang) : countryName(code, lang)}
                        {trip.rating ? <span className="text-xs text-amber-400">{"★".repeat(trip.rating)}</span> : null}
                      </span>
                      {trip.thoughts && <span className="mt-1 line-clamp-2 block text-sm leading-6 text-slate-600">{trip.thoughts}</span>}
                      {trip.placeIds.length + trip.customPlaces.length > 0 && (
                        <span className="mt-1.5 block text-xs font-bold text-slate-400">{c.placesInTrip.replace("{n}", String(trip.placeIds.length + trip.customPlaces.length))}</span>
                      )}
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <button className="mx-auto flex items-center text-sm font-bold text-sky-600" onClick={onBrowse}>
            {lang === "zh" ? "还有哪些地点" : "More places"} <Icon name="chevron_right" />
          </button>

          <button
            className="glass-btn flex w-full items-center justify-center gap-1.5 rounded-full py-3 text-sm font-bold text-sky-700 transition active:scale-95"
            onClick={onShare}
          >
            <Icon name="add_location_alt" /> {c.shareFromCountry}
          </button>
        </div>
      </div>
      {citySheet && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center">
          <button className="absolute inset-0 bg-slate-950/35" onClick={() => setCitySheet(false)} aria-label={c.close} />
          <section className="sheet-up relative w-full max-w-md rounded-t-[2rem] bg-[#ecebe8] p-5 pb-[max(2rem,env(safe-area-inset-bottom))] shadow-nav" role="dialog" aria-modal="true" aria-label={lang === "zh" ? "去过的城市" : "Cities"}>
            <h2 className="text-[1.6rem] font-black leading-none tracking-[-0.04em]">{lang === "zh" ? "去过的城市" : "Cities I went to"}</h2>
            <div className={`-mx-2 mt-3 flex max-h-[40vh] flex-wrap gap-1.5 overflow-y-auto p-2 ${sortedCities.length === 0 ? "hidden" : ""}`}>
              {sortedCities.map((city) => (
                <button
                  key={city}
                  className="flex items-center gap-1 rounded-full bg-[#2340ff] py-2 pl-3.5 pr-2.5 text-sm font-bold text-white shadow-blue transition active:scale-95"
                  onClick={() => toggleCity(city)}
                  aria-label={lang === "zh" ? `去掉 ${cityLabel(city)}` : `Remove ${cityLabel(city)}`}
                >
                  {cityLabel(city)}
                  <span className="material-symbols-rounded text-white/70" style={{ fontSize: 16 }}>close</span>
                </button>
              ))}
            </div>
            <form
              className="mt-4 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                addTypedCity();
              }}
            >
              <input
                className="glass-field min-w-0 flex-1 rounded-full px-4 py-2.5 text-sm font-semibold"
                placeholder={lang === "zh" ? "输入城市名字" : "City name"}
                aria-label={lang === "zh" ? "添加去过的城市" : "Add a city"}
                value={newCity}
                onChange={(event) => setNewCity(event.target.value)}
                enterKeyHint="done"
              />
              <button
                className="grid h-11 w-11 shrink-0 place-items-center self-center rounded-full bg-[#2340ff] text-white shadow-blue transition active:scale-90 disabled:opacity-40"
                disabled={!newCity.trim()}
                aria-label={lang === "zh" ? "添加" : "Add"}
              >
                <span className="material-symbols-rounded" style={{ fontSize: 24 }}>add</span>
              </button>
            </form>
          </section>
        </div>
      )}
      {pickingCover && (
        <CoverPicker
          lang={lang}
          places={withPhoto.map((entry) => entry.place!)}
          current={cover?.photo ? "photo" : coverEntry?.place?.id ?? ""}
          hasCustom={Boolean(cover)}
          onPick={(next) => {
            onChangeCover(next);
            setPickingCover(false);
          }}
          onClose={() => setPickingCover(false)}
        />
      )}
    </div>
  );
}

// Pick a country's cover: upload your own photo, or tap one of your places' photos.
function CoverPicker({
  lang,
  places,
  current,
  hasCustom,
  onPick,
  onClose,
}: {
  lang: Lang;
  places: Place[];
  current: string;
  hasCustom: boolean;
  onPick: (cover: TripCover | null) => void;
  onClose: () => void;
}) {
  const c = copy[lang];
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center">
      <button className="absolute inset-0 bg-slate-950/35" onClick={onClose} aria-label={c.close} />
      <section className="sheet-up relative w-full max-w-md rounded-t-[2rem] bg-[#ecebe8] p-5 pb-[max(2rem,env(safe-area-inset-bottom))] shadow-nav" role="dialog" aria-modal="true" aria-label={lang === "zh" ? "换封面" : "Change cover"}>
        <div className="flex items-center justify-between">
          <h2 className="text-[1.6rem] font-black leading-none tracking-[-0.04em]">{lang === "zh" ? "换封面" : "Change cover"}</h2>
          {hasCustom && (
            <button className="text-sm font-bold text-slate-500" onClick={() => onPick(null)}>
              {lang === "zh" ? "恢复默认" : "Reset"}
            </button>
          )}
        </div>
        <label className="mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#2340ff] py-3.5 text-sm font-bold text-white shadow-blue transition active:scale-[0.98]">
          <span className="material-symbols-rounded" style={{ fontSize: 20 }}>add_photo_alternate</span>
          {lang === "zh" ? "上传我的照片" : "Upload my photo"}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              setError("");
              setCropFile(event.target.files?.[0] ?? null);
              event.target.value = "";
            }}
          />
        </label>
        {error && <p className="mt-2 text-sm font-bold text-rose-500" role="alert">{error}</p>}
        {places.length > 0 && (
          <>
            <p className="mt-5 text-xs font-bold text-slate-500">{lang === "zh" ? "或者用去过地点的照片" : "Or use a photo of a place you went"}</p>
            <div className="-mx-1 mt-1 grid max-h-[45vh] grid-cols-3 gap-2 overflow-y-auto p-1">
              {places.map((place) => (
                <button
                  key={place.id}
                  className={`relative aspect-square overflow-hidden rounded-2xl transition active:scale-95 ${current === place.id ? "ring-[3px] ring-[#2340ff] ring-offset-2 ring-offset-[#ecebe8]" : ""}`}
                  onClick={() => onPick({ placeId: place.id })}
                  aria-pressed={current === place.id}
                  aria-label={placeTitle(place, lang)}
                >
                  <PlaceImage place={localizePlace(place, lang)} className="h-full w-full object-cover" />
                  <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/65 to-transparent px-1.5 pb-1 pt-4 text-[10px] font-bold text-white">{placeTitle(place, lang)}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </section>
      {/* Choose the part of the photo that shows, in the cover's shape. */}
      {cropFile && (
        <PhotoCropper
          lang={lang}
          shape="cover"
          file={cropFile}
          onDone={(dataUrl) => {
            setCropFile(null);
            onPick({ photo: dataUrl });
          }}
          onCancel={() => setCropFile(null)}
          onError={(message) => {
            setError(message);
            setCropFile(null);
          }}
        />
      )}
    </div>
  );
}

function formatMonth(month: string, lang: Lang) {
  const [year, monthNumber] = month.split("-").map(Number);
  if (!year || !monthNumber) return "";
  return new Date(Date.UTC(year, monthNumber - 1, 1)).toLocaleDateString(lang === "zh" ? "zh-CN" : "en-GB", { year: "numeric", month: "long", timeZone: "UTC" });
}

// What goes on a "Been there." poster, from the user's own records only: countries lit on the
// map, trip cities and months, places in trips and check-ins. Nothing is filled in or guessed.
const posterMonth = (month: string) => {
  const [year, number] = month.split("-").map(Number);
  return { year, label: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][number - 1] ?? "" };
};
function posterRange(months: string[]) {
  const sorted = [...new Set(months.filter((month) => /^\d{4}-\d{2}$/.test(month)))].sort();
  if (sorted.length === 0) return { short: "", long: "", numeric: "" };
  const first = posterMonth(sorted[0]);
  const last = posterMonth(sorted[sorted.length - 1]);
  const single = sorted.length === 1 || sorted[0] === sorted[sorted.length - 1];
  return {
    short: single ? `${first.label} ${first.year}` : first.year === last.year ? `${first.label}–${last.label} ${last.year}` : `${first.label} ${first.year}–${last.label} ${last.year}`,
    long: single ? `${first.label} ${first.year}` : `${first.label} ${first.year} — ${last.label} ${last.year}`,
    numeric: single ? sorted[0] : `${sorted[0]} → ${sorted[sorted.length - 1]}`,
  };
}

// The cities you went to in one country, from your own records only: trip cities, the cities
// of places in your trips (including sights typed by name that match a place in the app), the
// places you checked in at, and cities you lit up yourself, minus the ones you switched off.
// English names, no repeats.
type CityRecords = { trips: Trip[]; places: Place[]; visitedPlaceIds: string[]; visitedCities: Record<string, CityPicks> };
// Some places in the app sit in a region, island or landmark rather than a city (their "city"
// is e.g. Mont-Saint-Michel or Cinque Terre). Those never show up as cities you went to.
const notCities = new Set(
  ["Mont-Saint-Michel", "Cinque Terre", "Tatras", "Stavanger area", "South Iceland", "Rila Mountains", "Spiš", "Cappadocia", "County Clare", "Comino", "Plitvice", "Jökulsárlón", "Santorini"].map((name) => name.toLowerCase()),
);
const isCity = (name: string) => !notCities.has(localizeCity(name.trim(), "en").toLowerCase());
const sameCity = (a: string, b: string) => localizeCity(a.trim(), "en").toLowerCase() === localizeCity(b.trim(), "en").toLowerCase();
function citiesIn(code: string, { trips, places, visitedPlaceIds, visitedCities }: CityRecords) {
  const picks = visitedCities[code] ?? { on: [], off: [] };
  const inCountry = places.filter((place) => place.country === code);
  const byName = (name: string) => {
    const key = name.trim().toLowerCase();
    return inCountry.find((place) => place.name.toLowerCase() === key || (place.nameZh ?? "").toLowerCase() === key);
  };
  const countryTrips = trips.filter((trip) => trip.country === code);
  const raw = [
    ...countryTrips.map((trip) => trip.city),
    ...countryTrips.flatMap((trip) => trip.placeIds.map((id) => inCountry.find((place) => place.id === id)?.city ?? "")),
    ...countryTrips.flatMap((trip) => trip.customPlaces.map((custom) => byName(custom)?.city ?? byName(sightName(custom, "en"))?.city ?? "")),
    ...inCountry.filter((place) => visitedPlaceIds.includes(place.id)).map((place) => place.city),
    ...picks.on,
  ].filter((city) => !picks.off.some((off) => sameCity(off, city)));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const city of raw) {
    const name = localizeCity(city.trim(), "en");
    if (!name || seen.has(name.toLowerCase()) || !isCity(name)) continue;
    seen.add(name.toLowerCase());
    out.push(name);
  }
  return out;
}

function buildPosterData(name: string, visitedCountries: string[], trips: Trip[], places: Place[], visitedPlaceIds: string[], visitedCities: Record<string, CityPicks>): PosterData {
  const checkedIn = places.filter((place) => visitedPlaceIds.includes(place.id));
  const codes = [...new Set([...visitedCountries, ...trips.map((trip) => trip.country), ...checkedIn.map((place) => place.country)])];
  const coords = new Map([...cityCoords, ...exchangeCities].map((city) => [city.name.toLowerCase(), city]));
  // Posters show countries and cities only, all in English: a Chinese city name becomes its
  // English one when the app knows it (海牙 → The Hague); one it doesn't know is left off.
  const hasChinese = (value: string) => /\p{Script=Han}/u.test(value);
  const firstMonth = (code: string) => trips.filter((trip) => trip.country === code && trip.month).map((trip) => trip.month).sort()[0] ?? "9999";
  const ordered = [...codes].sort((a, b) => firstMonth(a).localeCompare(firstMonth(b)));
  const countriesOut = ordered.map((code) => {
    const countryTrips = trips.filter((trip) => trip.country === code);
    const cities = citiesIn(code, { trips, places, visitedPlaceIds, visitedCities }).filter((city) => !hasChinese(city));
    return { code, name: countryName(code, "en"), cities, when: posterRange(countryTrips.map((trip) => trip.month)).short };
  });
  const cityNames = [...new Set(countriesOut.flatMap((country) => country.cities))];
  const period = posterRange(trips.map((trip) => trip.month));
  return {
    name: name.trim(),
    countryCount: codes.length,
    cityCount: cityNames.length,
    periodShort: period.long,
    periodNumeric: period.numeric,
    countries: countriesOut,
    cities: cityNames.map((city) => {
      const found = coords.get(city.toLowerCase());
      return found ? { name: city, lng: found.lng, lat: found.lat } : { name: city };
    }),
    visitedCodes: codes,
  };
}

// The stops of the trip replay, from the same records as the posters and in the same English:
// your trips in order, each followed by the other cities you marked in that country, then the
// countries you lit up without writing a trip.
function buildReplayData(name: string, records: CityRecords & { visitedCountries: string[] }, covers: Record<string, TripCover>): ReplayData {
  const { trips, places, visitedPlaceIds, visitedCountries } = records;
  const poster = buildPosterData(name, visitedCountries, trips, places, visitedPlaceIds, records.visitedCities);
  const coords = new Map([...cityCoords, ...exchangeCities].map((city) => [city.name.toLowerCase(), city]));
  const color = (code: string) => (flagColors[code] ?? defaultFlag).base;
  const been = places.filter((place) => visitedPlaceIds.includes(place.id) || trips.some((trip) => trip.placeIds.includes(place.id)));
  const usedPhotos = new Set<string>();
  const photosFor = (code: string, city: string, placeIds: string[] = []) => {
    const cover = covers[code];
    const own = cover?.photo && !usedPhotos.has(cover.photo) ? [cover.photo] : [];
    // The trip's own places first, then others you went to in that city.
    const near = been.filter((place) => place.country === code && place.image && (placeIds.includes(place.id) || (city && sameCity(place.city, city))));
    const ranked = [...near].sort((a, b) => Number(placeIds.includes(b.id)) - Number(placeIds.includes(a.id)) || Number(b.id === cover?.placeId) - Number(a.id === cover?.placeId));
    const picked = [...own, ...ranked.map((place) => place.image!)].filter((photo) => !usedPhotos.has(photo)).slice(0, 2);
    picked.forEach((photo) => usedPhotos.add(photo));
    return picked;
  };
  const stops: ReplayStop[] = [];
  const add = (code: string, city: string, when: string, placeIds?: string[]) => {
    const country = countryName(code, "en");
    const found = coords.get(city.toLowerCase());
    stops.push({ title: city || country, country, code, color: color(code), when, lng: found?.lng, lat: found?.lat, photos: photosFor(code, city, placeIds) });
  };
  const doneCities = new Set<string>();
  const doneCountries = new Set<string>();
  const addOthers = (code: string) => {
    if (doneCountries.has(code)) return;
    doneCountries.add(code);
    const tripCities = trips.filter((trip) => trip.country === code).map((trip) => localizeCity(trip.city.trim(), "en").toLowerCase());
    const others = (poster.countries.find((country) => country.code === code)?.cities ?? []).filter((city) => !tripCities.includes(city.toLowerCase()) && coords.has(city.toLowerCase()));
    others.forEach((city) => add(code, city, ""));
    if (others.length === 0 && !stops.some((stop) => stop.code === code)) add(code, "", "");
  };
  const ordered = [...trips].sort((a, b) => (a.month || a.createdAt.slice(0, 7)).localeCompare(b.month || b.createdAt.slice(0, 7)) || a.createdAt.localeCompare(b.createdAt));
  for (const trip of ordered) {
    const typed = localizeCity(trip.city.trim(), "en");
    // A name only known in Chinese, or a place that isn't a city, shows as the country.
    const city = /\p{Script=Han}/u.test(typed) ? "" : typed;
    const key = `${trip.country}:${city.toLowerCase()}`;
    // The same city twice in a row isn't a journey.
    if (stops.at(-1) && doneCities.has(key) && stops.at(-1)!.title === (city || countryName(trip.country, "en"))) continue;
    doneCities.add(key);
    add(trip.country, city, posterRange([trip.month]).short, trip.placeIds);
    addOthers(trip.country);
  }
  visitedCountries.forEach(addOthers);
  return {
    name: poster.name,
    period: poster.periodShort,
    countryCount: poster.countryCount,
    cityCount: poster.cityCount,
    countries: poster.visitedCodes.map((code) => ({ code, color: color(code) })),
    stops: stops.slice(0, 40),
  };
}

function TripsPage({
  lang,
  profileName,
  trips,
  places,
  visitedCountries,
  setVisitedCountries,
  visitedPlaceIds,
  visitedCities,
  setVisitedCities,
  initialCountry,
  onCountryClosed,
  onBrowseCountry,
  onAdd,
  onEdit,
  onOpenPlace,
  onShare,
  onMarkVisited,
}: {
  lang: Lang;
  profileName: string;
  trips: Trip[];
  places: Place[];
  visitedCountries: string[];
  setVisitedCountries: (codes: string[]) => void;
  visitedPlaceIds: string[];
  visitedCities: Record<string, CityPicks>;
  setVisitedCities: (cities: Record<string, CityPicks>) => void;
  initialCountry: string | null;
  onCountryClosed: () => void;
  onBrowseCountry: (countryCode: string) => void;
  onAdd: (countryCode?: string) => void;
  onEdit: (tripId: string) => void;
  onOpenPlace: (place: Place, fromCountry?: string) => void;
  onShare: (countryCode?: CountryCode, city?: string, name?: string) => void;
  // One tap on a suggested sight: mark it as a place you went (it also lights the country).
  onMarkVisited: (place: Place) => void;
}) {
  const c = copy[lang];
  const [openCountry, setOpenCountry] = useState<string | null>(initialCountry);
  const [posterOpen, setPosterOpen] = useState(false);
  const [replay, setReplay] = useState<ReplayData | null>(null);
  const [covers, setCovers] = useState<Record<string, TripCover>>(loadTripCovers);
  const changeCover = (code: string, cover: TripCover | null) => {
    const next = { ...covers };
    if (cover) next[code] = cover;
    else delete next[code];
    // If the photo doesn't fit in storage, keep showing it for now rather than failing.
    saveTripCovers(next);
    setCovers(next);
  };
  const replayData = () => buildReplayData(profileName, { trips, places, visitedPlaceIds, visitedCities, visitedCountries }, covers);
  const route = replayData().stops.flatMap((stop) => (stop.lng !== undefined && stop.lat !== undefined ? [{ lng: stop.lng, lat: stop.lat }] : []));
  // Newest trip first: by month when given, otherwise by when it was written down.
  const sorted = [...trips].sort((a, b) => (b.month || b.createdAt.slice(0, 7)).localeCompare(a.month || a.createdAt.slice(0, 7)) || b.createdAt.localeCompare(a.createdAt));
  return (
    <div className="relative space-y-5 px-5 pt-5">
      <PosterHeader
        title="Trips."
        action={
          <div className="flex items-center gap-2 pb-1">
          <span className="text-slate-400" title={c.privateNote} aria-label={c.privateNote}>
            <Icon name="lock" />
          </span>
          {/* Make a "Been there." poster of your trips. */}
          {visitedCountries.length > 0 && (
            <button
              className="glass-btn grid h-12 w-12 shrink-0 place-items-center rounded-full text-sky-600 transition active:scale-90"
              onClick={() => setPosterOpen(true)}
              aria-label={lang === "zh" ? "生成旅途海报" : "Make a trip poster"}
              title={lang === "zh" ? "生成旅途海报" : "Make a trip poster"}
            >
              <Icon name="ios_share" />
            </button>
          )}
          <button
            className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-sky-500 text-white shadow-blue transition active:scale-90"
            onClick={() => onAdd()}
            aria-label={c.addTrip}
            title={c.addTrip}
          >
            <Icon name="add" />
          </button>
          </div>
        }
      />
      <EuropeMap
        lang={lang}
        visitedCountries={visitedCountries}
        setVisitedCountries={setVisitedCountries}
        trips={trips}
        route={route}
        onReplay={visitedCountries.length > 0 ? () => setReplay(replayData()) : undefined}
      />
      {replay && (
        <Suspense fallback={null}>
          <ReplayPlayer lang={lang} data={replay} onClose={() => setReplay(null)} />
        </Suspense>
      )}
      {posterOpen && (
        <PosterSheet lang={lang} data={buildPosterData(profileName, visitedCountries, trips, places, visitedPlaceIds, visitedCities)} onClose={() => setPosterOpen(false)} />
      )}
      <YourTrips
        lang={lang}
        visitedCountries={visitedCountries}
        setVisitedCountries={setVisitedCountries}
        places={places}
        trips={sorted}
        visitedPlaceIds={visitedPlaceIds}
        onAdd={onAdd}
        onMarkVisited={onMarkVisited}
        onOpenPlace={(place) => onOpenPlace(place)}
        onOpenCountry={setOpenCountry}
      />
      {openCountry && (
        <CountrySheet
          lang={lang}
          code={openCountry}
          trips={sorted.filter((trip) => trip.country === openCountry)}
          places={places.filter((place) => place.country === openCountry)}
          visitedPlaceIds={visitedPlaceIds}
          cities={citiesIn(openCountry, { trips, places, visitedPlaceIds, visitedCities })}
          picks={visitedCities[openCountry] ?? { on: [], off: [] }}
          onChangePicks={(picks) => setVisitedCities({ ...visitedCities, [openCountry]: picks })}
          onClose={() => {
            setOpenCountry(null);
            onCountryClosed();
          }}
          onAddTrip={() => onAdd(openCountry)}
          onEditTrip={onEdit}
          onOpenPlace={(place) => onOpenPlace(place, openCountry)}
          onShare={() => onShare(openCountry as CountryCode)}
          onBrowse={() => onBrowseCountry(openCountry)}
          onMarkVisited={onMarkVisited}
          cover={covers[openCountry] ?? null}
          onChangeCover={(cover) => changeCover(openCountry, cover)}
        />
      )}
    </div>
  );
}

function TripEditor({
  lang,
  trip,
  defaultCountry,
  places,
  onSave,
  onDelete,
  onCancel,
}: {
  lang: Lang;
  trip: Trip | null;
  defaultCountry: string;
  places: Place[];
  onSave: (trip: Trip) => void;
  onDelete: (tripId: string) => void;
  onCancel: () => void;
}) {
  const c = copy[lang];
  const [country, setCountry] = useState(trip?.country ?? defaultCountry);
  const [city, setCity] = useState(trip?.city ?? "");
  const [month, setMonth] = useState(trip?.month ?? "");
  const [placeIds, setPlaceIds] = useState<string[]>(trip?.placeIds ?? []);
  const [customPlaces, setCustomPlaces] = useState<string[]>(trip?.customPlaces ?? []);
  const [customDraft, setCustomDraft] = useState("");
  const [thoughts, setThoughts] = useState(trip?.thoughts ?? "");
  const [rating, setRating] = useState(trip?.rating ?? 0);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const countryPlaces = places.filter((place) => place.country === country);
  // Suggestions mix built-in places (which have their own pages) with well-known sights,
  // filtered as the user types. With an empty box, offer a few to get started.
  const query = customDraft.trim().toLowerCase();
  const matches = (...texts: string[]) => !query || texts.join(" ").toLowerCase().includes(query);
  const placeOptions = countryPlaces
    .filter((place) => !placeIds.includes(place.id) && matches(place.name, place.nameZh ?? "", place.city, localizePlace(place, lang).city))
    .map((place) => ({
      key: place.id,
      label: localizePlace(place, lang).name,
      hint: lang === "zh" && place.nameZh ? place.nameZh : localizeCity(place.city, lang),
      pick: () => setPlaceIds([...placeIds, place.id]),
    }));
  const sightOptions = (popularSights[country as CountryCode] ?? [])
    // Skip sights that are already full places, e.g. "Big Ben" when "Big Ben & Westminster" exists.
    .filter(([en, zh]) => !countryPlaces.some((place) => place.name.toLowerCase().includes(en.toLowerCase()) || (place.nameZh ?? "").includes(zh)))
    .filter(([en, zh, sightCity]) => !customPlaces.includes(en) && matches(en, zh, sightCity, localizeCity(sightCity, lang)))
    .map(([en, zh, sightCity]) => ({
      key: `sight-${en}`,
      label: lang === "zh" ? zh : en,
      hint: lang === "zh" ? `${en} · ${localizeCity(sightCity, lang)}` : localizeCity(sightCity, lang),
      pick: () => setCustomPlaces([...customPlaces, en]),
    }));
  const suggestions = [...placeOptions, ...sightOptions].slice(0, query ? 6 : 4);
  const typedName = customDraft.replace(/\s+/g, " ").trim();
  const canAddTyped =
    typedName.length > 0 && !suggestions.some((option) => option.label.toLowerCase() === typedName.toLowerCase()) && !customPlaces.includes(typedName);

  const addCustomPlace = () => {
    const name = customDraft.replace(/\s+/g, " ").trim().slice(0, limits.name);
    if (name && !customPlaces.includes(name) && customPlaces.length < 20) setCustomPlaces([...customPlaces, name]);
    setCustomDraft("");
  };

  const save = () => {
    onSave({
      id: trip?.id ?? `trip-${crypto.randomUUID()}`,
      country,
      city: city.trim().slice(0, limits.city),
      month,
      // Only keep places that belong to the chosen country, in case the country changed.
      placeIds: placeIds.filter((id) => countryPlaces.some((place) => place.id === id)),
      customPlaces,
      thoughts: thoughts.trim(),
      rating,
      createdAt: trip?.createdAt ?? new Date().toISOString(),
    });
  };

  return (
    <div className="relative min-h-screen space-y-5 px-5 pb-8 pt-5">
      <button data-back className="glass-btn grid h-10 w-10 place-items-center rounded-full text-slate-900 transition active:scale-90" onClick={onCancel} aria-label={c.close}>
        <Icon name="arrow_back_ios_new" />
      </button>
      <PosterHeader title={trip ? "Edit trip." : "New trip."} />
      <section className="glass-card space-y-4 rounded-[2rem] p-4">
        <CountryField lang={lang} label={c.tripCountry} value={country} onChange={setCountry} />
        <label className="block text-xs font-bold text-slate-500">
          {c.tripCity}
          <input className="profile-field" maxLength={limits.city} placeholder={c.cityPlaceholder} value={city} onChange={(event) => setCity(event.target.value)} />
        </label>
        <div className="block text-xs font-bold text-slate-500">
          {c.tripMonth}
        </div>
        <MonthPicker lang={lang} value={month} onChange={setMonth} />
      </section>
      <section className="glass-card space-y-3 rounded-[2rem] p-4">
        <h2 className="text-sm font-bold text-slate-700">{c.tripPlaces}</h2>
        {(placeIds.length > 0 || customPlaces.length > 0) && (
          <div className="flex flex-wrap gap-1.5">
            {placeIds.flatMap((id) => countryPlaces.filter((place) => place.id === id)).map((place) => (
              <span key={place.id} className="flex items-center gap-1 rounded-full bg-slate-900 py-1 pl-3 pr-1 text-xs font-bold text-white">
                {localizePlace(place, lang).name}
                <button
                  className="grid h-5 w-5 place-items-center rounded-full bg-white/20 text-white"
                  onClick={() => setPlaceIds(placeIds.filter((id) => id !== place.id))}
                  aria-label={`${c.remove} ${place.name}`}
                >
                  ×
                </button>
              </span>
            ))}
            {customPlaces.map((name) => (
              <span key={name} className="flex items-center gap-1 rounded-full bg-sky-500 py-1 pl-3 pr-1 text-xs font-bold text-white">
                {sightName(name, lang)}
                <button
                  className="grid h-5 w-5 place-items-center rounded-full bg-white/20 text-white"
                  onClick={() => setCustomPlaces(customPlaces.filter((item) => item !== name))}
                  aria-label={`${c.remove} ${name}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
        <input
            className="profile-field mt-0"
            maxLength={limits.name}
            placeholder={c.tripPlaceSearch}
            value={customDraft}
            onChange={(event) => setCustomDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addCustomPlace();
              }
            }}
          />
        {(suggestions.length > 0 || canAddTyped) && (
          <ul className="overflow-hidden">
            {suggestions.map((option) => (
              <li key={option.key}>
                <button
                  className="flex w-full items-center gap-2 px-1 py-2 text-left text-sm transition active:scale-[0.98]"
                  onClick={() => {
                    option.pick();
                    setCustomDraft("");
                  }}
                >
                  <span className="text-sky-500"><Icon name="add_circle" /></span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{option.label}</span>
                  <span className="max-w-[45%] shrink-0 truncate text-xs text-slate-400">{option.hint}</span>
                </button>
              </li>
            ))}
            {canAddTyped && (
              <li>
                <button className="flex w-full items-center gap-2 px-1 py-2 text-left text-sm font-bold text-sky-600" onClick={addCustomPlace}>
                  <Icon name="add" /> {c.addTypedPlace.replace("{name}", typedName)}
                </button>
              </li>
            )}
          </ul>
        )}
      </section>
      <section className="glass-card rounded-[2rem] p-4">
        <StarInput label={c.tripRating} hint={c.tripRatingHint} value={rating} onChange={(score) => setRating(score === rating ? 0 : score)} />
        <label className="mt-4 block text-sm font-bold text-slate-700" htmlFor="trip-thoughts">
          {c.tripThoughts}
        </label>
        <textarea
          id="trip-thoughts"
          className="glass-field mt-3 min-h-40 w-full resize-none rounded-3xl p-4 text-sm"
          maxLength={2000}
          value={thoughts}
          onChange={(event) => setThoughts(event.target.value)}
        />
        <p className="mt-2 flex items-center gap-1 text-xs font-semibold text-slate-400">
          <Icon name="lock" /> {c.privateNote}
        </p>
      </section>
      <button className="w-full rounded-full bg-sky-500 py-4 font-bold text-white shadow-blue transition active:scale-[0.98]" onClick={save}>
        {c.saveTrip}
      </button>
      {trip &&
        (confirmingDelete ? (
          <div className="glass-card rounded-[1.5rem] p-4" role="alertdialog" aria-label={c.deleteTrip}>
            <p className="text-sm font-bold text-rose-700">{c.deleteTripConfirm}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button className="glass-btn rounded-full py-2.5 text-sm font-bold text-slate-600" onClick={() => setConfirmingDelete(false)}>
                {c.cancel}
              </button>
              <button className="rounded-full bg-rose-500 py-2.5 text-sm font-bold text-white" onClick={() => onDelete(trip.id)}>
                {c.deleteTrip}
              </button>
            </div>
          </div>
        ) : (
          <button className="w-full py-2 text-sm font-bold text-rose-500" onClick={() => setConfirmingDelete(true)}>
            {c.deleteTrip}
          </button>
        ))}
    </div>
  );
}

// A month picker that matches the app instead of the browser's: tap to unfold a year
// switcher and a 4×3 grid of months; the panel slides open and closed.
function MonthPicker({ lang, value, onChange }: { lang: Lang; value: string; onChange: (month: string) => void }) {
  const [open, setOpen] = useState(false);
  const thisYear = new Date().getFullYear();
  const [pickedYear, pickedMonth] = value ? value.split("-").map(Number) : [0, 0];
  const [year, setYear] = useState(pickedYear || thisYear);
  const label = value ? formatMonth(value, lang) : lang === "zh" ? "选个月份" : "Pick a month";
  const monthName = (month: number) =>
    lang === "zh" ? `${month}月` : new Date(Date.UTC(2000, month - 1, 1)).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
  return (
    <div className="-mt-2">
      <button
        type="button"
        className={`profile-field flex items-center justify-between text-left ${value ? "" : "text-slate-400"}`}
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
      >
        <span>{label}</span>
        <span className={`text-sky-600 transition-transform duration-300 ${open ? "rotate-180" : ""}`}>
          <Icon name="expand_more" />
        </span>
      </button>
      <div className="expand" data-open={open}>
        <div>
          <div className="pt-3">
            <div className="flex items-center justify-between px-1">
              <button type="button" className="glass-btn grid h-8 w-8 place-items-center rounded-full text-slate-700 transition active:scale-90" onClick={() => setYear(year - 1)} aria-label="Previous year">
                <Icon name="chevron_left" />
              </button>
              <span key={year} className="sheet-up text-lg font-black tracking-[-0.03em] text-slate-900">{year}</span>
              <button
                type="button"
                className="glass-btn grid h-8 w-8 place-items-center rounded-full text-slate-700 transition active:scale-90 disabled:opacity-30"
                onClick={() => setYear(year + 1)}
                disabled={year >= thisYear + 1}
                aria-label="Next year"
              >
                <Icon name="chevron_right" />
              </button>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-2">
              {Array.from({ length: 12 }, (_, index) => index + 1).map((month) => {
                const active = pickedYear === year && pickedMonth === month;
                return (
                  <button
                    key={month}
                    type="button"
                    className={`rounded-full py-2 text-xs font-bold transition duration-200 active:scale-95 ${active ? "bg-slate-900 text-white" : "glass-btn text-slate-700"}`}
                    onClick={() => {
                      onChange(`${year}-${String(month).padStart(2, "0")}`);
                      setOpen(false);
                    }}
                    aria-pressed={active}
                  >
                    {monthName(month)}
                  </button>
                );
              })}
            </div>
            {value && (
              <button
                type="button"
                className="mt-2 w-full py-1.5 text-xs font-bold text-slate-400"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
              >
                {lang === "zh" ? "清除" : "Clear"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// Shrink a picked photo to a 256px square JPEG so it fits comfortably in localStorage.
function resizeAvatar(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const size = 256;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext("2d");
      if (!context) return reject(new Error("canvas"));
      const side = Math.min(image.width, image.height);
      context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("image"));
    };
    image.src = url;
  });
}

type ProfileDraft = { name: string; school: string; city: string; avatar: string };

function ProfileEditor({
  lang,
  initial,
  initials,
  onSave,
  onCancel,
}: {
  lang: Lang;
  initial: ProfileDraft;
  initials: string;
  onSave: (draft: ProfileDraft) => void;
  onCancel: () => void;
}) {
  const c = copy[lang];
  const [draft, setDraft] = useState(initial);
  const [avatarError, setAvatarError] = useState(false);
  const update = (patch: Partial<ProfileDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const pickAvatar = async (file: File | undefined) => {
    if (!file) return;
    try {
      update({ avatar: await resizeAvatar(file) });
      setAvatarError(false);
    } catch {
      setAvatarError(true);
    }
  };
  return (
    <div className="relative page-slide min-h-screen space-y-5 px-5 pb-8 pt-5">
      <button data-back className="glass-btn grid h-10 w-10 place-items-center rounded-full text-slate-900 transition active:scale-90" onClick={onCancel} aria-label={c.close}>
        <Icon name="arrow_back_ios_new" />
      </button>
      <PosterHeader title="Edit." />
      <section className="flex flex-col items-center glass-card rounded-[2rem] p-5">
        <label
          className="relative grid h-24 w-24 cursor-pointer place-items-center rounded-[2rem] bg-slate-900 text-3xl font-extrabold text-white shadow-blue transition active:scale-95"
          aria-label={c.changeAvatar}
        >
          <span className="grid h-full w-full place-items-center overflow-hidden rounded-[2rem]">
            {draft.avatar ? <img alt="" className="h-full w-full object-cover" src={draft.avatar} /> : initials}
          </span>
          <span className="absolute -bottom-1 -right-1 grid h-8 w-8 place-items-center rounded-full border-2 border-white bg-sky-500 text-white">
            <Icon name="photo_camera" />
          </span>
          <input className="sr-only" type="file" accept="image/*" onChange={(event) => pickAvatar(event.target.files?.[0])} />
        </label>
        <p className="mt-3 text-xs font-semibold text-slate-400">{c.changeAvatar}</p>
        {draft.avatar && (
          <button className="mt-1 text-xs font-bold text-rose-500" onClick={() => update({ avatar: "" })}>
            {c.removeAvatar}
          </button>
        )}
        {avatarError && <p className="mt-1 text-xs font-bold text-rose-500">{c.avatarFailed}</p>}
      </section>
      <section className="space-y-4 glass-card rounded-[2rem] p-4">
        <label className="block text-xs font-bold text-slate-500">
          {c.displayName}
          <input className="profile-field" maxLength={limits.nickname} placeholder={c.namePlaceholder} value={draft.name} onChange={(event) => update({ name: event.target.value })} />
        </label>
        <label className="block text-xs font-bold text-slate-500">
          {c.schoolOptional}
          <input className="profile-field" placeholder={c.schoolPlaceholder} value={draft.school} onChange={(event) => update({ school: event.target.value })} />
        </label>
      </section>
      <button className="w-full rounded-full bg-sky-500 py-4 font-bold text-white shadow-blue transition active:scale-[0.98]" onClick={() => onSave({ ...draft, name: draft.name.trim(), school: draft.school.trim() })}>
        {c.saveChanges}
      </button>
    </div>
  );
}

// Reviews you wrote. Their ids live in this browser; the text comes from the server.
function MyReviewsPage({
  lang,
  reviewIds,
  places,
  onBack,
  onOpenPlace,
}: {
  lang: Lang;
  reviewIds: string[];
  places: Place[];
  onBack: () => void;
  onOpenPlace: (place: Place) => void;
}) {
  const c = copy[lang];
  const [reviews, setReviews] = useState<SharedReview[]>([]);
  const [status, setStatus] = useState<LoadStatus>(reviewIds.length > 0 ? "loading" : "ready");
  const [retryKey, setRetryKey] = useState(0);
  const idsKey = reviewIds.join(",");
  useEffect(() => {
    if (!idsKey) return;
    let cancelled = false;
    fetch(`/api/reviews?ids=${encodeURIComponent(idsKey)}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((data: { reviews: SharedReview[] }) => {
        if (cancelled) return;
        setReviews(data.reviews);
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [idsKey, retryKey]);
  return (
    <div className="space-y-5 px-5 pt-5">
      <header className="flex items-center gap-3">
        <button data-back className="glass-icon shrink-0" onClick={onBack} aria-label={c.close}>
          <Icon name="arrow_back_ios_new" />
        </button>
        <div>
          <h1 className="text-2xl font-extrabold">{c.myReviewsTitle}</h1>
          {reviewIds.length > 0 && <p className="text-sm text-slate-500">{c.myReviewsCount.replace("{n}", String(reviewIds.length))}</p>}
        </div>
      </header>
      {reviewIds.length === 0 ? (
        <EmptyState icon="rate_review" title={c.myReviewsEmpty} hint={c.myReviewsEmptyHint} />
      ) : status === "loading" ? (
        <LoadingState title={c.myReviewsTitle} hint={c.loadingHint} />
      ) : status === "error" ? (
        <section className="rounded-[2rem] bg-white/90 p-5 text-center shadow-soft">
          <p className="text-sm font-semibold text-slate-500">{c.myReviewsError}</p>
          <button className="mt-3 rounded-full bg-sky-500 px-5 py-2 text-sm font-bold text-white" onClick={() => {
            setStatus("loading");
            setRetryKey((key) => key + 1);
          }}>
            {c.retry}
          </button>
        </section>
      ) : (
        <ul className="space-y-3">
          {reviews.map((review) => {
            const place = places.find((item) => item.id === review.placeId);
            const displayPlace = place ? localizePlace(place, lang) : null;
            return (
              <li key={review.id} className="rounded-[1.75rem] bg-white/95 p-3 shadow-soft">
                <button
                  className="flex w-full items-center gap-3 text-left disabled:opacity-60"
                  onClick={() => place && onOpenPlace(place)}
                  disabled={!place}
                >
                  {displayPlace ? (
                    <PlaceImage place={displayPlace} className="h-12 w-12 shrink-0 rounded-xl object-cover" />
                  ) : (
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-400">
                      <Icon name="location_off" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-slate-800">{displayPlace?.name ?? c.myReviewsGone}</span>
                    <span className="block truncate text-xs text-slate-500">{displayPlace ? placeSubtitle(displayPlace, lang) : ""}</span>
                  </span>
                  {place && <span className="text-slate-300"><Icon name="chevron_right" /></span>}
                </button>
                <div className="mt-3 rounded-2xl bg-sky-50/70 p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold tracking-wide text-amber-400">
                      {review.rating ? "★".repeat(review.rating) + "☆".repeat(5 - review.rating) : ""}
                    </span>
                    <span className="font-semibold text-slate-400">{formatDate(review.createdAt, lang)}</span>
                  </div>
                  <p className="mt-1.5 text-sm leading-6 text-slate-700">{review.text}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function ProfilePage({
  lang,
  savedPlaces,
  visitedPlaces,
  reviewCount,
  shareCount,
  tripCount,
  trips,
  visitedCountries,
  profileName,
  setProfileName,
  exchangeSchool,
  setExchangeSchool,
  avatar,
  setAvatar,
  onOpenCountries,
  onOpenSaved,
  onOpenReviews,
  onShowInstall,
  onSignOut,
  onClaim,
  makePosterData,
}: {
  lang: Lang;
  savedPlaces: Place[];
  visitedPlaces: Place[];
  reviewCount: number;
  shareCount: number;
  tripCount: number;
  trips: Trip[];
  visitedCountries: string[];
  profileName: string;
  setProfileName: (value: string) => void;
  exchangeSchool: string;
  setExchangeSchool: (value: string) => void;
  avatar: string;
  setAvatar: (value: string) => void;
  onOpenCountries: () => void;
  onOpenSaved: () => void;
  onOpenReviews: () => void;
  onShowInstall: () => void;
  onSignOut: () => void;
  makePosterData: () => PosterData;
  onClaim: (text: string) => Promise<"done" | "invalid" | "wrong" | "network">;
}) {
  const [posterOpen, setPosterOpen] = useState(false);
  const c = copy[lang];
  const [editing, setEditing] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [selectedAchievement, setSelectedAchievement] = useState<string | null>(null);
  const [showAllMedals, setShowAllMedals] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const checkInCount = visitedPlaces.length;
  const countIn = (codes: string[]) => visitedCountries.filter((code) => codes.includes(code)).length;
  const medal = (id: AchievementId, icon: string, done: number, total: number) => ({
    id,
    icon,
    title: c.titles[id],
    detail: c.titleDetails[id],
    rule: c.titleRules[id],
    current: done >= total,
    done: Math.min(done, total),
    total,
    progress: Math.min(100, Math.round((done / total) * 100)),
  });
  const achievements = [
    medal("starter", "explore", savedPlaces.length, 1),
    medal("sharer", "add_location_alt", shareCount, 1),
    medal("critic", "rate_review", reviewCount, 5),
    medal("globetrotter", "public", visitedCountries.length, 5),
    medal("storyteller", "edit_note", tripCount, 3),
    medal("collector", "favorite", savedPlaces.length, 10),
    medal("nordic", "ac_unit", countIn(["DK", "SE", "NO", "FI", "IS"]), 2),
    medal("sunny", "wb_sunny", countIn(["ES", "IT", "GR", "MT", "HR", "SI", "MC", "TR"]), 3),
    medal("tiny", "emoji_flags", countIn(["MC", "SM", "VA", "LI", "LU", "MT"]), 2),
    medal("schengen", "flight_takeoff", visitedCountries.length, 10),
    medal("museum", "museum", visitedPlaces.filter((place) => place.category === "Museum").length, 3),
    medal("wild", "forest", visitedPlaces.filter((place) => place.category === "Nature").length, 3),
    medal("local", "location_city", Math.max(0, ...visitedPlaces.map((place) => visitedPlaces.filter((other) => other.city === place.city).length)), 3),
    medal("checker", "where_to_vote", visitedPlaces.length, 10),
    medal("seasons", "calendar_month", new Set(trips.map((trip) => trip.month.slice(5, 7)).filter(Boolean)).size, 4),
    medal("perfect", "hotel_class", trips.some((trip) => trip.rating === 5) ? 1 : 0, 1),
  ];
  // Three medals on the profile: up to two that are under way, then easy locked ones to aim for,
  // then earned ones if there's still room.
  const inProgress = achievements.filter((achievement) => !achievement.current && achievement.done > 0).sort((a, b) => b.progress - a.progress);
  const locked = achievements.filter((achievement) => achievement.done === 0).sort((a, b) => a.total - b.total);
  const shownMedals = [...inProgress.slice(0, 2), ...locked, ...inProgress.slice(2), ...achievements.filter((achievement) => achievement.current)].slice(0, 3);
  const activeAchievement = achievements.find((achievement) => achievement.id === selectedAchievement);
  const quests = [
    { title: c.quests.saveTwo, done: Math.min(2, savedPlaces.length), total: 2, icon: "bookmark_add" },
    { title: c.quests.reviewOne, done: Math.min(1, reviewCount), total: 1, icon: "edit_note" },
    { title: c.quests.checkOne, done: Math.min(1, checkInCount), total: 1, icon: "where_to_vote" },
  ];
  const initials = profileName
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "ME";


  if (editing) {
    return (
      <ProfileEditor
        lang={lang}
        initial={{ name: profileName, school: exchangeSchool, city: "", avatar }}
        initials={initials}
        onSave={(draft) => {
          setProfileName(draft.name);
          setExchangeSchool(draft.school);
          setAvatar(draft.avatar);
          setEditing(false);
        }}
        onCancel={() => setEditing(false)}
      />
    );
  }

  return (
    <div className="relative space-y-5 px-5 pt-5">
      <header>
        <div className="flex items-center gap-3 pt-2">
          <button
            className="relative grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full bg-slate-900 text-xl font-black text-white transition duration-300 active:scale-95"
            onClick={() => setEditing(true)}
            aria-label={c.editProfile}
          >
            {avatar ? <img alt="" className="h-full w-full object-cover" src={avatar} /> : initials}
          </button>
          <button className="glass-ghost ml-auto grid h-9 w-9 place-items-center rounded-full text-slate-900" onClick={() => setEditing(true)} aria-label={c.editProfile}>
            <Icon name="settings" />
          </button>
        </div>
        <h1 className="mt-4 break-words text-[3.4rem] font-black leading-[0.86] tracking-[-0.06em]">
          {(profileName.trim() || c.unnamedStudent) + "."}
        </h1>
        {visitedCountries.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1" aria-label={c.countriesVisited.replace("{n}", String(visitedCountries.length))}>
            {visitedCountries.slice(0, 14).map((code) => (
              <span key={code} title={countryName(code, lang)}>
                <Flag code={code} className="h-3 w-[18px]" />
              </span>
            ))}
          </div>
        )}
        <div className="mt-4 grid grid-cols-3 border-t-[1.5px] border-slate-900">
          {[
              { value: visitedCountries.length, label: c.statCountries, onOpen: onOpenCountries },
              { value: savedPlaces.length, label: c.saved, onOpen: onOpenSaved },
              { value: reviewCount, label: c.reviews, onOpen: onOpenReviews },
            ].map((stat) => (
              <button key={stat.label} className="border-slate-900/15 py-2 pl-3 text-left transition first:pl-0 active:scale-95 [&:not(:last-child)]:border-r" onClick={stat.onOpen}>
                <span className="block text-[2rem] font-black leading-none tracking-[-0.04em] text-slate-900">{stat.value}</span>
                <span className="mt-1 block text-[11px] font-medium text-slate-500">{stat.label}</span>
              </button>
          ))}
        </div>
      </header>
      <section className="glass-card rounded-[2rem] p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-[1.6rem] font-black leading-none tracking-[-0.04em]">{c.badgeWall}</h2>
          <button className="flex items-center text-sm font-bold text-sky-600" onClick={() => setShowAllMedals(true)}>
            {c.allMedals} <Icon name="chevron_right" />
          </button>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-x-2 gap-y-5">
          {shownMedals.map((achievement) => (
            <MedalButton key={achievement.id} {...achievement} onOpen={() => setSelectedAchievement(achievement.id)} />
          ))}
        </div>
        {/* Honours and posters belong together: what you've done, then something to share. */}
        {visitedCountries.length > 0 && (
          <button
            className="mt-5 flex w-full items-center gap-3 border-t border-white/60 pt-4 text-left transition active:scale-[0.99]"
            onClick={() => setPosterOpen(true)}
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sky-500 text-white shadow-blue">
              <Icon name="ios_share" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-black tracking-[-0.02em] text-slate-900">Been there.</span>
              <span className="block text-xs font-semibold text-slate-500">{lang === "zh" ? "制作我的旅途海报" : "Make my trip poster"}</span>
            </span>
            <span className="text-slate-400"><Icon name="chevron_right" /></span>
          </button>
        )}
      </section>
      {posterOpen && <PosterSheet lang={lang} data={makePosterData()} onClose={() => setPosterOpen(false)} />}
      {quests.some((quest) => quest.done < quest.total) && (
        <section className="glass-card rounded-[2rem] p-4">
          <SectionHeader title={c.weeklyQuest} icon="flag" />
          <div className="mt-4 space-y-3">
            {quests.map((quest) => (
              <QuestRow key={quest.title} {...quest} completedLabel={c.completed} />
            ))}
          </div>
        </section>
      )}
      <section className="glass-card divide-y divide-white/60 overflow-hidden rounded-[2rem]">
        {[
          ...(installPlatform() === "standalone" || installPlatform() === "desktop"
            ? []
            : [{ icon: "add_to_home_screen", label: c.installTitle, onClick: onShowInstall }]),
          { icon: "move_up", label: lang === "zh" ? "迁移数据" : "Move my data", onClick: () => setTransferOpen(true) },
          { icon: "chat", label: c.feedbackTitle, onClick: () => setFeedbackOpen(true) },
          { icon: "shield_lock", label: c.privacyTitle, onClick: () => setPrivacyOpen(true) },
        ].map((row) => (
          <button key={row.label} className="flex w-full items-center gap-3 px-5 py-4 text-left text-sm font-bold text-slate-700" onClick={row.onClick}>
            <span className="text-sky-500"><Icon name={row.icon} /></span>
            <span className="flex-1">{row.label}</span>
            <span className="text-slate-300"><Icon name="chevron_right" /></span>
          </button>
        ))}
      </section>
      {feedbackOpen && <ReportSheet lang={lang} target={{ type: "app", id: "" }} onClose={() => setFeedbackOpen(false)} />}
      {transferOpen && <TransferSheet lang={lang} onClose={() => setTransferOpen(false)} />}
      {privacyOpen && <PrivacySheet lang={lang} onClose={() => setPrivacyOpen(false)} />}
      <section className="glass-card rounded-[2rem] p-4">
        <button className="flex w-full items-center justify-center gap-1.5 py-1 text-sm font-bold text-rose-500" onClick={() => setConfirmingSignOut(true)}>
          <Icon name="logout" /> {c.signOut}
        </button>
      </section>
      {/* Kept quiet on purpose: tools only some people need, usually because we sent them a link. */}
      <button className="mx-auto block px-4 py-1 text-xs font-semibold text-slate-400" onClick={() => setMoreOpen(true)}>
        {c.moreTitle}
      </button>
      {moreOpen && <MoreSheet lang={lang} onClaim={onClaim} onClose={() => setMoreOpen(false)} />}
      {confirmingSignOut && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center px-6">
          <button className="absolute inset-0 bg-slate-950/40" onClick={() => setConfirmingSignOut(false)} aria-label={c.cancel} />
          <section
            className="picker-popover relative w-full max-w-sm rounded-[2rem] bg-white p-6 text-center shadow-nav"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="sign-out-title"
            aria-describedby="sign-out-body"
          >
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-rose-50 text-rose-500">
              <Icon name="logout" />
            </span>
            <h2 id="sign-out-title" className="mt-3 text-lg font-extrabold">{c.signOutTitle}</h2>
            <p id="sign-out-body" className="mt-2 text-sm leading-6 text-slate-500">{c.signOutBody}</p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button className="rounded-full bg-sky-50 py-3 text-sm font-bold text-slate-600" onClick={() => setConfirmingSignOut(false)}>
                {c.cancel}
              </button>
              <button className="rounded-full bg-rose-500 py-3 text-sm font-bold text-white shadow-soft" onClick={onSignOut}>
                {c.signOutConfirm}
              </button>
            </div>
          </section>
        </div>
      )}
      {showAllMedals && (
        <MedalsSheet lang={lang} achievements={achievements} onClose={() => setShowAllMedals(false)} onOpen={(id) => setSelectedAchievement(id)} />
      )}
      {activeAchievement && (
        <AchievementDetailSheet
          achievement={activeAchievement}
          copy={{
            title: c.achievementDetail,
            rule: c.unlockRule,
            progress: c.currentProgress,
            close: c.close,
            unlocked: c.unlocked,
            locked: c.locked,
          }}
          onClose={() => setSelectedAchievement(null)}
        />
      )}
    </div>
  );
}

function LanguageToggle({ lang, setLang }: { lang: Lang; setLang: (lang: Lang) => void }) {
  return (
    <div className="glass-btn relative grid h-9 w-20 shrink-0 grid-cols-2 rounded-full p-1">
      <span
        className="absolute left-1 top-1 h-7 w-[calc(50%-0.25rem)] rounded-full bg-slate-900 transition-transform duration-300"
        style={{ transform: lang === "zh" ? "translateX(100%)" : "translateX(0)" }}
        aria-hidden="true"
      />
      <button
        className={`relative z-10 rounded-full text-[11px] font-extrabold transition-colors ${lang === "en" ? "text-white" : "text-slate-600"}`}
        onClick={() => setLang("en")}
        aria-pressed={lang === "en"}
      >
        EN
      </button>
      <button
        className={`relative z-10 rounded-full text-[11px] font-extrabold transition-colors ${lang === "zh" ? "text-white" : "text-slate-600"}`}
        onClick={() => setLang("zh")}
        aria-pressed={lang === "zh"}
      >
        中
      </button>
    </div>
  );
}

function SearchBox({
  placeholder,
  value,
  onChange,
  onClear,
}: {
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onClear: () => void;
}) {
  return (
    <div className="glass-field flex items-center gap-2 rounded-full px-4 py-2.5">
      <span className="text-sky-500"><Icon name="search" /></span>
      <input
        className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
        placeholder={placeholder}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {value.trim().length > 0 && (
        <button className="grid h-7 w-7 place-items-center rounded-full bg-slate-900/5 text-slate-500" aria-label="Clear search" onClick={onClear}>
          <Icon name="close" />
        </button>
      )}
    </div>
  );
}

function SectionHeader({ title, action, badge }: { title: string; icon?: string; action?: string; badge?: string }) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="text-[1.6rem] font-black leading-none tracking-[-0.04em]">
        {title}
      </h2>
      {action && <button className="font-sans text-sm font-semibold text-sky-600">{action}</button>}
      {badge && <span className="rounded-full bg-white/80 px-3 py-1 text-[11px] font-bold text-sky-600 shadow-soft">{badge}</span>}
    </div>
  );
}

function BottomNav({ lang, page, setPage, dots = {} }: { lang: Lang; page: Page; setPage: (page: Page) => void; dots?: Partial<Record<Page, boolean>> }) {
  const c = copy[lang];
  const navPage = page;
  // Icons only (the names stay as accessible labels), from the rounded icon set.
  // Some glyphs fill more of their box than others (the speech bubble is nearly a full square),
  // so each gets its own size to look the same weight.
  const items: { page: Page; icon: string; label: string; size: number }[] = [
    { page: "home", icon: "explore", label: c.navHome, size: 26 },
    { page: "trips", icon: "luggage", label: c.navTrips, size: 26 },
    { page: "feed", icon: "chat_bubble", label: c.navFeed, size: 22 },
    { page: "saved", icon: "favorite", label: c.navSaved, size: 25 },
    { page: "profile", icon: "person", label: c.navProfile, size: 27 },
  ];

  const activeIndex = items.findIndex((item) => item.page === navPage);

  return (
    <nav className="bottom-nav fixed inset-x-0 bottom-0 z-50 px-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="relative mx-auto grid h-16 max-w-sm grid-cols-5 items-center rounded-full border border-white/80 bg-white/60 px-2 shadow-[0_16px_36px_-20px_rgba(15,26,102,0.55)] backdrop-blur-xl">
        {activeIndex >= 0 && (
          <span
            className="nav-active-pill"
            style={{ width: `calc((100% - 1rem) / ${items.length})`, transform: `translateX(${activeIndex * 100}%)` }}
            aria-hidden="true"
          />
        )}
        {items.map((item) => {
          const active = navPage === item.page;
          return (
            <button
              key={item.page}
              className={`relative z-10 grid h-[52px] min-w-0 place-items-center rounded-full transition-colors duration-300 ${active ? "text-white" : "text-slate-500 hover:text-slate-800"}`}
              onClick={() => setPage(item.page)}
              aria-current={active ? "page" : undefined}
              aria-label={item.label}
              title={item.label}
            >
              <span className="relative leading-none">
                <span
                  className="material-symbols-rounded transition-[font-variation-settings] duration-300"
                  style={{ fontSize: item.size, fontVariationSettings: `'FILL' ${active ? 1 : 0}, 'wght' ${active ? 500 : 400}, 'opsz' 24` }}
                  aria-hidden="true"
                >
                  {item.icon}
                </span>
                {dots[item.page] && <span className="absolute -right-1 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-rose-500" aria-hidden="true" />}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

type ReportTarget = { type: "spot" | "review" | "reply" | "app"; id: string };

// Report a place or review, or (for target "app") send feedback about the app itself.
function ReportSheet({ lang, target, onClose }: { lang: Lang; target: ReportTarget; onClose: () => void }) {
  const c = copy[lang];
  const isFeedback = target.type === "app";
  const [reason, setReason] = useState<"spam" | "wrong" | "offensive" | "other">("wrong");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error">("idle");
  const send = () => {
    setStatus("sending");
    fetch("/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targetType: target.type, targetId: target.id, reason: isFeedback ? "feedback" : reason, note }),
    })
      .then((response) => setStatus(response.ok ? "done" : "error"))
      .catch(() => setStatus("error"));
  };
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center">
      <button className="absolute inset-0 bg-slate-950/35" onClick={onClose} aria-label={c.close} />
      <section className="sheet-up relative w-full max-w-md rounded-t-[2rem] bg-[#ecebe8] p-5 pb-8 shadow-nav sm:rounded-[2rem]" role="dialog" aria-modal="true" aria-label={isFeedback ? c.feedbackTitle : c.reportTitle}>
        {status === "done" ? (
          <div className="py-4 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-500">
              <Icon name="check_circle" filled />
            </span>
            <p className="mt-3 text-base font-bold">{isFeedback ? c.feedbackThanks : c.reportThanks}</p>
            <button className="mt-5 w-full rounded-full bg-sky-500 py-3 text-sm font-bold text-white" onClick={onClose}>
              {c.close}
            </button>
          </div>
        ) : (
          <>
            <h2 className="text-[1.6rem] font-black leading-none tracking-[-0.04em]">{isFeedback ? c.feedbackTitle : c.reportTitle}</h2>
            {!isFeedback && (
              <div className="mt-3 flex flex-wrap gap-2">
                {(["wrong", "spam", "offensive", "other"] as const).map((item) => (
                  <button
                    key={item}
                    className={`rounded-full px-3.5 py-2 text-sm font-bold transition active:scale-95 ${reason === item ? "bg-slate-900 text-white" : "glass-btn text-slate-700"}`}
                    onClick={() => setReason(item)}
                    aria-pressed={reason === item}
                  >
                    {c.reportReasons[item]}
                  </button>
                ))}
              </div>
            )}
            <textarea
              className="glass-field mt-3 min-h-28 w-full resize-none rounded-3xl p-4 text-sm font-semibold"
              maxLength={500}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
            {status === "error" && <p className="mt-2 text-xs font-bold text-rose-500">{c.reportFailed}</p>}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button className="glass-btn rounded-full py-3 text-sm font-bold text-slate-600" onClick={onClose}>
                {c.cancel}
              </button>
              <button
                className="rounded-full bg-sky-500 py-3 text-sm font-bold text-white disabled:opacity-50"
                disabled={status === "sending" || (isFeedback && note.trim().length < 2)}
                onClick={send}
              >
                {status === "sending" ? c.reportSending : c.reportSend}
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

// What we keep and where, in plain words. Linked from onboarding and the profile.
// "More": one-off tools for particular people. New ones go in this list.
function MoreSheet({ lang, onClaim, onClose }: { lang: Lang; onClaim: (text: string) => Promise<"done" | "invalid" | "wrong" | "network">; onClose: () => void }) {
  const c = copy[lang];
  const [claimText, setClaimText] = useState("");
  const [claimState, setClaimState] = useState<"idle" | "busy" | "done" | "invalid" | "wrong" | "network">("idle");
  const claimMessage = { idle: "", busy: "", done: c.claimDone, invalid: c.claimInvalid, wrong: c.claimWrong, network: c.claimNetwork }[claimState];
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center">
      <button className="absolute inset-0 bg-slate-950/35" onClick={onClose} aria-label={c.close} />
      <section className="sheet-up relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-[2rem] bg-[#ecebe8] p-5 pb-8 shadow-nav sm:rounded-[2rem]" role="dialog" aria-modal="true" aria-label={c.moreTitle}>
        <h2 className="text-lg font-extrabold">{c.moreTitle}</h2>
        <p className="mt-1 text-sm text-slate-500">{c.moreHint}</p>
        <form
          className="mt-4 rounded-2xl bg-sky-50/70 p-3"
          onSubmit={async (event) => {
            event.preventDefault();
            setClaimState("busy");
            const result = await onClaim(claimText);
            setClaimState(result);
            if (result === "done") setClaimText("");
          }}
        >
          <p className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
            <span className="text-sky-500"><Icon name="key" /></span> {c.claimTitle}
          </p>
          <p className="mt-1 text-sm leading-6 text-slate-600">{c.claimHint}</p>
          <div className="mt-3 flex gap-2">
            <input
              className="profile-field min-w-0 flex-1"
              value={claimText}
              onChange={(event) => {
                setClaimText(event.target.value);
                if (claimState !== "busy") setClaimState("idle");
              }}
              placeholder={c.claimPlaceholder}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
            <button className="shrink-0 rounded-full bg-sky-500 px-4 text-sm font-bold text-white disabled:opacity-50" type="submit" disabled={!claimText.trim() || claimState === "busy"}>
              {c.claimButton}
            </button>
          </div>
          {claimMessage && (
            <p className={`mt-2 text-sm font-semibold ${claimState === "done" ? "text-emerald-600" : "text-rose-500"}`} role="status">
              {claimMessage}
            </p>
          )}
        </form>
        <button className="mt-5 w-full rounded-full bg-sky-500 py-3 text-sm font-bold text-white" onClick={onClose}>
          {c.close}
        </button>
      </section>
    </div>
  );
}

// Full-screen cropper. "free" (reviews): the frame starts around the whole photo and a corner
// drag crops to any shape. "square" (shared places, shown in square-ish spots): the frame is
// a square that can be moved and resized but stays square. Either way it hands back exactly
// what's in the frame, shrunk for upload.
type CropRect = { x: number; y: number; width: number; height: number };
type CropDrag = { id: number; mode: "move" | "nw" | "ne" | "sw" | "se"; x: number; y: number; rect: CropRect };

function PhotoCropper({
  lang,
  file,
  shape = "free",
  onDone,
  onCancel,
  onError,
}: {
  lang: Lang;
  file: File;
  // "cover": a wide frame in the trip cover's shape, encoded small.
  shape?: "free" | "square" | "cover";
  onDone: (dataUrl: string) => void;
  onCancel: () => void;
  onError: (message: string) => void;
}) {
  const c = copy[lang];
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  // The crop in the photo's own pixels.
  const [rect, setRect] = useState<CropRect | null>(null);
  // Width ÷ height the frame keeps, or null for any shape.
  const ratio = shape === "square" ? 1 : shape === "cover" ? coverRatio : null;
  // The starting frame: the whole photo, or the biggest centred frame of the fixed shape.
  const fullRect = (img: HTMLImageElement): CropRect => {
    if (!ratio) return { x: 0, y: 0, width: img.width, height: img.height };
    const width = Math.min(img.width, img.height * ratio);
    const height = width / ratio;
    return { x: (img.width - width) / 2, y: (img.height - height) / 2, width, height };
  };
  const [box, setBox] = useState({ width: 0, height: 0 });
  const areaRef = useRef<HTMLDivElement>(null);
  const drag = useRef<CropDrag | null>(null);
  // Our own link to the photo for showing it. Safari can't show an image whose link was
  // already released, so this one stays alive until the cropper closes.
  const [previewUrl] = useState(() => URL.createObjectURL(file));
  useEffect(() => () => URL.revokeObjectURL(previewUrl), [previewUrl]);

  useEffect(() => {
    let cancelled = false;
    loadPhoto(file)
      .then((loaded) => {
        if (cancelled) return;
        setImage(loaded);
        setRect(fullRect(loaded));
      })
      .catch((reason) => {
        if (!cancelled) onError(reason instanceof PhotoFormatError ? c.photoHeic : c.photoFailed);
      });
    return () => {
      cancelled = true;
    };
    // Load once per chosen file.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file]);

  useLayoutEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const observer = new ResizeObserver(([entry]) => setBox({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(area);
    return () => observer.disconnect();
  }, []);

  // The whole photo fits in the area; everything outside the frame is dimmed.
  const scale = image ? Math.min(box.width / image.width, box.height / image.height) : 1;
  const shownWidth = image ? image.width * scale : 0;
  const shownHeight = image ? image.height * scale : 0;
  // Smallest crop: about 60 screen pixels a side, so the corners stay grabbable.
  const minSide = image ? Math.min(image.width, image.height, 60 / scale) : 0;

  const startDrag = (mode: CropDrag["mode"], event: React.PointerEvent) => {
    if (!rect) return;
    event.stopPropagation();
    try {
      // Keeps the drag going even if the finger slides off the frame.
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Some browsers refuse capture; the drag still works while over the photo.
    }
    drag.current = { id: event.pointerId, mode, x: event.clientX, y: event.clientY, rect };
  };
  const moveDrag = (event: React.PointerEvent) => {
    const start = drag.current;
    if (!start || start.id !== event.pointerId || !image) return;
    const dx = (event.clientX - start.x) / scale;
    const dy = (event.clientY - start.y) / scale;
    const r = start.rect;
    if (start.mode === "move") {
      setRect({
        ...r,
        x: Math.min(image.width - r.width, Math.max(0, r.x + dx)),
        y: Math.min(image.height - r.height, Math.max(0, r.y + dy)),
      });
      return;
    }
    let left = r.x;
    let top = r.y;
    let right = r.x + r.width;
    let bottom = r.y + r.height;
    if (ratio) {
      // Resize from the dragged corner, keeping the opposite corner still and the shape fixed.
      const growsRight = start.mode.includes("e");
      const growsDown = start.mode.includes("s");
      const wanted = r.width + Math.max(growsRight ? dx : -dx, (growsDown ? dy : -dy) * ratio);
      const room = Math.min(growsRight ? image.width - left : right, (growsDown ? image.height - top : bottom) * ratio);
      const width = Math.max(minSide * ratio, Math.min(room, wanted));
      const height = width / ratio;
      setRect({ x: growsRight ? left : right - width, y: growsDown ? top : bottom - height, width, height });
      return;
    }
    if (start.mode.includes("w")) left = Math.min(right - minSide, Math.max(0, left + dx));
    if (start.mode.includes("e")) right = Math.max(left + minSide, Math.min(image.width, right + dx));
    if (start.mode.includes("n")) top = Math.min(bottom - minSide, Math.max(0, top + dy));
    if (start.mode.includes("s")) bottom = Math.max(top + minSide, Math.min(image.height, bottom + dy));
    setRect({ x: left, y: top, width: right - left, height: bottom - top });
  };
  const endDrag = () => {
    drag.current = null;
  };

  const finish = () => {
    if (!image || !rect) return;
    try {
      onDone(shape === "cover" ? encodeCover(image, rect) : encodePhoto(image, rect));
    } catch {
      onError(c.photoFailed);
    }
  };

  const corners: { mode: CropDrag["mode"]; className: string }[] = [
    { mode: "nw", className: "-left-1 -top-1 border-l-4 border-t-4 rounded-tl-lg cursor-nwse-resize" },
    { mode: "ne", className: "-right-1 -top-1 border-r-4 border-t-4 rounded-tr-lg cursor-nesw-resize" },
    { mode: "sw", className: "-bottom-1 -left-1 border-b-4 border-l-4 rounded-bl-lg cursor-nesw-resize" },
    { mode: "se", className: "-bottom-1 -right-1 border-b-4 border-r-4 rounded-br-lg cursor-nwse-resize" },
  ];

  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-slate-950 text-white" role="dialog" aria-modal="true" aria-label={c.cropTitle}>
      <div className="flex items-center justify-between px-5 pb-2 pt-[max(1rem,env(safe-area-inset-top))]">
        <button className="rounded-full px-3 py-2 text-sm font-bold text-white/80" onClick={onCancel}>
          {c.cancel}
        </button>
        <h2 className="text-base font-extrabold">{c.cropTitle}</h2>
        <button className="rounded-full bg-sky-500 px-4 py-2 text-sm font-bold text-white disabled:opacity-50" onClick={finish} disabled={!image}>
          {c.cropDone}
        </button>
      </div>
      <div ref={areaRef} className="mx-6 my-4 flex flex-1 items-center justify-center">
        {image && rect ? (
          <div
            className="relative touch-none select-none"
            style={{ width: shownWidth, height: shownHeight }}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <img src={previewUrl} alt="" draggable={false} className="pointer-events-none h-full w-full" />
            {/* The frame: a huge shadow dims everything around it. */}
            <div
              className="absolute cursor-move outline outline-2 outline-white"
              style={{
                left: rect.x * scale,
                top: rect.y * scale,
                width: rect.width * scale,
                height: rect.height * scale,
                boxShadow: "0 0 0 9999px rgba(2, 6, 23, 0.6)",
              }}
              onPointerDown={(event) => startDrag("move", event)}
            >
              {corners.map((corner) => (
                <span
                  key={corner.mode}
                  className={`absolute h-7 w-7 border-white ${corner.className}`}
                  onPointerDown={(event) => startDrag(corner.mode, event)}
                  aria-hidden="true"
                />
              ))}
            </div>
          </div>
        ) : (
          <p className="text-sm font-semibold text-white/70">{c.photoProcessing}</p>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <p className="text-xs font-semibold text-white/60">{shape === "cover" ? (lang === "zh" ? "拖动框选择要展示的部分，拖角放大缩小" : "Drag the frame to choose what shows; drag a corner to zoom") : shape === "square" ? c.cropHintSquare : c.cropHint}</p>
        <button
          className="shrink-0 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-white/80 disabled:opacity-40"
          onClick={() => image && setRect(fullRect(image))}
          disabled={!image}
        >
          {shape === "free" ? c.cropReset : c.cropResetSquare}
        </button>
      </div>
    </div>
  );
}

function PrivacySheet({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const c = copy[lang];
  // One section open at a time: titles first, tap one to read it.
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  // The built-in photos come from Wikimedia Commons, whose licences ask for a credit.
  const credited = examplePlaces.filter((place) => place.image && place.imageCredit);
  const sheetRef = useRef<HTMLElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  useBatchReveal(listRef, "privacy", sheetRef);
  const sections = [
    ...c.privacyPoints.map((point) => ({ title: point.title, body: <p className="text-sm leading-6 text-slate-600">{point.body}</p> })),
    {
      title: c.photoCredit,
      body: (
        <>
          <p className="text-sm leading-6 text-slate-600">{c.photoCreditsHint}</p>
          <ul className="mt-2 max-h-64 divide-y divide-white/60 overflow-y-auto">
            {credited.map((place) => (
              <li key={place.id}>
                <a className="flex items-center justify-between gap-3 py-2 text-xs" href={place.imageCredit} target="_blank" rel="noreferrer">
                  <span className="truncate font-semibold text-slate-700">{localizePlace(place, lang).name}</span>
                  <span className="shrink-0 font-bold text-sky-600">Wikimedia</span>
                </a>
              </li>
            ))}
          </ul>
        </>
      ),
    },
  ];
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center">
      <button className="absolute inset-0 bg-slate-950/35" onClick={onClose} aria-label={c.close} />
      <section
        ref={sheetRef}
        className="sheet-up relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-[2rem] bg-[#ecebe8] p-5 pb-8 shadow-nav no-scrollbar sm:rounded-[2rem]"
        role="dialog"
        aria-modal="true"
        aria-label={c.privacyTitle}
      >
        <h2 className="text-[2rem] font-black leading-none tracking-[-0.05em]">{c.privacyTitle}</h2>
        <ul ref={listRef} className="mt-5 space-y-2.5">
          {sections.map((section, index) => {
            const open = openIndex === index;
            return (
              <li key={section.title} className="glass-card rounded-[1.5rem]">
                <button className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left" onClick={() => setOpenIndex(open ? null : index)} aria-expanded={open}>
                  <span className="text-sm font-extrabold text-slate-900">{section.title}</span>
                  <span className={`text-slate-500 transition-transform duration-300 ${open ? "rotate-180" : ""}`}>
                    <Icon name="expand_more" />
                  </span>
                </button>
                <div className="expand" data-open={open}>
                  <div>
                    <div className="px-4 pb-4">{section.body}</div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        <button className="mt-5 w-full rounded-full bg-sky-500 py-3 text-sm font-bold text-white shadow-blue" onClick={onClose}>
          {c.close}
        </button>
      </section>
    </div>
  );
}

// Write a review right on the place page: just words, plus up to six photos if you like. The
// photos show only with the review, never as the place's picture.
const maxReviewPhotos = 6;
function ReviewComposer({
  lang,
  placeId,
  text,
  setText,
  profileName,
  setProfileName,
  onPublished,
}: {
  lang: Lang;
  placeId: string;
  text: string;
  setText: (value: string) => void;
  profileName: string;
  setProfileName: (value: string) => void;
  onPublished: (review: SharedReview) => void;
}) {
  const c = copy[lang];
  const [photos, setPhotos] = useState<string[]>([]);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [addingPhotos, setAddingPhotos] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [needsName] = useState(!profileName.trim());
  // One photo opens the cropper; several picked at once are added whole, in the order picked.
  const addPhotos = async (files: File[]) => {
    const room = maxReviewPhotos - photos.length;
    const picked = files.slice(0, room);
    if (picked.length === 0) return;
    setError("");
    if (picked.length === 1) {
      setCropFile(picked[0]);
      return;
    }
    setAddingPhotos(true);
    const added: string[] = [];
    for (const file of picked) {
      try {
        added.push(encodePhoto(await loadPhoto(file)));
      } catch (reason) {
        setError(reason instanceof PhotoFormatError ? c.photoHeic : c.photoFailed);
      }
    }
    setPhotos((current) => [...current, ...added].slice(0, maxReviewPhotos));
    setAddingPhotos(false);
  };
  // On by default: new reviews also show in the Feed unless the writer turns it off.
  const [inFeed, setInFeed] = useState(true);
  const started = text.length > 0 || photos.length > 0;
  const canPublish = text.trim().length >= limits.reviewMin && profileName.trim().length > 0 && !submitting;
  const publish = async () => {
    setSubmitting(true);
    setError("");
    const result = await postJson<{ review: SharedReview }>("/api/reviews", { placeId, text, author: profileName, photos, inFeed });
    setSubmitting(false);
    if (!result.ok) {
      setError(publishErrorMessage(result.error, lang));
      return;
    }
    setPhotos([]);
    onPublished(result.data.review);
  };
  return (
    <section className="glass-card rounded-[1.7rem] p-3">
      <textarea
        className="glass-field min-h-12 w-full resize-none rounded-2xl px-3 py-2.5 text-sm"
        rows={started ? 3 : 1}
        maxLength={limits.review}
        value={text}
        onChange={(event) => setText(event.target.value)}
        aria-label={c.writeReview}
      />
      {(photos.length > 0 || addingPhotos) && (
        <div className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1 no-scrollbar">
          {photos.map((photo, index) => (
            <div key={index} className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl">
              <img src={photo} alt="" className="h-full w-full object-cover" />
              <button
                className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/50 text-white"
                onClick={() => setPhotos((current) => current.filter((_, at) => at !== index))}
                aria-label={c.removePhoto}
              >
                <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>close</span>
              </button>
            </div>
          ))}
          {addingPhotos && <div className="h-20 w-20 shrink-0 animate-pulse rounded-xl bg-white/60" />}
        </div>
      )}
      {started && needsName && (
        <input
          className="profile-field mt-2"
          maxLength={limits.nickname}
          placeholder={`${c.nickname} *`}
          value={profileName}
          onChange={(event) => setProfileName(event.target.value)}
        />
      )}
      <div className="mt-2 flex items-center gap-2">
        <label
          className={`glass-btn relative grid h-10 w-10 shrink-0 place-items-center rounded-full text-slate-700 ${photos.length >= maxReviewPhotos || addingPhotos ? "pointer-events-none opacity-40" : "cursor-pointer"}`}
          aria-label={c.addPhoto}
          title={c.addPhoto}
        >
          <Icon name="add_photo_alternate" />
          {photos.length > 0 && (
            <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-sky-500 px-1 text-[10px] font-bold text-white">{photos.length}</span>
          )}
          <input
            className="sr-only"
            type="file"
            accept="image/*"
            multiple
            disabled={photos.length >= maxReviewPhotos || addingPhotos}
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = "";
              void addPhotos(files);
            }}
          />
        </label>
        {/* A real switch, so it reads as something you can turn on and off. */}
        <button
          type="button"
          role="switch"
          aria-checked={inFeed}
          className="flex h-10 shrink-0 items-center gap-2 px-1 text-xs font-bold text-slate-700"
          onClick={() => setInFeed((on) => !on)}
          title={inFeed ? c.inFeedOnHint : c.inFeedOffHint}
        >
          <span className={`relative h-6 w-10 rounded-full transition-colors duration-300 ${inFeed ? "bg-sky-500" : "bg-slate-300"}`}>
            <span
              className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-300 ease-out ${inFeed ? "translate-x-4" : ""}`}
            />
          </span>
          {c.inFeedOn}
        </button>
        <span className="min-w-0 flex-1" />
        <button
          className="shrink-0 rounded-full bg-sky-500 px-5 py-2.5 text-sm font-bold text-white shadow-blue transition active:scale-95 disabled:opacity-40 disabled:shadow-none"
          disabled={!canPublish}
          onClick={publish}
        >
          {submitting ? c.publishing : c.publish}
        </button>
      </div>
      {started && <p className="mt-2 px-1 text-[11px] font-semibold leading-4 text-slate-400">{inFeed ? c.publicNotice : c.inFeedOffHint}</p>}
      {error && <p className="mt-2 px-1 text-sm font-bold text-rose-500" role="alert">{error}</p>}
      {cropFile && (
        <PhotoCropper
          lang={lang}
          file={cropFile}
          onDone={(dataUrl) => {
            setPhotos((current) => [...current, dataUrl].slice(0, maxReviewPhotos));
            setCropFile(null);
          }}
          onCancel={() => setCropFile(null)}
          onError={(message) => {
            setError(message);
            setCropFile(null);
          }}
        />
      )}
    </section>
  );
}

// A review's photos; reviews loaded before multi-photo support only have "photo".
function reviewPhotoList(review: SharedReview) {
  return review.photos?.length ? review.photos : review.photo ? [review.photo] : [];
}

function Comment({
  name,
  school,
  text,
  tags = [],
  rating = null,
  photos = [],
  onReport,
  reportLabel = "",
  lang,
  replies = [],
  onReply,
  onReportReply,
}: {
  name: string;
  school: string;
  text: string;
  photos?: string[];
  lang?: Lang;
  replies?: SharedReply[];
  // Sends a reply; resolves to an error message, or "" when it worked.
  onReply?: (text: string) => Promise<string>;
  onReportReply?: (id: string) => void;
  tags?: string[];
  rating?: number | null;
  onReport?: () => void;
  reportLabel?: string;
}) {
  // Which photo is open full screen, or null.
  const [photoOpen, setPhotoOpen] = useState<number | null>(null);
  const [replying, setReplying] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [replyBusy, setReplyBusy] = useState(false);
  const [replyError, setReplyError] = useState("");
  const c = copy[lang ?? "zh"];
  const sendReply = async () => {
    if (!onReply || !replyText.trim()) return;
    setReplyBusy(true);
    setReplyError("");
    const error = await onReply(replyText.trim());
    setReplyBusy(false);
    if (error) {
      setReplyError(error);
      return;
    }
    setReplyText("");
    setReplying(false);
  };
  return (
    <article className="glass-card rounded-[1.7rem] p-4">
      <div className="flex gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-sky-100 font-bold text-sky-700">{name[0]}</span>
        <div>
          <h3 className="font-bold">{name}</h3>
          <p className="text-xs font-semibold text-slate-400">{school}</p>
        </div>
        {rating !== null && (
          <span className="ml-auto shrink-0 text-sm tracking-tight text-amber-400" aria-label={`${rating}/5`}>
            {"★".repeat(rating)}
            <span className="text-slate-200">{"★".repeat(5 - rating)}</span>
          </span>
        )}
      </div>
      <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-600">{text}</p>
      {photos.length === 1 && (
        <button className="mt-3 block max-w-full overflow-hidden rounded-2xl" onClick={() => setPhotoOpen(0)} aria-label={name}>
          <img src={photos[0]} alt="" loading="lazy" className="block max-h-80 w-auto max-w-full rounded-2xl" />
        </button>
      )}
      {/* Two or more: a grid of squares (two across for 2 or 4, three across otherwise). */}
      {photos.length > 1 && (
        <div className={`mt-3 grid gap-1.5 ${photos.length === 2 || photos.length === 4 ? "max-w-[18rem] grid-cols-2" : "grid-cols-3"}`}>
          {photos.map((src, index) => (
            <button key={src} className="aspect-square overflow-hidden rounded-xl" onClick={() => setPhotoOpen(index)} aria-label={`${name} ${index + 1}`}>
              <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
      {/* Rendered on the page itself: inside the frosted card, "fixed" would be held to the card. */}
      {photoOpen !== null && photos[photoOpen] && createPortal(
        <div className="page-fade fixed inset-0 z-[90] grid place-items-center bg-slate-950/90 p-4" role="dialog" aria-modal="true">
          <button className="absolute inset-0" onClick={() => setPhotoOpen(null)} aria-label="Close" />
          <img src={photos[photoOpen]} alt="" className="relative max-h-full max-w-full rounded-2xl object-contain" />
          {photos.length > 1 && (
            <>
              <span className="absolute left-1/2 top-[max(1rem,env(safe-area-inset-top))] -translate-x-1/2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white">
                {photoOpen + 1} / {photos.length}
              </span>
              <button
                className="absolute left-3 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white disabled:opacity-0"
                disabled={photoOpen === 0}
                onClick={() => setPhotoOpen(photoOpen - 1)}
                aria-label="Previous"
              >
                <Icon name="chevron_left" />
              </button>
              <button
                className="absolute right-3 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white disabled:opacity-0"
                disabled={photoOpen === photos.length - 1}
                onClick={() => setPhotoOpen(photoOpen + 1)}
                aria-label="Next"
              >
                <Icon name="chevron_right" />
              </button>
            </>
          )}
        </div>,
        document.body,
      )}
      {(tags.length > 0 || onReport || onReply) && (
        <div className="mt-3 flex items-end gap-1.5">
          <div className="flex flex-1 flex-wrap gap-1.5">
            {tags.map((tag) => (
              <span key={tag} className="rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-700">{tag}</span>
            ))}
          </div>
          {onReply && (
            <button
              className="flex shrink-0 items-center gap-0.5 rounded-full px-2 py-1 text-xs font-bold text-sky-600 transition active:scale-95"
              onClick={() => setReplying((open) => !open)}
              aria-expanded={replying}
            >
              <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>reply</span> {c.reply}
            </button>
          )}
          {onReport && (
            <button className="shrink-0 text-slate-300 transition hover:text-slate-500" onClick={onReport} aria-label={reportLabel} title={reportLabel}>
              <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>flag</span>
            </button>
          )}
        </div>
      )}
      {replies.length > 0 && (
        <ul className="mt-3 space-y-2 border-l-2 border-sky-100 pl-3">
          {replies.map((reply) => (
            <li key={reply.id} className="group text-sm leading-5">
              <span className="font-bold text-slate-700">{reply.author}</span>
              <span className="text-slate-600">：{reply.text}</span>
              <span className="ml-1.5 whitespace-nowrap text-[11px] font-semibold text-slate-400">{timeAgo(reply.createdAt, lang ?? "zh")}</span>
              {onReportReply && (
                <button
                  className="ml-1 align-middle text-slate-300 hover:text-slate-500"
                  onClick={() => onReportReply(reply.id)}
                  aria-label={reportLabel}
                  title={reportLabel}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: "13px" }}>flag</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {replying && (
        <div className="mt-3">
          <div className="flex items-center gap-2">
            <input
              className="min-w-0 flex-1 rounded-full bg-sky-50/70 px-4 py-2.5 text-sm outline-none focus:bg-sky-50"
              maxLength={limits.reply}
              placeholder={c.replyPlaceholder.replace("{name}", name)}
              value={replyText}
              onChange={(event) => setReplyText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") sendReply();
              }}
              ref={focusOnMount}
            />
            <button
              className="shrink-0 rounded-full bg-sky-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40"
              disabled={!replyText.trim() || replyBusy}
              onClick={sendReply}
            >
              {c.send}
            </button>
          </div>
          {replyError && <p className="mt-1.5 px-2 text-xs font-bold text-rose-500" role="alert">{replyError}</p>}
        </div>
      )}
    </article>
  );
}

function StarInput({ label, hint, value, onChange }: { label: string; hint: string; value: number; onChange: (value: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm font-bold text-slate-700">{label}</p>
        <p className="text-xs text-slate-400">{hint}</p>
      </div>
      <div className="flex shrink-0" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((score) => (
          <button
            key={score}
            className={`grid h-8 w-7 place-items-center text-2xl leading-none transition active:scale-90 ${score <= value ? "text-amber-400" : "text-slate-200"}`}
            onClick={() => onChange(score)}
            role="radio"
            aria-checked={score === value}
            aria-label={`${label} ${score}/5`}
          >
            ★
          </button>
        ))}
      </div>
    </div>
  );
}

function CountryChips({
  lang,
  selected,
  onChange,
  single = false,
}: {
  lang: Lang;
  selected: string[];
  onChange: (codes: string[]) => void;
  single?: boolean;
}) {
  const c = copy[lang];
  const popular = countries.filter((item) => popularCountries.includes(item.code));
  const others = countries
    .filter((item) => !popularCountries.includes(item.code))
    .sort((a, b) => a[lang].localeCompare(b[lang], lang === "zh" ? "zh-CN" : "en"));
  // Start expanded when something already picked is hidden behind "More".
  const [showAll, setShowAll] = useState(() => others.some((item) => selected.includes(item.code)));
  const chip = (item: (typeof countries)[number]) => {
    const active = selected.includes(item.code);
    return (
      <button
        key={item.code}
        title={item[lang]}
        className={`truncate rounded-full px-2 py-2.5 text-center text-xs font-bold transition duration-300 active:scale-95 ${active ? "bg-slate-900 text-white" : "glass-btn text-slate-700"}`}
        onClick={() => onChange(single ? [item.code] : active ? selected.filter((code) => code !== item.code) : [...selected, item.code])}
        aria-pressed={active}
      >
        {item[lang]}
      </button>
    );
  };
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2">{popular.map(chip)}</div>
      <button
        className="flex w-full items-center justify-center gap-1 py-2 text-xs font-bold text-sky-600 transition active:scale-[0.98]"
        onClick={() => setShowAll((open) => !open)}
        aria-expanded={showAll}
      >
        {showAll ? c.fewerCountries : c.moreCountries.replace("{n}", String(others.length))} <Icon name={showAll ? "expand_less" : "expand_more"} />
      </button>
      {showAll && <div className="grid grid-cols-3 gap-2">{others.map(chip)}</div>}
    </div>
  );
}

// A form field that opens the same country grid, so picking a country looks like the rest of the app.
function CountryField({ lang, label, value, onChange }: { lang: Lang; label: string; value: string; onChange: (code: CountryCode) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <p className="text-xs font-bold text-slate-500">{label}</p>
      <button
        className="profile-field flex items-center justify-between gap-2 text-left"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
      >
        <span className="flex items-center gap-2 font-bold text-slate-800">
          <Flag code={value} className="h-4 w-6" />
          {countryName(value, lang)}
        </span>
        <span className={`text-sky-600 transition-transform duration-300 ${open ? "rotate-180" : ""}`}><Icon name="expand_more" /></span>
      </button>
      <div className="expand" data-open={open}>
        <div>
          <div className="pt-3">
            <CountryChips
              lang={lang}
              selected={[value]}
              single
              onChange={(codes) => {
                onChange(codes[0] as CountryCode);
                setOpen(false);
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

const categoryArt: Record<string, { icon: string; gradient: string }> = {
  Museum: { icon: "museum", gradient: "from-indigo-300 to-sky-200" },
  Landmark: { icon: "castle", gradient: "from-fuchsia-300 to-rose-200" },
  Nature: { icon: "forest", gradient: "from-emerald-300 to-teal-200" },
  "City Walk": { icon: "directions_walk", gradient: "from-sky-300 to-cyan-200" },
  Viewpoint: { icon: "landscape", gradient: "from-cyan-300 to-blue-200" },
  Other: { icon: "place", gradient: "from-amber-300 to-orange-200" },
};

// Places without a photo get a colored tile based on their category.
function PlaceImage({ place, className }: { place: Place; className: string }) {
  if (place.image) return <img alt="" className={className} src={place.image} data-photo={place.id} />;
  const art = categoryArt[place.category] ?? categoryArt["City Walk"];
  return (
    <div className={`${className} grid place-items-center bg-gradient-to-br ${art.gradient} text-white`} aria-hidden="true">
      <span className="material-symbols-outlined opacity-90" style={{ fontSize: "3rem", fontVariationSettings: "'FILL' 1" }}>
        {art.icon}
      </span>
    </div>
  );
}

function EmptyState({ icon, title, hint, action }: { icon: string; title: string; hint: string; action?: { label: string; onClick: () => void } }) {
  return (
    <section className="glass-card rounded-[2rem] p-7 text-center">
      <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-sky-50 text-sky-500">
        <Icon name={icon} />
      </span>
      <h2 className="mt-4 text-lg font-bold">{title}</h2>
      <p className="mt-2 text-sm leading-6 text-slate-500">{hint}</p>
      {/* An empty page should say what to do next, not just that it's empty. */}
      {action && (
        <button className="mt-4 rounded-full bg-sky-500 px-5 py-2.5 text-sm font-bold text-white shadow-blue transition active:scale-95" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </section>
  );
}

function LoadingState({ title, hint }: { title: string; hint: string }) {
  return (
    <section className="glass-card rounded-[2rem] p-5">
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-sky-50 text-sky-500">
          <Icon name="travel_explore" />
        </span>
        <div>
          <h2 className="text-sm font-bold">{title}</h2>
          <p className="text-xs text-slate-500">{hint}</p>
        </div>
      </div>
      <div className="mt-4 space-y-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="flex gap-3 rounded-[1.5rem] bg-sky-50/70 p-2">
            <div className="h-20 w-20 animate-pulse rounded-[1.2rem] bg-white" />
            <div className="flex flex-1 flex-col justify-center gap-2">
              <div className="h-3 w-2/3 animate-pulse rounded-full bg-white" />
              <div className="h-3 w-full animate-pulse rounded-full bg-white" />
              <div className="h-3 w-1/2 animate-pulse rounded-full bg-white" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

type AchievementId =
  | "starter"
  | "sharer"
  | "critic"
  | "globetrotter"
  | "storyteller"
  | "collector"
  | "nordic"
  | "sunny"
  | "tiny"
  | "schengen"
  | "museum"
  | "wild"
  | "local"
  | "checker"
  | "seasons"
  | "perfect";

// Medals share the app's blue: filled coin when earned, blue ring while under way, grey when locked.
const medalRing = "#2340ff";

type MedalProgress = {
  id: AchievementId;
  icon: string;
  title: string;
  rule: string;
  current: boolean;
  done: number;
  total: number;
  progress: number;
};

// Pick the medal worth chasing next: the closest one already started, otherwise the easiest new one.
function nextMedalToChase(achievements: MedalProgress[]) {
  const open = achievements.filter((item) => !item.current);
  const started = open.filter((item) => item.done > 0).sort((a, b) => b.progress - a.progress || a.total - b.total);
  const fresh = open.filter((item) => item.done === 0).sort((a, b) => a.total - b.total);
  return started[0] ?? fresh[0];
}

// The full medal collection, laid out like a sticker album: earned, almost there, still to find.
function MedalsSheet({
  lang,
  achievements,
  onClose,
  onOpen,
}: {
  lang: Lang;
  achievements: MedalProgress[];
  onClose: () => void;
  onOpen: (id: AchievementId) => void;
}) {
  const c = copy[lang];
  const earned = achievements.filter((item) => item.current);
  const next = nextMedalToChase(achievements);
  const groups = [
    { title: c.medalsEarned, items: earned },
    { title: c.medalsInProgress, items: achievements.filter((item) => !item.current && item.done > 0).sort((a, b) => b.progress - a.progress) },
    { title: c.medalsNotStarted, items: achievements.filter((item) => item.done === 0) },
  ].filter((group) => group.items.length > 0);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const groupsRef = useRef<HTMLDivElement | null>(null);
  useBatchReveal(groupsRef, "medals", scrollRef);
  return (
    <div ref={scrollRef} className="fixed inset-0 z-[60] overflow-y-auto bg-[#ecebe8]" role="dialog" aria-modal="true" aria-label={c.badgeWall}>
      <div className="relative sheet-up mx-auto min-h-full w-full max-w-md space-y-6 px-5 pb-12 pt-5">
        <PageBackdrop image="bg-profile" />
        <button data-back className="glass-btn grid h-10 w-10 place-items-center rounded-full text-slate-900 transition active:scale-90" onClick={onClose} aria-label={c.close}>
          <Icon name="arrow_back_ios_new" />
        </button>
        <PosterHeader title="Honours." />

        {next && (
          <button
            className="relative block w-full overflow-hidden rounded-[2rem] border border-white/30 bg-sky-500/85 p-5 text-left text-white shadow-blue backdrop-blur-xl transition active:scale-[0.99]"
            onClick={() => onOpen(next.id)}
          >
            <span className="pointer-events-none absolute -right-6 -top-6 h-36 w-36 rounded-full bg-white/20 blur-xl" />
            <span className="relative flex items-center gap-4">
              <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-white/25 ring-4 ring-white/40">
                <span className="material-symbols-outlined" style={{ fontSize: "2rem", fontVariationSettings: "'FILL' 1" }}>
                  {next.icon}
                </span>
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-bold uppercase tracking-[0.14em] text-white/80">{c.medalNext}</span>
                <span className="mt-0.5 block text-xl font-extrabold">{next.title}</span>
                <span className="block text-sm font-semibold text-white/90">{next.rule}</span>
              </span>
            </span>
            <span className="relative mt-4 flex items-center gap-3">
              <span className="block h-2 flex-1 overflow-hidden rounded-full bg-white/30">
                <span className="block h-full rounded-full bg-white" style={{ width: `${Math.max(next.progress, 4)}%` }} />
              </span>
              <span className="text-xs font-bold">{c.medalToGo.replace("{n}", String(next.total - next.done))}</span>
            </span>
          </button>
        )}

        <div ref={groupsRef} className="space-y-4">
        {groups.map((group) => (
          <section key={group.title} className="glass-card rounded-[2rem] p-5">
            <h2 className="flex items-baseline gap-2 text-[1.4rem] font-black leading-none tracking-[-0.04em]">
              {group.title}
              <span className="text-sm font-bold text-slate-400">{group.items.length}</span>
            </h2>
            <div className="mt-4 grid grid-cols-3 gap-x-2 gap-y-5">
              {group.items.map((item) => (
                <MedalButton key={item.id} {...item} onOpen={() => onOpen(item.id)} />
              ))}
            </div>
          </section>
        ))}
        </div>
      </div>
    </div>
  );
}

function MedalButton({
  title,
  icon,
  current,
  progress,
  done,
  total,
  onOpen,
}: {
  id: AchievementId;
  title: string;
  icon: string;
  current: boolean;
  progress: number;
  done: number;
  total: number;
  onOpen: () => void;
}) {
  return (
    <button className="flex flex-col items-center gap-2 text-center transition active:scale-95" onClick={onOpen} aria-label={`${title} ${done}/${total}`}>
      {/* The ring fills up as the medal gets closer to unlocking. */}
      <span
        className="grid h-[68px] w-[68px] place-items-center rounded-full"
        style={{ background: `conic-gradient(${medalRing} ${progress * 3.6}deg, #e2e8f0 0deg)` }}
      >
        <span
          className={`grid h-[58px] w-[58px] place-items-center rounded-full ${current ? "bg-gradient-to-br from-sky-400 to-blue-500 text-white" : done > 0 ? "bg-sky-50 text-sky-500" : "bg-slate-50 text-slate-300"}`}
        >
          <span className="material-symbols-outlined" style={{ fontSize: "1.75rem", fontVariationSettings: current ? "'FILL' 1" : "'FILL' 0" }}>
            {icon}
          </span>
        </span>
      </span>
      <span className={`flex items-center gap-0.5 text-xs font-bold leading-tight ${current ? "text-slate-800" : "text-slate-500"}`}>
        {done === 0 && <span className="material-symbols-outlined text-slate-300" style={{ fontSize: "12px" }}>lock</span>}
        {title}
      </span>
      <span className="-mt-1.5 text-[11px] font-semibold text-slate-400">
        {done}/{total}
      </span>
    </button>
  );
}

function AchievementDetailSheet({
  achievement,
  copy,
  onClose,
}: {
  achievement: {
    title: string;
    icon: string;
    current: boolean;
    progress: number;
    done: number;
    total: number;
    detail: string;
    rule: string;
  };
  copy: {
    title: string;
    rule: string;
    progress: string;
    close: string;
    unlocked: string;
    locked: string;
  };
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center px-6">
      <button className="absolute inset-0 bg-slate-950/35" onClick={onClose} aria-label={copy.close} />
      <section
        className="picker-popover relative w-full max-w-md rounded-[2rem] border border-white/80 bg-white/95 p-5 shadow-nav"
        role="dialog"
        aria-modal="true"
        aria-label={achievement.title}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-full ${achievement.current ? "bg-sky-100 text-sky-600" : "bg-slate-100 text-slate-400"}`}>
              <Icon name={achievement.icon} filled={achievement.current} />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-400">{copy.title}</p>
              <h2 className="text-xl font-extrabold">{achievement.title}</h2>
              <span className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${achievement.current ? "bg-sky-50 text-sky-700" : "bg-slate-100 text-slate-500"}`}>
                {achievement.current ? copy.unlocked : copy.locked}
              </span>
            </div>
          </div>
          <button className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-50 text-slate-500" onClick={onClose} aria-label={copy.close}>
            <Icon name="close" />
          </button>
        </div>
        <p className="mt-4 text-sm leading-6 text-slate-600">{achievement.detail}</p>
        <div className="mt-4 rounded-[1.35rem] bg-sky-50/75 p-4">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-400">{copy.rule}</p>
          <p className="mt-1 text-sm font-bold text-slate-700">{achievement.rule}</p>
          <div className="mt-4 h-3 overflow-hidden rounded-full bg-white">
            <div className="h-full rounded-full bg-sky-500 transition-all duration-700" style={{ width: `${achievement.progress}%` }} />
          </div>
          <div className="mt-2 flex items-center justify-between text-xs font-bold text-slate-500">
            <span>{copy.progress}</span>
            <span>{achievement.done}/{achievement.total}</span>
          </div>
        </div>
      </section>
    </div>
  );
}

function QuestRow({
  title,
  done,
  total,
  icon,
  completedLabel,
}: {
  title: string;
  done: number;
  total: number;
  icon: string;
  completedLabel: string;
}) {
  const complete = done >= total;
  const progress = Math.round((done / total) * 100);
  return (
    <article className="flex items-center gap-3 rounded-[1.5rem] bg-sky-50/70 p-3">
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${complete ? "bg-sky-500 text-white" : "bg-white text-sky-500"}`}>
        <Icon name={complete ? "check" : icon} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-3">
          <h3 className="truncate text-sm font-bold">{title}</h3>
          <span className="shrink-0 text-xs font-bold text-slate-500">{done}/{total}</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-white">
          <div className="h-full rounded-full bg-sky-400 transition-all duration-700" style={{ width: `${progress}%` }} />
        </div>
      </div>
      {complete && <span className="rounded-full bg-white px-2 py-1 text-[11px] font-bold text-sky-600">{completedLabel}</span>}
    </article>
  );
}

