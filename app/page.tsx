"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  aspectsForCategory,
  countries,
  countryName,
  limits,
  normalizeCategory,
  popularCountries,
  reviewTags,
  spotCategories,
  type AspectRatings,
  type CountryCode,
  type RatingAspect,
  type ReviewStats,
  type ReviewTag,
  type SharedReview,
  type SharedSpot,
  type SpotCategory,
} from "./sharing";
import { chineseNames, europeExamples } from "./examples";
import { placeImages } from "./place-images";
import { localizeCity } from "./cities";
import { europeMapShapes, europeMapViewBox } from "./europe-map";
import { popularSights, sightName, sightNameZh } from "./popular-places";

type Page = "home" | "search" | "trips" | "tripEdit" | "saved" | "detail" | "review" | "share" | "profile";
type Lang = "en" | "zh";
type SavedListId = "want" | "weekend" | "nearSchool" | "visited";
type LoadStatus = "loading" | "ready" | "error";
type PageTransition = "fade" | "expand" | "slide" | "back";

// 0 = bottom-nav tabs, deeper pages stack on top of them.
const pageDepth: Record<Page, number> = { home: 0, search: 0, trips: 0, saved: 0, profile: 0, detail: 1, share: 1, tripEdit: 1, review: 2 };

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
  source: "example" | "shared";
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

const cities = ["Aix-en-Provence", "Marseille", "Paris", "Lyon", "Nice", "Strasbourg", "Bordeaux"];
const cityCoordinates: Record<string, { lat: number; lng: number }> = {
  "Aix-en-Provence": { lat: 43.5297, lng: 5.4474 },
  Paris: { lat: 48.8566, lng: 2.3522 },
  Lyon: { lat: 45.764, lng: 4.8357 },
  Marseille: { lat: 43.2965, lng: 5.3698 },
  Nice: { lat: 43.7102, lng: 7.262 },
  Strasbourg: { lat: 48.5734, lng: 7.7521 },
  Bordeaux: { lat: 44.8378, lng: -0.5792 },
};
const copy = {
  en: {
    exchangeCity: "Your city",
    onboardingTitle: "Set up your France exchange",
    onboardingSubtitle: "A few quick questions so the app starts with what matters to you.",
    onboardingStep: "Step",
    yourName: "Your name",
    nameQuestion: "What should we call you?",
    schoolPlaceholder: "Your exchange school",
    cityQuestion: "Which city do you live in?",
    wishQuestion: "Which countries do you want to explore?",
    wishHint: "We'll show you what other students shared there.",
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
    nearExchange: "Near your exchange life",
    seeAll: "See all",
    popular: "Popular among students",
    curated: "Curated in France",
    searchFrance: "Search France",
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
    noReviewsYet: "No reviews yet",
    publicNotice: "Everyone using the app can see what you post. Please don't include personal details.",
    beFirstReview: "Been here? Be the first to leave a tip.",
    loadingReviews: "Loading reviews...",
    loadFailed: "Couldn't load. Check your connection.",
    retry: "Retry",
    whyGo: "Why students go",
    address: "Address",
    openMap: "Open map",
    openingHours: "Opening hours",
    notes: "Student notes",
    latest: "Latest",
    writeReview: "Write a review",
    writeReviewTitle: "Write Review",
    realTip: "Share a real student tip",
    yourExperience: "Your experience",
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
    savedInFrance: "Saved in France",
    savedList: "Saved places",
    savedListHint: "Places you want to go and places you've been",
    emptyVisited: "Nothing checked in yet",
    emptyVisitedHint: "Tap “Check in” on a place after you've been there.",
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
    checkInHint: "Been here? Mark it.",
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
    unlockedCount: "{n}/{total} unlocked",
    nextUp: "Next",
    weeklyQuest: "This week's quests",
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
    },
    quests: {
      saveTwo: "Save 2 new places",
      reviewOne: "Write 1 student review",
      checkOne: "Check in at 1 place",
    },
    titleDetails: {
      starter: "Your exchange adventure starts with the first place you want to see.",
      sharer: "Tell other students about a place you loved.",
      critic: "Honest ratings help everyone decide where to spend their weekend.",
      globetrotter: "A while into your exchange and already crossing borders.",
      storyteller: "Write down your trips while the memories are fresh.",
      collector: "A real shortlist for the rest of your exchange.",
    },
    titleRules: {
      starter: "Save 1 place",
      sharer: "Share 1 place",
      critic: "Write 5 reviews",
      globetrotter: "Visit 5 countries",
      storyteller: "Record 3 trips",
      collector: "Save 10 places",
    },
    navHome: "Home",
    navSearch: "Search",
    navSaved: "Saved",
    navReviews: "Reviews",
    navProfile: "Profile",
    navTrips: "Trips",
    myTrips: "My trips",
    journal: "Journal",
    openCountry: "Open",
    statCities: "Cities",
    statJournal: "Journal",
    statCheckIns: "Check-ins",
    litUp: "Lit up on your map",
    myFootprints: "My footprints",
    noTripsHere: "No journal entries for this country yet.",
    placesInTrip: "{n} places",
    checkedInHere: "Places I checked in",
    noCheckInsHere: "Nothing yet. Tap “Check in” on a place page and it shows up here.",
    worthVisiting: "Worth visiting",
    seeAllPlaces: "All {n}",
    europeMap: "My Europe map",
    europeMapHint: "Tap a country to light it up once you've been there.",
    litCount: "{n}/{total} lit up",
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
    tripThoughtsPlaceholder: "How was it? What was worth it, what wasn't, and what would you tell a friend?",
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
    visitedHint: "Pick every country you've visited during your exchange. We'll help you share what you found.",
    visitedNone: "Not yet, skip",
    yourTrips: "Your trips",
    editCountries: "Edit",
    tripsPromptTitle: "Where have you been so far?",
    tripsPromptHint: "You've been on exchange for a while and probably seen a lot. Pick the countries and share what's worth it.",
    pickCountries: "Pick countries",
    moreCountries: "More countries ({n})",
    fewerCountries: "Show fewer",
    doneCountries: "Done",
    shareFromCountry: "Share a place",
    countriesVisited: "{n} countries visited",
    yourRating: "Your rating",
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
    sharePlace: "Share a place",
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
    yourTip: "Your tip",
    tipPlaceholder: "Why go? What should students know (when to go, how to save money, what to skip)?",
    nickname: "Your nickname",
    publishSpot: "Publish place",
    publishing: "Publishing...",
    errorMissing: "Please fill in the required fields.",
    errorRateLimited: "You've posted a lot in the last hour. Please try again later.",
    errorGeneric: "Couldn't publish. Please try again.",
    latestShared: "Latest from students",
    greeting: "Hi, {name}",
    greetingNoName: "Hi there!",
    heroQuestion: "Where to next weekend?",
    exploreByCountry: "Explore by country",
    allTab: "All",
    justNow: "just now",
    minutesAgo: "{n} min ago",
    hoursAgo: "{n}h ago",
    daysAgo: "{n}d ago",
    noSharedYet: "No shared places yet",
    noSharedYetHint: "Be the first: share a place you loved on a trip.",
    exampleBadge: "Example · not verified",
    photoCredit: "Photo source",
    sharedBy: "Shared by",
    visitedIn: "visited",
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
    onboardingTitle: "设置你的法国交换旅程",
    onboardingSubtitle: "回答几个小问题，让首页从一开始就更贴近你。",
    onboardingStep: "步骤",
    yourName: "你的名字",
    nameQuestion: "我们应该怎么称呼你？",
    schoolPlaceholder: "你的交换学校",
    cityQuestion: "你住在哪个城市？",
    wishQuestion: "你想探索哪些国家？",
    wishHint: "我们会把同学在这些国家分享的地点推荐给你。",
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
    nearExchange: "你的交换生活附近",
    seeAll: "查看全部",
    popular: "交换生热门",
    curated: "法国精选",
    searchFrance: "搜索法国",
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
    noReviewsYet: "暂无点评",
    publicNotice: "你发布的内容所有用户都能看到，请不要填写个人信息。",
    beFirstReview: "去过这里？来写第一条点评吧。",
    loadingReviews: "正在加载点评...",
    loadFailed: "加载失败，请检查网络。",
    retry: "重试",
    whyGo: "为什么值得去",
    address: "地址",
    openMap: "打开地图",
    openingHours: "开放时间",
    notes: "学生笔记",
    latest: "最新",
    writeReview: "写评论",
    writeReviewTitle: "写评论",
    realTip: "分享真实学生体验",
    yourExperience: "你的体验",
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
    savedInFrance: "法国收藏",
    savedList: "收藏清单",
    savedListHint: "想去的地方，和已经去过的地方",
    emptyVisited: "还没有打卡记录",
    emptyVisitedHint: "去过一个地方后，在详情页点「打卡」。",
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
    checkInHint: "去过了就点一下",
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
    unlockedCount: "已解锁 {n}/{total}",
    nextUp: "下一个",
    weeklyQuest: "本周挑战",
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
    },
    quests: {
      saveTwo: "收藏 2 个新地点",
      reviewOne: "写下 1 条学生评论",
      checkOne: "完成 1 次地点打卡",
    },
    titleDetails: {
      starter: "从第一个想去的地方开始你的交换旅程。",
      sharer: "把你喜欢的地方告诉其他同学。",
      critic: "真实的评分能帮大家决定周末去哪儿。",
      globetrotter: "交换有一阵子了，你已经跨越了好几个国家。",
      storyteller: "趁还记得，把旅途写下来。",
      collector: "为剩下的交换时光攒一份真正想去的清单。",
    },
    titleRules: {
      starter: "收藏 1 个地点",
      sharer: "分享 1 个地点",
      critic: "写 5 条点评",
      globetrotter: "去过 5 个国家",
      storyteller: "记录 3 段旅途",
      collector: "收藏 10 个地点",
    },
    navHome: "首页",
    navSearch: "搜索",
    navSaved: "收藏",
    navReviews: "评论",
    navProfile: "我的",
    navTrips: "旅途",
    myTrips: "我的旅途",
    journal: "旅途日记",
    openCountry: "展开",
    statCities: "城市",
    statJournal: "日记",
    statCheckIns: "打卡",
    litUp: "已在地图上点亮",
    myFootprints: "我的足迹",
    noTripsHere: "还没有这个国家的旅途日记。",
    placesInTrip: "{n} 个地方",
    checkedInHere: "打卡过的地方",
    noCheckInsHere: "还没有打卡。在地点详情页点「打卡」，就会出现在这里。",
    worthVisiting: "这里值得去",
    seeAllPlaces: "全部 {n} 个",
    europeMap: "我的欧洲地图",
    europeMapHint: "点一下去过的国家，把它点亮。",
    litCount: "已点亮 {n}/{total}",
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
    tripThoughtsPlaceholder: "玩得怎么样？哪些值得、哪些不值，会怎么推荐给朋友？",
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
    visitedHint: "选出交换期间去过的所有国家，我们会帮你把经验分享出来。",
    visitedNone: "还没去过，跳过",
    yourTrips: "你的旅行",
    editCountries: "修改",
    tripsPromptTitle: "到目前为止去过哪些地方？",
    tripsPromptHint: "交换有一阵子了，你应该已经去过不少地方。选出国家，分享哪些值得去。",
    pickCountries: "选择国家",
    moreCountries: "更多国家（{n}）",
    fewerCountries: "收起",
    doneCountries: "完成",
    shareFromCountry: "分享一个地点",
    countriesVisited: "去过 {n} 个国家",
    yourRating: "你的评分",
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
    sharePlace: "分享地点",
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
    yourTip: "你的攻略",
    tipPlaceholder: "为什么值得去？学生需要知道什么（什么时候去、怎么省钱、哪些可以跳过）？",
    nickname: "你的昵称",
    publishSpot: "发布地点",
    publishing: "发布中...",
    errorMissing: "请填写必填项。",
    errorRateLimited: "你一小时内发布得有点多，请稍后再试。",
    errorGeneric: "发布失败，请重试。",
    latestShared: "同学最新分享",
    greeting: "你好，{name}",
    greetingNoName: "你好！",
    heroQuestion: "下个周末去哪儿？",
    exploreByCountry: "按国家探索",
    allTab: "全部",
    justNow: "刚刚",
    minutesAgo: "{n} 分钟前",
    hoursAgo: "{n} 小时前",
    daysAgo: "{n} 天前",
    noSharedYet: "还没有人分享地点",
    noSharedYetHint: "来当第一个吧：分享一个你旅行中喜欢的地方。",
    exampleBadge: "示例 · 信息未核实",
    photoCredit: "图片来源",
    sharedBy: "分享者",
    visitedIn: "去于",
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
    Free: "免费",
    "Rainy Day": "雨天适合",
    "Weekend Trip": "周末短途",
    "Photo Spot": "适合拍照",
    "Book Ahead": "需要预约",
  },
};

const searchFilters = ["All", ...spotCategories];

