# Google Places API setup

EuroTour uses server-side proxy routes so the Google API key is never exposed to the browser.

## Required Google Cloud setup

1. Create or select a Google Cloud project.
2. Enable billing for the project.
3. Enable **Places API (New)**.
4. Create an API key.
5. Restrict the key to Places API.
6. For local development, create `.env.local`:

```bash
GOOGLE_PLACES_API_KEY=your_key_here
```

Restart the dev server after changing `.env.local`.

## Local endpoints

Text search:

```text
/api/google-places/search?q=Musée%20d'Orsay%20Paris&lang=en
```

Place details:

```text
/api/google-places/details?placeId=PLACE_ID&lang=en
```

Photo metadata:

```text
/api/google-places/photo?name=places/PLACE_ID/photos/PHOTO_RESOURCE&maxWidthPx=1200
```

The photo endpoint returns a short-lived `photoUri` from Google. Render that URL directly in an image tag and display required attributions when Google returns them.

## Cost controls

The routes use field masks to request only the data EuroTour needs: name, address, coordinates, rating, rating count, photos, Google Maps URL, website, opening hours, phone, and reviews.
