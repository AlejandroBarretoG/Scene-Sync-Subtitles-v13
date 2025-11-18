
import React from 'react';
import { Scene } from '../types';
import TimelineRuler from './TimelineRuler';

interface SceneTimelineViewProps {
  scenes: Scene[];
  videoRef: React.RefObject<HTMLVideoElement>;
  duration: number;
  currentTime: number;
  isPlayingSceneId: number | null;
}

const SceneTimelineView: React.FC<SceneTimelineViewProps> = ({ scenes, videoRef, duration, currentTime, isPlayingSceneId }) => {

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

  return (
    <div className="w-full bg-gray-900/50 rounded-lg p-2 space-y-2">
        <TimelineRuler duration={duration} onSeek={handleSeek} />
        <div className="relative">
            <div className="relative h-16 bg-gray-800/50 rounded-md">
                {scenes.map((scene, index) => {
                    if (duration === 0) return null;
                    const left = (scene.startTime / duration) * 100;
                    const width = ((scene.endTime - scene.startTime) / duration) * 100;
                    const bgColor = index % 2 === 0 ? 'bg-cyan-500/25' : 'bg-cyan-700/25';
                    const borderColor = index % 2 === 0 ? 'border-cyan-500/50' : 'border-cyan-700/50';
                    const isActive = scene.id === isPlayingSceneId;
                    const activeClasses = isActive ? 'ring-2 ring-yellow-400 shadow-lg shadow-yellow-400/30' : '';

                    return (
                        <div
                            key={scene.id}
                            className={`absolute top-0 h-full overflow-hidden cursor-pointer group flex items-center justify-center ${bgColor} border-r ${borderColor} ${activeClasses} transition-all duration-200`}
                            style={{ 
                                left: `${left}%`, 
                                width: `${width}%`,
                            }}
                            onClick={() => handleBlockClick(scene.startTime)}
                            title={`Scene ${scene.id} (${(scene.endTime - scene.startTime).toFixed(2)}s)`}
                        >
                            <div className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            <p className="text-white text-xs font-semibold z-10" style={{ textShadow: '1px 1px 2px #000' }}>
                                {scene.id}
                            </p>
                        </div>
                    );
                })}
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

export default SceneTimelineView;
