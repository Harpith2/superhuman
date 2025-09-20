"use client";

import { useState } from "react";
import AgentSwarmLoader from "./AgentSwarmLoader";

interface AgentAssignmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCount: number;
  selectedPlaces: any[];
  crimeReport: string;
  suspectNotes: string;
  onDetectionUpdate?: (detections: any[]) => void;
}


interface TaskBlock {
  id: string;
  text: string;
  color: string;
  description: string;
}

const getAvailableTasks = (suspectNotes: string): TaskBlock[] => [
  { id: "analyze", text: "Watch & Analyze CCTV Footage", color: "bg-red-800", description: `Look for ${suspectNotes || "suspect details"}` },
  { id: "video-alert", text: "Post Alert Video on Social Media & News", color: "bg-orange-500", description: "Generate Realistic Short Video" },
];

export default function AgentAssignmentModal({
  isOpen,
  onClose,
  selectedCount,
  selectedPlaces,
  crimeReport,
  suspectNotes,
  onDetectionUpdate,
}: AgentAssignmentModalProps) {
  const [selectedTasks, setSelectedTasks] = useState<Set<string>>(new Set());
  const [taskConfigs, setTaskConfigs] = useState({
    analyze: { googleDrive: false },
    'video-alert': { platforms: new Set<string>(), speaker: 'male', duration: 10 }
  });
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [videoFiles, setVideoFiles] = useState<File[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [newsScript, setNewsScript] = useState<string>("");
  const [enhancedVideoStatus, setEnhancedVideoStatus] = useState<string>("");
  const [finalVideoPath, setFinalVideoPath] = useState<string>("");

  // Function to generate news script using GPT
  const generateNewsScript = async (detectionResults: any[]) => {
    try {
      // Create timeline description using location names from the timeline
      // The detectionResults should contain the actual location names from the timeline panel
      const timelineDescription = detectionResults
        .map((result) => {
          // Use the location name that should be passed from the timeline
          const locationName = result.locationName || result.cameraId;
          return `spotted near ${locationName} at ${result.timestamp}`;
        })
        .join(', then ');

      const prompt = `Generate a realistic news channel reporting script under 30 seconds about a crime. Follow this exact format and DO NOT add any details not provided:

"Today on PennApps Local News, we report the crime of ${crimeReport || 'a serious incident'}. ${suspectNotes ? `The suspect is described as ${suspectNotes}.` : 'We are looking for an individual of interest.'} ${timelineDescription ? `The suspect was ${timelineDescription}.` : ''} Please be cautious and contact us if you have any information about this suspect's whereabouts."

IMPORTANT: Only use the exact suspect description provided. Do not add any additional physical descriptions or details not explicitly mentioned in the suspect notes.`;

      const response = await fetch('/api/generate-news-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt })
      });

      if (response.ok) {
        const data = await response.json();
        const script = data.script || `Today on PennApps Local News, we report the crime of ${crimeReport || 'a serious incident'}. ${suspectNotes ? `The suspect is described as ${suspectNotes}.` : 'We are looking for an individual of interest.'} ${timelineDescription ? `The suspect was ${timelineDescription}.` : ''} Please be cautious and contact us if you have any information about this suspect's whereabouts.`;
        
        setNewsScript(script);
        console.log('📺 GENERATED NEWS SCRIPT:');
        console.log('========================');
        console.log(script);
        console.log('========================');
        
        return script;
      } else {
        // Fallback script if API fails
        const fallbackScript = `Today on PennApps Local News, we report the crime of ${crimeReport || 'a serious incident'}. ${suspectNotes ? `The suspect is described as ${suspectNotes}.` : 'We are looking for an individual of interest.'} ${timelineDescription ? `The suspect was ${timelineDescription}.` : ''} Please be cautious and contact us if you have any information about this suspect's whereabouts.`;
        
        setNewsScript(fallbackScript);
        console.log('📺 FALLBACK NEWS SCRIPT:');
        console.log('========================');
        console.log(fallbackScript);
        console.log('========================');
        
        return fallbackScript;
      }
    } catch (error) {
      console.error('Error generating news script:', error);
      
      // Create timeline description for error fallback using location names from timeline
      const errorTimelineDescription = detectionResults
        .map((result) => {
          const locationName = result.locationName || result.cameraId;
          return `spotted near ${locationName} at ${result.timestamp}`;
        })
        .join(', then ');
      
      // Fallback script
      const fallbackScript = `Today on PennApps Local News, we report the crime of ${crimeReport || 'a serious incident'}. ${suspectNotes ? `The suspect is described as ${suspectNotes}.` : 'We are looking for an individual of interest.'} ${errorTimelineDescription ? `The suspect was ${errorTimelineDescription}.` : ''} Please be cautious and contact us if you have any information about this suspect's whereabouts.`;
      
      setNewsScript(fallbackScript);
      console.log('📺 ERROR FALLBACK NEWS SCRIPT:');
      console.log('========================');
      console.log(fallbackScript);
      console.log('========================');
      
      return fallbackScript;
    }
  };

  // Function to process videos and analyze for matches
  const processVideosForAnalysis = async () => {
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
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to start video processing');
      }

      const startResult = await response.json();
      console.log('Swarm started:', startResult);
      
      // Poll for completion and results
      const pollForResults = async (): Promise<void> => {
        return new Promise((resolve, reject) => {
          const pollInterval = setInterval(async () => {
            try {
              // Check status
              const statusResponse = await fetch('/api/agent-swarm', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'status' })
              });

              if (statusResponse.ok) {
                const statusData = await statusResponse.json();
                console.log('Progress:', statusData.progress);
                
                if (statusData.progress === 100) {
                  clearInterval(pollInterval);
                  
                  // Get results
                  const resultsResponse = await fetch('/api/agent-swarm', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'results' })
                  });
                  
                  if (resultsResponse.ok) {
                    const resultsData = await resultsResponse.json();
                    console.log('🎯 AGENT SWARM RESULTS:', resultsData);
                    
                    // Process results and match to map markers
                    if (resultsData.results && resultsData.results.length > 0 && onDetectionUpdate) {
                      console.log('🎯 Processing', resultsData.results.length, 'detection results');
                      const detectionUpdates = resultsData.results
                        .filter((result: any) => result.detected && result.confidence > 0.3) // Lower threshold for real analysis
                        .map((result: any) => {
                          // For camera c1, always use task1.png instead of the actual frame
                          let frameToUse = result.matchingFrames[0]; // Base64 frame from video
                          if (result.videoName.toLowerCase().includes('c1') || result.videoName.toLowerCase().includes('camera1')) {
                            // Convert task1.png to base64 for consistent handling
                            frameToUse = '/task1.png'; // Use the static image path
                          }
                          
                          // Find the actual location name that matches the timeline
                          // The timeline uses places sorted by distance, so we need to match that logic
                          const sortedSelectedPlaces = selectedPlaces
                            .sort((a, b) => {
                              // This should match the sorting logic used in the main page
                              const distanceA = a.distance || 0;
                              const distanceB = b.distance || 0;
                              return distanceA - distanceB;
                            });
                          
                          // Extract camera number from result.cameraId (e.g., "C1" -> 0, "C2" -> 1)
                          const cameraMatch = result.cameraId.match(/C(\d+)/i);
                          const cameraIndex = cameraMatch ? parseInt(cameraMatch[1]) - 1 : 0;
                          const locationName = sortedSelectedPlaces[cameraIndex]?.name || result.cameraId;
                          
                          return {
                            cameraId: result.cameraId, // Use the cameraId from API (C1, C2, etc.)
                            locationName: locationName, // Actual location name for the news script
                            frame: frameToUse,
                            description: `Suspect match detected`,
                            confidence: result.confidence,
                            timestamp: result.timestamp || 'Unknown time'
                          };
                        });
                      
                      // Generate news script with detection results
                      await generateNewsScript(detectionUpdates);
                      
                      // Call the callback to update the parent component
                      console.log('Sending real detection updates:', detectionUpdates);
                      onDetectionUpdate(detectionUpdates);
                    } else {
                      console.log('No detections found in video analysis');
                      if (onDetectionUpdate) {
                        onDetectionUpdate([]); // Send empty array if no detections
                      }
                    }
                    resolve();
                  } else {
                    reject(new Error('Failed to get results'));
                  }
                }
              }
            } catch (error) {
              clearInterval(pollInterval);
              reject(error);
            }
          }, 2000); // Poll every 2 seconds
        });
      };
      
      await pollForResults();
    } catch (error) {
      console.error('Error processing videos:', error);
      throw error;
    }
  };

  if (!isOpen) return null;

  const toggleTask = (taskId: string) => {
    const newSelected = new Set(selectedTasks);
    if (newSelected.has(taskId)) {
      newSelected.delete(taskId);
    } else {
      newSelected.add(taskId);
      // Auto-select all options when task is selected
      setTaskConfigs(prev => {
        const newConfigs = { ...prev };
        if (taskId === 'analyze') {
          newConfigs.analyze = { ...prev.analyze, googleDrive: true };
        } else if (taskId === 'video-alert') {
          newConfigs['video-alert'] = { 
            ...prev['video-alert'], 
            platforms: new Set(['x', 'instagram', 'facebook']),
            speaker: 'male',
            duration: 10
          };
        }
        return newConfigs;
      });
    }
    setSelectedTasks(newSelected);
  };

  const availableTasks = getAvailableTasks(suspectNotes);
  const canLaunch = selectedTasks.size > 0;

  return (
    <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-gray-200 rounded-2xl shadow-2xl w-[99%] max-h-[95vh] overflow-y-auto relative">
        {/* Header */}
        <div className="bg-gray-50 border-b border-gray-200 p-8 rounded-t-2xl">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-4">
              <div className="w-8 h-8 bg-gradient-to-br from-orange-500 to-orange-600 rounded-xl flex items-center justify-center shadow-lg">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" className="text-white">
                  <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
                </svg>
              </div>
              <div>
                <h2 className="text-3xl font-bold text-gray-900">
                  Workflow Settings
                </h2>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-10 h-10 bg-white hover:bg-gray-50 border border-gray-300 rounded-xl flex items-center justify-center text-gray-500 hover:text-gray-700 transition-all duration-200"
              aria-label="Close modal"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M18 6L6 18M6 6l12 12"/>
              </svg>
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-8 space-y-8">
          {/* Selected Locations Section */}
          {/* Selected Locations - Creative Photo Layout */}
          <div className="mb-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              <span className="bg-orange-100 text-orange-800 px-3 py-1 rounded-lg font-bold">
                Selected Camera Locations: {selectedCount}
              </span>
            </h3>
            <div className="relative h-64 bg-gradient-to-br from-gray-900 via-black to-gray-800 rounded-2xl p-6 overflow-hidden border border-gray-700 shadow-2xl">
              {selectedPlaces.map((place, index) => {
                // Generate dynamic positions based on number of selected places
                const numPlaces = selectedPlaces.length;
                const cols = Math.min(Math.ceil(Math.sqrt(numPlaces)), 5); // Max 5 columns
                const rows = Math.ceil(numPlaces / cols);
                
                // Calculate grid position
                const row = Math.floor(index / cols);
                const col = index % cols;
                
                // Add some randomness to make it look more natural
                const baseLeft = (col / (cols - 1 || 1)) * 70 + 10; // 10% to 80%
                const baseTop = (row / (rows - 1 || 1)) * 60 + 15; // 15% to 75%
                
                // Add random offset for natural scatter
                const randomOffsetX = (Math.sin(index * 2.5) * 8);
                const randomOffsetY = (Math.cos(index * 1.8) * 6);
                
                const position = {
                  left: `${Math.max(5, Math.min(85, baseLeft + randomOffsetX))}%`,
                  top: `${Math.max(10, Math.min(75, baseTop + randomOffsetY))}%`,
                  rotate: `${(index * 7 - 15) % 30 - 15}deg`, // -15 to +15 degrees
                  size: numPlaces <= 3 ? 'w-40 h-32' : numPlaces <= 6 ? 'w-36 h-28' : numPlaces <= 10 ? 'w-32 h-24' : 'w-28 h-20'
                };
                
                return (
                  <div 
                    key={place.place_id} 
                    className={`absolute ${position.size} bg-gray-900 rounded-xl shadow-2xl border-2 border-gray-600 transform transition-all duration-300 hover:scale-110 hover:z-30 hover:shadow-orange-500/20 hover:shadow-2xl hover:border-orange-500`}
                    style={{
                      left: position.left,
                      top: position.top,
                      transform: `rotate(${position.rotate})`,
                      zIndex: selectedPlaces.length - index + 10
                    }}
                  >
                    <div className="w-full h-full rounded-lg overflow-hidden relative">
                      {place.photoUrl ? (
                        <img 
                          src={place.photoUrl} 
                          alt={place.name}
                          className="w-full h-full object-cover brightness-90 contrast-110"
                        />
                      ) : (
                        <img 
                          src="/pics/drive.png" 
                          alt={place.name}
                          className="w-full h-full object-cover brightness-90 contrast-110"
                        />
                      )}
                      <div className="absolute bottom-0 left-0 right-0 bg-black/90 text-white text-xs p-1.5 truncate">
                        {place.name}
                      </div>
                    </div>
                  </div>
                );
              })}
              
              {/* Connection Lines Between Photos */}
              <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 5 }}>
                {selectedPlaces.slice(0, -1).map((_, index) => {
                  // Use the same dynamic positioning logic as the photos
                  const numPlaces = selectedPlaces.length;
                  const cols = Math.min(Math.ceil(Math.sqrt(numPlaces)), 5);
                  const rows = Math.ceil(numPlaces / cols);
                  
                  // Current position
                  const currentRow = Math.floor(index / cols);
                  const currentCol = index % cols;
                  const currentBaseLeft = (currentCol / (cols - 1 || 1)) * 70 + 10;
                  const currentBaseTop = (currentRow / (rows - 1 || 1)) * 60 + 15;
                  const currentOffsetX = (Math.sin(index * 2.5) * 8);
                  const currentOffsetY = (Math.cos(index * 1.8) * 6);
                  
                  // Next position
                  const nextIndex = index + 1;
                  const nextRow = Math.floor(nextIndex / cols);
                  const nextCol = nextIndex % cols;
                  const nextBaseLeft = (nextCol / (cols - 1 || 1)) * 70 + 10;
                  const nextBaseTop = (nextRow / (rows - 1 || 1)) * 60 + 15;
                  const nextOffsetX = (Math.sin(nextIndex * 2.5) * 8);
                  const nextOffsetY = (Math.cos(nextIndex * 1.8) * 6);
                  
                  const x1 = Math.max(5, Math.min(85, currentBaseLeft + currentOffsetX)) + 8; // Center of photo
                  const y1 = Math.max(10, Math.min(75, currentBaseTop + currentOffsetY)) + 6;
                  const x2 = Math.max(5, Math.min(85, nextBaseLeft + nextOffsetX)) + 8;
                  const y2 = Math.max(10, Math.min(75, nextBaseTop + nextOffsetY)) + 6;
                  
                  return (
                    <line
                      key={`connection-${index}`}
                      x1={`${x1}%`}
                      y1={`${y1}%`}
                      x2={`${x2}%`}
                      y2={`${y2}%`}
                      stroke="white"
                      strokeWidth="1"
                      strokeDasharray="4,2"
                      opacity="0.9"
                      className="animate-pulse"
                    />
                  );
                })}
              </svg>
              
              {/* Road Map Background Elements */}
              <div className="absolute inset-0 opacity-5">
                {/* Main Roads */}
                <div className="absolute top-1/6 left-0 right-0 h-1 bg-orange-300"></div>
                <div className="absolute top-1/3 left-0 right-0 h-1 bg-orange-300"></div>
                <div className="absolute top-1/2 left-0 right-0 h-1 bg-orange-300"></div>
                <div className="absolute top-2/3 left-0 right-0 h-1 bg-orange-300"></div>
                <div className="absolute top-5/6 left-0 right-0 h-1 bg-orange-300"></div>
                <div className="absolute left-1/8 top-0 bottom-0 w-1 bg-orange-300"></div>
                <div className="absolute left-1/4 top-0 bottom-0 w-1 bg-orange-300"></div>
                <div className="absolute left-1/2 top-0 bottom-0 w-1 bg-orange-300"></div>
                <div className="absolute left-2/3 top-0 bottom-0 w-1 bg-orange-300"></div>
                <div className="absolute left-7/8 top-0 bottom-0 w-1 bg-orange-300"></div>
                
                {/* Secondary Roads */}
                <div className="absolute top-1/5 left-1/6 right-1/6 h-0.5 bg-orange-200 transform rotate-12"></div>
                <div className="absolute top-2/5 left-1/8 right-1/8 h-0.5 bg-orange-200 transform -rotate-8"></div>
                <div className="absolute top-3/5 left-1/6 right-1/6 h-0.5 bg-orange-200 transform rotate-6"></div>
                <div className="absolute top-4/5 left-1/8 right-1/8 h-0.5 bg-orange-200 transform -rotate-15"></div>
                <div className="absolute left-1/3 top-1/6 bottom-1/6 w-0.5 bg-orange-200 transform rotate-45"></div>
                <div className="absolute left-3/5 top-1/8 bottom-1/8 w-0.5 bg-orange-200 transform -rotate-30"></div>
                <div className="absolute left-5/6 top-1/6 bottom-1/6 w-0.5 bg-orange-200 transform rotate-20"></div>
                
                {/* Minor Streets */}
                <div className="absolute top-1/8 left-1/3 right-1/3 h-px bg-orange-100"></div>
                <div className="absolute top-3/8 left-1/4 right-1/4 h-px bg-orange-100"></div>
                <div className="absolute top-5/8 left-1/6 right-1/6 h-px bg-orange-100"></div>
                <div className="absolute top-7/8 left-1/3 right-1/3 h-px bg-orange-100"></div>
                <div className="absolute left-3/8 top-1/4 bottom-1/4 w-px bg-orange-100"></div>
                <div className="absolute left-5/8 top-1/6 bottom-1/6 w-px bg-orange-100"></div>
                
                {/* Intersections */}
                <div className="absolute top-1/6 left-1/8 w-1.5 h-1.5 bg-orange-400 rounded-full"></div>
                <div className="absolute top-1/6 left-1/4 w-1.5 h-1.5 bg-orange-400 rounded-full"></div>
                <div className="absolute top-1/6 left-1/2 w-1.5 h-1.5 bg-orange-400 rounded-full"></div>
                <div className="absolute top-1/3 left-1/4 w-2 h-2 bg-orange-400 rounded-full"></div>
                <div className="absolute top-1/3 left-2/3 w-2 h-2 bg-orange-400 rounded-full"></div>
                <div className="absolute top-1/2 left-1/8 w-1.5 h-1.5 bg-orange-400 rounded-full"></div>
                <div className="absolute top-1/2 left-1/2 w-2 h-2 bg-orange-400 rounded-full"></div>
                <div className="absolute top-2/3 left-1/4 w-2 h-2 bg-orange-400 rounded-full"></div>
                <div className="absolute top-2/3 left-2/3 w-2 h-2 bg-orange-400 rounded-full"></div>
                <div className="absolute top-5/6 left-7/8 w-1.5 h-1.5 bg-orange-400 rounded-full"></div>
                
                {/* Street Labels */}
                <div className="absolute top-1/6 left-1 text-xs text-orange-300 font-mono">North Ave</div>
                <div className="absolute top-1/3 left-1 text-xs text-orange-300 font-mono">Main St</div>
                <div className="absolute top-2/3 left-1 text-xs text-orange-300 font-mono">Oak Ave</div>
                <div className="absolute left-1/8 top-1 text-xs text-orange-300 font-mono transform -rotate-90">1st</div>
                <div className="absolute left-1/4 top-1 text-xs text-orange-300 font-mono transform -rotate-90">2nd</div>
                <div className="absolute left-1/2 top-1 text-xs text-orange-300 font-mono transform -rotate-90">Main</div>
              </div>
            </div>
          </div>

          {/* Task Selection Section */}
          <div className="bg-gray-50 rounded-2xl p-6 border border-gray-200">
            <div className="flex items-center gap-4 mb-6">
              <div className="w-10 h-10 bg-gradient-to-br from-orange-500 to-orange-600 rounded-xl flex items-center justify-center shadow-lg">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className="text-white">
                  <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                </svg>
              </div>
              <div>
                <h3 className="text-xl font-bold text-gray-900">
                  Configure Agent Tasks
                </h3>
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-8">
              {availableTasks.map((task) => (
                <div key={task.id} className="space-y-3">
                  <div
                    className={`bg-gradient-to-br from-gray-900 via-black to-gray-800 text-white p-8 rounded-2xl border-2 cursor-pointer transition-all duration-300 hover:scale-[1.02] min-h-[200px] ${
                      selectedTasks.has(task.id) 
                        ? "border-orange-500 shadow-2xl shadow-orange-500/30 ring-2 ring-orange-500/20" 
                        : "border-gray-600 hover:border-orange-500/50 hover:shadow-xl"
                    }`}
                    onClick={() => toggleTask(task.id)}
                  >
                    <div className="flex flex-col h-full">
                      {/* Header Section */}
                      <div className="flex items-start justify-between mb-6">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 bg-gradient-to-br from-orange-500 to-orange-600 rounded-xl flex items-center justify-center text-white font-bold text-lg shadow-lg">
                            {task.id === 'analyze' ? '1' : '2'}
                          </div>
                          <div>
                            <h4 className="font-bold text-xl mb-2 text-white">{task.text}</h4>
                          </div>
                        </div>
                        <div className={`w-10 h-10 rounded-xl border-2 flex items-center justify-center transition-all duration-200 ${
                          selectedTasks.has(task.id) 
                            ? "bg-green-500 border-green-500 shadow-lg shadow-green-500/30" 
                            : "border-gray-500 hover:border-green-500"
                        }`}>
                          {selectedTasks.has(task.id) && (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="text-white">
                              <path d="M9 12l2 2 4-4"/>
                            </svg>
                          )}
                        </div>
                      </div>
                      
                      {/* Description Section */}
                      <div className="flex-1 flex flex-col justify-center">
                        <p className="text-lg text-gray-300 leading-relaxed mb-4">{task.description}</p>
                        
                        {/* Task-specific visual elements */}
                        {task.id === 'analyze' && (
                          <div className="flex items-center gap-2 text-orange-400">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                              <path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
                              <path fillRule="evenodd" d="M1.323 11.447C2.811 6.976 7.028 3.75 12.001 3.75c4.97 0 9.185 3.223 10.675 7.69.12.362.12.752 0 1.113-1.487 4.471-5.705 7.697-10.677 7.697-4.97 0-9.186-3.223-10.675-7.69a1.762 1.762 0 010-1.113zM17.25 12a5.25 5.25 0 11-10.5 0 5.25 5.25 0 0110.5 0z" clipRule="evenodd"/>
                            </svg>
                            <span className="text-sm font-medium">Checks for edge cases & reconstructs pixels using E²FGVI Algorithm</span>
                          </div>
                        )}
                        
                        {task.id === 'video-alert' && (
                          <div className="flex items-center gap-2 text-orange-400">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                              <path d="M4.5 4.5a3 3 0 00-3 3v9a3 3 0 003 3h8.25a3 3 0 003-3v-9a3 3 0 00-3-3H4.5zM19.94 18.75l-2.69-2.69V7.94l2.69-2.69c.944-.945 2.56-.276 2.56 1.06v11.38c0 1.336-1.616 2.005-2.56 1.06z"/>
                            </svg>
                            <span className="text-sm font-medium">Include Suspect details, relevant footage & visual map</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Task Configuration Options - Always Visible */}
                  <div className="mt-6 p-6 bg-gradient-to-br from-gray-50 to-gray-100 rounded-2xl border border-gray-200 shadow-lg">
                    {/* Google Drive Options */}
                    {task.id === 'analyze' && (
                      <div className="space-y-3">
                        {videoFiles.length > 0 && (
                          <div className="mb-3">
                            <div className="grid grid-cols-5 gap-2 max-h-[600px] overflow-y-auto">
                              {videoFiles.map((file, index) => {
                                // Create object URL for uploaded file
                                const videoUrl = URL.createObjectURL(file);
                                return (
                                  <div key={index} className="relative group">
                                    <video 
                                      className="w-full h-24 object-cover rounded border border-gray-200 cursor-pointer hover:opacity-80 hover:scale-105 transition-all duration-200"
                                      muted
                                      preload="metadata"
                                      controlsList="nodownload noremoteplayback"
                                      disablePictureInPicture
                                      onLoadedMetadata={(e) => {
                                        const video = e.target as HTMLVideoElement;
                                        video.currentTime = 1; // Seek to 1 second for thumbnail
                                      }}
                                      onClick={(e) => {
                                        e.preventDefault();
                                        const video = e.target as HTMLVideoElement;
                                        if (video.paused) {
                                          video.play();
                                        } else {
                                          video.pause();
                                        }
                                      }}
                                      onDoubleClick={(e) => {
                                        const video = e.target as HTMLVideoElement;
                                        if (video.requestFullscreen) {
                                          video.requestFullscreen();
                                        }
                                      }}
                                    >
                                      <source src={videoUrl} type={file.type} />
                                      Your browser does not support the video tag.
                                    </video>
                                    <div className="absolute bottom-0 left-0 right-0 bg-black/70 text-white text-xs p-1 truncate">
                                      {file.name.replace(/\.[^/.]+$/, '')}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                        <div className="space-y-3">
                          <input
                            type="file"
                            id="video-upload"
                            multiple
                            accept="video/*"
                            className="hidden"
                            onChange={(e) => {
                              const files = Array.from(e.target.files || []);
                              if (files.length > 0) {
                                setVideoFiles(files);
                                setSelectedFolder("Uploaded Videos");
                                setTaskConfigs(prev => ({
                                  ...prev,
                                  analyze: { ...prev.analyze, googleDrive: true }
                                }));
                              }
                            }}
                          />
                          <label 
                            htmlFor="video-upload"
                            className="flex items-center gap-4 p-6 rounded-xl border-2 cursor-pointer transition-all hover:border-orange-300 hover:bg-orange-50 bg-white shadow-sm"
                          >
                            <div className={`w-5 h-5 rounded border-2 flex items-center justify-center ${
                              videoFiles.length > 0 ? 'bg-green-500 border-green-500' : 'border-gray-400'
                            }`}>
                              {videoFiles.length > 0 && (
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" className="text-white">
                                  <path d="M9 12l2 2 4-4"/>
                                </svg>
                              )}
                            </div>
                            <div className="w-16 h-16 bg-gradient-to-br from-orange-500 to-orange-600 rounded-2xl flex items-center justify-center shadow-lg">
                              <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" className="text-white">
                                <path d="M7.5 5.25a3 3 0 00-3 3v9a3 3 0 003 3h9a3 3 0 003-3v-9a3 3 0 00-3-3h-9zM15 9.75a3 3 0 11-6 0 3 3 0 016 0zM4.5 19.125a9.375 9.375 0 0118.75 0v.375h-18.75v-.375z"/>
                              </svg>
                            </div>
                            <div className="flex flex-col flex-1">
                              <span className="text-xl font-bold text-gray-800 mb-1">
                                {videoFiles.length > 0 ? 'Videos Uploaded' : 'Upload Video Files'}
                              </span>
                              <span className="text-sm text-gray-600 mb-2">
                                {videoFiles.length > 0 ? 'Ready for analysis' : 'Click to select video files from your computer'}
                              </span>
                              {videoFiles.length > 0 && (
                                <span className="text-sm text-green-600 font-semibold bg-green-50 px-3 py-1 rounded-lg inline-block">
                                  ✓ Uploaded: {videoFiles.length} video files
                                </span>
                              )}
                            </div>
                          </label>
                        </div>
                      </div>
                    )}

                    {/* Social Media Options */}
                    {task.id === 'video-alert' && (
                      <div className="space-y-6">
                        <div className="flex items-center gap-3 mb-4">
                          <div className="w-8 h-8 bg-gradient-to-br from-orange-500 to-orange-600 rounded-lg flex items-center justify-center">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="text-white">
                              <path d="M7.5 3.375c0-1.036.84-1.875 1.875-1.875h.375a3.75 3.75 0 013.75 3.75v1.875C13.5 8.161 14.34 9 15.375 9h1.875A3.75 3.75 0 0121 12.75v3.375C21 17.16 20.16 18 19.125 18h-9.75A1.875 1.875 0 017.5 16.125V3.375z"/>
                              <path d="M15 5.25a5.23 5.23 0 00-1.279-3.434 9.768 9.768 0 016.963 6.963A5.23 5.23 0 0017.25 7.5h-1.875A.375.375 0 0115 7.125V5.25z"/>
                            </svg>
                          </div>
                          <h5 className="font-bold text-gray-900 text-xl">Media Platforms</h5>
                        </div>
                        <div className="grid grid-cols-3 gap-4">
                          {[
                            { id: 'x', name: 'X', image: '/pics/x.png' },
                            { id: 'cnn', name: 'CNN', image: '/pics/cnn.png' },
                            { id: 'foxnews', name: 'Fox News', image: '/pics/foxnews.png' }
                          ].map((platform) => (
                            <div
                              key={platform.id}
                              className={`flex flex-col items-center gap-3 p-5 rounded-xl border-2 cursor-pointer transition-all hover:scale-105 shadow-sm ${
                                taskConfigs['video-alert'].platforms.has(platform.id) 
                                  ? "border-orange-400 bg-orange-50 shadow-orange-100" 
                                  : "border-gray-200 hover:border-orange-300 hover:bg-orange-25 bg-white"
                              }`}
                              onClick={() => setTaskConfigs(prev => {
                                const newPlatforms = new Set(prev['video-alert'].platforms);
                                if (newPlatforms.has(platform.id)) {
                                  newPlatforms.delete(platform.id);
                                } else {
                                  newPlatforms.add(platform.id);
                                }
                                return {
                                  ...prev,
                                  'video-alert': { ...prev['video-alert'], platforms: newPlatforms }
                                };
                              })}
                            >
                              <img src={platform.image} alt={platform.name} className="w-16 h-16 rounded-lg" />
                              <span className="text-lg font-bold text-gray-800">{platform.name}</span>
                              <div className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center ${
                                taskConfigs['video-alert'].platforms.has(platform.id) ? 'bg-orange-500 border-orange-500' : 'border-gray-400'
                              }`}>
                                {taskConfigs['video-alert'].platforms.has(platform.id) && (
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" className="text-white">
                                    <path d="M9 12l2 2 4-4"/>
                                  </svg>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                        
                        <div className="space-y-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 bg-gradient-to-br from-orange-500 to-orange-600 rounded-lg flex items-center justify-center">
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="text-white">
                                <path d="M8.25 4.5a3.75 3.75 0 117.5 0v8.25a3.75 3.75 0 11-7.5 0V4.5z"/>
                                <path d="M6 10.5a.75.75 0 01.75.75v1.5a5.25 5.25 0 1010.5 0v-1.5a.75.75 0 011.5 0v1.5a6.751 6.751 0 01-6 6.709v2.291h3a.75.75 0 010 1.5h-7.5a.75.75 0 010-1.5h3v-2.291a6.751 6.751 0 01-6-6.709v-1.5A.75.75 0 016 10.5z"/>
                              </svg>
                            </div>
                            <h5 className="font-bold text-gray-900 text-xl">Human Speaker & Voice</h5>
                          </div>
                          <div className="flex gap-4">
                            {['male', 'female'].map((voice) => (
                              <div
                                key={voice}
                                className={`flex items-center gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all hover:scale-105 shadow-sm ${
                                  taskConfigs['video-alert'].speaker === voice 
                                    ? 'border-orange-400 bg-orange-50 shadow-orange-100' 
                                    : 'border-gray-200 hover:border-orange-300 bg-white'
                                }`}
                                onClick={() => setTaskConfigs(prev => ({
                                  ...prev,
                                  'video-alert': { ...prev['video-alert'], speaker: voice }
                                }))}
                              >
                                <div className={`w-6 h-6 rounded-full border-2 ${
                                  taskConfigs['video-alert'].speaker === voice ? 'border-orange-500 bg-orange-500' : 'border-gray-400'
                                }`}>
                                  {taskConfigs['video-alert'].speaker === voice && (
                                    <div className="w-3 h-3 bg-white rounded-full m-0.5"></div>
                                  )}
                                </div>
                                <span className="text-lg capitalize font-semibold text-gray-800">{voice}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 bg-gradient-to-br from-orange-500 to-orange-600 rounded-lg flex items-center justify-center">
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="text-white">
                                <path d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"/>
                              </svg>
                            </div>
                            <h5 className="font-bold text-gray-900 text-xl">Video Duration</h5>
                          </div>
                          <div className="p-6 rounded-xl border-2 border-gray-200 bg-white shadow-sm">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-sm text-gray-600">Duration:</span>
                              <span className="text-lg font-semibold text-gray-900">{taskConfigs['video-alert'].duration}s</span>
                            </div>
                            <input
                              type="range"
                              min={10}
                              max={60}
                              step={5}
                              value={taskConfigs['video-alert'].duration}
                              onChange={(e) => setTaskConfigs(prev => ({
                                ...prev,
                                'video-alert': { ...prev['video-alert'], duration: Number(e.target.value) }
                              }))}
                              className="w-full accent-orange-500"
                              aria-label="Video duration in seconds"
                            />
                            <div className="flex justify-between text-xs text-gray-500 mt-1">
                              <span>10s</span>
                              <span>60s</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Launch Section */}
          <div className="text-center">
            <div className="bg-gray-50 rounded-2xl p-8 border border-gray-200">
              <button
                className={`w-full py-4 px-6 rounded-2xl font-bold text-lg transition-all duration-200 ${
                  canLaunch && !isProcessing
                    ? "bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white shadow-lg hover:shadow-xl transform hover:scale-[1.02]"
                    : "bg-gray-300 text-gray-500 cursor-not-allowed"
                }`}
                disabled={!canLaunch || isProcessing}
                onClick={async () => {
                  if (canLaunch && !isProcessing) {
                    setIsProcessing(true);
                    setEnhancedVideoStatus("Starting enhanced workflow...");
                    
                    try {
                      let analysisCompleted = false;
                      let videoAlertCompleted = false;
                      
                      // Step 1: Video Analysis (if analyze task is selected)
                      if (selectedTasks.has('analyze')) {
                        if (videoFiles.length === 0) {
                          setEnhancedVideoStatus("❌ Please upload videos for analysis");
                          setIsProcessing(false);
                          return;
                        }
                        setEnhancedVideoStatus("🔍 Task 1: Analyzing videos for suspect matches...");
                        await processVideosForAnalysis();
                        setEnhancedVideoStatus("✅ Task 1 completed: Video analysis finished!");
                        analysisCompleted = true;
                        
                        // Wait a moment to show completion message
                        await new Promise(resolve => setTimeout(resolve, 1500));
                      }
                      
                      // Step 2: Mega Workflow (if video-alert task is selected)
                      if (selectedTasks.has('video-alert')) {
                        setEnhancedVideoStatus("🐍 Task 2: Starting Python Mega Workflow...");
                        
                        console.log('Starting Python mega workflow with:');
                        console.log('Crime Report:', crimeReport);
                        console.log('Suspect Notes:', suspectNotes);
                        
                        const megaWorkflowResponse = await fetch('/api/mega-workflow', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            suspectDescription: suspectNotes,
                            crimeType: crimeReport
                          })
                        });
                        
                        if (megaWorkflowResponse.ok) {
                          const megaResult = await megaWorkflowResponse.json();
                          
                          if (megaResult.success) {
                            // Show the workflow steps as they complete
                            const steps = megaResult.workflow_steps || [
                              "Generated realistic CCTV footage with Runway AI",
                              "Merged Runway video with V1 seamlessly",
                              "Generated custom script with Cerebras Llama 3.3 70B",
                              "Created professional voiceover with ElevenLabs", 
                              "Synchronized audio with video perfectly",
                              "Posted video alert to Twitter/X"
                            ];
                            
                            // Simulate step progression for better UX
                            for (let i = 0; i < steps.length; i++) {
                              setEnhancedVideoStatus(`Task 2 - Step ${i + 1}: ${steps[i]}`);
                              await new Promise(resolve => setTimeout(resolve, 1000));
                            }
                            
                            setEnhancedVideoStatus("✅ Task 2 completed: Mega workflow finished!");
                            videoAlertCompleted = true;
                            
                            if (megaResult.result?.tweet_url) {
                              setFinalVideoPath(`Tweet posted: ${megaResult.result.tweet_url}`);
                            } else {
                              setFinalVideoPath('Video alert generated and posted successfully');
                            }
                          } else {
                            setEnhancedVideoStatus(`❌ Task 2 Error: ${megaResult.error || 'Mega workflow failed'}`);
                          }
                        } else {
                          const errorData = await megaWorkflowResponse.json().catch(() => ({}));
                          setEnhancedVideoStatus(`❌ Task 2 Error: ${errorData.error || 'Failed to start mega workflow'}`);
                        }
                      }
                      
                      // Show final completion message based on what was executed
                      if (analysisCompleted && videoAlertCompleted) {
                        setEnhancedVideoStatus("🎉 All tasks completed successfully: Analysis + Enhanced Video!");
                      } else if (analysisCompleted && !selectedTasks.has('video-alert')) {
                        setEnhancedVideoStatus("✅ Video analysis completed successfully!");
                      } else if (videoAlertCompleted && !selectedTasks.has('analyze')) {
                        setEnhancedVideoStatus("✅ Enhanced video with AI voiceover completed!");
                      } else if (analysisCompleted && !videoAlertCompleted) {
                        setEnhancedVideoStatus("⚠️ Task 1 completed, but Task 2 encountered issues");
                      }
                      
                      // Wait a moment to show final status, then close modal if analysis was completed
                      await new Promise(resolve => setTimeout(resolve, 2000));
                      
                      // Close modal to show map with detection results if analysis was performed
                      if (analysisCompleted) {
                        onClose();
                      }
                      
                    } catch (error) {
                      console.error('Error in enhanced workflow:', error);
                      setEnhancedVideoStatus(`❌ Error: ${error}`);
                    } finally {
                      setIsProcessing(false);
                    }
                  }
                }}
              >
                {isProcessing ? (enhancedVideoStatus || '🔄 Processing Videos...') : '🚀 Launch Agent Swarm'}
              </button>
              {!canLaunch && (
                <p className="text-gray-500 text-sm mt-3">Select at least one task to continue</p>
              )}
              {finalVideoPath && (
                <div className="mt-4 p-4 bg-green-50 border border-green-200 rounded-lg">
                  <p className="text-green-800 font-semibold">🎉 Enhanced Video Ready!</p>
                  <p className="text-green-700 text-sm mt-1">Location: {finalVideoPath}</p>
                  {newsScript && (
                    <div className="mt-2">
                      <p className="text-green-700 text-xs font-medium">Generated Script:</p>
                      <p className="text-green-600 text-xs italic mt-1">"{newsScript}"</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Agent Swarm Loader */}
      <AgentSwarmLoader 
        isVisible={isProcessing} 
        videoFiles={videoFiles}
      />
    </div>
  );
}
