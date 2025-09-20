"use client";

import { GoogleMap, useLoadScript, Marker, Polyline, Circle, OverlayView, DirectionsRenderer } from "@react-google-maps/api";
import { useMemo, useState, useEffect } from "react";
import Image from "next/image";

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

// Helper function to convert meters to miles
function metersToMiles(meters: number): number {
  return meters * 0.000621371;
}


export type Place = {
  place_id: string;
  name: string;
  formatted_address: string;
  location: { lat: number; lng: number };
  types: string[];
  icon?: string;
  photoUrl?: string;
  detection?: {
    frame: string; // Base64 image data
    description: string;
    confidence: number;
    timestamp?: string;
  };
};

export default function BusinessMap({
  center,
  places,
  radius,
  selectedMarkers = new Set(),
  onMarkerSelect,
  showOnlyDetections = false,
}: {
  center: { lat: number; lng: number } | null;
  places: Place[];
  radius: number;
  selectedMarkers?: Set<string>;
  onMarkerSelect?: (placeId: string) => void;
  showOnlyDetections?: boolean;
}) {
  const [expandedDetections, setExpandedDetections] = useState<Set<string>>(new Set());
  const [directionsResults, setDirectionsResults] = useState<google.maps.DirectionsResult[]>([]);
  const [chatMessages, setChatMessages] = useState<Array<{id: string, type: 'user' | 'assistant', content: string, timestamp: Date}>>([]);
  const [chatInput, setChatInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const { isLoaded } = useLoadScript({
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!,
  });


  const mapCenter = useMemo(
    () => center || { lat: 39.9522, lng: -75.1932 }, // fallback: University of Pennsylvania, Philadelphia
    [center]
  );

  // Enhanced map styles - light theme for both states
  const mapStyles = useMemo(() => center ? [
    // Active state - clean professional light style
    { elementType: "geometry", stylers: [{ color: "#f5f5f5" }] },
    { elementType: "labels.text.fill", stylers: [{ color: "#333333" }] },
    { elementType: "labels.text.stroke", stylers: [{ color: "#ffffff" }] },
    { featureType: "road", elementType: "geometry", stylers: [{ color: "#ff7f00" }] },
    { featureType: "road.arterial", elementType: "geometry", stylers: [{ color: "#ff6600" }] },
    { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#e55100" }] },
    { featureType: "water", elementType: "geometry", stylers: [{ color: "#b3d9ff" }] },
    { featureType: "poi", elementType: "geometry", stylers: [{ color: "#d3d3d3" }] },
    { featureType: "administrative", elementType: "geometry.stroke", stylers: [{ color: "#cccccc" }] },
  ] : [
    // Default state - light theme with subtle colors
    { elementType: "geometry", stylers: [{ color: "#f8f8f8" }] },
    { elementType: "labels.text.fill", stylers: [{ color: "#333333" }] },
    { elementType: "labels.text.stroke", stylers: [{ color: "#ffffff" }] },
    { featureType: "road", elementType: "geometry", stylers: [{ color: "#ff7f00" }] },
    { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#ff6600" }, { weight: 1 }] },
    { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#ff6600" }] },
    { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#e55100" }, { weight: 2 }] },
    { featureType: "road.arterial", elementType: "geometry.stroke", stylers: [{ color: "#ff7f00" }, { weight: 1 }] },
    { featureType: "water", elementType: "geometry", stylers: [{ color: "#a8d0ff" }] },
    { featureType: "water", elementType: "geometry.stroke", stylers: [{ color: "#4285f4" }, { weight: 1 }] },
    { featureType: "poi", elementType: "geometry", stylers: [{ color: "#d3d3d3" }] },
    { featureType: "poi", elementType: "geometry.stroke", stylers: [{ color: "#b0b0b0" }, { weight: 1 }] },
    { featureType: "landscape", elementType: "geometry", stylers: [{ color: "#f5f5f5" }] },
    { featureType: "landscape", elementType: "geometry.stroke", stylers: [{ color: "#e0e0e0" }, { weight: 1 }] },
    { featureType: "administrative", elementType: "geometry.stroke", stylers: [{ color: "#d0d0d0" }, { weight: 1 }] },
    { featureType: "transit", elementType: "geometry", stylers: [{ visibility: "on" }, { color: "#fbbc04" }] },
  ], [center]);

  // Map options with 3D buildings for default view
  const mapOptions = useMemo(() => {
    const baseOptions = {
      streetViewControl: false,
      mapTypeControl: false,
      fullscreenControl: false,
      styles: mapStyles,
    };
    
    if (!center) {
      // Default view - Philadelphia region view
      return {
        ...baseOptions,
        zoom: 11,
        tilt: 0,
        mapTypeId: 'roadmap',
        gestureHandling: 'greedy',
      };
    }
    
    // Active view - high zoom for detailed search
    return {
      ...baseOptions,
      zoom: 17,
      tilt: 0,
      mapTypeId: 'roadmap',
    };
  }, [center, mapStyles]);

  // Filter and sort places by distance from center
  const filteredAndSortedPlaces = useMemo(() => {
    if (!center) return [];
    const filtered = places.filter((place) => {
      const distance = calculateDistance(
        center.lat,
        center.lng,
        place.location.lat,
        place.location.lng
      );
      return distance <= radius;
    });
    
    // Sort by distance (closest first) and add original location numbers FIRST
    const sortedWithNumbers = filtered
      .map((place) => ({
        ...place,
        distance: calculateDistance(
          center.lat,
          center.lng,
          place.location.lat,
          place.location.lng
        )
      }))
      .sort((a, b) => a.distance - b.distance)
      .map((place, index) => ({ ...place, locationNumber: index + 1 }));
    
    // If showOnlyDetections is true, filter AFTER assigning location numbers
    if (showOnlyDetections) {
      return sortedWithNumbers.filter(place => place.detection);
    }
    
    return sortedWithNumbers;
  }, [places, center, radius, showOnlyDetections]);

  // Calculate directions when detections are available
  useEffect(() => {
    if (!isLoaded || !window.google) return;

    const detectionsWithLocations = filteredAndSortedPlaces
      .filter(p => p.detection)
      .map(p => ({
        ...p,
        timestampDate: new Date(`1970-01-01 ${p.detection!.timestamp}`)
      }))
      .sort((a, b) => a.timestampDate.getTime() - b.timestampDate.getTime());

    if (detectionsWithLocations.length < 2) {
      setDirectionsResults([]);
      return;
    }

    const directionsService = new google.maps.DirectionsService();
    const results: google.maps.DirectionsResult[] = [];

    // Calculate directions for each consecutive pair
    const calculateDirections = async () => {
      for (let i = 0; i < detectionsWithLocations.length - 1; i++) {
        const origin = detectionsWithLocations[i].location;
        const destination = detectionsWithLocations[i + 1].location;

        try {
          const result = await new Promise<google.maps.DirectionsResult>((resolve, reject) => {
            directionsService.route(
              {
                origin: origin,
                destination: destination,
                travelMode: google.maps.TravelMode.DRIVING,
              },
              (result, status) => {
                if (status === 'OK' && result) {
                  resolve(result);
                } else {
                  reject(status);
                }
              }
            );
          });
          results.push(result);
        } catch (error) {
          console.error('Error calculating directions:', error);
        }
      }
      setDirectionsResults(results);
    };

    calculateDirections();
  }, [filteredAndSortedPlaces, isLoaded]);


  // Create 3D pin marker SVG with location number and distance label
  const createPinMarker = (distanceMiles: number, locationNumber: number, isSelected: boolean = false) => {
    const baseColor = isSelected ? '#8B0000' : '#1a1a1a';
    const lightColor = isSelected ? '#b30000' : '#333333';
    const darkColor = isSelected ? '#660000' : '#000000';
    
    const encodedSvg = encodeURIComponent(`
      <svg xmlns='http://www.w3.org/2000/svg' width='60' height='80' viewBox='0 0 60 80'>
        <defs>
          <!-- Gradient for 3D effect -->
          <linearGradient id='pinGradient${locationNumber}' x1='0%' y1='0%' x2='100%' y2='100%'>
            <stop offset='0%' stop-color='${lightColor}'/>
            <stop offset='50%' stop-color='${baseColor}'/>
            <stop offset='100%' stop-color='${darkColor}'/>
          </linearGradient>
          <!-- Shadow gradient -->
          <radialGradient id='shadowGradient${locationNumber}' cx='50%' cy='50%' r='50%'>
            <stop offset='0%' stop-color='rgba(0,0,0,0.3)'/>
            <stop offset='100%' stop-color='rgba(0,0,0,0)'/>
          </radialGradient>
        </defs>
        
        <!-- Drop shadow -->
        <ellipse cx='32' cy='52' rx='16' ry='6' fill='url(#shadowGradient${locationNumber})'/>
        
        <!-- Main pin body with 3D gradient -->
        <path d='M30 8 C19 8, 10 17, 10 28 C10 40, 30 52, 30 52 S50 40, 50 28 C50 17, 41 8, 30 8 Z' 
              fill='url(#pinGradient${locationNumber})' stroke='white' stroke-width='2'/>
        
        <!-- Highlight for 3D effect -->
        <path d='M30 8 C24 8, 19 12, 17 18 C16 21, 16 24, 17 27 C18 30, 20 32, 22 34' 
              fill='none' stroke='rgba(255,255,255,0.4)' stroke-width='2' stroke-linecap='round'/>
        
        <!-- Inner circle for depth -->
        <circle cx='30' cy='26' r='12' fill='rgba(0,0,0,0.2)' stroke='rgba(255,255,255,0.3)' stroke-width='1'/>
        
        <!-- Location number inside pin -->
        <text x='30' y='31' text-anchor='middle' font-family='Arial' font-size='11' font-weight='bold' fill='white' 
              stroke='rgba(0,0,0,0.5)' stroke-width='0.5'>C${locationNumber}</text>
        
        <!-- Distance label with 3D effect -->
        <rect x='2' y='55' width='56' height='22' fill='white' stroke='${baseColor}' stroke-width='1' rx='3'/>
        <rect x='3' y='56' width='54' height='20' fill='rgba(255,255,255,0.9)' rx='2'/>
        <text x='30' y='69' text-anchor='middle' font-family='Arial' font-size='10' font-weight='bold' fill='${baseColor}'>${distanceMiles.toFixed(2)} mi</text>
      </svg>
    `);
    return `data:image/svg+xml,${encodedSvg}`;
  };

  // Create bright pink flag marker for last known location (no label)
  const createFlagMarker = () => {
    const encodedSvg = encodeURIComponent(`
      <svg xmlns='http://www.w3.org/2000/svg' width='100' height='100' viewBox='0 0 100 100'>
        <rect x='40' y='15' width='6' height='70' fill='black'/>
        <polygon points='46,15 85,30 46,45' fill='white' stroke='black' stroke-width='2'/>
      </svg>
    `);
    return `data:image/svg+xml,${encodedSvg}`;
  };

  if (!isLoaded) return <div className="p-4 text-gray-700">Loading map…</div>;

  return (
    <div className="h-full w-full relative">
      {/* Color overlay filter for enhanced visual effect */}
      {!center && (
        <div className="absolute inset-0 bg-gradient-to-br from-purple-900/20 via-transparent to-cyan-900/20 pointer-events-none z-10 mix-blend-overlay" />
      )}
      
      {/* Floating selected locations counter */}
      {selectedMarkers.size > 0 && (
        <div className="absolute top-24 right-12 z-20 bg-white/95 backdrop-blur-sm px-8 py-6 rounded-xl shadow-xl border border-gray-200">
          <div className="flex items-center gap-3 text-2xl font-bold text-gray-800">
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              className="text-red-600"
            >
              <path
                d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="currentColor"
              />
              <circle cx="12" cy="10" r="3" fill="white" />
            </svg>
            {selectedMarkers.size} location{selectedMarkers.size === 1 ? '' : 's'} selected
          </div>
        </div>
      )}
      
      {/* Floating suspect sightings counter */}
      {filteredAndSortedPlaces.filter(p => p.detection).length > 0 && (
        <div className="absolute top-44 right-12 z-20 bg-yellow-50/95 backdrop-blur-sm px-8 py-6 rounded-xl shadow-xl border-2 border-yellow-300">
          <div className="flex items-center gap-3 text-2xl font-bold text-yellow-800">
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              className="text-yellow-600"
            >
              <path
                d="M12 2L2 22h20L12 2z"
                fill="currentColor"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M12 8v4"
                stroke="white"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <circle cx="12" cy="16" r="1" fill="white" />
            </svg>
            {filteredAndSortedPlaces.filter(p => p.detection).length} suspect sighting{filteredAndSortedPlaces.filter(p => p.detection).length === 1 ? '' : 's'}
          </div>
        </div>
      )}


      {/* Horizontal Chronological Timeline Panel */}
      {(() => {
        const detectionsWithLocations = filteredAndSortedPlaces
          .filter(p => p.detection)
          .map(p => ({
            ...p,
            timestampDate: new Date(`1970-01-01 ${p.detection!.timestamp}`)
          }))
          .sort((a, b) => a.timestampDate.getTime() - b.timestampDate.getTime());

        if (detectionsWithLocations.length === 0) return null;

        // Generate individual step descriptions
        const generateStepDescription = (detection: typeof detectionsWithLocations[0], index: number) => {
          const phrases = [
            "Suspect was found walking away from location, back facing camera",
            "Suspect spotted briefly crossing path in front of location",
            "Suspect seen loitering near entrance for several moments",
            "Suspect observed walking past location at steady pace",
            "Suspect caught on camera approaching from side street",
            "Suspect detected moving through parking area",
            "Suspect captured exiting location and heading north",
            "Suspect identified walking along storefront",
            "Suspect recorded standing near building corner",
            "Suspect filmed entering location briefly then leaving"
          ];
          
          // Use index to cycle through phrases consistently
          return phrases[index % phrases.length];
        };

        // Handle chat submission
        const handleChatSubmit = async (e: React.FormEvent) => {
          e.preventDefault();
          if (!chatInput.trim()) return;

          const userMessage = {
            id: Date.now().toString(),
            type: 'user' as const,
            content: chatInput.trim(),
            timestamp: new Date()
          };

          setChatMessages(prev => [...prev, userMessage]);
          setChatInput('');
          setIsTyping(true);

          // Use Cerebras AI to respond based on timeline data
          const getAIResponse = async () => {
            try {
              const timelineContext = detectionsWithLocations.map((d, i) => 
                `Location ${i + 1}: ${d.name} at ${d.detection!.timestamp} - ${generateStepDescription(d, i)}`
              ).join('. ');

              const response = await fetch('/api/timeline-chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                  query: userMessage.content,
                  timelineContext: timelineContext
                })
              });

              if (response.ok) {
                const data = await response.json();
                const aiMessage = {
                  id: (Date.now() + 1).toString(),
                  type: 'assistant' as const,
                  content: data.answer,
                  timestamp: new Date()
                };
                setChatMessages(prev => [...prev, aiMessage]);
              } else {
                // Fallback response if API fails
                const fallbackMessage = {
                  id: (Date.now() + 1).toString(),
                  type: 'assistant' as const,
                  content: `Based on the timeline data, I can see ${detectionsWithLocations.length} detections. The suspect moved from ${detectionsWithLocations[0].name} to ${detectionsWithLocations[detectionsWithLocations.length - 1].name}. You can ask me about specific locations, times, or the suspect's route.`,
                  timestamp: new Date()
                };
                setChatMessages(prev => [...prev, fallbackMessage]);
              }
            } catch (error) {
              console.error('Error getting AI response:', error);
              // Fallback response on error
              const errorMessage = {
                id: (Date.now() + 1).toString(),
                type: 'assistant' as const,
                content: `Based on the timeline data, I can see ${detectionsWithLocations.length} detections. You can ask me about specific locations, times, or the suspect's route.`,
                timestamp: new Date()
              };
              setChatMessages(prev => [...prev, errorMessage]);
            } finally {
              setIsTyping(false);
            }
          };

          getAIResponse();
        };

        return (
          <div className="absolute bottom-4 right-4 z-20 bg-gray-100/80 backdrop-blur-sm rounded-xl shadow-2xl border-2 border-gray-300 w-[600px] h-[500px] flex flex-col">
            {/* Header with Video Alert */}
            <div className="flex items-center justify-between p-4 border-b border-gray-300">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-gradient-to-br from-red-500 to-red-600 rounded-lg flex items-center justify-center shadow-lg">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className="text-white">
                    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
                  </svg>
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-900">Agent Generated Timeline</h3>
                </div>
              </div>
              
              {/* Video Alert Success Box */}
              <div className="bg-gradient-to-r from-pink-800 to-pink-900 border-2 border-pink-600 rounded-lg px-3 py-2 animate-pulse shadow-lg shadow-pink-500/30">
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 bg-pink-600 rounded-full flex items-center justify-center shadow-lg">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" className="text-white">
                      <path d="M4.5 4.5a3 3 0 00-3 3v9a3 3 0 003 3h8.25a3 3 0 003-3v-9a3 3 0 00-3-3H4.5zM19.94 18.75l-2.69-2.69V7.94l2.69-2.69c.944-.945 2.56-.276 2.56 1.06v11.38c0 1.336-1.616 2.005-2.56 1.06z"/>
                    </svg>
                  </div>
                  <div className="w-1.5 h-1.5 bg-pink-300 rounded-full animate-ping"></div>
                  <div className="text-xs font-bold text-white">
                    Video Alert Created
                  </div>
                </div>
              </div>
            </div>

            {/* Timeline Content - Scrollable */}
            <div className="flex-1 overflow-y-auto p-4">
              {/* Pattern Summary */}
              <div className="mb-4">
                <div className="bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 rounded-lg p-4">
                  <div className="text-sm text-green-800 font-medium text-center">
                    Pattern: {(() => {
                      const startTime = new Date(`1970-01-01 ${detectionsWithLocations[0].detection!.timestamp}`);
                      const endTime = new Date(`1970-01-01 ${detectionsWithLocations[detectionsWithLocations.length - 1].detection!.timestamp}`);
                      const timeDiff = Math.abs(endTime.getTime() - startTime.getTime());
                      const minutes = Math.floor(timeDiff / (1000 * 60));
                      return minutes > 0 ? `${minutes} min` : '<1 min';
                    })()} • {detectionsWithLocations.length} locations
                  </div>
                </div>
              </div>

              {/* Compact Timeline */}
              <div className="space-y-4">
                {detectionsWithLocations.map((detection, index) => (
                  <div key={detection.place_id} className="flex gap-4 items-start">
                    {/* Left side - Image and step */}
                    <div className="flex flex-col items-center flex-shrink-0">
                      <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-red-500 shadow-sm">
                        {detection.photoUrl ? (
                          <Image 
                            src={detection.photoUrl} 
                            alt={detection.name}
                            width={56}
                            height={56}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-gray-300 to-gray-400 flex items-center justify-center">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className="text-gray-600">
                              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                              <circle cx="12" cy="10" r="3" fill="white"/>
                            </svg>
                          </div>
                        )}
                      </div>
                      <div className="w-6 h-6 bg-red-600 text-white rounded-full flex items-center justify-center text-sm font-bold shadow-sm mt-2">
                        {index + 1}
                      </div>
                      {index < detectionsWithLocations.length - 1 && (
                        <div className="w-1 h-8 bg-red-300 mt-2"></div>
                      )}
                    </div>

                    {/* Right side - Content */}
                    <div className="flex-1 min-w-0">
                      <div className="mb-3">
                        <h4 className="font-bold text-gray-900 text-base mb-2">
                          {detection.name}
                        </h4>
                        <div className="bg-blue-100 text-blue-800 px-3 py-2 rounded-full text-sm font-medium inline-block">
                          {detection.detection!.timestamp}
                        </div>
                      </div>
                      <div className="bg-gradient-to-br from-yellow-50 to-orange-50 border border-yellow-200 rounded-lg p-3">
                        <div className="text-sm text-gray-800 leading-relaxed">
                          {generateStepDescription(detection, index)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Chat Interface */}
            <div className="border-t border-gray-300 bg-gray-50/80 rounded-b-xl">
              {/* Chat Messages */}
              <div className="max-h-40 overflow-y-auto p-4 space-y-3">
                {chatMessages.map((message) => (
                  <div key={message.id} className={`flex ${message.type === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-sm px-4 py-3 rounded-lg text-sm leading-relaxed ${
                      message.type === 'user' 
                        ? 'bg-orange-500 text-white' 
                        : 'bg-white border border-gray-200 text-gray-800'
                    }`}>
                      {message.content}
                    </div>
                  </div>
                ))}
                {isTyping && (
                  <div className="flex justify-start">
                    <div className="bg-white border border-gray-200 text-gray-800 px-4 py-3 rounded-lg text-sm">
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"></div>
                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{animationDelay: '0.1s'}}></div>
                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{animationDelay: '0.2s'}}></div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Chat Input */}
              <form onSubmit={handleChatSubmit} className="p-4 border-t border-gray-200">
                <div className="flex gap-3">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Chat with timeline... (e.g., 'What was the last seen location?')"
                    className="flex-1 px-4 py-3 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                  />
                  <button
                    type="submit"
                    title="Send message"
                    disabled={!chatInput.trim()}
                    className="px-4 py-3 bg-orange-500 text-white rounded-lg hover:bg-orange-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
                    </svg>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
      
      <GoogleMap
        zoom={mapOptions.zoom}
        center={mapCenter}
        mapContainerStyle={{ width: "100%", height: "100%" }}
        options={mapOptions}
      >
        {/* Radius circle overlay */}
        {center && (
          <Circle
            center={center}
            radius={radius} // meters
            options={{
              strokeColor: "#000000",
              strokeOpacity: 0.6,
              strokeWeight: 2,
              fillColor: "#000000",
              fillOpacity: 0.1,
            }}
          />
        )}

        {/* Suggested Search Area - 500m circle around last detection */}
        {(() => {
          const detectionsWithLocations = filteredAndSortedPlaces
            .filter(p => p.detection)
            .map(p => ({
              ...p,
              timestampDate: new Date(`1970-01-01 ${p.detection!.timestamp}`)
            }))
            .sort((a, b) => a.timestampDate.getTime() - b.timestampDate.getTime());

          if (detectionsWithLocations.length === 0) return null;

          const lastDetection = detectionsWithLocations[detectionsWithLocations.length - 1];
          
          return (
            <>
              <Circle
                center={lastDetection.location}
                radius={300} // 300 meters
                options={{
                  strokeColor: "#8B5CF6",
                  strokeOpacity: 0.8,
                  strokeWeight: 3,
                  fillColor: "#8B5CF6",
                  fillOpacity: 0.15,
                }}
              />
            </>
          );
        })()}

        {/* Last Known Location Flag */}
        {center && (
          <Marker
            position={center}
            title="LAST KNOWN LOCATION"
            icon={{
              url: createFlagMarker(),
              scaledSize: new google.maps.Size(100, 100),
              anchor: new google.maps.Point(50, 85),
            }}
            zIndex={1000}
          />
        )}

        {/* Establishment pins - sorted by distance with location numbers */}
        {filteredAndSortedPlaces.map((p) => {
          const distanceMiles = metersToMiles(p.distance);
          const isSelected = selectedMarkers.has(p.place_id);
          
          return (
            <div key={p.place_id}>
              <Marker
                position={p.location}
                title={`C${p.locationNumber}: ${p.name}\n${p.formatted_address}\nDistance: ${distanceMiles.toFixed(2)} miles`}
                icon={{
                  url: createPinMarker(distanceMiles, p.locationNumber, isSelected),
                  scaledSize: new google.maps.Size(60, 80),
                  anchor: new google.maps.Point(30, 50),
                }}
                onClick={() => onMarkerSelect?.(p.place_id)}
              />
              
            </div>
          );
        })}

        {/* Detection Toggle Circles and Expanded Overlays */}
        {filteredAndSortedPlaces
          .filter(p => p.detection)
          .map((p) => {
            const isExpanded = expandedDetections.has(p.place_id);
            return (
              <div key={`detection-${p.place_id}`}>
                {/* Large Bright Yellow Pulsing Circle */}
                <OverlayView
                  position={{
                    lat: p.location.lat + 0.0001, // Very close to marker
                    lng: p.location.lng + 0.0003  // Slightly to the right
                  }}
                  mapPaneName={OverlayView.OVERLAY_MOUSE_TARGET}
                >
                  <div
                    className="cursor-pointer hover:scale-110 transition-transform"
                    onClick={(e) => {
                      e.stopPropagation();
                      const newExpanded = new Set(expandedDetections);
                      if (isExpanded) {
                        newExpanded.delete(p.place_id);
                      } else {
                        newExpanded.add(p.place_id);
                      }
                      setExpandedDetections(newExpanded);
                    }}
                  >
                    <div className="relative">
                      {/* HUGE bright yellow triangle */}
                      <svg width="80" height="80" viewBox="0 0 80 80" className="drop-shadow-2xl">
                        {/* Outer glow triangle */}
                        <polygon 
                          points="40,6 74,68 6,68" 
                          fill="#FEF08A" 
                          className="animate-ping opacity-60"
                        />
                        {/* Main bright triangle */}
                        <polygon 
                          points="40,10 70,64 10,64" 
                          fill="#FACC15" 
                          stroke="#EAB308" 
                          strokeWidth="3"
                          className="animate-pulse"
                        />
                        {/* Inner super bright core */}
                        <polygon 
                          points="40,20 60,54 20,54" 
                          fill="#FEF3C7" 
                          className="animate-pulse"
                        />
                        {/* Alert symbol */}
                        <text x="40" y="46" fill="#92400E" fontSize="20" fontWeight="bold" textAnchor="middle">!</text>
                      </svg>
                    </div>
                  </div>
                </OverlayView>

                {/* Expanded Detection Box */}
                {isExpanded && (
                  <OverlayView
                    position={{
                      lat: p.location.lat + 0.0008, // Higher above marker
                      lng: p.location.lng
                    }}
                    mapPaneName={OverlayView.OVERLAY_MOUSE_TARGET}
                  >
                    <div className="bg-white rounded-lg shadow-2xl border-2 border-red-500 p-4 w-64 transform -translate-x-1/2 -translate-y-full mb-2 relative">
                      {/* Close button */}
                      <button
                        className="absolute -top-2 -right-2 w-6 h-6 bg-red-500 text-white rounded-full text-xs font-bold hover:bg-red-600 transition-colors"
                        onClick={(e) => {
                          e.stopPropagation();
                          const newExpanded = new Set(expandedDetections);
                          newExpanded.delete(p.place_id);
                          setExpandedDetections(newExpanded);
                        }}
                      >
                        ×
                      </button>
                      
                      <Image
                        src={p.detection!.frame.startsWith('data:') ? p.detection!.frame : p.detection!.frame.startsWith('/') ? p.detection!.frame : `data:image/jpeg;base64,${p.detection!.frame}`}
                        alt="Detection frame"
                        width={256}
                        height={128}
                        className="w-full h-32 object-cover rounded border border-gray-300 mb-3"
                      />
                      <div className="text-sm font-bold text-gray-800 text-center mb-2 leading-tight">
                        {p.detection!.description}
                      </div>
                      <div className="text-xs text-green-600 text-center font-semibold mb-1">
                        {Math.round(p.detection!.confidence * 100)}% confidence
                      </div>
                      {p.detection!.timestamp && (
                        <div className="text-xs text-blue-600 text-center font-medium mb-1">
                          {p.detection!.timestamp}
                        </div>
                      )}
                      <div className="text-xs text-gray-500 text-center">
                        Camera C{p.locationNumber}
                      </div>
                    </div>
                  </OverlayView>
                )}
              </div>
            );
          })}

        {/* Chronological Timeline with Real Road Routes */}
        {directionsResults.map((directions, index) => (
          <DirectionsRenderer
            key={`directions-${index}`}
            directions={directions}
            options={{
              suppressMarkers: true,
              polylineOptions: {
                strokeColor: '#DC2626',
                strokeOpacity: 0.9,
                strokeWeight: 6,
              }
            }}
          />
        ))}



        {/* Connection lines between selected markers */}
        {selectedMarkers.size > 1 && (
          <Polyline
            path={Array.from(selectedMarkers)
              .map(placeId => filteredAndSortedPlaces.find(p => p.place_id === placeId))
              .filter(Boolean)
              .map(p => p!.location)}
            options={{
              strokeColor: '#D1D5DB',
              strokeOpacity: 0.3,
              strokeWeight: 1,
              icons: [{
                icon: {
                  path: 'M 0,-1 0,1',
                  strokeOpacity: 0.4,
                  strokeColor: '#D1D5DB',
                  scale: 2
                },
                offset: '0',
                repeat: '8px'
              }]
            }}
          />
        )}
      </GoogleMap>
    </div>
  );
}