const placeCopy: Record<string, Partial<Record<Lang, Partial<Place>>>> = {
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
    return { ...place, ...(placeCopy[place.id]?.zh ?? {}), city: frenchCitiesZh[place.city] ?? place.city };
  }
  if (place.source === "shared") {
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

function homeCityLabel(city: string, lang: Lang) {
  return lang === "zh" ? `${localizeCity(city, lang)}，法国` : `${city}, France`;
}

// Second line under a place's name: "罗马斗兽场 · 罗马 · 意大利" in Chinese, "Rome · Italy" in English.
// Expects a place already passed through localizePlace so the city is translated.
function placeSubtitle(place: Place, lang: Lang) {
  return [lang === "zh" ? place.nameZh : "", place.city, countryName(place.country, lang)].filter(Boolean).join(" · ");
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
  if (count === 0) return copy[lang].noReviewsYet;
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

function nearestCity(lat: number, lng: number) {
  return cities.reduce(
    (closest, cityName) => {
      const point = cityCoordinates[cityName];
      const distance = Math.hypot(point.lat - lat, point.lng - lng);
      return distance < closest.distance ? { city: cityName, distance } : closest;
    },
    { city: cities[0], distance: Number.POSITIVE_INFINITY },
  ).city;
}

function googleMapsSearchUrl(place: Place) {
  const location = place.address || `${place.city}, ${countryName(place.country, "en")}`;
  const query = encodeURIComponent(`${place.name}, ${location}`);
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

const storageKey = "eurotour:v1";
const mainBackground =
  "min-h-screen bg-[radial-gradient(circle_at_top_left,#d6ecff,transparent_32%),linear-gradient(180deg,#eef8ff_0%,#f8fbff_48%,#eaf4ff_100%)] text-slate-900";

const defaultState: StoredState = {
  onboarded: false,
  lang: "en",
  profileName: "",
  exchangeSchool: "",
  exchangeCity: "Paris",
  wishCountries: [],
  savedLists: { want: [], weekend: [], nearSchool: [], visited: [] },
  visited: [],
  myReviewIds: [],
  mySpotIds: [],
  visitedCountries: [],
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
      lang: stored.lang === "zh" ? "zh" : "en",
      profileName: typeof stored.profileName === "string" ? stored.profileName : "",
      exchangeSchool: typeof stored.exchangeSchool === "string" ? stored.exchangeSchool : "",
      exchangeCity: typeof stored.exchangeCity === "string" && cities.includes(stored.exchangeCity) ? stored.exchangeCity : defaultState.exchangeCity,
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
    };
  } catch {
    return defaultState;
  }
}

function saveStoredState(state: StoredState) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // Storage can be full or blocked (private mode); the app keeps working in memory.
  }
}

async function postJson<T>(url: string, body: unknown): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = (await response.json().catch(() => ({}))) as T & { error?: string };
    return response.ok ? { ok: true, data } : { ok: false, error: data.error ?? "failed" };
  } catch {
    return { ok: false, error: "network" };
  }
}

const subscribeToNothing = () => () => {};

