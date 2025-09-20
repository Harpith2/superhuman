import { NextResponse } from "next/server";

const GMAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!;

type Place = {
  place_id: string;
  name: string;
  formatted_address: string;
  location: { lat: number; lng: number };
  types: string[];
  icon?: string;
  photoUrl?: string;
};

export async function POST(req: Request) {
  try {
    const { street, radius } = await req.json();
    if (!street || typeof street !== "string") {
      return NextResponse.json({ error: "street is required" }, { status: 400 });
    }

    const searchRadius =
      radius && typeof radius === "number" && radius > 0 ? radius : 800;

    // 1) Geocode the input
    const geocodeRes = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
        street
      )}&key=${GMAPS_KEY}`
    ).then((r) => r.json());

    if (geocodeRes.status !== "OK" || !geocodeRes.results?.[0]) {
      return NextResponse.json(
        { error: "Could not geocode the street" },
        { status: 400 }
      );
    }

    const geo = geocodeRes.results[0];
    let center = geo.geometry.location as { lat: number; lng: number };

    // ✅ If this is a street-level result, compute midpoint of bounding box
    if (geo.geometry.viewport) {
      const { northeast, southwest } = geo.geometry.viewport;
      const midLat = (northeast.lat + southwest.lat) / 2;
      const midLng = (northeast.lng + southwest.lng) / 2;
      center = { lat: midLat, lng: midLng };
    }

    // 2) Search for multiple types of locations near the computed center
    // Split into smaller groups to avoid Google API limitations
    const locationTypeGroups = [
      ['restaurant', 'cafe', 'bar', 'night_club', 'food'],
      ['store', 'bank', 'gas_station', 'hospital', 'school', 'shopping_mall', 'pharmacy'],
      ['police', 'fire_station', 'library', 'post_office', 'subway_station', 'bus_station'],
      ['convenience_store', 'supermarket', 'gym', 'church', 'park', 'atm'],
      ['movie_theater', 'museum', 'zoo', 'amusement_park', 'bowling_alley', 'casino'],
      ['university', 'courthouse', 'city_hall', 'embassy', 'car_dealer', 'car_rental']
    ];
    
    let allPlaces: any[] = [];
    const maxResults = 35;
    
    // Make requests for each group
    for (const typeGroup of locationTypeGroups) {
      if (allPlaces.length >= maxResults) break;
      
      const nearbySearchURL = `https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${center.lat},${center.lng}&radius=${searchRadius}&type=${typeGroup.join('|')}&key=${GMAPS_KEY}`;
      
      try {
        const response = await fetch(nearbySearchURL);
        const data = await response.json();
        
        if (data.status === "OK" && data.results) {
          allPlaces = allPlaces.concat(data.results);
        }
        
        // Small delay between requests
        await new Promise(resolve => setTimeout(resolve, 100));
      } catch (error) {
        console.error('Error fetching places for group:', typeGroup, error);
      }
    }
    
    // Remove duplicates and limit results
    const uniquePlaces = allPlaces.filter((place, index, self) => 
      index === self.findIndex(p => p.place_id === place.place_id)
    ).slice(0, maxResults);
    
    // Use the combined results
    const combinedResults = { status: "OK", results: uniquePlaces };

    if (combinedResults.status !== "OK" && combinedResults.status !== "ZERO_RESULTS") {
      return NextResponse.json(
        { error: "Places Search failed", details: combinedResults },
        { status: 500 }
      );
    }

    const places: Place[] = (combinedResults.results || []).map((p: any) => {
      const photoRef = p.photos?.[0]?.photo_reference;
      const photoUrl = photoRef
        ? `https://maps.googleapis.com/maps/api/place/photo?maxwidth=128&photo_reference=${photoRef}&key=${GMAPS_KEY}`
        : undefined;

      return {
        place_id: p.place_id,
        name: p.name,
        formatted_address: p.formatted_address,
        location: p.geometry?.location,
        types: p.types || [],
        icon: p.icon,
        photoUrl,
      } as Place;
    });

    return NextResponse.json({
      center,
      places,
      geocoded_address: geo.formatted_address,
      radius: searchRadius,
    });
  } catch (e: any) {
    return NextResponse.json(
      { error: "Server error", details: e?.message || String(e) },
      { status: 500 }
    );
  }
}
