"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  aspectsForCategory,
  countries,
  countryName,
  limits,
  popularCountries,
  reviewTags,
  spotCategories,
  spotTags,
  type AspectRatings,
  type CountryCode,
  type RatingAspect,
  type ReviewStats,
  type ReviewTag,
  type SharedReview,
  type SharedSpot,
  type SpotCategory,
  type SpotTag,
} from "./sharing";
import { chineseNames, europeExamples } from "./examples";
import { placeImages } from "./place-images";

type Page = "home" | "search" | "trips" | "tripEdit" | "saved" | "detail" | "review" | "share" | "profile";
type Lang = "en" | "zh";
type SavedListId = "want" | "weekend" | "nearSchool" | "visited";
type QuickFilter = "All" | "Free" | "Student Deal" | "Rainy Day" | "Weekend" | "Near School";
type LoadStatus = "loading" | "ready" | "error";

type Place = {
  id: string;
  name: string;
  city: string;
  country: string;
  area: string;
  image?: string;
  // Wikimedia Commons file name, for the photo credit link.
  imageFile?: string;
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
};

// Hand-written French places kept as examples until students share their own. Not verified.
const seedPlaces: Omit<Place, "country" | "source">[] = [
  {
    id: "orsay",
    name: "Musée d'Orsay",
    city: "Paris",
    area: "7th Arrondissement",
    tags: ["Art", "Museum", "Student Friendly"],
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
    tags: ["History", "Hidden Gem", "Architecture"],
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
    tags: ["Museum", "Architecture", "Hidden Gem"],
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
    tags: ["Food", "Hidden Gem", "Photo Spot"],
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
    tags: ["History", "Photo Spot", "Hidden Gem"],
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
    tags: ["Food", "Art", "Hidden Gem"],
    price: "Free to enter",
    summary:
      "A creative campus with street art, cafés, events, and a skate vibe. It is a good low-pressure place to hang out with friends.",
    address: "87 Quai des Queyries, 33100 Bordeaux",
    hours: "Daily, venue hours vary",
    tip: "Check event listings before crossing the river.",
  },
];

const examplePlaces: Place[] = [
  ...seedPlaces.map((place): Place => ({ ...place, country: "FR", source: "example" })),
  ...europeExamples.map(
    (place): Place => ({
      id: place.id,
      name: place.name,
      city: place.city.en,
      country: place.country,
      area: countryName(place.country, "en"),
      tags: [place.category, ...place.tags],
      price: place.price.en,
      summary: place.summary.en,
      address: "",
      hours: "",
      tip: place.tip.en,
      source: "example",
    }),
  ),
].map((place) => ({ ...place, image: placeImages[place.id]?.src, imageFile: placeImages[place.id]?.file, nameZh: chineseNames[place.id] }));

