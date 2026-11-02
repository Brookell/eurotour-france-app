"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  countries,
  countryName,
  limits,
  reviewTags,
  spotCategories,
  spotTags,
  type CountryCode,
  type ReviewTag,
  type SharedReview,
  type SharedSpot,
  type SpotCategory,
  type SpotTag,
} from "./sharing";

type Page = "home" | "search" | "saved" | "detail" | "review" | "share" | "profile";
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

type StoredState = {
  onboarded: boolean;
  lang: Lang;
  profileName: string;
  exchangeSchool: string;
  exchangeCity: string;
  interests: string[];
  savedLists: Record<SavedListId, string[]>;
  visited: string[];
  myReviewIds: string[];
};

// Hand-written French places kept as examples until students share their own. Not verified.
const seedPlaces: Omit<Place, "country" | "source">[] = [
  {
    id: "orsay",
    name: "Musée d'Orsay",
    city: "Paris",
    area: "7th Arrondissement",
    image:
      "https://images.unsplash.com/photo-1566127444979-b3d2b654e3d7?auto=format&fit=crop&w=1200&q=80",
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
    image:
      "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=80",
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
    image:
      "https://images.unsplash.com/photo-1529260830199-42c24126f198?auto=format&fit=crop&w=1200&q=80",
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
    image:
      "https://images.unsplash.com/photo-1519046904884-53103b34b206?auto=format&fit=crop&w=1200&q=80",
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
    image:
      "https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?auto=format&fit=crop&w=1200&q=80",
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
    image:
      "https://images.unsplash.com/photo-1604580864964-0462f5d5b1a8?auto=format&fit=crop&w=1200&q=80",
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
    image:
      "https://images.unsplash.com/photo-1565099824688-e93eb20fe622?auto=format&fit=crop&w=1200&q=80",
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
    image:
      "https://images.unsplash.com/photo-1499856871958-5b9627545d1a?auto=format&fit=crop&w=1200&q=80",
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
    image:
      "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1200&q=80",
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
    image:
      "https://images.unsplash.com/photo-1518005020951-eccb494ad742?auto=format&fit=crop&w=1200&q=80",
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
    image:
      "https://images.unsplash.com/photo-1559128010-7c1ad6e1b6a5?auto=format&fit=crop&w=1200&q=80",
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
    image:
      "https://images.unsplash.com/photo-1533614767277-878595e98d9b?auto=format&fit=crop&w=1200&q=80",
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
    image:
      "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80",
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
    image:
      "https://images.unsplash.com/photo-1618220179428-22790b461013?auto=format&fit=crop&w=1200&q=80",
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
    image:
      "https://images.unsplash.com/photo-1593150345724-8a4d102c168b?auto=format&fit=crop&w=1200&q=80",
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
    image:
      "https://images.unsplash.com/photo-1506377247377-2a5b3b417ebb?auto=format&fit=crop&w=1200&q=80",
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
    image:
      "https://images.unsplash.com/photo-1517457373958-b7bdd4587205?auto=format&fit=crop&w=1200&q=80",
    tags: ["Food", "Art", "Hidden Gem"],
    price: "Free to enter",
    summary:
      "A creative campus with street art, cafés, events, and a skate vibe. It is a good low-pressure place to hang out with friends.",
    address: "87 Quai des Queyries, 33100 Bordeaux",
    hours: "Daily, venue hours vary",
    tip: "Check event listings before crossing the river.",
  },
];

