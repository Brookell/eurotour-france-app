// Shared by the page and the API routes so both validate against the same lists.

// Every Schengen country, the UK, places a Schengen visa gets you into in practice
// (Monaco, San Marino, Vatican City), plus Ireland and Türkiye, which students also visit.
export const countries = [
  { code: "FR", en: "France", zh: "法国" },
  { code: "DE", en: "Germany", zh: "德国" },
  { code: "IT", en: "Italy", zh: "意大利" },
  { code: "ES", en: "Spain", zh: "西班牙" },
  { code: "CH", en: "Switzerland", zh: "瑞士" },
  { code: "NL", en: "Netherlands", zh: "荷兰" },
  { code: "PT", en: "Portugal", zh: "葡萄牙" },
  { code: "BE", en: "Belgium", zh: "比利时" },
  { code: "GB", en: "UK", zh: "英国" },
  { code: "AT", en: "Austria", zh: "奥地利" },
  { code: "CZ", en: "Czechia", zh: "捷克" },
  { code: "HU", en: "Hungary", zh: "匈牙利" },
  { code: "PL", en: "Poland", zh: "波兰" },
  { code: "GR", en: "Greece", zh: "希腊" },
  { code: "HR", en: "Croatia", zh: "克罗地亚" },
  { code: "DK", en: "Denmark", zh: "丹麦" },
  { code: "SE", en: "Sweden", zh: "瑞典" },
  { code: "NO", en: "Norway", zh: "挪威" },
  { code: "FI", en: "Finland", zh: "芬兰" },
  { code: "IS", en: "Iceland", zh: "冰岛" },
  { code: "MT", en: "Malta", zh: "马耳他" },
  { code: "SI", en: "Slovenia", zh: "斯洛文尼亚" },
  { code: "SK", en: "Slovakia", zh: "斯洛伐克" },
  { code: "BG", en: "Bulgaria", zh: "保加利亚" },
  { code: "RO", en: "Romania", zh: "罗马尼亚" },
  { code: "EE", en: "Estonia", zh: "爱沙尼亚" },
  { code: "LV", en: "Latvia", zh: "拉脱维亚" },
  { code: "LT", en: "Lithuania", zh: "立陶宛" },
  { code: "LU", en: "Luxembourg", zh: "卢森堡" },
  { code: "LI", en: "Liechtenstein", zh: "列支敦士登" },
  { code: "MC", en: "Monaco", zh: "摩纳哥" },
  { code: "SM", en: "San Marino", zh: "圣马力诺" },
  { code: "VA", en: "Vatican City", zh: "梵蒂冈" },
  { code: "IE", en: "Ireland", zh: "爱尔兰" },
  { code: "TR", en: "Türkiye", zh: "土耳其" },
] as const;

// Shown first in country pickers; the rest sit behind "More".
export const popularCountries: readonly CountryCode[] = ["FR", "DE", "IT", "ES", "CH", "NL", "PT", "BE", "GB"];

export type CountryCode = (typeof countries)[number]["code"];

// What kind of place it is, from a visitor's point of view. "City Walk" is shown as "Old towns".
// "Other" is for anything else; the student names it themselves (categoryLabel).
// Built-in themed collections (names and icons live with the page). A share can also name
// its own collection: any other short text is a collection a student made.
export const collectionIds = ["ugly", "adult", "spooky", "arts", "sports"] as const;
export type CollectionId = (typeof collectionIds)[number];

export const spotCategories = ["Nature", "Museum", "Landmark", "City Walk", "Viewpoint", "Other"] as const;
export type SpotCategory = (typeof spotCategories)[number];

// Older shares may use categories that were merged away: "Art" is now part of museums &
// galleries, and "Hidden Gem", "Food" and "Nightlife" places are filed under old towns.
export function normalizeCategory(category: string): SpotCategory {
  if (category === "Art") return "Museum";
  return (spotCategories as readonly string[]).includes(category) ? (category as SpotCategory) : "City Walk";
}

export const spotTags = ["Free", "Rainy Day", "Weekend Trip", "Photo Spot", "Book Ahead"] as const;
export type SpotTag = (typeof spotTags)[number];

export const reviewTags = ["worthIt", "crowded", "cheap", "photos", "weekdays"] as const;
export type ReviewTag = (typeof reviewTags)[number];

// Every review rates "overall" and "value"; two more aspects depend on the kind of place,
// so nobody is asked to rate the food at a viewpoint.
export const ratingAspects = ["overall", "value", "scenery", "food", "atmosphere", "access", "crowd"] as const;
export type RatingAspect = (typeof ratingAspects)[number];
export type AspectRatings = Partial<Record<RatingAspect, number>>;

const categoryAspects: Record<SpotCategory, [RatingAspect, RatingAspect]> = {
  Nature: ["scenery", "access"],
  Museum: ["crowd", "access"],
  Landmark: ["scenery", "crowd"],
  "City Walk": ["atmosphere", "scenery"],
  Viewpoint: ["scenery", "crowd"],
  Other: ["atmosphere", "access"],
};

export function aspectsForCategory(category: string): RatingAspect[] {
  return ["overall", "value", ...categoryAspects[normalizeCategory(category)]];
}

export function isRating(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5;
}

export type ReviewStats = { count: number; rating: number | null; aspects: AspectRatings };

export const limits = {
  categoryLabel: 20,
  nickname: 30,
  city: 60,
  name: 80,
  address: 160,
  cost: 60,
  studentDeal: 120,
  // Reviews of a place have no length rule for people: any non-empty text, and the caps
  // below only stop someone pasting a whole book into the database.
  tipMin: 1,
  tip: 20000,
  reviewMin: 1,
  reply: 500,
  collectionName: 12,
  review: 20000,
} as const;

// Shared spots get string ids like "spot-12" so they never clash with the built-in example ids.
export const spotIdPrefix = "spot-";

export type SharedSpot = {
  id: string;
  country: CountryCode;
  city: string;
  name: string;
  nameZh: string;
  category: SpotCategory;
  // The student's own name for the category when they chose "Other", e.g. "Café".
  categoryLabel: string;
  address: string;
  cost: string;
  studentDeal: string;
  tip: string;
  tags: SpotTag[];
  visitedMonth: string;
  image: string;
  imageFile: string;
  author: string;
  // URL of the sharer's profile photo, or "" for none.
  authorAvatar: string;
  // The themed collection the sharer put it in, or "".
  collection: string;
  createdAt: string;
};

export type SharedReply = {
  id: string;
  text: string;
  author: string;
  createdAt: string;
};

export type SharedReview = {
  id: string;
  placeId: string;
  rating: number | null;
  aspects: AspectRatings;
  text: string;
  tags: ReviewTag[];
  author: string;
  // URL of the review's first photo, or "".
  photo: string;
  // URLs of all its photos, in order (empty when it has none).
  photos: string[];
  // Replies from other students, oldest first.
  replies: SharedReply[];
  createdAt: string;
};

export function countryName(code: string, lang: "en" | "zh") {
  return countries.find((country) => country.code === code)?.[lang] ?? code;
}