export default function Home() {
  // localStorage only exists in the browser, so render an empty shell on the server
  // and mount the app once we are on the client.
  const isClient = useSyncExternalStore(subscribeToNothing, () => true, () => false);
  // Bumping the session remounts App, so every piece of state starts over from storage.
  const [session, setSession] = useState(0);
  if (!isClient) return <main className={mainBackground} />;
  const signOut = (lang: Lang) => {
    // There are no accounts: signing out forgets this device's profile, but keeps the language.
    saveStoredState({ ...defaultState, lang });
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
  const [activeFilter, setActiveFilter] = useState("All");
  const [country, setCountry] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [exchangeCity, setExchangeCity] = useState(initial.exchangeCity);
  const [profileName, setProfileName] = useState(initial.profileName);
  const [exchangeSchool, setExchangeSchool] = useState(initial.exchangeSchool);
  const [wishCountries, setWishCountries] = useState<string[]>(initial.wishCountries);
  const [selected, setSelected] = useState<Place>(examplePlaces[0]);
  const [savedLists, setSavedLists] = useState<Record<SavedListId, string[]>>(initial.savedLists);
  const [visited, setVisited] = useState<string[]>(initial.visited);
  const [myReviewIds, setMyReviewIds] = useState<string[]>(initial.myReviewIds);
  const [mySpotIds, setMySpotIds] = useState<string[]>(initial.mySpotIds);
  const [avatar, setAvatar] = useState(initial.avatar);
  const [visitedCountries, setVisitedCountries] = useState<string[]>(initial.visitedCountries);
  const [shareDraft, setShareDraft] = useState<ShareDraft>({ country: "FR", city: "", name: "" });
  const [trips, setTrips] = useState<Trip[]>(initial.trips);
  const [editingTripId, setEditingTripId] = useState<string | null>(null);
  const [newTripCountry, setNewTripCountry] = useState("FR");
  const [focusCountry, setFocusCountry] = useState<string | null>(null);
  const [sharedPlaces, setSharedPlaces] = useState<Place[]>([]);
  const [reviewStats, setReviewStats] = useState<Record<string, ReviewStats>>({});
  const [sharedStatus, setSharedStatus] = useState<LoadStatus>("loading");
  const [reloadKey, setReloadKey] = useState(0);
  const [reviewText, setReviewText] = useState("");
  const saved = useMemo(() => Array.from(new Set(Object.values(savedLists).flat())), [savedLists]);
  // "Want to go" = the heart. Older weekend / near-school lists count as want-to-go too.
  const wanted = useMemo(() => Array.from(new Set([...savedLists.want, ...savedLists.weekend, ...savedLists.nearSchool])), [savedLists]);
  const places = useMemo(() => [...sharedPlaces, ...examplePlaces], [sharedPlaces]);

  useEffect(() => {
    saveStoredState({ onboarded, lang, profileName, exchangeSchool, exchangeCity, wishCountries, savedLists, visited, myReviewIds, mySpotIds, visitedCountries, trips, avatar });
  }, [onboarded, lang, profileName, exchangeSchool, exchangeCity, wishCountries, savedLists, visited, myReviewIds, mySpotIds, visitedCountries, trips, avatar]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/spots")
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((data: { spots: SharedSpot[]; reviewStats: Record<string, ReviewStats> }) => {
        if (cancelled) return;
        setSharedPlaces(data.spots.map(sharedSpotToPlace));
        setReviewStats(data.reviewStats);
        setSharedStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setSharedStatus("error");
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

  const toggleVisited = (id: string) => {
    setVisited((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
    setSavedLists((current) => ({
      ...current,
      visited: current.visited.includes(id) ? current.visited.filter((item) => item !== id) : [...current.visited, id],
    }));
  };

  // Going deeper (tab -> place -> review) expands or slides in; coming back reverses it;
  // switching tabs fades. Each page keeps its scroll position for when you come back.
  const navigateTo = (nextPage: Page) => {
    if (nextPage === page) return;
    scrollMemory.current[page] = window.scrollY;
    const from = pageDepth[page];
    const to = pageDepth[nextPage];
    if (from === 0 && to > 0) setReturnTo(page);
    pendingScroll.current = to <= from ? (scrollMemory.current[nextPage] ?? 0) : 0;
    setTransition(to > from ? (nextPage === "detail" ? "expand" : "slide") : to < from ? "back" : "fade");
    setPage(nextPage);
  };

  const goBack = () => navigateTo(page === "review" ? "detail" : returnTo);

  useLayoutEffect(() => {
    window.scrollTo({ top: pendingScroll.current, behavior: "instant" });
  }, [page, selected.id]);

  const openPlace = (place: Place) => {
    setSelected(place);
    navigateTo("detail");
  };

  const handleShared = (spot: SharedSpot) => {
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
    setShareDraft({ country: countryCode, city, name });
    navigateTo("share");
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
      <div className="mx-auto min-h-screen w-full max-w-md overflow-hidden pb-28">
        <div key={page === "detail" ? `detail-${selected.id}` : page} className={onboarded ? `page-${transition}` : undefined}>
          {!onboarded && (
            <OnboardingPage
              lang={lang}
              setLang={setLang}
              profileName={profileName}
              setProfileName={setProfileName}
              exchangeCity={exchangeCity}
              setExchangeCity={setExchangeCity}
              wishCountries={wishCountries}
              setWishCountries={setWishCountries}
              visitedCountries={visitedCountries}
              setVisitedCountries={setVisitedCountries}
              onDone={() => setOnboarded(true)}
            />
          )}
          {onboarded && page === "home" && (
            <DiscoveryPage
              lang={lang}
              setLang={setLang}
              exchangeCity={exchangeCity}
              setExchangeCity={setExchangeCity}
              profileName={profileName}
              onBrowseCountry={(code) => {
                setCountry(code);
                navigateTo("search");
              }}
              sharedPlaces={sharedPlaces}
              allPlaces={places}
              sharedStatus={sharedStatus}
              onRetry={retryShared}
              onShare={openShare}
              wishCountries={wishCountries}
              setWishCountries={setWishCountries}
              onOpenPlace={openPlace}
              onSave={toggleSaved}
              saved={wanted}
              reviewStats={reviewStats}
            />
          )}
          {onboarded && page === "search" && (
            <SearchPage
              lang={lang}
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
            />
          )}
          {onboarded && page === "saved" && (
            <SavedPage
              lang={lang}
              wanted={wanted}
              visited={visited}
              allPlaces={places}
              onOpenPlace={openPlace}
              onSave={toggleSaved}
              reviewStats={reviewStats}
            />
          )}
          {onboarded && page === "detail" && (
            <DetailPage
              key={selected.id}
              lang={lang}
              place={selected}
              saved={wanted.includes(selected.id)}
              visited={visited.includes(selected.id)}
              onSave={() => toggleSaved(selected.id)}
              onToggleVisited={() => toggleVisited(selected.id)}
              setPage={navigateTo}
              onBack={goBack}
            />
          )}
          {onboarded && page === "review" && (
            <ReviewPage
              lang={lang}
              place={selected}
              reviewText={reviewText}
              setReviewText={setReviewText}
              profileName={profileName}
              setProfileName={setProfileName}
              onPublished={handleReviewed}
              setPage={navigateTo}
            />
          )}
          {onboarded && page === "share" && (
            <SharePage
              lang={lang}
              initialDraft={shareDraft}
              profileName={profileName}
              setProfileName={setProfileName}
              onShared={handleShared}
              onBack={goBack}
            />
          )}
          {onboarded && page === "trips" && (
            <TripsPage
              lang={lang}
              trips={trips}
              places={places}
              visitedCountries={visitedCountries}
              setVisitedCountries={setVisitedCountries}
              visitedPlaceIds={visited}
              initialCountry={focusCountry}
              onCountryClosed={() => setFocusCountry(null)}
              onBrowseCountry={(code) => {
                setCountry(code);
                navigateTo("search");
              }}
              onAdd={(countryCode) => openTripEditor(null, countryCode)}
              onEdit={(tripId) => openTripEditor(tripId)}
              onOpenPlace={openPlace}
              onShare={openShare}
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
              visitedCountries={visitedCountries}
              profileName={profileName}
              setProfileName={setProfileName}
              exchangeSchool={exchangeSchool}
              setExchangeSchool={setExchangeSchool}
              profileCity={exchangeCity}
              setProfileCity={setExchangeCity}
              avatar={avatar}
              setAvatar={setAvatar}
              onSignOut={() => onSignOut(lang)}
            />
          )}
        </div>
      </div>
      {onboarded && <BottomNav lang={lang} page={pageDepth[page] === 0 ? page : returnTo} setPage={navigateTo} />}
    </main>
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

function OnboardingPage({
  lang,
  setLang,
  profileName,
  setProfileName,
  exchangeCity,
  setExchangeCity,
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
  exchangeCity: string;
  setExchangeCity: (value: string) => void;
  wishCountries: string[];
  setWishCountries: (value: string[]) => void;
  visitedCountries: string[];
  setVisitedCountries: (value: string[]) => void;
  onDone: () => void;
}) {
  const c = copy[lang];
  const [step, setStep] = useState(0);
  const [stepDirection, setStepDirection] = useState<"forward" | "back">("forward");
  const totalSteps = 4;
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

  return (
    <div className="min-h-screen px-5 pb-8 pt-5">
      <header className="flex items-center justify-between">
        <span className="grid h-11 w-11 place-items-center rounded-full bg-white/90 text-sky-500 shadow-soft">
          <Icon name="travel_explore" />
        </span>
        <LanguageToggle lang={lang} setLang={setLang} />
      </header>
      <section className="mt-8 rounded-[2.2rem] border border-white/70 bg-white/90 p-5 shadow-soft">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-sky-600">EuroTour France</p>
        <div className="mt-3 flex gap-1.5">
          {Array.from({ length: totalSteps }).map((_, index) => (
            <span key={index} className="h-1.5 flex-1 overflow-hidden rounded-full bg-sky-100">
              <span className={`block h-full rounded-full bg-sky-500 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${index <= step ? "translate-x-0" : "-translate-x-full"}`} />
            </span>
          ))}
        </div>
        <div key={`heading-${step}`} className={`onboarding-copy ${stepDirection === "forward" ? "onboarding-copy-forward" : "onboarding-copy-back"}`}>
          <p className="mt-5 text-xs font-bold uppercase tracking-[0.12em] text-slate-400">{c.onboardingStep} {step + 1}/{totalSteps}</p>
          <h1 className="mt-2 text-3xl font-extrabold leading-tight">
            {step === 0 && c.nameQuestion}
            {step === 1 && c.cityQuestion}
            {step === 2 && c.visitedQuestion}
            {step === 3 && c.wishQuestion}
          </h1>
          <p className="mt-3 text-sm leading-6 text-slate-500">{step === 2 ? c.visitedHint : step === 3 ? c.wishHint : c.onboardingSubtitle}</p>
        </div>
        <div key={`step-${step}`} className={`onboarding-step mt-7 min-h-[245px] ${stepDirection === "forward" ? "onboarding-step-forward" : "onboarding-step-back"}`}>
          {step === 0 && (
            <label className="block text-xs font-bold text-slate-500">
              {c.yourName}
              <input className="profile-field mt-3 text-lg" placeholder={c.namePlaceholder} value={profileName} onChange={(event) => setProfileName(event.target.value)} />
            </label>
          )}
          {step === 1 && (
            <div>
              <p className="text-xs font-bold text-slate-500">{c.exchangeCityLabel}</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {cities.map((cityName) => (
                  <button
                    key={cityName}
                    className={`rounded-full px-3 py-3 text-sm font-bold transition duration-300 active:scale-95 ${exchangeCity === cityName ? "bg-sky-500 text-white shadow-blue" : "bg-sky-50/80 text-slate-600 hover:bg-sky-100"}`}
                    onClick={() => setExchangeCity(cityName)}
                  >
                    {localizeCity(cityName, lang)}
                  </button>
                ))}
              </div>
            </div>
          )}
          {step === 2 && <CountryChips lang={lang} selected={visitedCountries} onChange={setVisitedCountries} />}
          {step === 3 && <CountryChips lang={lang} selected={wishCountries} onChange={setWishCountries} />}
        </div>
        <div className="mt-5 grid grid-cols-[0.75fr_1fr] gap-3">
          <button
            className="rounded-full bg-sky-50 py-3 text-sm font-bold text-slate-500 disabled:opacity-40"
            disabled={step === 0}
            onClick={goBack}
          >
            {c.back}
          </button>
          <button className="rounded-full bg-gradient-to-r from-sky-500 to-blue-500 py-3 text-sm font-bold text-white" onClick={goNext}>
            {step === totalSteps - 1 ? c.startExploring : c.next}
          </button>
        </div>
        <button className="mt-3 w-full rounded-full bg-white/70 py-3 text-sm font-bold text-slate-400" onClick={onDone}>
          {c.skipForNow}
        </button>
      </section>
    </div>
  );
}

function DiscoveryPage({
  lang,
  setLang,
  exchangeCity,
  setExchangeCity,
  profileName,
  onBrowseCountry,
  sharedPlaces,
  allPlaces,
  sharedStatus,
  onRetry,
  onShare,
  wishCountries,
  setWishCountries,
  onOpenPlace,
  onSave,
  saved,
  reviewStats,
}: {
  lang: Lang;
  setLang: (lang: Lang) => void;
  exchangeCity: string;
  setExchangeCity: (city: string) => void;
  profileName: string;
  onBrowseCountry: (countryCode: string) => void;
  sharedPlaces: Place[];
  allPlaces: Place[];
  sharedStatus: LoadStatus;
  onRetry: () => void;
  onShare: (countryCode?: CountryCode) => void;
  wishCountries: string[];
  setWishCountries: (codes: string[]) => void;
  onOpenPlace: (place: Place) => void;
  onSave: (id: string) => void;
  saved: string[];
  reviewStats: Record<string, ReviewStats>;
}) {
  const c = copy[lang];
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [showMoreCities, setShowMoreCities] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState(false);
  const primaryCities = ["Aix-en-Provence", "Marseille", "Paris", "Lyon"];
  const moreCities = cities.filter((cityName) => !primaryCities.includes(cityName));

  const selectExchangeCity = (cityName: string) => {
    setExchangeCity(cityName);
    setCityPickerOpen(false);
    setShowMoreCities(false);
    setLocationError(false);
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocationError(true);
      return;
    }

    setIsLocating(true);
    setLocationError(false);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        selectExchangeCity(nearestCity(position.coords.latitude, position.coords.longitude));
        setIsLocating(false);
      },
      () => {
        setIsLocating(false);
        setLocationError(true);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  return (
    <div className="space-y-7 px-5 pt-5">
      <header className="flex items-start justify-between">
        <div className="relative">
          <button
            className="flex items-center gap-0.5 rounded-full bg-white/80 py-1 pl-2 pr-2.5 text-xs font-bold text-slate-500 shadow-soft"
            onClick={() => setCityPickerOpen((open) => !open)}
            aria-label={c.exchangeCity}
            aria-expanded={cityPickerOpen}
          >
            <span className="text-sky-500"><Icon name="location_on" /></span>
            {homeCityLabel(exchangeCity, lang)}
            <Icon name="expand_more" />
          </button>
          <h1 className="mt-3 text-[1.7rem] font-extrabold leading-tight">
            {profileName.trim() ? c.greeting.replace("{name}", profileName.trim()) : c.greetingNoName}
          </h1>
          <p className="mt-0.5 text-sm font-semibold text-slate-500">{c.heroQuestion}</p>
          {cityPickerOpen && (
            <div className="picker-popover absolute left-0 top-9 z-30 w-72 rounded-[1.75rem] border border-white/80 bg-white/95 p-3 shadow-nav backdrop-blur-2xl">
              <div className="grid grid-cols-2 gap-2">
                {primaryCities.map((cityName) => (
                  <button
                    key={cityName}
                    className={`rounded-full px-3 py-2 text-sm font-bold transition duration-300 active:scale-95 ${exchangeCity === cityName ? "bg-sky-50 text-sky-700 shadow-soft" : "bg-slate-50 text-slate-600 hover:bg-sky-50/80"}`}
                    onClick={() => selectExchangeCity(cityName)}
                  >
                    {localizeCity(cityName, lang)}
                  </button>
                ))}
                <button
                  className="col-span-2 flex items-center justify-center gap-1 rounded-full bg-sky-500 px-3 py-2 text-sm font-bold text-white shadow-blue transition duration-300 active:scale-95"
                  onClick={() => setShowMoreCities((show) => !show)}
                >
                  {c.moreCities} <Icon name={showMoreCities ? "expand_less" : "expand_more"} />
                </button>
                {showMoreCities &&
                  moreCities.map((cityName) => (
                    <button
                      key={cityName}
                      className={`rounded-full px-3 py-2 text-sm font-bold transition duration-300 active:scale-95 ${exchangeCity === cityName ? "bg-sky-50 text-sky-700 shadow-soft" : "bg-slate-50 text-slate-600 hover:bg-sky-50/80"}`}
                      onClick={() => selectExchangeCity(cityName)}
                    >
                      {localizeCity(cityName, lang)}
                    </button>
                  ))}
                <button
                  className="col-span-2 flex items-center justify-center gap-1.5 rounded-full bg-slate-900 px-3 py-2.5 text-sm font-bold text-white shadow-soft transition duration-300 active:scale-95 disabled:opacity-60"
                  disabled={isLocating}
                  onClick={useCurrentLocation}
                >
                  <Icon name="my_location" />
                  {isLocating ? c.locating : c.useLocation}
                </button>
                {locationError && <p className="col-span-2 px-2 text-center text-xs font-bold text-rose-500">{c.locationUnavailable}</p>}
              </div>
            </div>
          )}
        </div>
        <LanguageToggle lang={lang} setLang={setLang} />
      </header>

      <WishList
        lang={lang}
        wishCountries={wishCountries}
        setWishCountries={setWishCountries}
        places={allPlaces}
        reviewStats={reviewStats}
        saved={saved}
        onSave={onSave}
        onOpenPlace={onOpenPlace}
      />

      <CountryStrip lang={lang} places={allPlaces} onBrowseCountry={onBrowseCountry} />

      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-1.5 text-lg font-bold">
          {c.latestShared} <span className="text-sky-500"><Icon name="diversity_3" /></span>
        </h2>
        <button
          className="flex items-center gap-1 rounded-full bg-sky-500 px-3 py-1.5 text-xs font-bold text-white transition active:scale-95"
          onClick={() => onShare()}
        >
          <Icon name="add" /> {c.shareShort}
        </button>
      </div>
      {sharedStatus === "loading" ? (
        <LoadingState title={c.loadingPlaces} hint={c.loadingHint} />
      ) : sharedStatus === "error" ? (
        <section className="rounded-[2rem] border border-white/70 bg-white/90 p-6 text-center shadow-soft">
          <p className="text-sm font-bold text-slate-500">{c.loadFailed}</p>
          <button className="mt-3 rounded-full bg-sky-500 px-4 py-2 text-sm font-bold text-white shadow-blue" onClick={onRetry}>
            {c.retry}
          </button>
        </section>
      ) : sharedPlaces.length === 0 ? (
        <section className="rounded-[2rem] border border-white/70 bg-white/90 p-7 text-center shadow-soft">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-sky-50 text-sky-500">
            <Icon name="add_location_alt" />
          </span>
          <h2 className="mt-4 text-lg font-bold">{c.noSharedYet}</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">{c.noSharedYetHint}</p>
          <button className="mt-4 rounded-full bg-sky-500 px-5 py-2.5 text-sm font-bold text-white shadow-blue" onClick={() => onShare()}>
            {c.sharePlace}
          </button>
        </section>
      ) : (
        <div className="space-y-3">
          {sharedPlaces.slice(0, 6).map((place) => (
            <SharePost
              key={place.id}
              lang={lang}
              place={place}
              saved={saved.includes(place.id)}
              reviewLabel={reviewSummary(reviewStats[place.id], lang)}
              onOpen={() => onOpenPlace(place)}
              onSave={() => onSave(place.id)}
            />
          ))}
        </div>
      )}

    </div>
  );
}

function YourTrips({
  lang,
  visitedCountries,
  setVisitedCountries,
  places,
  onShare,
  onOpenPlace,
  onOpenCountry,
}: {
  lang: Lang;
  visitedCountries: string[];
  setVisitedCountries: (codes: string[]) => void;
  places: Place[];
  onShare: (countryCode?: CountryCode) => void;
  onOpenPlace: (place: Place) => void;
  onOpenCountry: (countryCode: string) => void;
}) {
  const c = copy[lang];
  const [picking, setPicking] = useState(false);

  if (picking || visitedCountries.length === 0) {
    return (
      <section className="rounded-[2rem] border border-white/70 bg-white/90 p-5 shadow-soft">
        <h2 className="flex items-center gap-1.5 text-lg font-bold">
          {c.tripsPromptTitle} <span className="text-sky-500"><Icon name="flight_takeoff" /></span>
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
        <h2 className="flex items-center gap-1.5 text-lg font-bold">
          {c.yourTrips} <span className="text-sky-500"><Icon name="flight_takeoff" /></span>
        </h2>
        <button className="flex items-center gap-1 text-sm font-semibold text-sky-600" onClick={() => setPicking(true)}>
          <Icon name="edit" /> {c.editCountries}
        </button>
      </div>
      <div className="-mx-5 -mb-4 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-6 no-scrollbar">
        {countries
          .filter((item) => visitedCountries.includes(item.code))
          .map((item) => {
            const countryPlaces = places.filter((place) => place.country === item.code);
            return (
              <article key={item.code} className="flex w-[72%] max-w-[270px] shrink-0 snap-start flex-col overflow-hidden rounded-[1.8rem] bg-white shadow-soft">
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
                  {countryPlaces.slice(0, 2).map((place) => {
                    const displayPlace = localizePlace(place, lang);
                    return (
                      <button key={place.id} className="flex items-center gap-2 rounded-2xl p-1.5 text-left transition hover:bg-sky-50 active:scale-[0.98]" onClick={() => onOpenPlace(place)}>
                        <PlaceImage place={displayPlace} className="h-10 w-10 shrink-0 rounded-xl object-cover" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-bold">{displayPlace.name}</span>
                          <span className="block truncate text-[11px] text-slate-500">{lang === "zh" && place.nameZh ? place.nameZh : displayPlace.city}</span>
                        </span>
                      </button>
                    );
                  })}
                  <div className="mt-auto flex justify-end pt-1">
                    <button
                      className="grid h-8 w-8 place-items-center rounded-full bg-sky-50 text-sky-600 transition hover:bg-sky-100 active:scale-95"
                      onClick={() => onShare(item.code)}
                      aria-label={`${c.shareFromCountry} · ${item[lang]}`}
                      title={c.shareFromCountry}
                    >
                      <Icon name="add_location_alt" />
                    </button>
                  </div>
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
  NL: { base: "#21468B" },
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
  reviewStats,
  saved,
  onSave,
  onOpenPlace,
}: {
  lang: Lang;
  wishCountries: string[];
  setWishCountries: (codes: string[]) => void;
  places: Place[];
  reviewStats: Record<string, ReviewStats>;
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
      <section className="rounded-[2rem] border border-white/70 bg-white/90 p-5 shadow-soft">
        <h2 className="flex items-center gap-1.5 text-lg font-bold">
          {c.wishPromptTitle} <span className="text-sky-500"><Icon name="explore" /></span>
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
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-1.5 text-lg font-bold">
          {c.wishTitle} <span className="text-sky-500"><Icon name="explore" /></span>
        </h2>
        <button className="flex items-center gap-1 text-sm font-semibold text-sky-600" onClick={() => setPicking(true)}>
          <Icon name="edit" /> {c.editCountries}
        </button>
      </div>
      <div className="-mx-5 flex gap-1.5 overflow-x-auto px-5 no-scrollbar">
        {["all", ...countries.filter((item) => wishCountries.includes(item.code)).map((item) => item.code)].map((code) => {
          const active = tabCountry === code;
          return (
            <button
              key={code}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition active:scale-95 ${active ? "bg-slate-900 text-white" : "bg-white/80 text-slate-600 shadow-soft"}`}
              onClick={() => setActiveCountry(code)}
              aria-pressed={active}
            >
              {code !== "all" && <Flag code={code} className="h-3 w-3" round />}
              {code === "all" ? c.allTab : countryName(code, lang)}
            </button>
          );
        })}
      </div>
      {wishPlaces.length === 0 ? (
        <p className="rounded-[1.7rem] border border-white/70 bg-white/90 p-4 text-sm font-semibold text-slate-500 shadow-soft">{c.wishEmpty}</p>
      ) : (
        <div className="-mx-5 -mb-4 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-6 no-scrollbar">
          {wishPlaces.slice(0, 10).map((place) => (
            <FeatureCard
              key={place.id}
              lang={lang}
              place={place}
              saved={saved.includes(place.id)}
              reviewLabel={reviewSummary(reviewStats[place.id], lang)}
              onOpen={() => onOpenPlace(place)}
              onSave={() => onSave(place.id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

// Magazine-style card: the photo fills the card and the text sits on a dark gradient.
function FeatureCard({
  lang,
  place,
  saved,
  reviewLabel,
  onOpen,
  onSave,
}: {
  lang: Lang;
  place: Place;
  saved: boolean;
  reviewLabel: string;
  onOpen: () => void;
  onSave: () => void;
}) {
  const displayPlace = localizePlace(place, lang);
  return (
    <article className="relative h-[340px] w-[84%] max-w-[330px] shrink-0 snap-start overflow-hidden rounded-[2rem] bg-slate-200 shadow-soft">
      <button className="absolute inset-0 text-left" onClick={onOpen} aria-label={displayPlace.name}>
        <PlaceImage place={displayPlace} className="h-full w-full object-cover" />
        <span className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-900/15 to-transparent" />
        <span className="absolute left-4 top-4 rounded-full bg-white/25 px-3 py-1 text-xs font-bold text-white backdrop-blur-md">
          {filterCopy[lang][place.category]}
        </span>
        <span className="absolute inset-x-5 bottom-5 text-white">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-white/85">
            <Flag code={place.country} className="h-3 w-3 ring-white/40" round />
            {displayPlace.city} · {countryName(place.country, lang)}
          </span>
          <span className="mt-1.5 block text-2xl font-extrabold leading-tight">{displayPlace.name}</span>
          {lang === "zh" && place.nameZh && <span className="mt-0.5 block text-sm font-semibold text-white/80">{place.nameZh}</span>}
          <span className="mt-2 block text-xs font-semibold text-white/70">{reviewLabel}</span>
        </span>
      </button>
      <button
        className={`absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/90 ${saved ? "text-rose-500" : "text-slate-500"}`}
        onClick={onSave}
        aria-label="Save"
      >
        <Icon name="favorite" filled={saved} />
      </button>
    </article>
  );
}

// Round flags for countries that have places; tapping one opens search for that country.
function CountryStrip({ lang, places, onBrowseCountry }: { lang: Lang; places: Place[]; onBrowseCountry: (code: string) => void }) {
  const c = copy[lang];
  const ordered = [
    ...countries.filter((item) => popularCountries.includes(item.code)),
    ...countries.filter((item) => !popularCountries.includes(item.code)),
  ].filter((item) => places.some((place) => place.country === item.code));
  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-1.5 text-lg font-bold">
        {c.exploreByCountry} <span className="text-sky-500"><Icon name="public" /></span>
      </h2>
      <div className="-mx-5 flex gap-4 overflow-x-auto px-5 pb-1 no-scrollbar">
        {ordered.map((item) => (
          <button key={item.code} className="flex w-14 shrink-0 flex-col items-center gap-1.5 transition active:scale-95" onClick={() => onBrowseCountry(item.code)}>
            <span className="grid h-14 w-14 place-items-center rounded-full bg-white shadow-soft">
              <Flag code={item.code} className="h-11 w-11" round />
            </span>
            <span className="w-full truncate text-center text-[11px] font-bold text-slate-600">{item[lang]}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

// A student's share shown as a post: who, when, what they said, then the place.
function SharePost({
  lang,
  place,
  saved,
  reviewLabel,
  onOpen,
  onSave,
}: {
  lang: Lang;
  place: Place;
  saved: boolean;
  reviewLabel: string;
  onOpen: () => void;
  onSave: () => void;
}) {
  const displayPlace = localizePlace(place, lang);
  const author = place.author ?? "";
  // A stable color per author so the same person always looks the same.
  const hue = [...author].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360;
  return (
    <article className="rounded-[1.75rem] border border-white/70 bg-white/95 p-4 shadow-soft">
      <div className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-extrabold text-white" style={{ background: `hsl(${hue} 70% 55%)` }}>
          {author.trim().slice(0, 1).toUpperCase() || "?"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-slate-800">{author}</p>
          {place.createdAt && <p className="text-[11px] font-semibold text-slate-400">{timeAgo(place.createdAt, lang)}</p>}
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
          <span className="line-clamp-3 text-sm leading-6 text-slate-700">“{displayPlace.summary}”</span>
          <span className="mt-2 flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <Flag code={place.country} className="h-3 w-3" round />
            <span className="truncate">{displayPlace.name}</span>
          </span>
          <span className="mt-0.5 block truncate pl-[18px] text-[11px] font-semibold text-slate-400">
            {placeSubtitle(displayPlace, lang)} · {reviewLabel}
          </span>
        </span>
        <PlaceImage place={displayPlace} className="h-24 w-24 shrink-0 rounded-2xl object-cover" />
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
}) {
  const c = copy[lang];
  const allCountryOptions = ["All", ...countryOptions];
  const [expandedCountries, setExpandedCountries] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [visibleCount, setVisibleCount] = useState(searchPageSize);
  const visibleCountries = expandedCountries ? allCountryOptions : allCountryOptions.slice(0, 2);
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
  return (
    <div className="space-y-5 px-5 pt-5">
      <SearchBox placeholder={c.searchPlaceholder} value={searchQuery} onChange={setSearchQuery} onClear={() => setSearchQuery("")} />
      <section className="rounded-[1.35rem] border border-white/70 bg-white/70 p-2 shadow-soft backdrop-blur">
        <div className="grid grid-cols-3 gap-1.5">
          {visibleCountries.map((item) => (
            <button
              key={item}
              className={`truncate rounded-full px-2.5 py-1.5 text-xs font-bold transition duration-300 active:scale-95 ${country === item ? "bg-sky-100 text-sky-700 shadow-soft" : "bg-white/75 text-slate-600 hover:bg-sky-50"}`}
              onClick={() => setCountry(item)}
            >
              {item === "All" ? c.allCountries : countryName(item, lang)}
            </button>
          ))}
          {allCountryOptions.length > 2 && (
            <button
              className="flex items-center justify-center gap-0.5 rounded-full bg-white/75 px-2.5 py-1.5 text-xs font-bold text-slate-600 transition duration-300 active:scale-95 hover:bg-sky-50"
              onClick={() => setExpandedCountries((expanded) => !expanded)}
            >
              {c.moreCities} <Icon name={expandedCountries ? "expand_less" : "expand_more"} />
            </button>
          )}
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {searchFilters.map((filter) => (
            <button
              key={filter}
              className={`truncate rounded-full px-2 py-1.5 text-xs font-bold transition duration-300 active:scale-95 ${activeFilter === filter ? "bg-sky-500 text-white" : "bg-white/75 text-slate-500 hover:bg-sky-50"}`}
              onClick={() => setActiveFilter(filter)}
              aria-pressed={activeFilter === filter}
            >
              {filterCopy[lang][filter]}
            </button>
          ))}
        </div>
      </section>
      <section className="rounded-[2rem] border border-white/70 bg-white/80 p-4 shadow-soft backdrop-blur">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">{country === "All" ? c.allCountries : countryName(country, lang)} {c.results}</h2>
          <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-sky-600">{places.length} {c.spots}</span>
        </div>
        {isLoading ? (
          <LoadingState title={c.loadingPlaces} hint={c.loadingHint} />
        ) : places.length === 0 ? (
          <EmptyState icon="travel_explore" title={c.noResults} hint={c.noResultsHint} />
        ) : (
          <div className="space-y-3">
            {places.slice(0, visibleCount).map((place) => (
            <div
              role="button"
              tabIndex={0}
              key={place.id}
              className="flex w-full gap-3 rounded-3xl bg-sky-50/70 p-2 text-left transition active:scale-[.99]"
              onClick={() => onOpenPlace(place)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") onOpenPlace(place);
              }}
            >
              <PlaceImage place={place} className="h-24 w-24 rounded-2xl object-cover" />
              <span className="min-w-0 flex-1 py-1">
                <span className="block truncate text-base font-bold">{localizePlace(place, lang).name}</span>
                <span className="block truncate text-xs font-semibold text-slate-400">{placeSubtitle(localizePlace(place, lang), lang)}</span>
                <span className="mt-1 line-clamp-2 text-sm text-slate-500">{localizePlace(place, lang).summary}</span>
                <span className="mt-2 flex items-center justify-between">
                  <span className="rounded-full bg-white px-2 py-1 text-[11px] font-bold text-sky-600">{filterCopy[lang][place.category]}</span>
                  <button
                    aria-label="Save place"
                    className={`grid h-8 w-8 place-items-center rounded-full bg-white ${saved.includes(place.id) ? "text-rose-500" : "text-slate-400"}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onSave(place.id);
                    }}
                  >
                    <Icon name="favorite" filled={saved.includes(place.id)} />
                  </button>
                </span>
              </span>
            </div>
            ))}
            {(places.length > visibleCount || visibleCount > searchPageSize) && (
              <div className="flex justify-center gap-2 pt-1">
                {places.length > visibleCount && (
                  <button
                    className="flex items-center gap-1 rounded-full bg-sky-500 px-4 py-2 text-xs font-bold text-white transition active:scale-95"
                    onClick={() => setVisibleCount((count) => count + searchPageSize)}
                  >
                    {c.showMoreResults.replace("{n}", String(places.length - visibleCount))} <Icon name="expand_more" />
                  </button>
                )}
                {visibleCount > searchPageSize && (
                  <button
                    className="flex items-center gap-1 rounded-full bg-sky-50 px-4 py-2 text-xs font-bold text-sky-700 transition active:scale-95"
                    onClick={() => setVisibleCount(searchPageSize)}
                  >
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

function DetailPage({
  lang,
  place,
  saved,
  visited,
  onSave,
  onToggleVisited,
  setPage,
  onBack,
}: {
  lang: Lang;
  place: Place;
  saved: boolean;
  visited: boolean;
  onSave: () => void;
  onToggleVisited: () => void;
  setPage: (page: Page) => void;
  onBack: () => void;
}) {
  const c = copy[lang];
  const displayPlace = localizePlace(place, lang);
  const isExample = place.source === "example";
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
  const aspectAverages = averageAspects(reviews);
  const ratedReviews = reviews.filter((review) => review.rating !== null);
  const detailStats: ReviewStats = {
    count: reviews.length,
    rating: ratedReviews.length ? Math.round((ratedReviews.reduce((sum, review) => sum + (review.rating ?? 0), 0) / ratedReviews.length) * 10) / 10 : null,
    aspects: aspectAverages,
  };
  return (
    <div className="pb-6">
      <section className="relative h-[360px] overflow-hidden rounded-b-[2.5rem]">
        <PlaceImage place={displayPlace} className="h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-900/35 via-transparent to-slate-950/75" />
        <div className="absolute left-5 right-5 top-5 flex items-center justify-between">
          <button className="glass-icon" onClick={onBack} aria-label="Back">
            <Icon name="arrow_back_ios_new" />
          </button>
          <button className={`glass-icon ${saved ? "text-rose-500" : "text-slate-700"}`} onClick={() => onSave()} aria-label="Save">
            <Icon name="favorite" filled={saved} />
          </button>
        </div>
        <div className="absolute bottom-6 left-5 right-5 text-white">
          <h1 className="text-3xl font-bold leading-tight">{displayPlace.name}</h1>
          <p className="mt-1 text-sm font-semibold text-sky-50">{placeSubtitle(displayPlace, lang)}</p>
          {reviewsStatus === "ready" && <p className="mt-1 text-xs font-semibold text-white/80">{reviewSummary(detailStats, lang)}</p>}
        </div>
      </section>
      <div className="space-y-5 px-5 pt-5">
        {isExample ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-amber-50 px-4 py-2.5">
            <p className="flex items-center gap-1.5 text-xs font-bold text-amber-700">
              <Icon name="info" /> {c.exampleBadge}
            </p>
            {place.imageCredit && (
              <a
                className="shrink-0 text-[11px] font-semibold text-amber-700/80 underline"
                href={place.imageCredit}
                target="_blank"
                rel="noreferrer"
              >
                {c.photoCredit}
              </a>
            )}
          </div>
        ) : (
          <p className="flex items-center gap-1.5 px-1 text-xs font-semibold text-slate-500">
            <Icon name="person" /> {c.sharedBy} {place.author}
            {place.createdAt ? ` · ${formatDate(place.createdAt, lang)}` : ""}
            {place.visitedMonth ? ` · ${c.visitedIn} ${place.visitedMonth}` : ""}
            {place.imageCredit && (
              <a
                className="ml-auto shrink-0 text-[11px] underline"
                href={place.imageCredit}
                target="_blank"
                rel="noreferrer"
              >
                {c.photoCredit}
              </a>
            )}
          </p>
        )}
        <section className="rounded-[2rem] border border-white/70 bg-white/90 p-5 shadow-soft">
          <h2 className="mb-2 text-lg font-bold">{c.whyGo}</h2>
          <p className="whitespace-pre-line text-sm leading-6 text-slate-600">{displayPlace.summary}</p>
          {displayPlace.tip && <p className="mt-3 rounded-2xl bg-sky-50 p-3 text-sm font-semibold text-sky-700">{displayPlace.tip}</p>}
        </section>
        <section className="grid gap-3">
          {/* Same layout as the info rows below so the sizes line up. */}
          <div className="flex items-center gap-3 rounded-3xl border border-white/70 bg-white/90 p-4 shadow-soft">
            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${visited ? "bg-sky-500 text-white" : "bg-sky-50 text-sky-500"}`}>
              <Icon name={visited ? "where_to_vote" : "add_location_alt"} filled={visited} />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-bold">{visited ? c.checkedIn : c.checkIn}</h3>
              <p className="text-sm text-slate-500">{c.checkInHint}</p>
            </div>
            <button
              className={`shrink-0 rounded-full px-3 py-2 text-xs font-bold transition active:scale-95 ${visited ? "bg-sky-50 text-sky-700" : "bg-sky-500 text-white"}`}
              onClick={onToggleVisited}
            >
              {visited ? c.checkedIn : c.checkIn}
            </button>
          </div>
          <InfoRow
            icon="pin_drop"
            title={c.address}
            value={displayPlace.address || `${displayPlace.city}, ${displayPlace.area}`}
            action={c.openMap}
            actionHref={googleMapsSearchUrl(place)}
          />
          {displayPlace.hours && <InfoRow icon="schedule" title={c.openingHours} value={displayPlace.hours} />}
        </section>
        {ratedReviews.length > 0 && (
          <section className="rounded-[2rem] border border-white/70 bg-white/90 p-4 shadow-soft">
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
        {reviewsStatus === "loading" ? (
          <p className="px-1 text-sm font-semibold text-slate-400">{c.loadingReviews}</p>
        ) : reviewsStatus === "error" ? (
          <section className="rounded-[2rem] border border-white/70 bg-white/90 p-5 text-center shadow-soft">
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
        ) : reviews.length === 0 ? (
          <EmptyState icon="rate_review" title={c.noReviewsYet} hint={c.beFirstReview} />
        ) : (
          <div className="space-y-3">
            {reviews.map((review) => (
              <Comment
                key={review.id}
                name={review.author}
                school={formatDate(review.createdAt, lang)}
                rating={review.rating}
                text={review.text}
                tags={review.tags.map((tag) => c.reviewTags[tag])}
              />
            ))}
          </div>
        )}
        <button
          className="sticky bottom-24 flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-sky-500 to-blue-500 py-4 font-bold text-white shadow-blue"
          onClick={() => setPage("review")}
        >
          <Icon name="rate_review" /> {c.writeReview}
        </button>
      </div>
    </div>
  );
}

function SavedPage({
  lang,
  wanted,
  visited,
  allPlaces,
  onOpenPlace,
  onSave,
  reviewStats,
}: {
  lang: Lang;
  wanted: string[];
  visited: string[];
  allPlaces: Place[];
  onOpenPlace: (place: Place) => void;
  onSave: (id: string) => void;
  reviewStats: Record<string, ReviewStats>;
}) {
  const c = copy[lang];
  const [activeList, setActiveList] = useState<"want" | "visited">("want");
  const listTabs: { id: "want" | "visited"; label: string; icon: string; count: number }[] = [
    { id: "want", label: c.wantToGo, icon: "favorite", count: wanted.length },
    { id: "visited", label: c.beenThere, icon: "where_to_vote", count: visited.length },
  ];
  const activeIds = activeList === "want" ? wanted : visited;
  const savedPlaces = allPlaces.filter((place) => activeIds.includes(place.id));
  return (
    <div className="space-y-5 px-5 pt-5">
      <section className="relative overflow-hidden rounded-[2rem] border border-white/70 bg-white/90 p-5 shadow-soft">
        <div className="absolute -right-8 -top-8 h-28 w-28 rounded-full bg-sky-200/60 blur-2xl" />
        <div className="relative flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.12em] text-sky-600">{c.navSaved}</p>
            <h1 className="mt-1 text-2xl font-bold">{c.savedList}</h1>
            <p className="mt-1 text-sm text-slate-500">{c.savedListHint}</p>
          </div>
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-sky-50 text-sky-500">
            <Icon name="bookmark_heart" filled />
          </span>
        </div>
      </section>
      <div className="grid grid-cols-2 gap-1 rounded-full bg-white/80 p-1 shadow-soft">
        {listTabs.map((tab) => (
          <button
            key={tab.id}
            className={`flex items-center justify-center gap-1.5 rounded-full py-2.5 text-sm font-bold transition duration-300 ${activeList === tab.id ? "bg-sky-500 text-white" : "text-slate-500"}`}
            onClick={() => setActiveList(tab.id)}
            aria-pressed={activeList === tab.id}
          >
            <Icon name={tab.icon} filled={activeList === tab.id} />
            {tab.label} · {tab.count}
          </button>
        ))}
      </div>

      {savedPlaces.length === 0 ? (
        <EmptyState
          icon={activeList === "want" ? "bookmark_add" : "where_to_vote"}
          title={activeList === "want" ? c.emptySaved : c.emptyVisited}
          hint={activeList === "want" ? c.emptySavedHint : c.emptyVisitedHint}
        />
      ) : (
        <section className="space-y-3">
          {savedPlaces.map((place) => {
            const displayPlace = localizePlace(place, lang);
            return (
              <div
                key={place.id}
                className="flex cursor-pointer gap-3 rounded-[1.7rem] border border-white/70 bg-white/90 p-2 shadow-soft"
                role="button"
                tabIndex={0}
                onClick={() => onOpenPlace(place)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") onOpenPlace(place);
                }}
              >
                <PlaceImage place={place} className="h-28 w-28 rounded-[1.35rem] object-cover" />
                <div className="min-w-0 flex-1 py-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="truncate text-lg font-bold">{displayPlace.name}</h2>
                      <p className="mt-1 truncate text-sm text-slate-500">{placeSubtitle(displayPlace, lang)}</p>
                    </div>
                    <button
                      aria-label={c.navSaved}
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sky-50 ${wanted.includes(place.id) ? "text-rose-500" : "text-slate-400"}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onSave(place.id);
                      }}
                    >
                      <Icon name="favorite" filled={wanted.includes(place.id)} />
                    </button>
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm leading-5 text-slate-600">{displayPlace.summary}</p>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="rounded-full bg-sky-50 px-2 py-1 text-xs font-bold text-sky-600">{filterCopy[lang][place.category]}</span>
                    <span className="flex items-center gap-1 text-xs font-bold text-slate-400">
                      <Icon name="rate_review" /> {reviewSummary(reviewStats[place.id], lang)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}

function publishErrorMessage(error: string, lang: Lang) {
  const c = copy[lang];
  if (error === "rate_limited") return c.errorRateLimited;
  if (error === "rating") return c.ratingRequired;
  if (["missing", "country", "category", "placeId"].includes(error)) return c.errorMissing;
  return c.errorGeneric;
}

function ReviewPage({
  lang,
  place,
  reviewText,
  setReviewText,
  profileName,
  setProfileName,
  onPublished,
  setPage,
}: {
  lang: Lang;
  place: Place;
  reviewText: string;
  setReviewText: (value: string) => void;
  profileName: string;
  setProfileName: (value: string) => void;
  onPublished: (review: SharedReview) => void;
  setPage: (page: Page) => void;
}) {
  const c = copy[lang];
  const displayPlace = localizePlace(place, lang);
  const [selectedTags, setSelectedTags] = useState<ReviewTag[]>([]);
  const [ratings, setRatings] = useState<AspectRatings>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const aspects = placeAspects(place);
  const allRated = aspects.every((aspect) => ratings[aspect] !== undefined);
  const canPublish = allRated && reviewText.trim().length >= limits.reviewMin && profileName.trim().length > 0 && !submitting;
  const toggleTag = (tag: ReviewTag) => {
    setSelectedTags((current) => (current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag]));
  };
  const publish = async () => {
    setSubmitting(true);
    setError("");
    const result = await postJson<{ review: SharedReview }>("/api/reviews", {
      placeId: place.id,
      aspects: ratings,
      text: reviewText,
      tags: selectedTags,
      author: profileName,
    });
    setSubmitting(false);
    if (!result.ok) {
      setError(publishErrorMessage(result.error, lang));
      return;
    }
    onPublished(result.data.review);
    setPage("detail");
  };
  return (
    <div className="space-y-5 px-5 pt-5">
      <BackHeader title={c.writeReviewTitle} onBack={() => setPage("detail")} />
      <section className="flex gap-3 rounded-[2rem] border border-white/70 bg-white/85 p-3 shadow-soft">
        <PlaceImage place={displayPlace} className="h-20 w-20 shrink-0 rounded-3xl object-cover" />
        <div className="min-w-0 py-1">
          <h1 className="truncate text-lg font-bold">{displayPlace.name}</h1>
          <p className="truncate text-sm text-slate-500">{placeSubtitle(displayPlace, lang)}</p>
          <p className="mt-2 rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-sky-600">{c.realTip}</p>
        </div>
      </section>
      <section className="rounded-[2rem] border border-white/70 bg-white/90 p-4 shadow-soft">
        <h2 className="text-sm font-bold text-slate-700">{c.yourRating} *</h2>
        <div className="mt-3 space-y-3">
          {aspects.map((aspect) => (
            <StarInput
              key={aspect}
              label={c.aspects[aspect]}
              hint={c.aspectHints[aspect]}
              value={ratings[aspect] ?? 0}
              onChange={(score) => setRatings((current) => ({ ...current, [aspect]: score }))}
            />
          ))}
        </div>
      </section>
      <section className="rounded-[2rem] border border-white/70 bg-white/90 p-4 shadow-soft">
        <label className="text-sm font-bold text-slate-700" htmlFor="review">
          {c.yourExperience}
        </label>
        <textarea
          id="review"
          className="mt-3 min-h-40 w-full resize-none rounded-3xl border border-sky-100 bg-sky-50/60 p-4 text-sm outline-none focus:border-sky-300"
          maxLength={limits.review}
          placeholder={c.reviewPlaceholder}
          value={reviewText}
          onChange={(event) => setReviewText(event.target.value)}
        />
        <div className="mt-2 text-right text-xs font-semibold text-slate-400">{reviewText.length}/{limits.review}</div>
      </section>
      <section className="rounded-[2rem] border border-white/70 bg-white/90 p-4 shadow-soft">
        <h2 className="text-sm font-bold text-slate-700">{c.addTags}</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {reviewTags.map((tag) => {
            const active = selectedTags.includes(tag);
            return (
              <button
                key={tag}
                className={`flex items-center gap-1 rounded-full border px-3 py-2 text-xs font-bold transition active:scale-95 ${active ? "border-sky-500 bg-sky-500 text-white shadow-blue" : "border-sky-100 bg-sky-50 text-sky-700"}`}
                onClick={() => toggleTag(tag)}
                aria-pressed={active}
              >
                {c.reviewTags[tag]}
              </button>
            );
          })}
        </div>
        <div className="mt-4 flex items-center gap-2 rounded-3xl border border-dashed border-sky-200 bg-sky-50/60 px-4 py-3 text-xs font-bold text-slate-400">
          <Icon name="add_photo_alternate" /> {c.photosComingSoon}
        </div>
      </section>
      <section className="rounded-[2rem] border border-white/70 bg-white/90 p-4 shadow-soft">
        <label className="block text-xs font-bold text-slate-500">
          {c.nickname} *
          <input
            className="profile-field"
            maxLength={limits.nickname}
            placeholder={c.namePlaceholder}
            value={profileName}
            onChange={(event) => setProfileName(event.target.value)}
          />
        </label>
      </section>
      <p className="px-1 text-xs font-semibold leading-5 text-slate-500">{c.publicNotice}</p>
      {!allRated && <p className="px-1 text-xs font-bold text-amber-600">{c.ratingRequired}</p>}
      {error && <p className="px-1 text-sm font-bold text-rose-500" role="alert">{error}</p>}
      <button
        className="w-full rounded-full bg-gradient-to-r from-sky-500 to-blue-500 py-4 font-bold text-white shadow-blue disabled:opacity-50"
        disabled={!canPublish}
        onClick={publish}
      >
        {submitting ? c.publishing : c.publish}
      </button>
    </div>
  );
}

function SharePage({
  lang,
  initialDraft,
  profileName,
  setProfileName,
  onShared,
  onBack,
}: {
  lang: Lang;
  initialDraft: ShareDraft;
  profileName: string;
  setProfileName: (value: string) => void;
  onShared: (spot: SharedSpot) => void;
  onBack: () => void;
}) {
  const c = copy[lang];
  const [countryCode, setCountryCode] = useState<CountryCode>(initialDraft.country);
  const [city, setCity] = useState(initialDraft.city);
  const [name, setName] = useState(initialDraft.name);
  const [nameZh, setNameZh] = useState("");
  const [category, setCategory] = useState<SpotCategory | "">("");
  const [tip, setTip] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const canPublish =
    city.trim().length > 0 &&
    name.trim().length > 0 &&
    category !== "" &&
    tip.trim().length >= limits.tipMin &&
    profileName.trim().length > 0 &&
    !submitting;

  const publish = async () => {
    setSubmitting(true);
    setError("");
    const result = await postJson<{ spot: SharedSpot }>("/api/spots", {
      country: countryCode,
      city,
      name,
      nameZh,
      category,
      tip,
      author: profileName,
    });
    setSubmitting(false);
    if (!result.ok) {
      setError(publishErrorMessage(result.error, lang));
      return;
    }
    onShared(result.data.spot);
  };

  return (
    <div className="space-y-5 px-5 pt-5">
      <BackHeader title={c.sharePlaceTitle} onBack={onBack} />
      <p className="px-1 text-sm leading-6 text-slate-500">{c.shareIntro}</p>
      <section className="space-y-4 rounded-[2rem] border border-white/70 bg-white/90 p-4 shadow-soft">
        <CountryField lang={lang} label={`${c.country} *`} value={countryCode} onChange={setCountryCode} />
        <label className="block text-xs font-bold text-slate-500">
          {c.city} *
          <input className="profile-field" maxLength={limits.city} placeholder={c.cityPlaceholder} value={city} onChange={(event) => setCity(event.target.value)} />
        </label>
        <label className="block text-xs font-bold text-slate-500">
          {c.placeName} *
          <input className="profile-field" maxLength={limits.name} placeholder={c.placeNamePlaceholder} value={name} onChange={(event) => setName(event.target.value)} />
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
        <div>
          <p className="text-xs font-bold text-slate-500">{c.category} *</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {spotCategories.map((item) => (
              <button
                key={item}
                className={`rounded-full px-3 py-2 text-xs font-bold transition active:scale-95 ${category === item ? "bg-sky-500 text-white shadow-blue" : "bg-sky-50 text-sky-700"}`}
                onClick={() => setCategory(item)}
                aria-pressed={category === item}
              >
                {filterCopy[lang][item]}
              </button>
            ))}
          </div>
        </div>
        <label className="block text-xs font-bold text-slate-500">
          {c.yourTip} *
          <textarea
            className="mt-2 min-h-32 w-full resize-none rounded-3xl border border-sky-100 bg-sky-50/60 p-4 text-sm font-normal text-slate-900 outline-none focus:border-sky-300"
            maxLength={limits.tip}
            placeholder={c.tipPlaceholder}
            value={tip}
            onChange={(event) => setTip(event.target.value)}
          />
          <span className="mt-1 block text-right font-semibold text-slate-400">{tip.length}/{limits.tip}</span>
        </label>
      </section>
      <section className="rounded-[2rem] border border-white/70 bg-white/90 p-4 shadow-soft">
        <label className="block text-xs font-bold text-slate-500">
          {c.nickname} *
          <input
            className="profile-field"
            maxLength={limits.nickname}
            placeholder={c.namePlaceholder}
            value={profileName}
            onChange={(event) => setProfileName(event.target.value)}
          />
        </label>
      </section>
      <p className="px-1 text-xs font-semibold leading-5 text-slate-500">{c.publicNotice}</p>
      {error && <p className="px-1 text-sm font-bold text-rose-500" role="alert">{error}</p>}
      <button
        className="w-full rounded-full bg-gradient-to-r from-sky-500 to-blue-500 py-4 font-bold text-white shadow-blue disabled:opacity-50"
        disabled={!canPublish}
        onClick={publish}
      >
        {submitting ? c.publishing : c.publishSpot}
      </button>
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

function EuropeMap({
  lang,
  visitedCountries,
  setVisitedCountries,
  trips,
}: {
  lang: Lang;
  visitedCountries: string[];
  setVisitedCountries: (codes: string[]) => void;
  trips: Trip[];
}) {
  const c = copy[lang];
  const [hover, setHover] = useState<{ code: string; x: number; y: number } | null>(null);
  const toggle = (code: string) =>
    setVisitedCountries(visitedCountries.includes(code) ? visitedCountries.filter((item) => item !== code) : [...visitedCountries, code]);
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
  const fillFor = (code: string) => (visitedCountries.includes(code) ? (flagColors[code] ?? defaultFlag).base : "#dbeafe");
  const interactive = (code: string) => ({
    role: "button",
    tabIndex: 0,
    "aria-label": countryName(code, lang),
    "aria-pressed": visitedCountries.includes(code),
    className: "cursor-pointer outline-none transition-[fill] duration-300 hover:opacity-80 focus-visible:opacity-70",
    onClick: (event: React.MouseEvent<SVGElement>) => {
      toggle(code);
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
    <section className="rounded-[2rem] border border-white/70 bg-white/90 p-4 shadow-soft">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-bold">{c.europeMap}</h2>
        <span className="text-sm font-bold text-slate-400">
          {c.litCount.replace("{n}", String(visitedCountries.length)).replace("{total}", String(countries.length))}
        </span>
      </div>
      <p className="mt-1 text-xs font-semibold text-slate-400">{c.europeMapHint}</p>
      <div className="relative mt-3">
      <svg className="w-full overflow-hidden rounded-[1.25rem] bg-sky-50/60" viewBox={europeMapViewBox} role="group" aria-label={c.europeMap}>
        {europeMapShapes.map((shape, index) =>
          shape.code ? (
            <path key={shape.code} d={shape.d} fill={fillFor(shape.code)} stroke="#ffffff" strokeWidth={1.5} strokeLinejoin="round" {...interactive(shape.code)} />
          ) : (
            <path key={`n${index}`} d={shape.d} fill="#eef2f7" stroke="#ffffff" strokeWidth={1.5} strokeLinejoin="round" aria-hidden="true" />
          ),
        )}
        {microstateDots.map((dot) => {
          const point = projectToMap(dot.lon, dot.lat);
          return <circle key={dot.code} cx={point.x} cy={point.y} r={7} fill={fillFor(dot.code)} stroke="#ffffff" strokeWidth={2} {...interactive(dot.code)} />;
        })}
      </svg>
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
  onClose,
  onAddTrip,
  onEditTrip,
  onOpenPlace,
  onShare,
  onBrowse,
}: {
  lang: Lang;
  code: string;
  trips: Trip[];
  places: Place[];
  visitedPlaceIds: string[];
  onClose: () => void;
  onAddTrip: () => void;
  onEditTrip: (tripId: string) => void;
  onOpenPlace: (place: Place) => void;
  onShare: () => void;
  onBrowse: () => void;
}) {
  const c = copy[lang];
  const checkedIn = places.filter((place) => visitedPlaceIds.includes(place.id));
  const cityNames = Array.from(
    new Set([
      ...trips.map((trip) => trip.city.trim()).filter(Boolean).map((city) => localizeCity(city, lang)),
      ...checkedIn.map((place) => localizePlace(place, lang).city),
    ]),
  );
  const stats = [
    { value: cityNames.length, label: c.statCities },
    { value: trips.length, label: c.statJournal },
    { value: checkedIn.length, label: c.statCheckIns },
  ];
  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-[#eef6ff]" role="dialog" aria-modal="true" aria-label={countryName(code, lang)}>
      <div className="sheet-up mx-auto min-h-full w-full max-w-md pb-12">
        <header className="relative px-5 pb-12 pt-5 text-white" style={flagHeader(code)}>
          <button className="grid h-10 w-10 place-items-center rounded-full bg-white/20 backdrop-blur" onClick={onClose} aria-label={c.close}>
            <Icon name="arrow_back_ios_new" />
          </button>
          <div className="mt-6 flex items-center gap-4">
            <Flag code={code} className="h-16 w-16 ring-4 ring-white/40" round />
            <div>
              <h1 className="text-3xl font-extrabold">{countryName(code, lang)}</h1>
              <p className="mt-1 text-sm font-semibold text-white/80">{cityNames.length > 0 ? cityNames.slice(0, 4).join(lang === "zh" ? "、" : ", ") : c.litUp}</p>
            </div>
          </div>
          <span className="absolute inset-x-0 bottom-0">
            <FlagBand code={code} />
          </span>
        </header>
        <div className="relative -mt-6 space-y-6 px-5">
          <div className="grid grid-cols-3 divide-x divide-slate-100 rounded-[1.5rem] bg-white py-3 text-center shadow-soft">
            {stats.map((stat) => (
              <div key={stat.label}>
                <div className="text-xl font-extrabold text-slate-800">{stat.value}</div>
                <div className="text-[11px] font-bold text-slate-400">{stat.label}</div>
              </div>
            ))}
          </div>

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">{c.myFootprints}</h2>
              <button className="flex items-center gap-1 text-sm font-bold text-sky-600" onClick={onAddTrip}>
                <Icon name="add" /> {c.addTrip}
              </button>
            </div>
            {trips.length === 0 ? (
              <p className="rounded-[1.5rem] bg-white/90 p-4 text-sm font-semibold text-slate-500 shadow-soft">{c.noTripsHere}</p>
            ) : (
              trips.map((trip) => (
                <button key={trip.id} className="block w-full rounded-[1.5rem] bg-white p-4 text-left shadow-soft transition active:scale-[0.99]" onClick={() => onEditTrip(trip.id)}>
                  <span className="flex items-center justify-between text-sm font-bold text-slate-800">
                    <span>
                      {trip.city ? localizeCity(trip.city, lang) : countryName(code, lang)}
                      {trip.rating ? <span className="ml-2 text-xs text-amber-400">{"★".repeat(trip.rating)}</span> : null}
                    </span>
                    <span className="text-xs font-semibold text-slate-400">{trip.month ? formatMonth(trip.month, lang) : ""}</span>
                  </span>
                  {trip.thoughts && <span className="mt-1.5 line-clamp-2 block text-sm leading-6 text-slate-600">{trip.thoughts}</span>}
                  {trip.placeIds.length + trip.customPlaces.length > 0 && (
                    <span className="mt-2 block text-xs font-bold text-sky-600">{c.placesInTrip.replace("{n}", String(trip.placeIds.length + trip.customPlaces.length))}</span>
                  )}
                </button>
              ))
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold">{c.checkedInHere}</h2>
            {checkedIn.length === 0 ? (
              <p className="rounded-[1.5rem] bg-white/90 p-4 text-sm font-semibold text-slate-500 shadow-soft">{c.noCheckInsHere}</p>
            ) : (
              <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-1 no-scrollbar">
                {checkedIn.map((place) => (
                  <button key={place.id} className="w-24 shrink-0 text-left" onClick={() => onOpenPlace(place)}>
                    <PlaceImage place={localizePlace(place, lang)} className="h-24 w-24 rounded-2xl object-cover" />
                    <span className="mt-1.5 block truncate text-xs font-bold text-slate-700">{localizePlace(place, lang).name}</span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold">{c.worthVisiting}</h2>
            <div className="grid grid-cols-2 gap-3">
              {places.slice(0, 6).map((place) => {
                const displayPlace = localizePlace(place, lang);
                return (
                  <button key={place.id} className="overflow-hidden rounded-[1.5rem] bg-white text-left shadow-soft transition active:scale-[0.98]" onClick={() => onOpenPlace(place)}>
                    <PlaceImage place={displayPlace} className="h-28 w-full object-cover" />
                    <span className="block p-3">
                      <span className="block truncate text-sm font-bold text-slate-800">{displayPlace.name}</span>
                      <span className="block truncate text-[11px] font-semibold text-slate-400">
                        {lang === "zh" && place.nameZh ? place.nameZh : displayPlace.city}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="grid grid-cols-2 gap-3">
            <button className="flex items-center justify-center gap-1.5 rounded-full bg-sky-500 py-3 text-sm font-bold text-white transition active:scale-95" onClick={onShare}>
              <Icon name="add_location_alt" /> {c.shareFromCountry}
            </button>
            <button className="flex items-center justify-center gap-1 rounded-full bg-white py-3 text-sm font-bold text-sky-700 shadow-soft transition active:scale-95" onClick={onBrowse}>
              {c.seeAllPlaces.replace("{n}", String(places.length))} <Icon name="chevron_right" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function formatMonth(month: string, lang: Lang) {
  const [year, monthNumber] = month.split("-").map(Number);
  if (!year || !monthNumber) return "";
  return new Date(Date.UTC(year, monthNumber - 1, 1)).toLocaleDateString(lang === "zh" ? "zh-CN" : "en-GB", { year: "numeric", month: "long", timeZone: "UTC" });
}

function TripsPage({
  lang,
  trips,
  places,
  visitedCountries,
  setVisitedCountries,
  visitedPlaceIds,
  initialCountry,
  onCountryClosed,
  onBrowseCountry,
  onAdd,
  onEdit,
  onOpenPlace,
  onShare,
}: {
  lang: Lang;
  trips: Trip[];
  places: Place[];
  visitedCountries: string[];
  setVisitedCountries: (codes: string[]) => void;
  visitedPlaceIds: string[];
  initialCountry: string | null;
  onCountryClosed: () => void;
  onBrowseCountry: (countryCode: string) => void;
  onAdd: (countryCode?: string) => void;
  onEdit: (tripId: string) => void;
  onOpenPlace: (place: Place) => void;
  onShare: (countryCode?: CountryCode, city?: string, name?: string) => void;
}) {
  const c = copy[lang];
  const [openCountry, setOpenCountry] = useState<string | null>(initialCountry);
  // Newest trip first: by month when given, otherwise by when it was written down.
  const sorted = [...trips].sort((a, b) => (b.month || b.createdAt.slice(0, 7)).localeCompare(a.month || a.createdAt.slice(0, 7)) || b.createdAt.localeCompare(a.createdAt));
  return (
    <div className="space-y-5 px-5 pt-5">
      <section className="relative overflow-hidden rounded-[2rem] border border-white/70 bg-white/90 p-5 shadow-soft">
        <div className="absolute -right-8 -top-8 h-28 w-28 rounded-full bg-amber-200/60 blur-2xl" />
        <div className="relative">
          <p className="flex items-center gap-1 text-xs font-bold uppercase tracking-[0.12em] text-sky-600">
            <Icon name="lock" /> {c.privateNote}
          </p>
          <h1 className="mt-1 text-2xl font-bold">{c.myTrips}</h1>
          <p className="mt-1 text-sm text-slate-500">{c.myTripsHint}</p>
          <button className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-sky-500 px-4 py-2.5 text-sm font-bold text-white transition active:scale-95" onClick={() => onAdd()}>
            <Icon name="add" /> {c.addTrip}
          </button>
        </div>
      </section>
      <EuropeMap lang={lang} visitedCountries={visitedCountries} setVisitedCountries={setVisitedCountries} trips={trips} />
      <YourTrips
        lang={lang}
        visitedCountries={visitedCountries}
        setVisitedCountries={setVisitedCountries}
        places={places}
        onShare={onShare}
        onOpenPlace={onOpenPlace}
        onOpenCountry={setOpenCountry}
      />
      {openCountry && (
        <CountrySheet
          lang={lang}
          code={openCountry}
          trips={sorted.filter((trip) => trip.country === openCountry)}
          places={places.filter((place) => place.country === openCountry)}
          visitedPlaceIds={visitedPlaceIds}
          onClose={() => {
            setOpenCountry(null);
            onCountryClosed();
          }}
          onAddTrip={() => onAdd(openCountry)}
          onEditTrip={onEdit}
          onOpenPlace={onOpenPlace}
          onShare={() => onShare(openCountry as CountryCode)}
          onBrowse={() => onBrowseCountry(openCountry)}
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
    <div className="space-y-5 px-5 pt-5">
      <BackHeader title={trip ? c.editTrip : c.addTrip} onBack={onCancel} />
      <section className="space-y-4 rounded-[2rem] border border-white/70 bg-white/90 p-4 shadow-soft">
        <CountryField lang={lang} label={c.tripCountry} value={country} onChange={setCountry} />
        <label className="block text-xs font-bold text-slate-500">
          {c.tripCity}
          <input className="profile-field" maxLength={limits.city} placeholder={c.cityPlaceholder} value={city} onChange={(event) => setCity(event.target.value)} />
        </label>
        <label className="block text-xs font-bold text-slate-500">
          {c.tripMonth}
          <input className="profile-field" type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
        </label>
      </section>
      <section className="space-y-3 rounded-[2rem] border border-white/70 bg-white/90 p-4 shadow-soft">
        <h2 className="text-sm font-bold text-slate-700">{c.tripPlaces}</h2>
        {(placeIds.length > 0 || customPlaces.length > 0) && (
          <div className="flex flex-wrap gap-1.5">
            {placeIds.flatMap((id) => countryPlaces.filter((place) => place.id === id)).map((place) => (
              <span key={place.id} className="flex items-center gap-1 rounded-full bg-sky-50 py-1 pl-3 pr-1 text-xs font-bold text-sky-700">
                {localizePlace(place, lang).name}
                <button
                  className="grid h-5 w-5 place-items-center rounded-full bg-white text-sky-600"
                  onClick={() => setPlaceIds(placeIds.filter((id) => id !== place.id))}
                  aria-label={`${c.remove} ${place.name}`}
                >
                  ×
                </button>
              </span>
            ))}
            {customPlaces.map((name) => (
              <span key={name} className="flex items-center gap-1 rounded-full bg-amber-50 py-1 pl-3 pr-1 text-xs font-bold text-amber-800">
                {sightName(name, lang)}
                <button
                  className="grid h-5 w-5 place-items-center rounded-full bg-white text-amber-700"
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
          <ul className="overflow-hidden rounded-[1.25rem] border border-sky-100 bg-white">
            {suggestions.map((option) => (
              <li key={option.key}>
                <button
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-sky-50"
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
                <button className="flex w-full items-center gap-2 border-t border-sky-50 px-3 py-2 text-left text-sm font-bold text-sky-600 hover:bg-sky-50" onClick={addCustomPlace}>
                  <Icon name="add" /> {c.addTypedPlace.replace("{name}", typedName)}
                </button>
              </li>
            )}
          </ul>
        )}
      </section>
      <section className="rounded-[2rem] border border-white/70 bg-white/90 p-4 shadow-soft">
        <StarInput label={c.tripRating} hint={c.tripRatingHint} value={rating} onChange={(score) => setRating(score === rating ? 0 : score)} />
        <label className="mt-4 block text-sm font-bold text-slate-700" htmlFor="trip-thoughts">
          {c.tripThoughts}
        </label>
        <textarea
          id="trip-thoughts"
          className="mt-3 min-h-40 w-full resize-none rounded-3xl border border-sky-100 bg-sky-50/60 p-4 text-sm outline-none focus:border-sky-300"
          maxLength={2000}
          placeholder={c.tripThoughtsPlaceholder}
          value={thoughts}
          onChange={(event) => setThoughts(event.target.value)}
        />
        <p className="mt-2 flex items-center gap-1 text-xs font-semibold text-slate-400">
          <Icon name="lock" /> {c.privateNote}
        </p>
      </section>
      <button className="w-full rounded-full bg-gradient-to-r from-sky-500 to-blue-500 py-4 font-bold text-white" onClick={save}>
        {c.saveTrip}
      </button>
      {trip &&
        (confirmingDelete ? (
          <div className="rounded-[1.5rem] bg-rose-50 p-4" role="alertdialog" aria-label={c.deleteTrip}>
            <p className="text-sm font-bold text-rose-700">{c.deleteTripConfirm}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button className="rounded-full bg-white py-2.5 text-sm font-bold text-slate-600" onClick={() => setConfirmingDelete(false)}>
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
    <div className="page-slide space-y-5 px-5 pt-5">
      <BackHeader title={c.editProfile} onBack={onCancel} />
      <section className="flex flex-col items-center rounded-[2rem] border border-white/70 bg-white/90 p-5 shadow-soft">
        <label
          className="relative grid h-24 w-24 cursor-pointer place-items-center rounded-[2rem] bg-gradient-to-br from-sky-400 to-cyan-300 text-3xl font-extrabold text-white shadow-blue transition active:scale-95"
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
      <section className="space-y-4 rounded-[2rem] border border-white/70 bg-white/90 p-4 shadow-soft">
        <label className="block text-xs font-bold text-slate-500">
          {c.displayName}
          <input className="profile-field" maxLength={limits.nickname} placeholder={c.namePlaceholder} value={draft.name} onChange={(event) => update({ name: event.target.value })} />
        </label>
        <label className="block text-xs font-bold text-slate-500">
          {c.schoolOptional}
          <input className="profile-field" placeholder={c.schoolPlaceholder} value={draft.school} onChange={(event) => update({ school: event.target.value })} />
        </label>
      </section>
      <section className="rounded-[2rem] border border-white/70 bg-white/90 p-4 shadow-soft">
        <p className="text-xs font-bold text-slate-500">{c.exchangeCityLabel}</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {cities.map((cityName) => (
            <button
              key={cityName}
              className={`truncate rounded-full px-1 py-2.5 text-xs font-bold transition duration-300 active:scale-95 ${draft.city === cityName ? "bg-sky-500 text-white shadow-blue" : "bg-sky-50/80 text-slate-600 hover:bg-sky-100"}`}
              onClick={() => update({ city: cityName })}
              aria-pressed={draft.city === cityName}
            >
              {localizeCity(cityName, lang)}
            </button>
          ))}
        </div>
      </section>
      <button className="w-full rounded-full bg-gradient-to-r from-sky-500 to-blue-500 py-4 font-bold text-white" onClick={() => onSave({ ...draft, name: draft.name.trim(), school: draft.school.trim() })}>
        {c.saveChanges}
      </button>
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
  visitedCountries,
  profileName,
  setProfileName,
  exchangeSchool,
  setExchangeSchool,
  profileCity,
  setProfileCity,
  avatar,
  setAvatar,
  onSignOut,
}: {
  lang: Lang;
  savedPlaces: Place[];
  visitedPlaces: Place[];
  reviewCount: number;
  shareCount: number;
  tripCount: number;
  visitedCountries: string[];
  profileName: string;
  setProfileName: (value: string) => void;
  exchangeSchool: string;
  setExchangeSchool: (value: string) => void;
  profileCity: string;
  setProfileCity: (value: string) => void;
  avatar: string;
  setAvatar: (value: string) => void;
  onSignOut: () => void;
}) {
  const c = copy[lang];
  const [editing, setEditing] = useState(false);
  const [selectedAchievement, setSelectedAchievement] = useState<string | null>(null);
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const checkInCount = visitedPlaces.length;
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
  ];
  const unlockedCount = achievements.filter((achievement) => achievement.current).length;
  // The locked medal closest to done is the one worth nudging toward.
  const nextMedal = achievements.filter((achievement) => !achievement.current).sort((a, b) => b.progress - a.progress)[0];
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
        initial={{ name: profileName, school: exchangeSchool, city: profileCity, avatar }}
        initials={initials}
        onSave={(draft) => {
          setProfileName(draft.name);
          setExchangeSchool(draft.school);
          setProfileCity(draft.city);
          setAvatar(draft.avatar);
          setEditing(false);
        }}
        onCancel={() => setEditing(false)}
      />
    );
  }

  return (
    <div className="space-y-5 px-5 pt-5">
      <section className="relative overflow-hidden rounded-[2rem] border border-white/70 bg-white/90 p-5 shadow-soft">
        <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-sky-200/50 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 -left-10 h-36 w-36 rounded-full bg-cyan-100/60 blur-3xl" />
        <div className="relative">
          <div className="flex items-center gap-4">
            <button
              className="relative grid h-[76px] w-[76px] shrink-0 place-items-center overflow-hidden rounded-[1.6rem] bg-gradient-to-br from-sky-400 to-cyan-300 text-2xl font-extrabold text-white shadow-blue transition duration-300 active:scale-95"
              onClick={() => setEditing(true)}
              aria-label={c.editProfile}
            >
              {avatar ? <img alt="" className="h-full w-full object-cover" src={avatar} /> : initials}
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-extrabold">{profileName.trim() || c.unnamedStudent}</h1>
              <p className="mt-0.5 flex items-center gap-1 text-sm font-semibold text-slate-500">
                <span className="text-sky-500"><Icon name="location_on" /></span>
                {homeCityLabel(profileCity, lang)}
              </p>
              {visitedCountries.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1" aria-label={c.countriesVisited.replace("{n}", String(visitedCountries.length))}>
                  {visitedCountries.slice(0, 14).map((code) => (
                    <span key={code} title={countryName(code, lang)}>
                      <Flag code={code} className="h-3 w-[18px]" />
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="mt-5 grid grid-cols-3 divide-x divide-slate-100 rounded-[1.25rem] bg-sky-50/70 py-3 text-center">
            {[
              { value: visitedCountries.length, label: c.statCountries },
              { value: savedPlaces.length, label: c.saved },
              { value: reviewCount, label: c.reviews },
            ].map((stat) => (
              <div key={stat.label}>
                <div className="text-xl font-extrabold text-slate-800">{stat.value}</div>
                <div className="text-[11px] font-bold text-slate-400">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="rounded-[2rem] border border-white/70 bg-white/90 p-5 shadow-soft">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-bold">{c.badgeWall}</h2>
          <span className="text-sm font-bold text-slate-400">{c.unlockedCount.replace("{n}", String(unlockedCount)).replace("{total}", String(achievements.length))}</span>
        </div>
        {nextMedal && (
          <button className="mt-3 w-full rounded-2xl bg-sky-50/80 px-4 py-3 text-left" onClick={() => setSelectedAchievement(nextMedal.id)}>
            <span className="flex items-center justify-between text-xs font-bold text-slate-500">
              <span>
                {c.nextUp} · <span className="text-slate-800">{nextMedal.title}</span>
              </span>
              <span>
                {nextMedal.done}/{nextMedal.total}
              </span>
            </span>
            <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-white">
              <span className="block h-full rounded-full bg-sky-500 transition-all duration-700" style={{ width: `${nextMedal.progress}%` }} />
            </span>
          </button>
        )}
        <div className="mt-5 grid grid-cols-3 gap-x-2 gap-y-5">
          {achievements.map((achievement) => (
            <MedalButton key={achievement.id} {...achievement} onOpen={() => setSelectedAchievement(achievement.id)} />
          ))}
        </div>
      </section>
      <section className="rounded-[2rem] border border-white/70 bg-white/90 p-4 shadow-soft">
        <SectionHeader title={c.weeklyQuest} icon="flag" />
        <div className="mt-4 space-y-3">
          {quests.map((quest) => (
            <QuestRow key={quest.title} {...quest} completedLabel={c.completed} />
          ))}
        </div>
      </section>
      <section className="rounded-[2rem] border border-white/70 bg-white/90 p-4 shadow-soft">
        {confirmingSignOut ? (
          <div role="alertdialog" aria-labelledby="sign-out-title" aria-describedby="sign-out-body">
            <h2 id="sign-out-title" className="text-base font-bold">{c.signOutTitle}</h2>
            <p id="sign-out-body" className="mt-2 text-sm leading-6 text-slate-500">{c.signOutBody}</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button className="rounded-full bg-sky-50 py-3 text-sm font-bold text-slate-600" onClick={() => setConfirmingSignOut(false)}>
                {c.cancel}
              </button>
              <button className="rounded-full bg-rose-500 py-3 text-sm font-bold text-white shadow-soft" onClick={onSignOut}>
                {c.signOutConfirm}
              </button>
            </div>
          </div>
        ) : (
          <button className="flex w-full items-center justify-center gap-1.5 py-1 text-sm font-bold text-rose-500" onClick={() => setConfirmingSignOut(true)}>
            <Icon name="logout" /> {c.signOut}
          </button>
        )}
      </section>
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
    <div className="relative grid h-9 w-20 shrink-0 grid-cols-2 rounded-full border border-white/70 bg-white/80 p-1 shadow-soft backdrop-blur">
      <span
        className="absolute left-1 top-1 h-7 w-[calc(50%-0.25rem)] rounded-full bg-sky-100 shadow-soft transition-transform duration-300"
        style={{ transform: lang === "zh" ? "translateX(100%)" : "translateX(0)" }}
        aria-hidden="true"
      />
      <button
        className={`relative z-10 rounded-full text-[11px] font-extrabold transition-colors ${lang === "en" ? "text-sky-700" : "text-slate-500"}`}
        onClick={() => setLang("en")}
        aria-pressed={lang === "en"}
      >
        EN
      </button>
      <button
        className={`relative z-10 rounded-full text-[11px] font-extrabold transition-colors ${lang === "zh" ? "text-sky-700" : "text-slate-500"}`}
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
    <div className="flex items-center gap-2 rounded-2xl border border-sky-100 bg-white px-4 py-3 shadow-soft">
      <span className="text-sky-500"><Icon name="search" /></span>
      <input
        className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
        placeholder={placeholder}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {value.trim().length > 0 && (
        <button className="grid h-8 w-8 place-items-center rounded-xl bg-sky-50 text-slate-500" aria-label="Clear search" onClick={onClear}>
          <Icon name="close" />
        </button>
      )}
    </div>
  );
}

function SectionHeader({ title, icon, action, badge }: { title: string; icon?: string; action?: string; badge?: string }) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="flex items-center gap-1.5 text-lg font-bold">
        {title}
        {icon && <span className="text-sky-500"><Icon name={icon} /></span>}
      </h2>
      {action && <button className="font-sans text-sm font-semibold text-sky-600">{action}</button>}
      {badge && <span className="rounded-full bg-white/80 px-3 py-1 text-[11px] font-bold text-sky-600 shadow-soft">{badge}</span>}
    </div>
  );
}

function BottomNav({ lang, page, setPage }: { lang: Lang; page: Page; setPage: (page: Page) => void }) {
  const c = copy[lang];
  const navPage = page;
  const items: { page: Page; icon: string; label: string }[] = [
    { page: "home", icon: "explore", label: c.navHome },
    { page: "search", icon: "travel_explore", label: c.navSearch },
    { page: "trips", icon: "luggage", label: c.navTrips },
    { page: "saved", icon: "bookmark_heart", label: c.navSaved },
    { page: "profile", icon: "account_circle", label: c.navProfile },
  ];

  const activeIndex = items.findIndex((item) => item.page === navPage);

  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="relative mx-auto grid h-[76px] max-w-md grid-cols-5 items-center rounded-full border border-white/75 bg-white/78 px-2 shadow-nav backdrop-blur-3xl">
        <span
          className="nav-active-pill"
          style={{ width: `calc((100% - 1rem) / ${items.length})`, transform: `translateX(${activeIndex * 100}%)` }}
          aria-hidden="true"
        />
        {items.map((item) => {
          const active = navPage === item.page;
          return (
            <button
              key={item.page}
              className={`relative z-10 flex h-[62px] min-w-0 flex-col items-center justify-center gap-1 rounded-full px-1 transition-colors duration-300 ${active ? "text-slate-900" : "text-slate-500 hover:text-sky-600"}`}
              onClick={() => setPage(item.page)}
              aria-current={active ? "page" : undefined}
            >
              <span className={`${active ? "text-[28px]" : "text-[25px]"} leading-none`}>
                <Icon name={item.icon} filled={active} />
              </span>
              <span className={`text-[11px] leading-none ${active ? "font-extrabold" : "font-bold"}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function BackHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <header className="flex items-center gap-3">
      <button className="grid h-11 w-11 place-items-center rounded-full bg-white text-sky-500 shadow-soft" onClick={onBack}>
        <Icon name="arrow_back_ios_new" />
      </button>
      <span className="text-lg font-bold text-slate-800">{title}</span>
    </header>
  );
}

function InfoRow({ icon, title, value, action, actionHref }: { icon: string; title: string; value: string; action?: string; actionHref?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-3xl border border-white/70 bg-white/90 p-4 shadow-soft">
      <span className="grid h-11 w-11 place-items-center rounded-full bg-sky-50 text-sky-500">
        <Icon name={icon} />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-bold">{title}</h3>
        <p className="text-sm text-slate-500">{value}</p>
      </div>
      {action && actionHref && (
        <a
          className="rounded-full bg-sky-500 px-3 py-2 text-xs font-bold text-white"
          href={actionHref}
          target="_blank"
          rel="noreferrer"
        >
          {action}
        </a>
      )}
      {action && !actionHref && <button className="rounded-full bg-sky-500 px-3 py-2 text-xs font-bold text-white">{action}</button>}
    </div>
  );
}

function Comment({ name, school, text, tags = [], rating = null }: { name: string; school: string; text: string; tags?: string[]; rating?: number | null }) {
  return (
    <article className="rounded-[1.7rem] border border-white/70 bg-white/90 p-4 shadow-soft">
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
      {tags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <span key={tag} className="rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-700">{tag}</span>
          ))}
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
        className={`truncate rounded-full px-2 py-2.5 text-center text-xs font-bold transition duration-300 active:scale-95 ${active ? "bg-sky-500 text-white shadow-blue" : "bg-sky-50/80 text-slate-600 hover:bg-sky-100"}`}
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
        className="flex w-full items-center justify-center gap-1 rounded-full border border-dashed border-sky-200 py-2 text-xs font-bold text-sky-600 transition active:scale-[0.98]"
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
        <span className="text-sky-500"><Icon name={open ? "expand_less" : "expand_more"} /></span>
      </button>
      {open && (
        <div className="picker-popover mt-2 rounded-[1.5rem] bg-white p-3 shadow-soft">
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
      )}
    </div>
  );
}

const categoryArt: Record<string, { icon: string; gradient: string }> = {
  Museum: { icon: "museum", gradient: "from-indigo-300 to-sky-200" },
  Landmark: { icon: "castle", gradient: "from-fuchsia-300 to-rose-200" },
  Nature: { icon: "forest", gradient: "from-emerald-300 to-teal-200" },
  "City Walk": { icon: "directions_walk", gradient: "from-sky-300 to-cyan-200" },
  Viewpoint: { icon: "landscape", gradient: "from-cyan-300 to-blue-200" },
};

// Places without a photo get a colored tile based on their category.
function PlaceImage({ place, className }: { place: Place; className: string }) {
  if (place.image) return <img alt="" className={className} src={place.image} />;
  const art = categoryArt[place.category] ?? categoryArt["City Walk"];
  return (
    <div className={`${className} grid place-items-center bg-gradient-to-br ${art.gradient} text-white`} aria-hidden="true">
      <span className="material-symbols-outlined opacity-90" style={{ fontSize: "3rem", fontVariationSettings: "'FILL' 1" }}>
        {art.icon}
      </span>
    </div>
  );
}

function EmptyState({ icon, title, hint }: { icon: string; title: string; hint: string }) {
  return (
    <section className="rounded-[2rem] border border-white/70 bg-white/90 p-7 text-center shadow-soft">
      <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-sky-50 text-sky-500">
        <Icon name={icon} />
      </span>
      <h2 className="mt-4 text-lg font-bold">{title}</h2>
      <p className="mt-2 text-sm leading-6 text-slate-500">{hint}</p>
    </section>
  );
}

function LoadingState({ title, hint }: { title: string; hint: string }) {
  return (
    <section className="rounded-[2rem] border border-white/70 bg-white/90 p-5 shadow-soft">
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

type AchievementId = "starter" | "sharer" | "critic" | "globetrotter" | "storyteller" | "collector";

const medalColors: Record<AchievementId, { ring: string; fill: string }> = {
  starter: { ring: "#0ea5e9", fill: "from-sky-400 to-cyan-300" },
  sharer: { ring: "#10b981", fill: "from-emerald-400 to-teal-300" },
  critic: { ring: "#f59e0b", fill: "from-amber-400 to-yellow-300" },
  globetrotter: { ring: "#8b5cf6", fill: "from-violet-500 to-fuchsia-300" },
  storyteller: { ring: "#6366f1", fill: "from-indigo-500 to-sky-300" },
  collector: { ring: "#f43f5e", fill: "from-rose-400 to-orange-300" },
};

function MedalButton({
  id,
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
  const colors = medalColors[id];
  return (
    <button className="flex flex-col items-center gap-2 text-center transition active:scale-95" onClick={onOpen} aria-label={`${title} ${done}/${total}`}>
      {/* The ring fills up as the medal gets closer to unlocking. */}
      <span
        className="grid h-[68px] w-[68px] place-items-center rounded-full"
        style={{ background: `conic-gradient(${colors.ring} ${progress * 3.6}deg, #e2e8f0 0deg)` }}
      >
        <span
          className={`grid h-[58px] w-[58px] place-items-center rounded-full ${current ? `bg-gradient-to-br ${colors.fill} text-white` : "bg-slate-50 text-slate-300"}`}
        >
          <span className="material-symbols-outlined" style={{ fontSize: "1.75rem", fontVariationSettings: current ? "'FILL' 1" : "'FILL' 0" }}>
            {icon}
          </span>
        </span>
      </span>
      <span className={`text-xs font-bold leading-tight ${current ? "text-slate-800" : "text-slate-400"}`}>{title}</span>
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
      <button className="absolute inset-0 bg-slate-950/30 backdrop-blur-sm" onClick={onClose} aria-label={copy.close} />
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

