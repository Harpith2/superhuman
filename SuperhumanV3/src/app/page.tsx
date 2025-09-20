"use client";

import { useState, useEffect } from "react";
import { z } from "zod";
import BusinessMap, { Place } from "../components/BusinessMap";
import AgentAssignmentModal from "../components/AgentAssignmentModal";

// Helper function to calculate distance between two points
function calculateDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371e3; // Earth's radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lng2 - lng1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

type ApiResp = {
  center: { lat: number; lng: number };
  places: Place[];
  geocoded_address: string;
  radius: number;
};

const TicketSchema = z.object({
  street: z.string().min(3),
  suspectNotes: z.string().optional(),
});

export default function Home() {
  const [street, setStreet] = useState("");
  const [crimeReport, setCrimeReport] = useState("");
  const [suspectNotes, setSuspectNotes] = useState("");
  const [radius, setRadius] = useState(1000);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [center, setCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [geocoded, setGeocoded] = useState<string>("");
  const [selectedMarkers, setSelectedMarkers] = useState<Set<string>>(new Set());
  const [detections, setDetections] = useState<any[]>([]);
  const [showAgentModal, setShowAgentModal] = useState(false);
  const [agentSwarmLaunched, setAgentSwarmLaunched] = useState(false);

  // Function to handle detection updates from the agent swarm
  const handleDetectionUpdate = (newDetections: any[]) => {
    console.log('🔍 Received detections:', newDetections);
    console.log('🔍 Detection cameraIds:', newDetections.map(d => d.cameraId));
    setDetections(newDetections);
    setAgentSwarmLaunched(true); // Mark that agent swarm has been launched
    
    // Update places with detection data based on EXACT camera ID matching
    setPlaces(prevPlaces => {
      // First, sort places by distance and assign camera numbers
      const sortedPlaces = prevPlaces
        .filter(place => selectedMarkers.has(place.place_id))
        .sort((a, b) => {
          if (!center) return 0;
          const distanceA = calculateDistance(center.lat, center.lng, a.location.lat, a.location.lng);
          const distanceB = calculateDistance(center.lat, center.lng, b.location.lat, b.location.lng);
          return distanceA - distanceB;
        });

      console.log('🔍 Expected camera IDs:', sortedPlaces.map((_, index) => `C${index + 1}`));
      console.log('🔍 Selected places count:', sortedPlaces.length);

      return prevPlaces.map((place) => {
        // Only process selected places
        if (!selectedMarkers.has(place.place_id)) {
          return place;
        }

        // Find the camera number for this place (1-based index in sorted selected places)
        const cameraIndex = sortedPlaces.findIndex(p => p.place_id === place.place_id);
        if (cameraIndex === -1) return place;
        
        const cameraId = `C${cameraIndex + 1}`;
        
        // Find EXACT matching detection by camera ID
        const detection = newDetections.find(d => {
          return d.cameraId === cameraId;
        });
        
        if (detection) {
          console.log(`✅ Detection match found: ${cameraId} -> ${place.name}`);
          return {
            ...place,
            detection: {
              frame: detection.frame,
              description: detection.description,
              confidence: detection.confidence,
              timestamp: detection.timestamp
            }
          };
        }
        
        return place;
      });
    });
  };

  useEffect(() => {
    if (!street) return;

    const fetchPlaces = async () => {
      try {
        setLoading(true);
        setError(null);

        const res = await fetch("/api/places", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ street, radius }),
        });

        if (!res.ok) {
          const errorBody = (await res.json().catch(() => null)) as
            | { error?: string }
            | null;
          throw new Error(errorBody?.error || "Request failed");
        }

        const data: ApiResp = await res.json();
        setCenter(data.center);
        setPlaces(data.places);
        setGeocoded(data.geocoded_address);
      } catch (err: any) {
        setError(err.message || "Something went wrong");
      } finally {
        setLoading(false);
      }
    };

    fetchPlaces();
  }, [street, radius]);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = TicketSchema.safeParse({ street, suspectNotes });
    if (!parsed.success) {
      setError("Please enter a valid street.");
      return;
    }

    setStreet(street.trim());
  }

  return (
    <main className="relative h-screen w-screen overflow-hidden">
      {/* Full-page Map */}
      <div className="absolute inset-0">
        <BusinessMap 
          center={center} 
          places={places} 
          radius={radius} 
          selectedMarkers={selectedMarkers}
          showOnlyDetections={agentSwarmLaunched}
          onMarkerSelect={(placeId: string) => {
            setSelectedMarkers(prev => {
              const newSet = new Set(prev);
              if (newSet.has(placeId)) {
                newSet.delete(placeId);
              } else {
                newSet.add(placeId);
              }
              return newSet;
            });
          }}
        />
      </div>

      {/* Sidebar overlay */}
      <aside className="absolute top-0 left-0 bottom-0 w-[450px] bg-gray-400/40 backdrop-blur-[3.5px] border-r border-gray-300 p-4 space-y-4 z-10 overflow-y-auto">
        <div className="flex items-center justify-center gap-3 mb-4">
          <img src="/pics/logo.png" alt="SwarmAI Logo" className="w-8 h-8" />
          <h1 className="text-3xl font-black text-black italic">superhuman</h1>
        </div>
        <form
          onSubmit={onSubmit}
          className="space-y-4 bg-gray-300/80 p-4 rounded-xl shadow-md"
        >
          <div>
            <label className="block text-xl font-black text-gray-800" style={{fontWeight: '900'}}>
              Crime Report
            </label>
            <textarea
              className="mt-1 w-full rounded-lg border border-gray-400 bg-white px-3 py-2 text-black placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-black"
              rows={2}
              placeholder="Armed robbery, theft, vandalism, etc."
              value={crimeReport}
              onChange={(e) => setCrimeReport(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xl font-black text-gray-800" style={{fontWeight: '900'}}>
              Suspect notes
            </label>
            <textarea
              className="mt-1 w-full rounded-lg border border-gray-400 bg-white px-3 py-2 text-black placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-black"
              rows={3}
              placeholder="Red backpack, brown jacket, etc."
              value={suspectNotes}
              onChange={(e) => setSuspectNotes(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xl font-black text-gray-800" style={{fontWeight: '900'}}>
              Last Known Location
            </label>
            <input
              className="mt-1 w-full rounded-lg border border-gray-400 bg-white px-3 py-2 text-black placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-black"
              placeholder="e.g., University of Pennsylvania, Philadelphia, PA"
              value={street}
              onChange={(e) => setStreet(e.target.value)}
              required
            />
            {center && (
              <div className="mt-2 text-sm text-gray-700 bg-gray-100 px-3 py-2 rounded-lg border">
                <span className="font-semibold">Map Center:</span> {center.lat.toFixed(6)}, {center.lng.toFixed(6)}
              </div>
            )}
          </div>

          <div>
            <label className="block text-lg font-medium text-gray-800">
              Search radius:{" "}
              <span className="text-black font-semibold">{radius} m</span>
            </label>
            <input
              type="range"
              min={100}
              max={3000}
              step={100}
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
              className="w-full accent-black"
            />
          </div>

          <button
            type="button"
            className="w-full rounded-lg bg-orange-700 px-4 py-2 font-semibold text-white hover:bg-orange-800 disabled:opacity-60 transition-colors"
            onClick={() => setShowAgentModal(true)}
            disabled={selectedMarkers.size === 0}
          >
            Assign Agents
          </button>

          <button
            type="submit"
            className="w-full rounded-lg bg-black px-4 py-2 font-semibold text-white hover:bg-gray-800 disabled:opacity-60 transition-colors"
            disabled={loading}
          >
            {loading ? "Loading…" : "Locations of Interest"}
          </button>


          {error && <p className="text-red-600 text-sm">{error}</p>}
        </form>


        <div className="space-y-2">
          <div className="max-h-[50vh] overflow-auto space-y-3 pr-2">
            {places
              .map((place) => ({
                ...place,
                distance: center ? calculateDistance(
                  center.lat,
                  center.lng,
                  place.location.lat,
                  place.location.lng
                ) : 0
              }))
              .sort((a, b) => a.distance - b.distance)
              .map((p, index) => (
              <div
                key={p.place_id}
                className="flex gap-3 items-start rounded-lg bg-black/90 p-3 shadow-sm hover:bg-black/80 transition-colors border border-gray-600"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-black rounded-full flex items-center justify-center text-white font-bold text-xs">
                    C{index + 1}
                  </div>
                  <img
                    src={p.photoUrl || p.icon || "/favicon.ico"}
                    alt={p.name}
                    className="size-10 rounded object-cover border border-gray-400"
                  />
                </div>
                <div>
                  <div className="text-sm font-medium text-white">{p.name}</div>
                  <div className="text-xs text-gray-300">
                    {p.formatted_address}
                  </div>
                  <div className="text-[11px] text-gray-400">
                    {p.types?.slice(0, 3).join(" • ")}
                  </div>
                </div>
              </div>
            ))}
            {places.length === 0 && !loading && (
              <div className="text-sm text-gray-400">No results yet.</div>
            )}
          </div>
        </div>
      </aside>

      {/* Agent Assignment Modal */}
      <AgentAssignmentModal
        isOpen={showAgentModal}
        onClose={() => setShowAgentModal(false)}
        selectedCount={selectedMarkers.size}
        selectedPlaces={places.filter(place => selectedMarkers.has(place.place_id))}
        crimeReport={crimeReport}
        suspectNotes={suspectNotes}
        onDetectionUpdate={handleDetectionUpdate}
      />
    </main>
  );
}