function sharedSpotToPlace(spot: SharedSpot): Place {
  return {
    id: spot.id,
    name: spot.name,
    city: spot.city,
    country: spot.country,
    area: countryName(spot.country, "en"),
    tags: [spot.category, ...spot.tags],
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
    imageFile: spot.imageFile || undefined,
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
    heroTitle: "Where should your next weekend be?",
    heroSubtitle: "Places and tips shared by exchange students across Europe.",
    heroBadge: "By exchange students",
    homeSearch: "Search museums, cafés, hidden spots...",
    weekend: "For your weekend",
    nearExchange: "Near your exchange life",
    seeAll: "See all",
    popular: "Popular among students",
    curated: "Curated in France",
    searchFrance: "Search France",
    searchPlaceholder: "Try Prague, free museums, student deals...",
    allCities: "All",
    results: "results",
    spots: "spots",
    noResults: "No places found",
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
    budget: "Student budget",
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
    changeAvatar: "Upload photo",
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
    checkInHint: "Mark this place as visited to power your titles and weekly quests.",
    studentInfo: "Student practical info",
    estimatedCost: "Estimated cost",
    stayTime: "Best length",
    bestTime: "Best time",
    bookingTip: "Booking",
    transportTip: "Getting there",
    loadingPlaces: "Finding student-friendly places",
    loadingHint: "Gathering tips from other students...",
    saved: "Saved",
    reviews: "Reviews",
    cities: "Cities",
    checkIns: "Check-ins",
    travelLevel: "Travel level",
    nextTitle: "Next title",
    badgeWall: "Honor titles",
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
      globetrotter: "Halfway through the exchange and already crossing borders.",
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
    quickFilters: {
      All: "All",
      Free: "Free",
      "Student Deal": "Student deal",
      "Rainy Day": "Rainy day",
      Weekend: "Weekend",
      "Near School": "Near school",
    },
    navHome: "Home",
    navSearch: "Search",
    navSaved: "Saved",
    navReviews: "Reviews",
    navProfile: "Profile",
    navTrips: "Trips",
    myTrips: "My trips",
    journal: "Journal",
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
    remove: "Remove",
    add: "Add",
    tripThoughts: "Thoughts & feelings",
    tripThoughtsPlaceholder: "Who did you go with? What surprised you? What would you do differently?",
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
    tripsPromptHint: "Halfway through the exchange, you've probably seen a lot. Pick the countries and share what's worth it.",
    pickCountries: "Pick countries",
    moreCountries: "More countries ({n})",
    fewerCountries: "Show fewer",
    doneCountries: "Done",
    shareFromCountry: "Share a place",
    placesCount: "{n} places",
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
    studentDeal: "Student deal",
    sharePlace: "Share a place",
    sharePlaceTitle: "Share a Place",
    shareIntro: "Tell other exchange students about somewhere you went in Europe.",
    country: "Country",
    city: "City",
    cityPlaceholder: "e.g. Prague",
    placeName: "Place name",
    placeNamePlaceholder: "e.g. Letná Park beer garden",
    category: "Category",
    yourTip: "Your tip",
    tipPlaceholder: "Why go? What should students know (when to go, how to save money, what to skip)?",
    moreDetails: "More details (optional)",
    costOptional: "Rough cost",
    costPlaceholder: "e.g. Free, €12, €5 with student card",
    extraTags: "Tags",
    nickname: "Your nickname",
    publishSpot: "Publish place",
    publishing: "Publishing...",
    errorMissing: "Please fill in the required fields.",
    errorRateLimited: "You've posted a lot in the last hour. Please try again later.",
    errorGeneric: "Couldn't publish. Please try again.",
    latestShared: "Latest from students",
    noSharedYet: "No shared places yet",
    noSharedYetHint: "Be the first: share a place you loved on a trip.",
    exampleBadge: "Example · not verified",
    photoCredit: "Photo: Wikimedia Commons",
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
    heroTitle: "下个周末去哪儿？",
    heroSubtitle: "欧洲各地的交换生分享的地点和攻略。",
    heroBadge: "来自交换生",
    homeSearch: "搜索博物馆、咖啡馆、小众地点...",
    weekend: "本周末推荐",
    nearExchange: "你的交换生活附近",
    seeAll: "查看全部",
    popular: "交换生热门",
    curated: "法国精选",
    searchFrance: "搜索法国",
    searchPlaceholder: "试试布拉格、免费博物馆、学生优惠...",
    allCities: "全部",
    results: "搜索结果",
    spots: "个地点",
    noResults: "没有找到相关地点",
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
    budget: "学生预算",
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
    changeAvatar: "上传照片",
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
    checkInHint: "标记为已去过，会影响称号和本周挑战。",
    studentInfo: "学生实用信息",
    estimatedCost: "预计花费",
    stayTime: "建议时长",
    bestTime: "适合时间",
    bookingTip: "预约建议",
    transportTip: "怎么去",
    loadingPlaces: "正在寻找适合学生的地点",
    loadingHint: "正在整理同学们的分享...",
    saved: "收藏",
    reviews: "评论",
    cities: "城市",
    checkIns: "打卡",
    travelLevel: "旅程等级",
    nextTitle: "下一称号",
    badgeWall: "荣誉称号",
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
      globetrotter: "交换才过一半，你已经跨越了好几个国家。",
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
    quickFilters: {
      All: "全部",
      Free: "免费",
      "Student Deal": "学生优惠",
      "Rainy Day": "雨天适合",
      Weekend: "周末",
      "Near School": "学校附近",
    },
    navHome: "首页",
    navSearch: "搜索",
    navSaved: "收藏",
    navReviews: "评论",
    navProfile: "我的",
    navTrips: "旅途",
    myTrips: "我的旅途",
    journal: "旅途日记",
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
    remove: "移除",
    add: "添加",
    tripThoughts: "想法和感受",
    tripThoughtsPlaceholder: "和谁一起去的？什么让你印象最深？下次会怎么安排？",
    saveTrip: "保存旅途",
    deleteTrip: "删除这段旅途",
    deleteTripConfirm: "确定删除这段旅途吗？删除后无法恢复。",
    privateNote: "私密 · 仅保存在本机",
    shareThisPlace: "分享",
    showMore: "展开",
    showLess: "收起",
    edit: "编辑",
    profileBio: "交换于艾克斯马赛大学",
    namePlaceholder: "例如：小林",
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
    tripsPromptHint: "交换已经过半，你应该已经去过不少地方。选出国家，分享哪些值得去。",
    pickCountries: "选择国家",
    moreCountries: "更多国家（{n}）",
    fewerCountries: "收起",
    doneCountries: "完成",
    shareFromCountry: "分享一个地点",
    placesCount: "{n} 个地点",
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
    studentDeal: "学生优惠",
    sharePlace: "分享地点",
    sharePlaceTitle: "分享地点",
    shareIntro: "把你在欧洲去过的好地方告诉其他交换生。",
    country: "国家",
    city: "城市",
    cityPlaceholder: "例如：布拉格",
    placeName: "地点名称",
    placeNamePlaceholder: "例如：Letná 公园啤酒花园",
    category: "分类",
    yourTip: "你的攻略",
    tipPlaceholder: "为什么值得去？学生需要知道什么（什么时候去、怎么省钱、哪些可以跳过）？",
    moreDetails: "更多信息（选填）",
    costOptional: "大概花费",
    costPlaceholder: "例如：免费、12 欧、学生证 5 欧",
    extraTags: "标签",
    nickname: "你的昵称",
    publishSpot: "发布地点",
    publishing: "发布中...",
    errorMissing: "请填写必填项。",
    errorRateLimited: "你一小时内发布得有点多，请稍后再试。",
    errorGeneric: "发布失败，请重试。",
    latestShared: "同学最新分享",
    noSharedYet: "还没有人分享地点",
    noSharedYetHint: "来当第一个吧：分享一个你旅行中喜欢的地方。",
    exampleBadge: "示例 · 信息未核实",
    photoCredit: "图片：Wikimedia Commons",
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
    Art: "Art",
    Food: "Food",
    Museum: "Museum",
    Nature: "Nature",
    "Hidden Gem": "Hidden Gem",
    "Student Friendly": "Student Friendly",
    "City Walk": "City Walk",
    Nightlife: "Nightlife",
    Viewpoint: "Viewpoint",
    Free: "Free",
    "Rainy Day": "Rainy day",
    "Weekend Trip": "Weekend trip",
    "Photo Spot": "Photo spot",
    "Book Ahead": "Book ahead",
  },
  zh: {
    All: "全部",
    Art: "艺术",
    Food: "美食",
    Museum: "博物馆",
    Nature: "自然",
    "Hidden Gem": "小众地点",
    "Student Friendly": "学生友好",
    "City Walk": "城市漫步",
    Nightlife: "夜生活",
    Viewpoint: "观景点",
    Free: "免费",
    "Rainy Day": "雨天适合",
    "Weekend Trip": "周末短途",
    "Photo Spot": "适合拍照",
    "Book Ahead": "需要预约",
  },
};

const searchFilters = ["All", ...spotCategories];
const quickFilters: QuickFilter[] = ["All", "Free", "Student Deal", "Rainy Day", "Weekend", "Near School"];