const examplePlaces: Place[] = seedPlaces.map((place) => ({ ...place, country: "FR", source: "example" }));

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
    exchangeCity: "Exchange City",
    onboardingTitle: "Set up your France exchange",
    onboardingSubtitle: "Choose your city, school, and interests so the app starts with useful recommendations.",
    onboardingStep: "Step",
    yourName: "Your name",
    nameQuestion: "What should we call you?",
    schoolPlaceholder: "Your exchange school",
    schoolQuestion: "Which school are you exchanging at?",
    cityQuestion: "Which French city will you live in?",
    chooseInterests: "Choose interests",
    interestsQuestion: "What do you want to discover first?",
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
    exchangeCityLabel: "Exchange city",
    saveChanges: "Save changes",
    changeAvatar: "Upload photo",
    savedInFrance: "Saved in France",
    savedList: "Saved places",
    savedListHint: "Your personal France shortlist",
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
    loadingHint: "Matching your city and interests...",
    saved: "Saved",
    reviews: "Reviews",
    cities: "Cities",
    checkIns: "Check-ins",
    travelLevel: "Travel level",
    nextTitle: "Next title",
    badgeWall: "Honor titles",
    weeklyQuest: "This week's quests",
    progress: "progress",
    completed: "Completed",
    lockHint: "Keep exploring to unlock",
    achievementDetail: "Title details",
    unlockRule: "Unlock rule",
    currentProgress: "Current progress",
    close: "Close",
    unlocked: "Unlocked",
    locked: "Locked",
    titles: {
      starter: "Campus Explorer",
      collector: "France Collector",
      critic: "Student Critic",
      cityHopper: "City Hopper",
      localGuide: "Local Guide",
      curator: "Taste Curator",
    },
    quests: {
      saveTwo: "Save 2 new places",
      reviewOne: "Write 1 student review",
      checkOne: "Check in at 1 place",
    },
    titleDetails: {
      starter: "Start your France journey by saving your first place.",
      collector: "Build a useful shortlist for museums, cafés, parks, and weekend ideas.",
      critic: "Help other exchange students with practical, honest reviews.",
      cityHopper: "Explore beyond one city and connect places across Europe.",
      localGuide: "Check in often enough to become a reliable local reference.",
      curator: "Combine saves, reviews, cities, and check-ins into a well-rounded travel profile.",
    },
    titleRules: {
      starter: "Save at least 1 place",
      collector: "Save 5 places",
      critic: "Write 15 reviews",
      cityHopper: "Explore 4 cities",
      localGuide: "Check in 8 times",
      curator: "Reach 260 XP",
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
    profileBio: "Exchange at Aix-Marseille University",
    namePlaceholder: "e.g. Lin",
    allCountries: "All",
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
    addressOptional: "Address or area (optional)",
    costOptional: "Rough cost (optional)",
    costPlaceholder: "e.g. Free, €12, €5 with student card",
    studentDealOptional: "Student deal (optional)",
    studentDealPlaceholder: "e.g. Free under 26 with EU residence",
    visitedOptional: "When did you go? (optional)",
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
    examples: "Example places",
    exampleBadge: "Example · not verified",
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
    exchangeCity: "交换城市",
    onboardingTitle: "设置你的法国交换旅程",
    onboardingSubtitle: "选择城市、学校和兴趣，让首页从一开始就更贴近你。",
    onboardingStep: "步骤",
    yourName: "你的名字",
    nameQuestion: "我们应该怎么称呼你？",
    schoolPlaceholder: "你的交换学校",
    schoolQuestion: "你在哪所学校交换？",
    cityQuestion: "你会住在哪个法国城市？",
    chooseInterests: "选择兴趣",
    interestsQuestion: "你想先探索什么？",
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
    exchangeCityLabel: "交换城市",
    saveChanges: "保存修改",
    changeAvatar: "上传照片",
    savedInFrance: "法国收藏",
    savedList: "收藏清单",
    savedListHint: "你的法国旅行候选列表",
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
    loadingHint: "根据你的城市和兴趣匹配中...",
    saved: "收藏",
    reviews: "评论",
    cities: "城市",
    checkIns: "打卡",
    travelLevel: "旅程等级",
    nextTitle: "下一称号",
    badgeWall: "荣誉称号",
    weeklyQuest: "本周挑战",
    progress: "进度",
    completed: "已完成",
    lockHint: "继续探索即可解锁",
    achievementDetail: "称号详情",
    unlockRule: "解锁条件",
    currentProgress: "当前进度",
    close: "关闭",
    unlocked: "已解锁",
    locked: "未解锁",
    titles: {
      starter: "校园探索者",
      collector: "法国收藏家",
      critic: "学生点评官",
      cityHopper: "城市跳跃者",
      localGuide: "本地向导",
      curator: "品味策展人",
    },
    quests: {
      saveTwo: "收藏 2 个新地点",
      reviewOne: "写下 1 条学生评论",
      checkOne: "完成 1 次地点打卡",
    },
    titleDetails: {
      starter: "收藏第一个地点，开启你的法国交换探索记录。",
      collector: "整理出一份真正有用的法国地点清单，包含博物馆、咖啡馆、公园和周末灵感。",
      critic: "用真实体验帮助其他交换生判断一个地点是否值得去。",
      cityHopper: "不要只停留在一座城市，开始把欧洲不同城市串联起来。",
      localGuide: "持续打卡并积累现场经验，成为更可靠的本地参考。",
      curator: "同时积累收藏、评论、城市和打卡，形成完整的个人旅行档案。",
    },
    titleRules: {
      starter: "收藏至少 1 个地点",
      collector: "收藏 5 个地点",
      critic: "写下 15 条评论",
      cityHopper: "探索 4 座城市",
      localGuide: "完成 8 次打卡",
      curator: "达到 260 XP",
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
    profileBio: "交换于艾克斯马赛大学",
    namePlaceholder: "例如：小林",
    allCountries: "全部",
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
    addressOptional: "地址或区域（选填）",
    costOptional: "大概花费（选填）",
    costPlaceholder: "例如：免费、12 欧、学生证 5 欧",
    studentDealOptional: "学生优惠（选填）",
    studentDealPlaceholder: "例如：26 岁以下欧盟居民免费",
    visitedOptional: "什么时候去的？（选填）",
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
    examples: "示例地点",
    exampleBadge: "示例 · 信息未核实",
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
const interestOptions = ["Art", "Food", "Museum", "Nature", "Hidden Gem"];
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

function localizePlace(place: Place, lang: Lang): Place {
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

function reviewCountLabel(count: number, lang: Lang) {
  if (count === 0) return copy[lang].noReviewsYet;
  return `${count} ${count === 1 ? copy[lang].reviewOne : copy[lang].reviewMany}`;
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
  interests: [],
  savedLists: { want: [], weekend: [], nearSchool: [], visited: [] },
  visited: [],
  myReviewIds: [],
};

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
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
      interests: isStringArray(stored.interests) ? stored.interests : [],
      savedLists,
      visited: isStringArray(stored.visited) ? stored.visited : [],
      myReviewIds: isStringArray(stored.myReviewIds) ? stored.myReviewIds : [],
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
  if (!isClient) return <main className={mainBackground} />;
  return <App />;
}

function App() {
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
  const [interests, setInterests] = useState<string[]>(initial.interests);
  const [selected, setSelected] = useState<Place>(examplePlaces[0]);
  const [savedLists, setSavedLists] = useState<Record<SavedListId, string[]>>(initial.savedLists);
  const [visited, setVisited] = useState<string[]>(initial.visited);
  const [myReviewIds, setMyReviewIds] = useState<string[]>(initial.myReviewIds);
  const [sharedPlaces, setSharedPlaces] = useState<Place[]>([]);
  const [reviewCounts, setReviewCounts] = useState<Record<string, number>>({});
  const [sharedStatus, setSharedStatus] = useState<LoadStatus>("loading");
  const [reloadKey, setReloadKey] = useState(0);
  const [reviewText, setReviewText] = useState("");
  const saved = useMemo(() => Array.from(new Set(Object.values(savedLists).flat())), [savedLists]);
  const places = useMemo(() => [...sharedPlaces, ...examplePlaces], [sharedPlaces]);

  useEffect(() => {
    saveStoredState({ onboarded, lang, profileName, exchangeSchool, exchangeCity, interests, savedLists, visited, myReviewIds });
  }, [onboarded, lang, profileName, exchangeSchool, exchangeCity, interests, savedLists, visited, myReviewIds]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/spots")
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((data: { spots: SharedSpot[]; reviewCounts: Record<string, number> }) => {
        if (cancelled) return;
        setSharedPlaces(data.spots.map(sharedSpotToPlace));
        setReviewCounts(data.reviewCounts);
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

  const toggleSaved = (id: string, listId: SavedListId = "want") => {
    setSavedLists((current) => ({
      ...current,
      [listId]: current[listId].includes(id)
        ? current[listId].filter((item) => item !== id)
        : [...current[listId], id],
    }));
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
    openPlace(place);
  };

  const handleReviewed = (review: SharedReview) => {
    setMyReviewIds((current) => [...current, review.id]);
    setReviewCounts((current) => ({ ...current, [review.placeId]: (current[review.placeId] ?? 0) + 1 }));
    setReviewText("");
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
              exchangeSchool={exchangeSchool}
              setExchangeSchool={setExchangeSchool}
              exchangeCity={exchangeCity}
              setExchangeCity={setExchangeCity}
              interests={interests}
              setInterests={setInterests}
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
              sharedStatus={sharedStatus}
              onRetry={retryShared}
              onShare={() => navigateTo("share")}
              onOpenPlace={openPlace}
              onSave={toggleSaved}
              saved={saved}
              reviewCounts={reviewCounts}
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
              saved={saved}
            />
          )}
          {onboarded && page === "saved" && (
            <SavedPage
              lang={lang}
              savedLists={savedLists}
              allPlaces={places}
              onOpenPlace={openPlace}
              onSave={toggleSaved}
              saved={saved}
              reviewCounts={reviewCounts}
            />
          )}
          {onboarded && page === "detail" && (
            <DetailPage
              key={selected.id}
              lang={lang}
              place={selected}
              saved={saved.includes(selected.id)}
              savedListIds={(Object.keys(savedLists) as SavedListId[]).filter((listId) => savedLists[listId].includes(selected.id))}
              visited={visited.includes(selected.id)}
              onSave={(listId) => toggleSaved(selected.id, listId)}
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
              profileName={profileName}
              setProfileName={setProfileName}
              onShared={handleShared}
              setPage={navigateTo}
            />
          )}
          {onboarded && page === "profile" && (
            <ProfilePage
              lang={lang}
              savedPlaces={places.filter((place) => saved.includes(place.id))}
              visitedPlaces={places.filter((place) => visited.includes(place.id))}
              reviewCount={myReviewIds.length}
              profileName={profileName}
              setProfileName={setProfileName}
              exchangeSchool={exchangeSchool}
              setExchangeSchool={setExchangeSchool}
              profileCity={exchangeCity}
              setProfileCity={setExchangeCity}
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
  exchangeSchool,
  setExchangeSchool,
  exchangeCity,
  setExchangeCity,
  interests,
  setInterests,
  onDone,
}: {
  lang: Lang;
  setLang: (lang: Lang) => void;
  profileName: string;
  setProfileName: (value: string) => void;
  exchangeSchool: string;
  setExchangeSchool: (value: string) => void;
  exchangeCity: string;
  setExchangeCity: (value: string) => void;
  interests: string[];
  setInterests: (value: string[]) => void;
  onDone: () => void;
}) {
  const c = copy[lang];
  const [step, setStep] = useState(0);
  const [stepDirection, setStepDirection] = useState<"forward" | "back">("forward");
  const totalSteps = 4;
  const toggleInterest = (interest: string) => {
    setInterests(interests.includes(interest) ? interests.filter((item) => item !== interest) : [...interests, interest]);
  };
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
            {step === 1 && c.schoolQuestion}
            {step === 2 && c.cityQuestion}
            {step === 3 && c.interestsQuestion}
          </h1>
          <p className="mt-3 text-sm leading-6 text-slate-500">{c.onboardingSubtitle}</p>
        </div>
        <div key={`step-${step}`} className={`onboarding-step mt-7 min-h-[245px] ${stepDirection === "forward" ? "onboarding-step-forward" : "onboarding-step-back"}`}>
          {step === 0 && (
            <label className="block text-xs font-bold text-slate-500">
              {c.yourName}
              <input className="profile-field mt-3 text-lg" placeholder={c.namePlaceholder} value={profileName} onChange={(event) => setProfileName(event.target.value)} />
            </label>
          )}
          {step === 1 && (
            <label className="block text-xs font-bold text-slate-500">
              {c.exchangeSchool}
              <input className="profile-field mt-3 text-lg" placeholder={c.schoolPlaceholder} value={exchangeSchool} onChange={(event) => setExchangeSchool(event.target.value)} />
            </label>
          )}
          {step === 2 && (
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
          {step === 3 && (
            <div>
              <p className="text-xs font-bold text-slate-500">{c.chooseInterests}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {interestOptions.map((interest) => (
                  <button
                    key={interest}
                    className={`rounded-full px-3 py-3 text-xs font-bold transition duration-300 active:scale-95 ${interests.includes(interest) ? "bg-sky-100 text-sky-700 shadow-soft" : "bg-slate-50 text-slate-500 hover:bg-sky-50"}`}
                    onClick={() => toggleInterest(interest)}
                  >
                    {filterCopy[lang][interest] ?? interest}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="mt-5 grid grid-cols-[0.75fr_1fr] gap-3">
          <button
            className="rounded-full bg-sky-50 py-3 text-sm font-bold text-slate-500 disabled:opacity-40"
            disabled={step === 0}
            onClick={goBack}
          >
            {c.back}
          </button>
          <button className="rounded-full bg-gradient-to-r from-sky-500 to-blue-500 py-3 text-sm font-bold text-white shadow-blue" onClick={goNext}>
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
  sharedStatus,
  onRetry,
  onShare,
  onOpenPlace,
  onSave,
  saved,
  reviewCounts,
}: {
  lang: Lang;
  setLang: (lang: Lang) => void;
  exchangeCity: string;
  setExchangeCity: (city: string) => void;
  sharedPlaces: Place[];
  sharedStatus: LoadStatus;
  onRetry: () => void;
  onShare: () => void;
  onOpenPlace: (place: Place) => void;
  onSave: (id: string) => void;
  saved: string[];
  reviewCounts: Record<string, number>;
}) {
  const c = copy[lang];
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [showMoreCities, setShowMoreCities] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState(false);
  const primaryCities = ["Aix-en-Provence", "Marseille", "Paris", "Lyon"];
  const moreCities = cities.filter((cityName) => !primaryCities.includes(cityName));
  const featuredExamples = [
    ...examplePlaces.filter((place) => isWeekendPlace(place)),
    ...examplePlaces,
  ].filter((place, index, list) => list.findIndex((item) => item.id === place.id) === index);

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
            onClick={onShare}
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
          <button className="mt-4 rounded-full bg-sky-500 px-5 py-2.5 text-sm font-bold text-white shadow-blue" onClick={onShare}>
            {c.sharePlace}
          </button>
        </section>
      ) : (
        <div className="-mx-5 flex snap-x gap-3 overflow-x-auto px-5 no-scrollbar">
          {sharedPlaces.slice(0, 8).map((place) => (
            <WidePlaceCard
              key={place.id}
              place={localizePlace(place, lang)}
              saved={saved.includes(place.id)}
              onOpen={() => onOpenPlace(place)}
              onSave={() => onSave(place.id)}
              reviewLabel={reviewCountLabel(reviewCounts[place.id] ?? 0, lang)}
            />
          ))}
        </div>
      )}

      <SectionHeader title={c.examples} icon="backpack" badge={c.exampleBadge} />
      <div className="grid grid-cols-2 gap-3">
        {featuredExamples.slice(0, 4).map((place) => (
          <SmallPlaceCard
            key={place.id}
            place={localizePlace(place, lang)}
            saved={saved.includes(place.id)}
            onOpen={() => onOpenPlace(place)}
            onSave={() => onSave(place.id)}
            reviewLabel={reviewCountLabel(reviewCounts[place.id] ?? 0, lang)}
          />
        ))}
      </div>
    </div>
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
                <span className="block truncate text-xs font-semibold text-slate-400">{place.city} · {localizePlace(place, lang).area}</span>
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
  savedListIds,
  visited,
  onSave,
  onToggleVisited,
  setPage,
}: {
  lang: Lang;
  place: Place;
  saved: boolean;
  savedListIds: SavedListId[];
  visited: boolean;
  onSave: (listId?: SavedListId) => void;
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
  const listActions: { id: SavedListId; label: string; icon: string }[] = [
    { id: "want", label: c.wantToGo, icon: "favorite" },
    { id: "weekend", label: c.weekendPlan, icon: "weekend" },
    { id: "nearSchool", label: c.nearSchool, icon: "school" },
  ];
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
          <p className="mt-2 text-sm text-sky-50">{displayPlace.city} · {displayPlace.area}{reviewsStatus === "ready" ? ` · ${reviewCountLabel(reviews.length, lang)}` : ""}</p>
        </div>
      </section>
      <div className="space-y-5 px-5 pt-5">
        {isExample ? (
          <p className="flex items-center gap-1.5 rounded-2xl bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-700">
            <Icon name="info" /> {c.exampleBadge}
          </p>
        ) : (
          <p className="flex items-center gap-1.5 px-1 text-xs font-semibold text-slate-500">
            <Icon name="person" /> {c.sharedBy} {place.author}
            {place.createdAt ? ` · ${formatDate(place.createdAt, lang)}` : ""}
            {place.visitedMonth ? ` · ${c.visitedIn} ${place.visitedMonth}` : ""}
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
        <section className="rounded-[2rem] border border-white/70 bg-white/90 p-4 shadow-soft">
          <h2 className="text-base font-bold">{c.addToList}</h2>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {listActions.map((item) => {
              const active = savedListIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-[1.25rem] px-2 py-3 text-xs font-bold transition active:scale-95 ${active ? "bg-sky-100 text-sky-700 shadow-soft" : "bg-sky-50/70 text-slate-500"}`}
                  onClick={() => onSave(item.id)}
                >
                  <Icon name={item.icon} filled={active} />
                  <span className="max-w-full truncate">{item.label}</span>
                </button>
              );
            })}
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
  savedLists,
  allPlaces,
  onOpenPlace,
  onSave,
  saved,
  reviewCounts,
}: {
  lang: Lang;
  savedLists: Record<SavedListId, string[]>;
  allPlaces: Place[];
  onOpenPlace: (place: Place) => void;
  onSave: (id: string, listId?: SavedListId) => void;
  saved: string[];
  reviewCounts: Record<string, number>;
}) {
  const c = copy[lang];
  const [activeList, setActiveList] = useState<SavedListId | "all">("all");
  const listTabs: { id: SavedListId | "all"; label: string; icon: string }[] = [
    { id: "all", label: c.allSaved, icon: "bookmark" },
    { id: "want", label: c.wantToGo, icon: "favorite" },
    { id: "weekend", label: c.weekendPlan, icon: "weekend" },
    { id: "nearSchool", label: c.nearSchool, icon: "school" },
    { id: "visited", label: c.beenThere, icon: "where_to_vote" },
  ];
  const activeIds = activeList === "all" ? saved : savedLists[activeList];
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
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 no-scrollbar">
        {listTabs.map((tab) => (
          <button
            key={tab.id}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold transition duration-300 active:scale-95 ${activeList === tab.id ? "bg-sky-500 text-white shadow-blue" : "bg-white/80 text-slate-500 shadow-soft"}`}
            onClick={() => setActiveList(tab.id)}
          >
            <Icon name={tab.icon} filled={activeList === tab.id} />
            {tab.label}
          </button>
        ))}
      </div>

      {savedPlaces.length === 0 ? (
        <EmptyState icon="bookmark_add" title={activeList === "all" ? c.emptySaved : c.emptyList} hint={activeList === "all" ? c.emptySavedHint : c.emptyListHint} />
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
                      <p className="mt-1 text-sm text-slate-500">{displayPlace.city} · {displayPlace.area}</p>
                    </div>
                    <button
                      aria-label={c.navSaved}
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sky-50 ${saved.includes(place.id) ? "text-rose-500" : "text-slate-400"}`}
	                      onClick={(event) => {
	                        event.stopPropagation();
	                        onSave(place.id, activeList === "all" ? "want" : activeList);
	                      }}
                    >
                      <Icon name="favorite" filled={saved.includes(place.id)} />
                    </button>
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm leading-5 text-slate-600">{displayPlace.summary}</p>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="rounded-full bg-sky-50 px-2 py-1 text-xs font-bold text-sky-600">{displayPlace.tags[0]}</span>
                    <span className="flex items-center gap-1 text-xs font-bold text-slate-400">
                      <Icon name="rate_review" /> {reviewCountLabel(reviewCounts[place.id] ?? 0, lang)}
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
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const canPublish = reviewText.trim().length >= limits.reviewMin && profileName.trim().length > 0 && !submitting;
  const toggleTag = (tag: ReviewTag) => {
    setSelectedTags((current) => (current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag]));
  };
  const publish = async () => {
    setSubmitting(true);
    setError("");
    const result = await postJson<{ review: SharedReview }>("/api/reviews", {
      placeId: place.id,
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
          <p className="text-sm text-slate-500">{displayPlace.city} · {displayPlace.area}</p>
          <p className="mt-2 rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-sky-600">{c.realTip}</p>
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
                {active && <Icon name="check" />}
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
  profileName,
  setProfileName,
  onShared,
  setPage,
}: {
  lang: Lang;
  profileName: string;
  setProfileName: (value: string) => void;
  onShared: (spot: SharedSpot) => void;
  setPage: (page: Page) => void;
}) {
  const c = copy[lang];
  const [countryCode, setCountryCode] = useState<CountryCode>("FR");
  const [city, setCity] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<SpotCategory | "">("");
  const [tip, setTip] = useState("");
  const [address, setAddress] = useState("");
  const [cost, setCost] = useState("");
  const [studentDeal, setStudentDeal] = useState("");
  const [visitedMonth, setVisitedMonth] = useState("");
  const [tags, setTags] = useState<SpotTag[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const sortedCountries = [...countries].sort((a, b) => a[lang].localeCompare(b[lang], lang === "zh" ? "zh-CN" : "en"));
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
      address,
      cost,
      studentDeal,
      visitedMonth,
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
        <label className="block text-xs font-bold text-slate-500">
          {c.country} *
          <select className="profile-field" value={countryCode} onChange={(event) => setCountryCode(event.target.value as CountryCode)}>
            {sortedCountries.map((item) => (
              <option key={item.code} value={item.code}>
                {item[lang]}
              </option>
            ))}
          </select>
        </label>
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
      <section className="space-y-4 rounded-[2rem] border border-white/70 bg-white/90 p-4 shadow-soft">
        <label className="block text-xs font-bold text-slate-500">
          {c.addressOptional}
          <input className="profile-field" maxLength={limits.address} value={address} onChange={(event) => setAddress(event.target.value)} />
        </label>
        <label className="block text-xs font-bold text-slate-500">
          {c.costOptional}
          <input className="profile-field" maxLength={limits.cost} placeholder={c.costPlaceholder} value={cost} onChange={(event) => setCost(event.target.value)} />
        </label>
        <label className="block text-xs font-bold text-slate-500">
          {c.studentDealOptional}
          <input className="profile-field" maxLength={limits.studentDeal} placeholder={c.studentDealPlaceholder} value={studentDeal} onChange={(event) => setStudentDeal(event.target.value)} />
        </label>
        <label className="block text-xs font-bold text-slate-500">
          {c.visitedOptional}
          <input className="profile-field" type="month" value={visitedMonth} onChange={(event) => setVisitedMonth(event.target.value)} />
        </label>
        <div>
          <p className="text-xs font-bold text-slate-500">{c.extraTags}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {spotTags.map((tag) => {
              const active = tags.includes(tag);
              return (
                <button
                  key={tag}
                  className={`flex items-center gap-1 rounded-full border px-3 py-2 text-xs font-bold transition active:scale-95 ${active ? "border-sky-500 bg-sky-500 text-white shadow-blue" : "border-sky-100 bg-sky-50 text-sky-700"}`}
                  onClick={() => toggleTag(tag)}
                  aria-pressed={active}
                >
                  {active && <Icon name="check" />}
                  {filterCopy[lang][tag]}
                </button>
              );
            })}
          </div>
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

function ProfilePage({
  lang,
  savedPlaces,
  visitedPlaces,
  reviewCount,
  profileName,
  setProfileName,
  exchangeSchool,
  setExchangeSchool,
  profileCity,
  setProfileCity,
}: {
  lang: Lang;
  savedPlaces: Place[];
  visitedPlaces: Place[];
  reviewCount: number;
  profileName: string;
  setProfileName: (value: string) => void;
  exchangeSchool: string;
  setExchangeSchool: (value: string) => void;
  profileCity: string;
  setProfileCity: (value: string) => void;
}) {
  const c = copy[lang];
  const [avatar, setAvatar] = useState<string | null>(null);
  const [profileEditorOpen, setProfileEditorOpen] = useState(false);
  const [selectedAchievement, setSelectedAchievement] = useState<string | null>(null);
  const checkInCount = visitedPlaces.length;
  const cityCount = new Set([...savedPlaces.map((place) => place.city), ...visitedPlaces.map((place) => place.city)]).size;
  const travelScore = savedPlaces.length * 12 + reviewCount * 8 + checkInCount * 10 + cityCount * 14;
  const levelProgress = Math.min(100, Math.round((travelScore / 260) * 100));
  const currentTitle = travelScore >= 220 ? c.titles.localGuide : travelScore >= 150 ? c.titles.cityHopper : c.titles.starter;
  const nextTitle = travelScore >= 220 ? c.titles.curator : travelScore >= 150 ? c.titles.localGuide : c.titles.cityHopper;
  const achievements = [
    { id: "starter", title: c.titles.starter, icon: "explore", current: savedPlaces.length >= 1, progress: Math.min(100, savedPlaces.length * 100), done: Math.min(1, savedPlaces.length), total: 1, detail: c.titleDetails.starter, rule: c.titleRules.starter },
    { id: "collector", title: c.titles.collector, icon: "favorite", current: savedPlaces.length >= 5, progress: Math.min(100, Math.round((savedPlaces.length / 5) * 100)), done: Math.min(5, savedPlaces.length), total: 5, detail: c.titleDetails.collector, rule: c.titleRules.collector },
    { id: "critic", title: c.titles.critic, icon: "rate_review", current: reviewCount >= 15, progress: Math.min(100, Math.round((reviewCount / 15) * 100)), done: Math.min(15, reviewCount), total: 15, detail: c.titleDetails.critic, rule: c.titleRules.critic },
    { id: "cityHopper", title: c.titles.cityHopper, icon: "train", current: cityCount >= 4, progress: Math.min(100, Math.round((cityCount / 4) * 100)), done: Math.min(4, cityCount), total: 4, detail: c.titleDetails.cityHopper, rule: c.titleRules.cityHopper },
    { id: "localGuide", title: c.titles.localGuide, icon: "map", current: checkInCount >= 8, progress: Math.min(100, Math.round((checkInCount / 8) * 100)), done: Math.min(8, checkInCount), total: 8, detail: c.titleDetails.localGuide, rule: c.titleRules.localGuide },
    { id: "curator", title: c.titles.curator, icon: "workspace_premium", current: travelScore >= 260, progress: levelProgress, done: Math.min(260, travelScore), total: 260, detail: c.titleDetails.curator, rule: c.titleRules.curator },
  ];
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
      <section className="overflow-hidden rounded-[2rem] border border-white/70 bg-white/90 p-4 shadow-soft">
        <div className="flex items-center gap-3">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-sky-100 text-sky-600 shadow-soft">
            <Icon name="workspace_premium" filled />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-400">{c.travelLevel}</p>
            <h2 className="truncate text-xl font-bold">{currentTitle}</h2>
            <p className="mt-0.5 text-sm text-slate-500">{c.nextTitle}: {nextTitle}</p>
          </div>
        </div>
        <div className="mt-4 h-3 overflow-hidden rounded-full bg-sky-50">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-300 to-sky-500 transition-all duration-700"
            style={{ width: `${levelProgress}%` }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-xs font-bold text-slate-500">
          <span>{travelScore} XP</span>
          <span>{levelProgress}% {c.progress}</span>
        </div>
      </section>
      <section className="rounded-[2rem] border border-white/70 bg-white/90 p-4 shadow-soft">
        <SectionHeader title={c.badgeWall} icon="military_tech" />
        <div className="mt-4 grid grid-cols-2 gap-3">
          {achievements.map((achievement) => (
            <AchievementCard
              key={achievement.id}
              {...achievement}
              lockHint={c.lockHint}
              onOpen={() => setSelectedAchievement(achievement.id)}
            />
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

function WidePlaceCard({ place, saved, onOpen, onSave, reviewLabel }: { place: Place; saved: boolean; onOpen: () => void; onSave: () => void; reviewLabel: string }) {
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
          <span className="absolute bottom-3 left-3 rounded-full bg-sky-500 px-3 py-1 text-xs font-bold text-white">{place.price}</span>
        </div>
        <div className="p-4">
          <h3 className="truncate text-lg font-bold">{place.name}</h3>
          <p className="mt-1 text-sm text-slate-500">{place.city} · {place.area}</p>
          <div className="mt-3 flex items-center justify-between">
            <span className="rounded-full bg-sky-50 px-2 py-1 text-xs font-bold text-sky-600">{place.tags[0]}</span>
            <span className="text-xs font-bold text-slate-400">{reviewLabel}</span>
          </div>
        </div>
      </div>
    </article>
  );
}

function SmallPlaceCard({ place, saved, onOpen, onSave, reviewLabel }: { place: Place; saved: boolean; onOpen: () => void; onSave: () => void; reviewLabel: string }) {
  return (
    <div
      className="cursor-pointer rounded-[1.7rem] border border-sky-100/70 bg-white p-2 text-left shadow-soft"
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") onOpen();
      }}
    >
      <div className="relative h-32 overflow-hidden rounded-[1.3rem]">
        <PlaceImage place={place} className="h-full w-full object-cover" />
        <button
          aria-label="Save"
          className={`absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-white/90 ${saved ? "text-rose-500" : "text-slate-400"}`}
          onClick={(event) => {
            event.stopPropagation();
            onSave();
          }}
        >
          <Icon name="favorite" filled={saved} />
        </button>
      </div>
      <h3 className="mt-3 truncate font-bold">{place.name}</h3>
      <p className="text-xs text-slate-500">{place.city}</p>
      <p className="mt-2 flex items-center gap-1 text-xs font-bold text-slate-400">
        <Icon name="rate_review" /> {reviewLabel}
      </p>
    </div>
  );
}

function BottomNav({ lang, page, setPage }: { lang: Lang; page: Page; setPage: (page: Page) => void }) {
  const c = copy[lang];
  const navPage = page === "detail" || page === "review" ? "saved" : page === "share" ? "home" : page;
  const items: { page: Page; icon: string; label: string }[] = [
    { page: "home", icon: "explore", label: c.navHome },
    { page: "search", icon: "travel_explore", label: c.navSearch },
    { page: "saved", icon: "bookmark_heart", label: c.navSaved },
    { page: "profile", icon: "account_circle", label: c.navProfile },
  ];

  const activeIndex = items.findIndex((item) => item.page === navPage);

  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="relative mx-auto grid h-[76px] max-w-md grid-cols-4 items-center rounded-full border border-white/75 bg-white/78 px-2 shadow-nav backdrop-blur-3xl">
        <span
          className="nav-active-pill"
          style={{ transform: `translateX(${activeIndex * 100}%)` }}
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

function Comment({ name, school, text, tags = [] }: { name: string; school: string; text: string; tags?: string[] }) {
  return (
    <article className="rounded-[1.7rem] border border-white/70 bg-white/90 p-4 shadow-soft">
      <div className="flex gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-sky-100 font-bold text-sky-700">{name[0]}</span>
        <div>
          <h3 className="font-bold">{name}</h3>
          <p className="text-xs font-semibold text-slate-400">{school}</p>
        </div>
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

// Shared spots have no photos yet, so they get a colored tile based on their category.
function PlaceImage({ place, className }: { place: Place; className: string }) {
  if (place.image) return <img alt="" className={className} src={place.image} />;
  const art = categoryArt[place.source === "shared" ? (spotCategories.find((category) => place.tags.includes(filterCopy.en[category]) || place.tags.includes(filterCopy.zh[category])) ?? "") : ""] ?? categoryArt["City Walk"];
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

function AchievementCard({
  title,
  icon,
  current,
  progress,
  lockHint,
  onOpen,
}: {
  title: string;
  icon: string;
  current: boolean;
  progress: number;
  lockHint: string;
  onOpen: () => void;
}) {
  return (
    <button
      className={`rounded-[1.5rem] border p-3 text-left transition duration-300 active:scale-[0.98] ${current ? "border-sky-100 bg-sky-50/80 text-sky-800 shadow-soft" : "border-white/70 bg-white/70 text-slate-500"}`}
      onClick={onOpen}
    >
      <div className="flex items-center gap-2">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${current ? "bg-white text-sky-600" : "bg-slate-50 text-slate-400"}`}>
          <Icon name={icon} filled={current} />
        </span>
        <div className="min-w-0">
          <h3 className="truncate text-sm font-extrabold">{title}</h3>
          <p className="truncate text-[11px] font-bold opacity-70">{current ? `${progress}%` : lockHint}</p>
        </div>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/80">
        <div
          className={`h-full rounded-full transition-all duration-700 ${current ? "bg-sky-500" : "bg-sky-200"}`}
          style={{ width: `${progress}%` }}
        />
      </div>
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
