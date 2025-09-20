"use client";

import React, { useState, useEffect, useCallback } from 'react';
import ResultsGallery from './ResultsGallery';

interface TaskExecutionModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCount: number;
  videoFiles: File[];
  suspectNotes: string;
}

export default function TaskExecutionModal({
  isOpen,
  onClose,
  selectedCount,
  videoFiles,
  suspectNotes,
}: TaskExecutionModalProps) {
  const [currentTask] = useState(1);
  const [progress, setProgress] = useState(0);
  const [currentStatusText, setCurrentStatusText] = useState("");
  const [isAnalysisComplete, setIsAnalysisComplete] = useState(false);
  const [currentPhase, setCurrentPhase] = useState(0);
  const [scanningVideo, setScanningVideo] = useState(0);
  const [completedVideos, setCompletedVideos] = useState<Set<number>>(new Set());
  
  const phases = [
    "Initializing Neural Networks...",
    "Agents are invoking VLM...",
    "Starting Semantic Search...",
    "Analyzing facial recognition patterns...",
    "Reconstructing Pixels for Occlusions...",
    "Cross-referencing temporal data...",
    "Applying E²FGVI Algorithm...",
    "Generating confidence matrices...",
    "Finalizing analysis results..."
  ];

  const startAgentSwarm = useCallback(async () => {
    try {
      // Create FormData with video files and suspect notes
      const formData = new FormData();
      formData.append('action', 'start');
      formData.append('suspectNotes', suspectNotes);
      
      videoFiles.forEach((file, index) => {
        formData.append(`video-${index}`, file);
      });

      // Start the swarm
      const response = await fetch('/api/agent-swarm', {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        throw new Error('Failed to start agent swarm');
      }

      // Poll for progress updates
      const pollInterval = setInterval(async () => {
        try {
          const statusResponse = await fetch('/api/agent-swarm', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'status' })
          });

          if (statusResponse.ok) {
            const statusData = await statusResponse.json();
            setProgress(statusData.progress);
            
            // Update status message based on progress
            if (statusData.progress < 100) {
              const activeAgents = statusData.agents.filter((a: { status: string }) => a.status === 'processing').length;
              // Keep the advanced status messages
              if (currentPhase < phases.length - 1) {
                setCurrentStatusText(phases[currentPhase]);
              } else {
                setCurrentStatusText('Finalizing neural network analysis...');
              }
            } else {
              setCurrentStatusText('Analysis complete!');
              setIsAnalysisComplete(true);
              clearInterval(pollInterval);
            }
          }
        } catch (error) {
          console.error('Error polling status:', error);
        }
      }, 1000); // Poll every second

      // Cleanup interval on unmount
      return () => clearInterval(pollInterval);
    } catch (error) {
      console.error('Error starting agent swarm:', error);
      setCurrentStatusText('Error starting analysis');
    }
  }, [videoFiles, suspectNotes]);

  useEffect(() => {
    if (isOpen) {
      // Reset states when modal opens
      setProgress(0);
      setCurrentStatusText(phases[0]);
      setCurrentPhase(0);
      setScanningVideo(0);
      setCompletedVideos(new Set());
      
      // Simulate advanced phase progression
      const phaseInterval = setInterval(() => {
        setCurrentPhase(prev => {
          const next = prev + 1;
          if (next < phases.length) {
            setCurrentStatusText(phases[next]);
            return next;
          } else {
            clearInterval(phaseInterval);
            return prev;
          }
        });
      }, 2000);
      
      // Simulate video scanning progression - scan each video once
      let currentVideoIndex = 0;
      const videoInterval = setInterval(() => {
        if (currentVideoIndex < videoFiles.length) {
          setScanningVideo(currentVideoIndex);
          // Mark previous video as completed
          if (currentVideoIndex > 0) {
            setCompletedVideos(prev => new Set([...prev, currentVideoIndex - 1]));
          }
          currentVideoIndex++;
        } else {
          // Mark last video as completed
          setCompletedVideos(prev => new Set([...prev, currentVideoIndex - 1]));
          clearInterval(videoInterval);
        }
      }, 1200);
      setIsAnalysisComplete(false);
      
      // Start real agent swarm execution
      startAgentSwarm();
    }
  }, [isOpen, selectedCount, videoFiles, suspectNotes, startAgentSwarm]);

  if (!isOpen) return null;


  return (
    <div className="fixed inset-0 bg-black/90 backdrop-blur-lg z-[60] flex items-center justify-center p-2">
      <div className="bg-gradient-to-br from-gray-50 via-white to-gray-100 border-2 border-gray-300 rounded-3xl shadow-2xl w-[98vw] h-[98vh] overflow-y-auto relative">
        {/* Advanced Header */}
        <div className="bg-gradient-to-r from-slate-100 via-gray-50 to-slate-100 border-b-2 border-gray-200 p-8 rounded-t-3xl">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-6">
              <div className="relative">
                <div className="w-20 h-20 bg-gradient-to-br from-orange-500 to-orange-600 rounded-2xl flex items-center justify-center shadow-xl">
                  <svg width="36" height="36" viewBox="0 0 24 24" fill="currentColor" className="text-white">
                    <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
                  </svg>
                </div>
                <div className="absolute -top-1 -right-1 w-6 h-6 bg-green-500 rounded-full border-2 border-white flex items-center justify-center">
                  <div className="w-2 h-2 bg-white rounded-full animate-pulse"></div>
                </div>
              </div>
              <div>
                <h2 className="text-4xl font-black text-gray-900 tracking-tight italic">
                  superhuman
                </h2>
                <div className="flex items-center gap-3 mt-2">
                  <div className="px-3 py-1 bg-orange-100 text-orange-800 rounded-full text-sm font-bold">
                    ACTIVE
                  </div>
                  <span className="text-gray-600 font-medium">
                    {videoFiles.length} Agents • {selectedCount} Locations
                  </span>
                </div>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-14 h-14 bg-gray-200 hover:bg-gray-300 rounded-2xl flex items-center justify-center text-gray-700 hover:text-gray-900 transition-all duration-200 shadow-lg"
              aria-label="Close modal"
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <path d="M18 6L6 18M6 6l12 12"/>
              </svg>
            </button>
          </div>
        </div>

        {/* Advanced Content */}
        <div className="p-10 space-y-10">
          {/* Current Phase Display */}
          {currentStatusText && (
            <div className="bg-gradient-to-r from-gray-100 to-gray-50 rounded-2xl p-6 border-2 border-gray-200 shadow-lg">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-green-500 rounded-full animate-pulse"></div>
                  <div className="w-3 h-3 bg-green-400 rounded-full animate-pulse" style={{ animationDelay: '0.2s' }}></div>
                  <div className="w-2 h-2 bg-green-300 rounded-full animate-pulse" style={{ animationDelay: '0.4s' }}></div>
                </div>
                <span className="text-2xl font-bold text-gray-800">{currentStatusText}</span>
                <div className="ml-auto text-right">
                  <div className="text-2xl font-black text-orange-600">{Math.round(progress)}%</div>
                  <div className="text-sm text-gray-500 font-medium">COMPLETE</div>
                </div>
              </div>
            </div>
          )}

          {/* Advanced Security Scanner Grid */}
          {!isAnalysisComplete && (
            <div className="bg-gradient-to-br from-slate-50 to-gray-100 rounded-3xl p-8 border-2 border-gray-300 shadow-xl">
              <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-gradient-to-br from-red-500 to-red-600 rounded-xl flex items-center justify-center shadow-lg">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className="text-white">
                      <path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
                      <path fillRule="evenodd" d="M1.323 11.447C2.811 6.976 7.028 3.75 12.001 3.75c4.97 0 9.185 3.223 10.675 7.69.12.362.12.752 0 1.113-1.487 4.471-5.705 7.697-10.677 7.697-4.97 0-9.186-3.223-10.675-7.69a1.762 1.762 0 010-1.113zM17.25 12a5.25 5.25 0 11-10.5 0 5.25 5.25 0 0110.5 0z" clipRule="evenodd"/>
                    </svg>
                  </div>
                  <div>
                    <h4 className="text-2xl font-bold text-gray-900">SURVEILLANCE MATRIX</h4>
                    <p className="text-gray-600 font-medium">Real-time neural processing across {videoFiles.length} feeds</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 bg-green-100 px-4 py-2 rounded-full">
                  <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                  <span className="text-green-800 font-bold text-sm">LIVE SCAN</span>
                </div>
              </div>
              
              <div className="grid grid-cols-5 gap-4">
                {videoFiles.map((file, index) => {
                  const videoUrl = (file as any).publicPath || `/videos/${file.name}`;
                  const isCurrentlyScanning = index === scanningVideo;
                  const isCompleted = completedVideos.has(index);
                  const fileName = file.name.split('/').pop()?.replace(/\.[^/.]+$/, '') || file.name;
                  
                  return (
                    <div key={index} className={`relative group transition-all duration-300 ${isCurrentlyScanning ? 'scale-105' : ''}`}>
                      <div className={`relative rounded-xl overflow-hidden border-3 shadow-lg ${
                        isCurrentlyScanning 
                          ? 'border-orange-500 shadow-orange-500/50' 
                          : isCompleted
                          ? 'border-green-500 shadow-green-500/50'
                          : 'border-gray-400'
                      }`}>
                        <video 
                          className="w-full h-32 object-cover cursor-pointer hover:opacity-90 transition-opacity"
                          muted
                          preload="metadata"
                          controlsList="nodownload noremoteplayback"
                          disablePictureInPicture
                          poster={`${videoUrl}#t=1`}
                          onLoadedMetadata={(e) => {
                            const video = e.target as HTMLVideoElement;
                            video.currentTime = 1;
                          }}
                          onLoadedData={(e) => {
                            const video = e.target as HTMLVideoElement;
                            // Create canvas to capture thumbnail
                            const canvas = document.createElement('canvas');
                            const ctx = canvas.getContext('2d');
                            if (ctx) {
                              canvas.width = video.videoWidth;
                              canvas.height = video.videoHeight;
                              ctx.drawImage(video, 0, 0);
                              const thumbnailUrl = canvas.toDataURL();
                              video.poster = thumbnailUrl;
                            }
                          }}
                          onTimeUpdate={(e) => {
                            const video = e.target as HTMLVideoElement;
                            if (video.currentTime >= 1 && !video.hasAttribute('data-thumbnail-set')) {
                              video.pause();
                              video.setAttribute('data-thumbnail-set', 'true');
                            }
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            const video = e.target as HTMLVideoElement;
                            if (video.paused) {
                              video.play();
                            } else {
                              video.pause();
                            }
                          }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            const video = e.target as HTMLVideoElement;
                            if (video.requestFullscreen) {
                              video.requestFullscreen();
                            }
                          }}
                        >
                          <source src={videoUrl} type="video/mp4" />
                          Your browser does not support the video tag.
                        </video>
                        
                        {/* Scanner Overlay */}
                        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black/60">
                          {isCurrentlyScanning && (
                            <>
                              {/* Scanning Line */}
                              <div className="absolute inset-0 overflow-hidden">
                                <div className="absolute w-full h-0.5 bg-orange-400 shadow-lg animate-pulse" 
                                     style={{ 
                                       top: '50%',
                                       boxShadow: '0 0 10px #fb923c'
                                     }}></div>
                              </div>
                              {/* Corner Brackets */}
                              <div className="absolute top-2 left-2 w-4 h-4 border-l-2 border-t-2 border-orange-400"></div>
                              <div className="absolute top-2 right-2 w-4 h-4 border-r-2 border-t-2 border-orange-400"></div>
                              <div className="absolute bottom-2 left-2 w-4 h-4 border-l-2 border-b-2 border-orange-400"></div>
                              <div className="absolute bottom-2 right-2 w-4 h-4 border-r-2 border-b-2 border-orange-400"></div>
                            </>
                          )}
                        </div>
                        
                        {/* Status Indicators */}
                        <div className="absolute top-2 left-2">
                          <div className={`px-2 py-1 rounded text-xs font-bold ${
                            isCurrentlyScanning 
                              ? 'bg-orange-500 text-white animate-pulse' 
                              : isCompleted
                              ? 'bg-green-500 text-white'
                              : 'bg-gray-700 text-gray-300'
                          }`}>
                            {isCurrentlyScanning ? 'SCANNING' : isCompleted ? 'COMPLETE' : 'QUEUED'}
                          </div>
                        </div>
                        
                        {/* Camera Label */}
                        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/90 to-transparent p-2">
                          <div className="text-white font-bold text-sm">{fileName}</div>
                          <div className="text-gray-300 text-xs">
                            {isCurrentlyScanning ? 'Processing...' : isCompleted ? 'Analysis Complete' : 'Standby'}
                          </div>
                        </div>
                        
                        {/* Neural Activity Indicator */}
                        <div className="absolute top-2 right-2">
                          <div className={`w-3 h-3 rounded-full ${
                            isCurrentlyScanning 
                              ? 'bg-green-400 animate-pulse' 
                              : isCompleted
                              ? 'bg-green-500'
                              : 'bg-gray-400'
                          }`}></div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}


          {/* Results Gallery - Show when analysis is complete */}
          {isAnalysisComplete && (
            <ResultsGallery suspectNotes={suspectNotes} />
          )}
        </div>
      </div>
    </div>
  );
}