const placeCopy: Record<string, Partial<Record<Lang, Partial<Place>>>> = {
  orsay: {
    zh: {
      area: "巴黎第七区",
      tags: ["艺术", "博物馆", "学生友好"],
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
      tags: ["历史", "小众地点", "建筑"],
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
      tags: ["博物馆", "建筑", "小众地点"],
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
      tags: [place.category, ...place.tags].map((tag) => filterCopy.zh[tag] ?? tag),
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
    return { ...place, area: countryName(place.country, lang), tags: place.tags.map((tag) => filterCopy[lang][tag] ?? tag) };
  }
  return { ...place, ...(placeCopy[place.id]?.[lang] ?? {}) };
}

// D1 returns "YYYY-MM-DD HH:MM:SS" in UTC, which Safari can't parse without the ISO "T" and "Z".
function formatDate(value: string, lang: Lang) {
  const date = new Date(value.includes("T") ? value : `${value.replace(" ", "T")}Z`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(lang === "zh" ? "zh-CN" : "en-GB");
}

// Second line under a place's name: "罗马斗兽场 · 罗马 · 意大利" in Chinese, "Rome · Italy" in English.
// Expects a place already passed through localizePlace so the city is translated.
function placeSubtitle(place: Place, lang: Lang) {
  return [lang === "zh" ? place.nameZh : "", place.city, countryName(place.country, lang)].filter(Boolean).join(" · ");
}

function reviewSummary(stats: ReviewStats | undefined, lang: Lang) {
  const count = stats?.count ?? 0;
  if (count === 0) return copy[lang].noReviewsYet;
  const reviews = `${count} ${count === 1 ? copy[lang].reviewOne : copy[lang].reviewMany}`;
  return stats?.rating ? `★ ${stats.rating.toFixed(1)} · ${reviews}` : reviews;
}

// The rating aspects for a place come from its category; example places use their first category tag.
function placeAspects(place: Place) {
  return aspectsForCategory(place.tags.find((tag) => (spotCategories as readonly string[]).includes(tag)) ?? "");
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

function isFreePlace(place: Place) {
  return `${place.price} ${place.tags.join(" ")}`.toLowerCase().includes("free");
}

function hasStudentDeal(place: Place) {
  return Boolean(place.studentDeal) || `${place.price} ${place.tags.join(" ")}`.toLowerCase().includes("student");
}

function isRainyDayPlace(place: Place) {
  return place.tags.some((tag) => ["Museum", "Art", "Books", "Food", "Rainy Day"].includes(tag));
}

function isWeekendPlace(place: Place) {
  return place.tags.some((tag) => ["Weekend Trip", "Nature", "Hidden Gem"].includes(tag));
}

function matchesQuickFilter(place: Place, filter: QuickFilter, exchangeCity: string) {
  if (filter === "All") return true;
  if (filter === "Free") return isFreePlace(place);
  if (filter === "Student Deal") return hasStudentDeal(place);
  if (filter === "Rainy Day") return isRainyDayPlace(place);
  if (filter === "Weekend") return isWeekendPlace(place);
  return place.city === exchangeCity;
}

function getStudentInfo(place: Place, lang: Lang) {
  const indoor = isRainyDayPlace(place);
  const free = isFreePlace(place);
  const studentDeal = hasStudentDeal(place);
  const weekend = isWeekendPlace(place);
  return {
    cost: free
      ? (lang === "zh" ? "免费或低预算" : "Free or low budget")
      : studentDeal
        ? (lang === "zh" ? "通常有学生优惠" : "Usually has student pricing")
        : place.price,
    duration: place.tags.includes("Museum") || place.tags.includes("Art")
      ? (lang === "zh" ? "1.5 到 3 小时" : "1.5 to 3 hours")
      : weekend
        ? (lang === "zh" ? "半天到一天" : "Half day to full day")
        : (lang === "zh" ? "45 到 90 分钟" : "45 to 90 minutes"),
    bestTime: indoor
      ? (lang === "zh" ? "雨天、课后或工作日上午" : "Rainy days, after class, or weekday mornings")
      : (lang === "zh" ? "晴天傍晚或周末上午" : "Sunny evenings or weekend mornings"),
    booking: place.tip.toLowerCase().includes("reserve") || place.tip.toLowerCase().includes("book")
      ? (lang === "zh" ? "建议提前预约，并带学生证" : "Book ahead and bring student ID")
      : (lang === "zh" ? "通常可临时决定，先确认营业时间" : "Usually flexible, but check hours first"),
    transport: place.city === "Paris"
      ? (lang === "zh" ? "适合用地铁或步行串联附近街区" : "Easy by metro and good for pairing with nearby areas")
      : (lang === "zh" ? "适合从市中心搭公交/电车，必要时用 Google Maps 确认" : "Use tram/bus from the center and confirm with Google Maps"),
  };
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
  const [lang, setLang] = useState<Lang>(initial.lang);
  const [onboarded, setOnboarded] = useState(initial.onboarded);
  const [activeFilter, setActiveFilter] = useState("All");
  const [activeQuickFilter, setActiveQuickFilter] = useState<QuickFilter>("All");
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
  const [visitedCountries, setVisitedCountries] = useState<string[]>(initial.visitedCountries);
  const [shareDraft, setShareDraft] = useState<ShareDraft>({ country: "FR", city: "", name: "" });
  const [trips, setTrips] = useState<Trip[]>(initial.trips);
  const [editingTripId, setEditingTripId] = useState<string | null>(null);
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
    saveStoredState({ onboarded, lang, profileName, exchangeSchool, exchangeCity, wishCountries, savedLists, visited, myReviewIds, mySpotIds, visitedCountries, trips });
  }, [onboarded, lang, profileName, exchangeSchool, exchangeCity, wishCountries, savedLists, visited, myReviewIds, mySpotIds, visitedCountries, trips]);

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
      const filterMatches =
        activeFilter === "All" ||
        place.tags.some((tag) => tag.toLowerCase().includes(activeFilter.toLowerCase())) ||
        place.name.toLowerCase().includes(activeFilter.toLowerCase());
      const quickFilterMatches = matchesQuickFilter(place, activeQuickFilter, exchangeCity);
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
      return countryMatches && filterMatches && quickFilterMatches && queryMatches;
    });
  }, [activeFilter, activeQuickFilter, country, exchangeCity, lang, places, searchQuery]);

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

  const navigateTo = (nextPage: Page) => {
    if (nextPage === page) return;
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openPlace = (place: Place) => {
    setSelected(place);
    navigateTo("detail");
    window.scrollTo({ top: 0, behavior: "smooth" });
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

  const openTripEditor = (tripId: string | null) => {
    setEditingTripId(tripId);
    navigateTo("tripEdit");
  };

  const saveTrip = (trip: Trip) => {
    setTrips((current) => (current.some((item) => item.id === trip.id) ? current.map((item) => (item.id === trip.id ? trip : item)) : [trip, ...current]));
    setVisitedCountries((current) => (current.includes(trip.country) ? current : [...current, trip.country]));
    navigateTo("trips");
  };

  const deleteTrip = (tripId: string) => {
    setTrips((current) => current.filter((item) => item.id !== tripId));
    navigateTo("trips");
  };

  return (
    <main className={mainBackground}>
      <div className="mx-auto min-h-screen w-full max-w-md overflow-hidden pb-28">
        <div>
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
              activeQuickFilter={activeQuickFilter}
              setActiveQuickFilter={setActiveQuickFilter}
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
              setPage={navigateTo}
            />
          )}
          {onboarded && page === "trips" && (
            <TripsPage
              lang={lang}
              trips={trips}
              places={places}
              visitedCountries={visitedCountries}
              setVisitedCountries={setVisitedCountries}
              onBrowseCountry={(code) => {
                setCountry(code);
                navigateTo("search");
              }}
              onAdd={() => openTripEditor(null)}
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
              visitedCountryCount={visitedCountries.length}
              profileName={profileName}
              setProfileName={setProfileName}
              exchangeSchool={exchangeSchool}
              setExchangeSchool={setExchangeSchool}
              profileCity={exchangeCity}
              setProfileCity={setExchangeCity}
              onSignOut={() => onSignOut(lang)}
            />
          )}
        </div>
      </div>
      {onboarded && <BottomNav lang={lang} page={page} setPage={navigateTo} />}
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
                    {cityName}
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
    <div className="space-y-6 px-5 pt-5">
      <header className="flex items-center justify-between">
        <div className="relative">
          <button className="flex items-center gap-3 text-left" onClick={() => setCityPickerOpen((open) => !open)}>
            <span className="grid h-10 w-10 place-items-center rounded-full border border-sky-100 bg-white/90 text-sky-500 shadow-soft">
              <Icon name="location_on" />
            </span>
            <span>
              <span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
                {c.exchangeCity}
              </span>
              <span className="flex items-center gap-1 text-lg font-bold">{exchangeCity}, France <Icon name="expand_more" /></span>
            </span>
          </button>
          {cityPickerOpen && (
            <div className="picker-popover absolute left-0 top-14 z-30 w-72 rounded-[1.75rem] border border-white/80 bg-white/95 p-3 shadow-nav backdrop-blur-2xl">
              <div className="grid grid-cols-2 gap-2">
                {primaryCities.map((cityName) => (
                  <button
                    key={cityName}
                    className={`rounded-full px-3 py-2 text-sm font-bold transition duration-300 active:scale-95 ${exchangeCity === cityName ? "bg-sky-50 text-sky-700 shadow-soft" : "bg-slate-50 text-slate-600 hover:bg-sky-50/80"}`}
                    onClick={() => selectExchangeCity(cityName)}
                  >
                    {cityName}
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
                      {cityName}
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

      <section className="relative overflow-hidden rounded-[2rem] border border-white/40 bg-gradient-to-br from-sky-400 via-sky-300 to-cyan-200 p-5 text-white shadow-sky">
        <div className="absolute -right-8 -top-8 h-36 w-36 rounded-full bg-white/20 blur-2xl" />
        <div className="absolute -bottom-10 -left-8 h-32 w-32 rounded-full bg-cyan-100/30 blur-2xl" />
        <div className="relative space-y-3">
          <div className="inline-flex items-center gap-1 rounded-full border border-white/30 bg-white/25 px-3 py-1 text-xs font-bold backdrop-blur">
            <Icon name="diversity_3" filled /> {c.heroBadge}
          </div>
          <h1 className="text-xl font-bold leading-tight">{c.heroTitle}</h1>
          <p className="text-sm text-sky-50">{c.heroSubtitle}</p>
          <button
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-sm font-bold text-sky-600 shadow-soft transition active:scale-95"
            onClick={() => onShare()}
          >
            <Icon name="add_location_alt" /> {c.sharePlace}
          </button>
        </div>
      </section>

      <SectionHeader title={c.latestShared} icon="diversity_3" />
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
        <div className="-mx-5 -mb-4 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-6 no-scrollbar">
          {sharedPlaces.slice(0, 8).map((place) => (
            <WidePlaceCard
              key={place.id}
              place={localizePlace(place, lang)}
              subtitle={placeSubtitle(localizePlace(place, lang), lang)}
              saved={saved.includes(place.id)}
              onOpen={() => onOpenPlace(place)}
              onSave={() => onSave(place.id)}
              reviewLabel={reviewSummary(reviewStats[place.id], lang)}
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
  onBrowseCountry,
}: {
  lang: Lang;
  visitedCountries: string[];
  setVisitedCountries: (codes: string[]) => void;
  places: Place[];
  onShare: (countryCode?: CountryCode) => void;
  onOpenPlace: (place: Place) => void;
  onBrowseCountry: (countryCode: string) => void;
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
                <div className="px-4 py-4 text-white" style={flagHeader(item.code)}>
                  <h3 className="text-xl font-extrabold">{item[lang]}</h3>
                </div>
                <FlagStripes code={item.code} />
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
                  <div className="mt-auto flex items-center justify-between pt-1">
                    <button className="flex items-center text-xs font-bold text-sky-600" onClick={() => onBrowseCountry(item.code)}>
                      {c.placesCount.replace("{n}", String(countryPlaces.length))} <Icon name="chevron_right" />
                    </button>
                    <button
                      className="grid h-9 w-9 place-items-center rounded-full bg-sky-500 text-white transition active:scale-95"
                      onClick={() => onShare(item.code)}
                      aria-label={`${c.shareFromCountry} · ${item[lang]}`}
                    >
                      <Icon name="add" />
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

// Each country's flag colors. `base` is the flag color used behind white text (picked dark
// enough to read), `stripes` is the whole flag, shown as a thin band.
const flagColors: Record<string, { base: string; stripes: string[] }> = {
  FR: { base: "#0055A4", stripes: ["#0055A4", "#FFFFFF", "#EF4135"] },
  DE: { base: "#DD0000", stripes: ["#000000", "#DD0000", "#FFCE00"] },
  IT: { base: "#009246", stripes: ["#009246", "#FFFFFF", "#CE2B37"] },
  ES: { base: "#AA151B", stripes: ["#AA151B", "#F1BF00", "#AA151B"] },
  CH: { base: "#DA291C", stripes: ["#DA291C", "#FFFFFF", "#DA291C"] },
  NL: { base: "#21468B", stripes: ["#AE1C28", "#FFFFFF", "#21468B"] },
  PT: { base: "#046A38", stripes: ["#046A38", "#DA291C"] },
  BE: { base: "#EF3340", stripes: ["#000000", "#FDDA24", "#EF3340"] },
  GB: { base: "#012169", stripes: ["#012169", "#FFFFFF", "#C8102E"] },
  AT: { base: "#ED2939", stripes: ["#ED2939", "#FFFFFF", "#ED2939"] },
  CZ: { base: "#11457E", stripes: ["#FFFFFF", "#D7141A", "#11457E"] },
  HU: { base: "#436F4D", stripes: ["#CD2A3E", "#FFFFFF", "#436F4D"] },
  PL: { base: "#DC143C", stripes: ["#FFFFFF", "#DC143C"] },
  GR: { base: "#0D5EAF", stripes: ["#0D5EAF", "#FFFFFF", "#0D5EAF"] },
  HR: { base: "#171796", stripes: ["#FF0000", "#FFFFFF", "#171796"] },
  DK: { base: "#C8102E", stripes: ["#C8102E", "#FFFFFF", "#C8102E"] },
  SE: { base: "#006AA7", stripes: ["#006AA7", "#FECC00", "#006AA7"] },
  NO: { base: "#BA0C2F", stripes: ["#BA0C2F", "#FFFFFF", "#00205B"] },
  FI: { base: "#002F6C", stripes: ["#FFFFFF", "#002F6C", "#FFFFFF"] },
  IS: { base: "#02529C", stripes: ["#02529C", "#FFFFFF", "#DC1E35"] },
  MT: { base: "#CF142B", stripes: ["#FFFFFF", "#CF142B"] },
  SI: { base: "#005DA4", stripes: ["#FFFFFF", "#005DA4", "#ED1C24"] },
  SK: { base: "#0B4EA2", stripes: ["#FFFFFF", "#0B4EA2", "#EE1C25"] },
  BG: { base: "#00966E", stripes: ["#FFFFFF", "#00966E", "#D62612"] },
  RO: { base: "#002B7F", stripes: ["#002B7F", "#FCD116", "#CE1126"] },
  EE: { base: "#0072CE", stripes: ["#0072CE", "#000000", "#FFFFFF"] },
  LV: { base: "#9E3039", stripes: ["#9E3039", "#FFFFFF", "#9E3039"] },
  LT: { base: "#006A44", stripes: ["#FDB913", "#006A44", "#C1272D"] },
  LU: { base: "#EF3340", stripes: ["#EF3340", "#FFFFFF", "#00A3E0"] },
  LI: { base: "#002B7F", stripes: ["#002B7F", "#CE1126"] },
  MC: { base: "#CE1126", stripes: ["#CE1126", "#FFFFFF"] },
  SM: { base: "#2F7FB8", stripes: ["#FFFFFF", "#5EB6E4"] },
  VA: { base: "#A88A00", stripes: ["#FFE000", "#FFFFFF"] },
  IE: { base: "#169B62", stripes: ["#169B62", "#FFFFFF", "#FF883E"] },
  TR: { base: "#E30A17", stripes: ["#E30A17", "#FFFFFF", "#E30A17"] },
};
const defaultFlag = { base: "#0EA5E9", stripes: ["#0EA5E9"] };

function flagHeader(code: string) {
  const { base } = flagColors[code] ?? defaultFlag;
  return { background: `linear-gradient(135deg, ${base}, ${base}d0)` };
}

function FlagStripes({ code, className = "h-1.5" }: { code: string; className?: string }) {
  const { stripes } = flagColors[code] ?? defaultFlag;
  return (
    <span className={`flex overflow-hidden ${className}`} aria-hidden="true">
      {stripes.map((color, index) => (
        <span key={index} className="flex-1" style={{ background: color }} />
      ))}
    </span>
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
  // Shared places come first in `places`, so students' tips lead and examples fill in after.
  const wishPlaces = places.filter((place) => wishCountries.includes(place.country));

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
      <div className="flex flex-wrap gap-1.5">
        {countries
          .filter((item) => wishCountries.includes(item.code))
          .map((item) => (
            <span key={item.code} className="rounded-full bg-white/80 px-3 py-1 text-xs font-bold text-sky-700 shadow-soft">
              {item[lang]}
            </span>
          ))}
      </div>
      {wishPlaces.length === 0 ? (
        <p className="rounded-[1.7rem] border border-white/70 bg-white/90 p-4 text-sm font-semibold text-slate-500 shadow-soft">{c.wishEmpty}</p>
      ) : (
        <div className="-mx-5 -mb-4 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-6 no-scrollbar">
          {wishPlaces.slice(0, 8).map((place) => (
            <WidePlaceCard
              key={place.id}
              place={localizePlace(place, lang)}
              subtitle={placeSubtitle(localizePlace(place, lang), lang)}
              saved={saved.includes(place.id)}
              onOpen={() => onOpenPlace(place)}
              onSave={() => onSave(place.id)}
              reviewLabel={reviewSummary(reviewStats[place.id], lang)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function SearchPage({
  lang,
  country,
  setCountry,
  countryOptions,
  searchQuery,
  setSearchQuery,
  activeFilter,
  setActiveFilter,
  activeQuickFilter,
  setActiveQuickFilter,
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
  activeQuickFilter: QuickFilter;
  setActiveQuickFilter: (filter: QuickFilter) => void;
  places: Place[];
  onOpenPlace: (place: Place) => void;
  onSave: (id: string) => void;
  saved: string[];
}) {
  const c = copy[lang];
  const allCountryOptions = ["All", ...countryOptions];
  const [expandedCountries, setExpandedCountries] = useState(false);
  const [expandedFilters, setExpandedFilters] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const visibleCountries = expandedCountries ? allCountryOptions : allCountryOptions.slice(0, 2);
  const visibleFilters = expandedFilters ? searchFilters : searchFilters.slice(0, 2);
  useEffect(() => {
    const startTimer = window.setTimeout(() => setIsLoading(true), 0);
    const endTimer = window.setTimeout(() => setIsLoading(false), 280);
    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(endTimer);
    };
  }, [searchQuery, country, activeFilter, activeQuickFilter]);
  return (
    <div className="space-y-5 px-5 pt-5">
      <SearchBox placeholder={c.searchPlaceholder} value={searchQuery} onChange={setSearchQuery} onClear={() => setSearchQuery("")} />
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 no-scrollbar">
        {quickFilters.map((filter) => (
          <button
            key={filter}
            className={`shrink-0 rounded-full px-3 py-2 text-xs font-bold transition duration-300 active:scale-95 ${activeQuickFilter === filter ? "bg-sky-500 text-white shadow-blue" : "bg-white/80 text-slate-500 shadow-soft"}`}
            onClick={() => setActiveQuickFilter(filter)}
          >
            {c.quickFilters[filter]}
          </button>
        ))}
      </div>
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
          {visibleFilters.map((filter) => (
            <button
              key={filter}
              className={`flex min-w-0 items-center justify-center gap-0.5 rounded-full px-2 py-1.5 text-xs font-bold transition duration-300 active:scale-95 ${activeFilter === filter ? "bg-sky-100 text-sky-700 shadow-soft" : "bg-white/75 text-slate-500 hover:bg-sky-50"}`}
              onClick={() => setActiveFilter(filter)}
            >
              {activeFilter === filter && <Icon name="check" />}
              {filterCopy[lang][filter]}
            </button>
          ))}
          <button
            className="flex items-center justify-center gap-0.5 rounded-full bg-white/75 px-2.5 py-1.5 text-xs font-bold text-slate-500 transition duration-300 active:scale-95 hover:bg-sky-50"
            onClick={() => setExpandedFilters((expanded) => !expanded)}
          >
            {c.moreCities} <Icon name={expandedFilters ? "expand_less" : "expand_more"} />
          </button>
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
            {places.map((place) => (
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
                  <span className="rounded-full bg-white px-2 py-1 text-[11px] font-bold text-sky-600">{localizePlace(place, lang).tags[0]}</span>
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
}: {
  lang: Lang;
  place: Place;
  saved: boolean;
  visited: boolean;
  onSave: () => void;
  onToggleVisited: () => void;
  setPage: (page: Page) => void;
}) {
  const c = copy[lang];
  const displayPlace = localizePlace(place, lang);
  const studentInfo = getStudentInfo(place, lang);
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
          <button className="glass-icon" onClick={() => setPage("home")} aria-label="Back home">
            <Icon name="arrow_back_ios_new" />
          </button>
          <div className="flex gap-2">
            <button className="glass-icon" aria-label="Share">
              <Icon name="ios_share" />
            </button>
            <button className={`glass-icon ${saved ? "text-rose-500" : "text-slate-700"}`} onClick={() => onSave()} aria-label="Save">
              <Icon name="favorite" filled={saved} />
            </button>
          </div>
        </div>
        <div className="absolute bottom-6 left-5 right-5 text-white">
          <div className="mb-3 flex flex-wrap gap-2">
            {displayPlace.tags.map((tag) => (
              <span key={tag} className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold backdrop-blur">
                {tag}
              </span>
            ))}
          </div>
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
            {place.imageFile && (
              <a
                className="shrink-0 text-[11px] font-semibold text-amber-700/80 underline"
                href={`https://commons.wikimedia.org/wiki/File:${encodeURIComponent(place.imageFile)}`}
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
            {place.imageFile && (
              <a
                className="ml-auto shrink-0 text-[11px] underline"
                href={`https://commons.wikimedia.org/wiki/File:${encodeURIComponent(place.imageFile)}`}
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
        <section className="rounded-[2rem] border border-white/70 bg-white/90 p-4 shadow-soft">
          <div className="flex items-center gap-3">
            <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${visited ? "bg-sky-500 text-white" : "bg-sky-50 text-sky-500"}`}>
              <Icon name={visited ? "where_to_vote" : "add_location_alt"} filled={visited} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-bold">{visited ? c.checkedIn : c.checkIn}</h2>
              <p className="text-sm text-slate-500">{c.checkInHint}</p>
            </div>
            <button
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold transition active:scale-95 ${visited ? "bg-sky-50 text-sky-700" : "bg-sky-500 text-white shadow-blue"}`}
              onClick={onToggleVisited}
            >
              {visited ? c.checkedIn : c.checkIn}
            </button>
          </div>
        </section>
        <section className="grid gap-3">
          <InfoRow
            icon="pin_drop"
            title={c.address}
            value={displayPlace.address || `${displayPlace.city}, ${displayPlace.area}`}
            action={c.openMap}
            actionHref={googleMapsSearchUrl(place)}
          />
          {displayPlace.hours && <InfoRow icon="schedule" title={c.openingHours} value={displayPlace.hours} />}
          {displayPlace.price && <InfoRow icon="confirmation_number" title={c.budget} value={displayPlace.price} />}
          {displayPlace.studentDeal && <InfoRow icon="school" title={c.studentDeal} value={displayPlace.studentDeal} />}
        </section>
        {isExample && (
          <section className="rounded-[2rem] border border-white/70 bg-white/90 p-4 shadow-soft">
            <SectionHeader title={c.studentInfo} icon="school" />
            <div className="mt-4 grid gap-2">
              <MiniInfo icon="payments" title={c.estimatedCost} value={studentInfo.cost} />
              <MiniInfo icon="hourglass_top" title={c.stayTime} value={studentInfo.duration} />
              <MiniInfo icon="wb_twilight" title={c.bestTime} value={studentInfo.bestTime} />
              <MiniInfo icon="event_available" title={c.bookingTip} value={studentInfo.booking} />
              <MiniInfo icon="directions_transit" title={c.transportTip} value={studentInfo.transport} />
            </div>
          </section>
        )}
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
                    <span className="rounded-full bg-sky-50 px-2 py-1 text-xs font-bold text-sky-600">{displayPlace.tags[0]}</span>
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
  setPage,
}: {
  lang: Lang;
  initialDraft: ShareDraft;
  profileName: string;
  setProfileName: (value: string) => void;
  onShared: (spot: SharedSpot) => void;
  setPage: (page: Page) => void;
}) {
  const c = copy[lang];
  const [countryCode, setCountryCode] = useState<CountryCode>(initialDraft.country);
  const [city, setCity] = useState(initialDraft.city);
  const [name, setName] = useState(initialDraft.name);
  const [category, setCategory] = useState<SpotCategory | "">("");
  const [tip, setTip] = useState("");
  const [cost, setCost] = useState("");
  const [tags, setTags] = useState<SpotTag[]>([]);
  const [showMore, setShowMore] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const canPublish =
    city.trim().length > 0 &&
    name.trim().length > 0 &&
    category !== "" &&
    tip.trim().length >= limits.tipMin &&
    profileName.trim().length > 0 &&
    !submitting;

  const toggleTag = (tag: SpotTag) => {
    setTags((current) => (current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag]));
  };

  const publish = async () => {
    setSubmitting(true);
    setError("");
    const result = await postJson<{ spot: SharedSpot }>("/api/spots", {
      country: countryCode,
      city,
      name,
      category,
      tip,
      cost,
      tags,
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
      <BackHeader title={c.sharePlaceTitle} onBack={() => setPage("home")} />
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
        <button className="flex w-full items-center justify-between text-sm font-bold text-slate-600" onClick={() => setShowMore((open) => !open)} aria-expanded={showMore}>
          {c.moreDetails}
          <span className="text-sky-500"><Icon name={showMore ? "expand_less" : "expand_more"} /></span>
        </button>
        {showMore && (
          <div className="mt-4 space-y-4">
            <label className="block text-xs font-bold text-slate-500">
              {c.costOptional}
              <input className="profile-field" maxLength={limits.cost} placeholder={c.costPlaceholder} value={cost} onChange={(event) => setCost(event.target.value)} />
            </label>
            <div>
              <p className="text-xs font-bold text-slate-500">{c.extraTags}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {spotTags.map((tag) => {
                  const active = tags.includes(tag);
                  return (
                    <button
                      key={tag}
                      className={`rounded-full border px-3 py-2 text-xs font-bold transition active:scale-95 ${active ? "border-sky-500 bg-sky-500 text-white" : "border-sky-100 bg-sky-50 text-sky-700"}`}
                      onClick={() => toggleTag(tag)}
                      aria-pressed={active}
                    >
                      {filterCopy[lang][tag]}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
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
  onBrowseCountry: (countryCode: string) => void;
  onAdd: () => void;
  onEdit: (tripId: string) => void;
  onOpenPlace: (place: Place) => void;
  onShare: (countryCode?: CountryCode, city?: string, name?: string) => void;
}) {
  const c = copy[lang];
  const [expanded, setExpanded] = useState<string | null>(null);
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
          <button className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-sky-500 px-4 py-2.5 text-sm font-bold text-white transition active:scale-95" onClick={onAdd}>
            <Icon name="add" /> {c.addTrip}
          </button>
        </div>
      </section>
      <YourTrips
        lang={lang}
        visitedCountries={visitedCountries}
        setVisitedCountries={setVisitedCountries}
        places={places}
        onShare={onShare}
        onOpenPlace={onOpenPlace}
        onBrowseCountry={onBrowseCountry}
      />
      <SectionHeader title={c.journal} icon="edit_note" />
      {sorted.length === 0 ? (
        <EmptyState icon="luggage" title={c.noTrips} hint={c.noTripsHint} />
      ) : (
        <div className="space-y-4">
          {sorted.map((trip) => {
            const knownPlaces = trip.placeIds.flatMap((id) => places.filter((place) => place.id === id));
            const open = expanded === trip.id;
            return (
              <article key={trip.id} className="overflow-hidden rounded-[1.8rem] bg-white shadow-soft">
                <div className="flex items-center justify-between gap-3 px-4 py-3 text-white" style={flagHeader(trip.country)}>
                  <div className="flex min-w-0 items-center gap-2">
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-extrabold">
                        {countryName(trip.country, lang)}
                        {trip.city ? ` · ${trip.city}` : ""}
                      </h2>
                      {trip.month && <p className="text-xs font-semibold text-white/85">{formatMonth(trip.month, lang)}</p>}
                    </div>
                  </div>
                  <button className="shrink-0 rounded-full bg-white/25 px-3 py-1.5 text-xs font-bold backdrop-blur transition active:scale-95" onClick={() => onEdit(trip.id)}>
                    {c.edit}
                  </button>
                </div>
                <FlagStripes code={trip.country} />
                <div className="space-y-3 p-4">
                  {(knownPlaces.length > 0 || trip.customPlaces.length > 0) && (
                    <div className="flex flex-wrap gap-1.5">
                      {knownPlaces.map((place) => (
                        <button
                          key={place.id}
                          className="flex items-center gap-1 rounded-full bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-700 transition active:scale-95"
                          onClick={() => onOpenPlace(place)}
                        >
                          <Icon name="place" /> {localizePlace(place, lang).name}
                        </button>
                      ))}
                      {trip.customPlaces.map((name) => (
                        <span key={name} className="flex items-center gap-1 rounded-full bg-amber-50 py-1 pl-3 pr-1 text-xs font-bold text-amber-800">
                          {name}
                          <button
                            className="rounded-full bg-white px-2 py-0.5 text-[11px] text-sky-600 transition active:scale-95"
                            onClick={() => onShare(trip.country as CountryCode, trip.city, name)}
                          >
                            {c.shareThisPlace}
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  {trip.thoughts && (
                    <div>
                      <p className={`whitespace-pre-line text-sm leading-6 text-slate-600 ${open ? "" : "line-clamp-3"}`}>{trip.thoughts}</p>
                      {trip.thoughts.length > 90 && (
                        <button className="mt-1 text-xs font-bold text-sky-600" onClick={() => setExpanded(open ? null : trip.id)}>
                          {open ? c.showLess : c.showMore}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function TripEditor({
  lang,
  trip,
  places,
  onSave,
  onDelete,
  onCancel,
}: {
  lang: Lang;
  trip: Trip | null;
  places: Place[];
  onSave: (trip: Trip) => void;
  onDelete: (tripId: string) => void;
  onCancel: () => void;
}) {
  const c = copy[lang];
  const [country, setCountry] = useState(trip?.country ?? "FR");
  const [city, setCity] = useState(trip?.city ?? "");
  const [month, setMonth] = useState(trip?.month ?? "");
  const [placeIds, setPlaceIds] = useState<string[]>(trip?.placeIds ?? []);
  const [customPlaces, setCustomPlaces] = useState<string[]>(trip?.customPlaces ?? []);
  const [customDraft, setCustomDraft] = useState("");
  const [thoughts, setThoughts] = useState(trip?.thoughts ?? "");
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const countryPlaces = places.filter((place) => place.country === country);
  // Suggest known places as the user types; with an empty box, offer a few to get started.
  const query = customDraft.trim().toLowerCase();
  const suggestions = countryPlaces
    .filter((place) => !placeIds.includes(place.id))
    .filter((place) => {
      if (!query) return true;
      const localized = localizePlace(place, lang);
      return `${place.name} ${place.nameZh ?? ""} ${place.city} ${localized.city}`.toLowerCase().includes(query);
    })
    .slice(0, query ? 5 : 3);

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
                {name}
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
        <div className="flex gap-2">
          <input
            className="profile-field mt-0 flex-1"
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
          <button className="shrink-0 rounded-full bg-sky-500 px-4 text-sm font-bold text-white disabled:opacity-40" disabled={!customDraft.trim()} onClick={addCustomPlace}>
            {c.add}
          </button>
        </div>
        {suggestions.length > 0 && (
          <ul className="overflow-hidden rounded-[1.25rem] border border-sky-100 bg-white">
            {suggestions.map((place) => (
              <li key={place.id}>
                <button
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-sky-50"
                  onClick={() => {
                    setPlaceIds([...placeIds, place.id]);
                    setCustomDraft("");
                  }}
                >
                  <span className="text-sky-500"><Icon name="add_circle" /></span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{localizePlace(place, lang).name}</span>
                  <span className="shrink-0 text-xs text-slate-400">{lang === "zh" && place.nameZh ? place.nameZh : localizePlace(place, lang).city}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="rounded-[2rem] border border-white/70 bg-white/90 p-4 shadow-soft">
        <label className="text-sm font-bold text-slate-700" htmlFor="trip-thoughts">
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

function ProfilePage({
  lang,
  savedPlaces,
  visitedPlaces,
  reviewCount,
  shareCount,
  tripCount,
  visitedCountryCount,
  profileName,
  setProfileName,
  exchangeSchool,
  setExchangeSchool,
  profileCity,
  setProfileCity,
  onSignOut,
}: {
  lang: Lang;
  savedPlaces: Place[];
  visitedPlaces: Place[];
  reviewCount: number;
  shareCount: number;
  tripCount: number;
  visitedCountryCount: number;
  profileName: string;
  setProfileName: (value: string) => void;
  exchangeSchool: string;
  setExchangeSchool: (value: string) => void;
  profileCity: string;
  setProfileCity: (value: string) => void;
  onSignOut: () => void;
}) {
  const c = copy[lang];
  const [avatar, setAvatar] = useState<string | null>(null);
  const [profileEditorOpen, setProfileEditorOpen] = useState(false);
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
    medal("globetrotter", "public", visitedCountryCount, 5),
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

  const uploadAvatar = (file: File | undefined) => {
    if (!file) return;
    setAvatar(URL.createObjectURL(file));
  };

  return (
    <div className="space-y-5 px-5 pt-5">
      <section className="relative overflow-hidden rounded-[2.3rem] border border-white/70 bg-white/90 p-5 text-center shadow-soft">
        <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-br from-sky-300 to-cyan-100" />
        <div className="relative">
          <label className="relative mx-auto grid h-24 w-24 cursor-pointer place-items-center overflow-hidden rounded-full border-4 border-white bg-gradient-to-br from-sky-100 to-cyan-50 text-2xl font-extrabold text-sky-700 shadow-soft transition duration-300 active:scale-95" aria-label={c.changeAvatar}>
            {avatar ? <img alt="" className="h-full w-full object-cover" src={avatar} /> : initials}
            <input className="sr-only" type="file" accept="image/*" onChange={(event) => uploadAvatar(event.target.files?.[0])} />
          </label>
          <div className="mt-3 flex items-center justify-center gap-2">
            <h1 className="text-2xl font-bold">{profileName.trim() || c.unnamedStudent}</h1>
            <button className="grid h-8 w-8 place-items-center rounded-full bg-sky-50 text-sky-600" onClick={() => setProfileEditorOpen((open) => !open)} aria-label={c.editProfile}>
              <Icon name="edit" />
            </button>
          </div>
          <p className="text-sm text-slate-500">{exchangeSchool}</p>
          <p className="mt-1 text-sm font-bold text-sky-700">
            {profileCity}, France
          </p>
          {visitedCountryCount > 0 && (
            <p className="mt-1 text-xs font-bold text-slate-400">
              {c.countriesVisited.replace("{n}", String(visitedCountryCount))}
            </p>
          )}
          {profileEditorOpen && (
            <div className="picker-popover mt-4 space-y-3 rounded-[1.5rem] bg-white/85 p-4 text-left shadow-soft">
              <label className="block text-xs font-bold text-slate-500">
                {c.displayName}
                <input className="profile-field" placeholder={c.namePlaceholder} value={profileName} onChange={(event) => setProfileName(event.target.value)} />
              </label>
              <label className="block text-xs font-bold text-slate-500">
                {c.exchangeSchool}
                <input className="profile-field" value={exchangeSchool} onChange={(event) => setExchangeSchool(event.target.value)} />
              </label>
              <div>
                <p className="text-xs font-bold text-slate-500">{c.exchangeCityLabel}</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {cities.map((cityName) => (
                    <button
                      key={cityName}
                      className={`rounded-full px-3 py-2 text-sm font-bold transition duration-300 active:scale-95 ${profileCity === cityName ? "bg-sky-500 text-white shadow-blue" : "bg-sky-50/80 text-slate-600 hover:bg-sky-100"}`}
                      onClick={() => setProfileCity(cityName)}
                    >
                      {cityName}
                    </button>
                  ))}
                </div>
              </div>
              <button className="w-full rounded-full bg-sky-500 py-3 text-sm font-bold text-white shadow-blue" onClick={() => setProfileEditorOpen(false)}>
                {c.saveChanges}
              </button>
            </div>
          )}
        </div>
      </section>
      <section className="grid grid-cols-3 gap-3">
        <Stat value={savedPlaces.length} label={c.saved} />
        <Stat value={reviewCount} label={c.reviews} />
        <Stat value={checkInCount} label={c.checkIns} />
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

function WidePlaceCard({
  place,
  subtitle,
  saved,
  onOpen,
  onSave,
  reviewLabel,
}: {
  place: Place;
  subtitle: string;
  saved: boolean;
  onOpen: () => void;
  onSave: () => void;
  reviewLabel: string;
}) {
  return (
    <article className="min-w-[270px] snap-start overflow-hidden rounded-[2rem] border border-sky-100/70 bg-white shadow-soft">
      <div
        className="block w-full cursor-pointer text-left"
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") onOpen();
        }}
      >
        <div className="relative h-44 overflow-hidden">
          <PlaceImage place={place} className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/55 to-transparent" />
          <button
            aria-label="Save place"
            className={`absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/90 ${saved ? "text-rose-500" : "text-slate-400"}`}
            onClick={(event) => {
              event.stopPropagation();
              onSave();
            }}
          >
            <Icon name="favorite" filled={saved} />
          </button>
        </div>
        <div className="p-4">
          <h3 className="truncate text-lg font-bold">{place.name}</h3>
          <p className="mt-1 truncate text-sm text-slate-500">{subtitle}</p>
          <div className="mt-3 flex items-center justify-between">
            <span className="rounded-full bg-sky-50 px-2 py-1 text-xs font-bold text-sky-600">{place.tags[0]}</span>
            <span className="text-xs font-bold text-slate-400">{reviewLabel}</span>
          </div>
        </div>
      </div>
    </article>
  );
}

function BottomNav({ lang, page, setPage }: { lang: Lang; page: Page; setPage: (page: Page) => void }) {
  const c = copy[lang];
  const navPage = page === "detail" || page === "review" ? "saved" : page === "share" ? "home" : page === "tripEdit" ? "trips" : page;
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

function MiniInfo({ icon, title, value }: { icon: string; title: string; value: string }) {
  return (
    <div className="flex items-start gap-3 rounded-[1.35rem] bg-sky-50/70 p-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-sky-500">
        <Icon name={icon} />
      </span>
      <div>
        <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-slate-400">{title}</h3>
        <p className="mt-0.5 text-sm font-semibold leading-5 text-slate-700">{value}</p>
      </div>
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
          <FlagStripes code={value} className="h-3 w-5 rounded-sm ring-1 ring-slate-200" />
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
  Art: { icon: "palette", gradient: "from-fuchsia-300 to-rose-200" },
  Food: { icon: "restaurant", gradient: "from-amber-300 to-orange-200" },
  Nature: { icon: "forest", gradient: "from-emerald-300 to-teal-200" },
  "Hidden Gem": { icon: "diamond", gradient: "from-violet-300 to-sky-200" },
  "City Walk": { icon: "directions_walk", gradient: "from-sky-300 to-cyan-200" },
  Nightlife: { icon: "nightlife", gradient: "from-slate-500 to-indigo-300" },
  Viewpoint: { icon: "landscape", gradient: "from-cyan-300 to-blue-200" },
};

// Places without a photo get a colored tile based on their category.
function PlaceImage({ place, className }: { place: Place; className: string }) {
  if (place.image) return <img alt="" className={className} src={place.image} />;
  // Tags may already be translated, so match a category by its English or Chinese label.
  const category = spotCategories.find((item) => place.tags.includes(filterCopy.en[item]) || place.tags.includes(filterCopy.zh[item]));
  const art = categoryArt[category ?? "City Walk"];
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
    <div className="fixed inset-0 z-[70] flex items-end justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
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
            <span>{achievement.done}/{achievement.total} · {achievement.progress}%</span>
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

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-3xl border border-white/70 bg-white/90 p-4 text-center shadow-soft">
      <div className="text-2xl font-bold text-sky-600">{value}</div>
      <div className="text-xs font-bold text-slate-400">{label}</div>
    </div>
  );
}
