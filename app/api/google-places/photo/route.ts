import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "GOOGLE_PLACES_API_KEY is not configured." },
      { status: 500 },
    );
  }

  const { searchParams } = new URL(request.url);
  const name = searchParams.get("name")?.trim();
  const maxWidthPx = searchParams.get("maxWidthPx") ?? "1200";
  const maxHeightPx = searchParams.get("maxHeightPx");

  if (!name) {
    return NextResponse.json({ error: "Missing required query parameter: name" }, { status: 400 });
  }

  if (!name.startsWith("places/") || !name.includes("/photos/")) {
    return NextResponse.json({ error: "Invalid Places photo resource name." }, { status: 400 });
  }

  const url = new URL(`https://places.googleapis.com/v1/${name}/media`);
  url.searchParams.set("key", apiKey);
  url.searchParams.set("skipHttpRedirect", "true");
  if (maxWidthPx) url.searchParams.set("maxWidthPx", maxWidthPx);
  if (maxHeightPx) url.searchParams.set("maxHeightPx", maxHeightPx);

  const response = await fetch(url);
  const payload = await response.json();

  if (!response.ok) {
    return NextResponse.json(payload, { status: response.status });
  }

  return NextResponse.json(payload);
}
