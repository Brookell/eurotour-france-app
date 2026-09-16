import { NextResponse } from "next/server";

const DETAILS_FIELD_MASK = [
  "id",
  "name",
  "displayName",
  "formattedAddress",
  "location",
  "rating",
  "userRatingCount",
  "priceLevel",
  "photos",
  "googleMapsUri",
  "websiteUri",
  "regularOpeningHours",
  "nationalPhoneNumber",
  "reviews",
].join(",");

export async function GET(request: Request) {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "GOOGLE_PLACES_API_KEY is not configured." },
      { status: 500 },
    );
  }

  const { searchParams } = new URL(request.url);
  const rawPlaceId = searchParams.get("placeId")?.trim();
  const languageCode = searchParams.get("lang") === "zh" ? "zh-CN" : "en";
  const regionCode = searchParams.get("region") ?? "FR";

  if (!rawPlaceId) {
    return NextResponse.json({ error: "Missing required query parameter: placeId" }, { status: 400 });
  }

  const placeName = rawPlaceId.startsWith("places/") ? rawPlaceId : `places/${rawPlaceId}`;
  const url = new URL(`https://places.googleapis.com/v1/${placeName}`);
  url.searchParams.set("languageCode", languageCode);
  url.searchParams.set("regionCode", regionCode);

  const response = await fetch(url, {
    headers: {
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": DETAILS_FIELD_MASK,
    },
  });

  const payload = await response.json();
  return NextResponse.json(payload, { status: response.status });
}
