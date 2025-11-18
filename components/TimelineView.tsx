import React from 'react';
import { Subtitle } from '../types';
import TimelineRuler from './TimelineRuler';

interface AudioTrack {
    id: string;
    name: string;
    subtitles: Subtitle[];
    icon: React.ReactNode;
    color: string;
    colorHex: string;
    visible: boolean;
}

interface TimelineViewProps {
  tracks: AudioTrack[];
  videoRef: React.RefObject<HTMLVideoElement>;
  duration: number;
  currentTime: number;
}

const TimelineView: React.FC<TimelineViewProps> = ({ tracks, videoRef, duration, currentTime }) => {

  const handleSeek = (time: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = time;
    }
  };

  const handleBlockClick = (startTime: number) => {
    if (videoRef.current) {
        videoRef.current.currentTime = startTime;
        videoRef.current.pause();
    }
  };

  const visibleTracks = tracks.filter(t => t.visible && t.subtitles.length > 0);

  return (
    <div className="w-full bg-gray-900/50 rounded-lg p-2 space-y-2">
        <TimelineRuler duration={duration} onSeek={handleSeek} />
        <div className="relative">
            <div className="space-y-1">
            {visibleTracks.map(track => (
                <div key={track.id} className="relative h-12">
                    <div className="h-full bg-gray-800/50 rounded-md relative">
                        {track.subtitles.map(sub => {
                            if (duration === 0) return null;
                            const left = (sub.startTime / duration) * 100;
                            const width = ((sub.endTime - sub.startTime) / duration) * 100;
                            return (
                                <div
                                    key={sub.id}
                                    className="absolute top-0 h-full rounded-sm overflow-hidden cursor-pointer group"
                                    style={{ 
                                        left: `${left}%`, 
                                        width: `${width}%`,
                                        backgroundColor: `${track.colorHex}40`, // 25% opacity
                                        border: `1px solid ${track.colorHex}80`, // 50% opacity
                                    }}
                                    onClick={() => handleBlockClick(sub.startTime)}
                                >
                                    <div className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                    <p className="text-white text-[10px] leading-tight p-1 whitespace-nowrap overflow-hidden">
                                        {sub.text}
                                    </p>
                                </div>
                            );
                        })}
                    </div>
                    <h4 
                      className={`absolute bottom-1 left-2 font-semibold text-xs truncate ${track.color} bg-gray-900/60 px-1.5 py-0.5 rounded pointer-events-none`}
                      style={{ textShadow: '1px 1px 2px black' }}
                    >
                      {track.name}
                    </h4>
                </div>
            ))}
            </div>

             {/* Playhead */}
            <div 
                className="absolute top-0 bottom-0 w-0.5 bg-red-500 z-10 pointer-events-none"
                style={{ left: duration > 0 ? `${(currentTime / duration) * 100}%` : '0%' }}
            >
              <div className="absolute -top-1 -left-1 w-3 h-3 bg-red-500 rounded-full"></div>
            </div>
        </div>
    </div>
  );
};

export default TimelineView;
