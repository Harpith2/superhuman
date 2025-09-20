"use client";

import React, { useState, useEffect } from 'react';

interface ResultsGalleryProps {
  suspectNotes: string;
}

interface DetectionResult {
  videoName: string;
  detected: boolean;
  confidence: number;
  videoSnippet?: string;
  matchingFrames: string[];
}

export default function ResultsGallery({ suspectNotes }: ResultsGalleryProps) {
  const [results, setResults] = useState<DetectionResult[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchResults();
  }, []);

  const fetchResults = async () => {
    try {
      const response = await fetch('/api/agent-swarm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'results' })
      });

      if (response.ok) {
        const data = await response.json();
        setResults(data.results);
      }
    } catch (error) {
      console.error('Error fetching results:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="text-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-orange-500 mx-auto"></div>
        <p className="text-white mt-2">Loading results...</p>
      </div>
    );
  }

  if (results.length === 0) {
    return (
      <div className="text-center py-8">
        <h3 className="text-xl font-bold text-white mb-2">
          <span className="bg-gray-700 px-4 py-2 rounded-lg">
            No suspect matches found
          </span>
        </h3>
        <p className="text-gray-400">The analysis did not detect any matches for: "{suspectNotes}"</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h3 className="text-2xl font-bold text-white mb-2">
          <span className="bg-red-800 px-4 py-2 rounded-lg">
            Suspect likely seen at {results.length} location{results.length === 1 ? '' : 's'}
          </span>
        </h3>
      </div>
      
      <div className="grid grid-cols-2 gap-6">
        {results.map((result, index) => (
          <div key={index} className="bg-gray-800 rounded-xl p-4 border border-gray-600">
            <div className="relative mb-3">
              {result.videoSnippet ? (
                <video
                  className="w-full h-32 object-cover rounded-lg"
                  controls
                  muted
                  onLoadedData={(e) => {
                    const video = e.target as HTMLVideoElement;
                    video.currentTime = 0.5; // Start slightly after beginning
                  }}
                  onPlay={(e) => {
                    const video = e.target as HTMLVideoElement;
                    setTimeout(() => {
                      video.pause();
                    }, 3000); // Play for 3 seconds
                  }}
                >
                  <source src={`data:video/mp4;base64,${result.videoSnippet}`} type="video/mp4" />
                </video>
              ) : (
                <div className="w-full h-32 bg-gray-700 rounded-lg flex items-center justify-center">
                  <p className="text-gray-400">Video processing...</p>
                </div>
              )}
              <div className="absolute top-2 right-2">
                <span className="bg-red-900 text-white px-2 py-1 rounded text-xs font-bold">
                  DETECTED
                </span>
              </div>
              <div className="absolute bottom-2 left-2">
                <span className="bg-black/70 text-white px-2 py-1 rounded text-xs">
                  {result.confidence}% confidence
                </span>
              </div>
            </div>
            <div className="text-center">
              <p className="text-white font-medium">
                {result.videoName}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
