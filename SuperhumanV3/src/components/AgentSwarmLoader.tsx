"use client";

import { useState, useEffect } from "react";

interface AgentSwarmLoaderProps {
  isVisible: boolean;
  videoFiles: File[];
}

export default function AgentSwarmLoader({ isVisible, videoFiles }: AgentSwarmLoaderProps) {
  const [currentStep, setCurrentStep] = useState(0);
  const [agentProgress, setAgentProgress] = useState<{ [key: string]: number }>({});

  const steps = [
    "Starting Semantic Search...",
    "Invoking Vision Language Model...",
    "Reconstructing pixels...",
    "Generating short video..."
  ];

  useEffect(() => {
    if (!isVisible) return;

    // Initialize agent progress
    const initialProgress: { [key: string]: number } = {};
    videoFiles.forEach((_, index) => {
      initialProgress[`agent${index + 1}`] = 0;
    });
    setAgentProgress(initialProgress);

    // Step progression
    const stepInterval = setInterval(() => {
      setCurrentStep(prev => (prev + 1) % steps.length);
    }, 2000);

    // Agent progress simulation
    const progressInterval = setInterval(() => {
      setAgentProgress(prev => {
        const newProgress = { ...prev };
        Object.keys(newProgress).forEach(agentKey => {
          if (newProgress[agentKey] < 100) {
            // Random progress increment between 5-15%
            const increment = Math.random() * 10 + 5;
            newProgress[agentKey] = Math.min(100, newProgress[agentKey] + increment);
          }
        });
        return newProgress;
      });
    }, 300);

    // Cleanup after 10 seconds minimum
    const cleanup = setTimeout(() => {
      clearInterval(stepInterval);
      clearInterval(progressInterval);
    }, 10000);

    return () => {
      clearInterval(stepInterval);
      clearInterval(progressInterval);
      clearTimeout(cleanup);
    };
  }, [isVisible, videoFiles, steps.length]);

  if (!isVisible) return null;

  // Calculate grid dimensions based on number of videos
  const getGridLayout = (count: number) => {
    if (count <= 4) return { cols: 2, rows: 2 };
    if (count <= 6) return { cols: 3, rows: 2 };
    if (count <= 9) return { cols: 3, rows: 3 };
    if (count <= 12) return { cols: 4, rows: 3 };
    return { cols: 4, rows: Math.ceil(count / 4) };
  };

  const gridLayout = getGridLayout(videoFiles.length);
  const overallProgress = Math.round(Object.values(agentProgress).reduce((sum, val) => sum + val, 0) / videoFiles.length);

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
      <div className="bg-white/90 backdrop-blur-md rounded-2xl shadow-2xl border border-gray-200/50 w-full max-w-6xl max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200/50">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-orange-500 rounded-lg flex items-center justify-center shadow-lg">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className="text-white">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
              </svg>
            </div>
            <div>
              <h3 className="text-xl font-bold text-gray-900">Agent Swarm Processing</h3>
              <p className="text-sm text-gray-600">Analyzing {videoFiles.length} video files</p>
            </div>
          </div>
          
          {/* Status indicator */}
          <div className="bg-orange-50 border border-orange-200 rounded-xl px-8 py-6">
            <div className="flex items-center gap-4">
              <div className="w-4 h-4 bg-orange-500 rounded-full animate-ping"></div>
              <div className="text-2xl text-black font-bold">
                {steps[currentStep]}
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Video Grid */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-lg font-semibold text-gray-900">Video Analysis Progress</h4>
              <div className="text-sm text-gray-600">
                {overallProgress}% Complete
              </div>
            </div>
            
            <div 
              className="grid gap-4 w-full"
              style={{
                gridTemplateColumns: `repeat(${gridLayout.cols}, 1fr)`,
                gridTemplateRows: `repeat(${gridLayout.rows}, 1fr)`
              }}
            >
              {videoFiles.map((file, index) => {
                const agentKey = `agent${index + 1}`;
                const progress = agentProgress[agentKey] || 0;

                return (
                  <div 
                    key={index} 
                    className="relative group bg-black/90 backdrop-blur-sm rounded-xl border border-gray-800/50 overflow-hidden shadow-lg hover:shadow-xl transition-all duration-300"
                  >
                    {/* Video Thumbnail */}
                    <div className="aspect-video relative overflow-hidden">
                      <video
                        className="w-full h-full object-cover"
                        muted
                        preload="metadata"
                        onLoadedMetadata={(e) => {
                          const video = e.target as HTMLVideoElement;
                          video.currentTime = 1;
                        }}
                      >
                        <source src={URL.createObjectURL(file)} type={file.type} />
                      </video>
                      
                      {/* Progress overlay */}
                      <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
                        <div className="bg-white/90 backdrop-blur-sm rounded-full p-3 shadow-lg">
                          <div className="relative w-12 h-12">
                            <svg className="w-12 h-12 -rotate-90" viewBox="0 0 36 36">
                              <path
                                d="m18,2.0845 a 15.9155,15.9155 0 0,1 0,31.831 a 15.9155,15.9155 0 0,1 0,-31.831"
                                fill="none"
                                stroke="#e5e7eb"
                                strokeWidth="2"
                              />
                              <path
                                d="m18,2.0845 a 15.9155,15.9155 0 0,1 0,31.831 a 15.9155,15.9155 0 0,1 0,-31.831"
                                fill="none"
                                stroke="#f97316"
                                strokeWidth="2"
                                strokeDasharray={`${progress}, 100`}
                                strokeLinecap="round"
                                className="transition-all duration-500"
                              />
                            </svg>
                            <div className="absolute inset-0 flex items-center justify-center">
                              <span className="text-xs font-bold text-gray-900">
                                {Math.round(progress)}%
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Agent number badge */}
                      <div className="absolute top-2 left-2 w-6 h-6 bg-orange-500 text-white rounded-full flex items-center justify-center text-xs font-bold shadow-lg">
                        {index + 1}
                      </div>

                      {/* Processing indicator */}
                      {progress < 100 && (
                        <div className="absolute top-2 right-2">
                          <div className="w-3 h-3 bg-orange-500 rounded-full animate-pulse"></div>
                        </div>
                      )}

                      {/* Completion checkmark */}
                      {progress >= 100 && (
                        <div className="absolute top-2 right-2 w-6 h-6 bg-green-500 rounded-full flex items-center justify-center shadow-lg">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" className="text-white">
                            <path d="M9 12l2 2 4-4"/>
                          </svg>
                        </div>
                      )}
                    </div>

                    {/* Video info */}
                    <div className="p-3">
                      <div className="text-sm font-medium text-white truncate mb-1">
                        {file.name.replace(/\.[^/.]+$/, '')}
                      </div>
                      <div className="text-xs text-gray-300">
                        Agent {index + 1}
                      </div>
                    </div>

                    {/* Progress bar */}
                    <div className="absolute bottom-0 left-0 right-0 h-1 bg-gray-200">
                      <div 
                        className="h-full bg-orange-500 transition-all duration-500"
                        style={{ width: `${progress}%` }}
                      ></div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
