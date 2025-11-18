import React, { forwardRef, SyntheticEvent, useMemo } from 'react';
import { UploadCloudIcon, FilmIcon } from './icons';
import { SubtitleAppearance, SubtitlePosition, GameMode } from '../types';
import GameOverlay from './GameOverlay';

interface ActiveSubtitle {
  text: string;
  colorHex: string;
  trackId: string;
}

interface GameStateForOverlay {
  status: 'idle' | 'countdown' | 'playing' | 'level_transition' | 'finished';
  countdownMessage: string | null;
  hitCount: number;
  level: number;
  feedback: { text: string; id: number } | null;
  gameMode: GameMode | null;
  communityHits: { time: number, count: number }[];
  guidedHits: number[];
}

interface VideoPlayerProps {
  src: string | null;
  projectVideoName?: string | null;
  onTimeUpdate?: (event: SyntheticEvent<HTMLVideoElement, Event>) => void;
  onLoadedMetadata?: (event: SyntheticEvent<HTMLVideoElement, Event>) => void;
  activeSubtitles: ActiveSubtitle[];
  subtitleAppearance: SubtitleAppearance;
  isFullscreen: boolean;
  isGameActive: boolean;
  gameState: GameStateForOverlay;
  onRetryLevel: () => void;
  onNextLevel: () => void;
}

const hexToRgba = (hex: string, alpha: number) => {
    if (!/^#([A-Fa-f0-9]{3}){1,2}$/.test(hex)) return `rgba(0,0,0,${alpha})`;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};


const VideoPlayer = forwardRef<HTMLVideoElement, VideoPlayerProps>(({ src, projectVideoName, onTimeUpdate, onLoadedMetadata, activeSubtitles, subtitleAppearance, isFullscreen, isGameActive, gameState, onRetryLevel, onNextLevel }, ref) => {
  
  const { topSubtitles, bottomSubtitles } = useMemo(() => {
    const top: ActiveSubtitle[] = [];
    const bottom: ActiveSubtitle[] = [];
    
    activeSubtitles.forEach(sub => {
      const position = subtitleAppearance.trackSettings[sub.trackId]?.position || SubtitlePosition.BOTTOM;
      if (position === SubtitlePosition.TOP) {
        top.push(sub);
      } else {
        bottom.push(sub);
      }
    });

    return { topSubtitles: top, bottomSubtitles: bottom };
  }, [activeSubtitles, subtitleAppearance]);
  
  const renderSubtitles = () => {
    const { fontFamily, fontSize, fontWeight, backgroundColor, backgroundOpacity, hasTextShadow, trackSettings } = subtitleAppearance;
    
    const getContainerStyle = (position: SubtitlePosition): React.CSSProperties => {
        const yOffset = trackSettings[Object.keys(trackSettings)[0]]?.yOffset ?? 16; // A bit of a guess if track settings are missing
        const style: React.CSSProperties = {
            position: 'absolute',
            left: '50%',
            transform: 'translateX(-50%)',
            width: '100%',
            maxWidth: '90%',
            textAlign: 'center',
            pointerEvents: 'none',
        };
        if (position === SubtitlePosition.TOP) {
            style.top = `${yOffset}px`;
        } else {
            style.bottom = `${yOffset}px`;
        }
        return style;
    }
    
    const renderSubtitleGroup = (subs: ActiveSubtitle[]) => {
      return subs.map((sub, index) => (
        <p
          key={`${sub.trackId}-${index}`}
          className="p-2 rounded-md inline-block"
          style={{
            color: sub.colorHex,
            fontFamily: fontFamily,
            fontSize: `${fontSize}px`,
            fontWeight: fontWeight,
            backgroundColor: hexToRgba(backgroundColor, backgroundOpacity),
            textShadow: hasTextShadow ? '2px 2px 4px rgba(0,0,0,0.8)' : 'none',
            marginBottom: '0.5rem',
            lineHeight: 1.2,
          }}
        >
          {sub.text}
        </p>
      ));
    };

    return (
      <>
        {topSubtitles.length > 0 && (
          <div style={getContainerStyle(SubtitlePosition.TOP)}>
            {renderSubtitleGroup(topSubtitles)}
          </div>
        )}
        {bottomSubtitles.length > 0 && (
           <div style={getContainerStyle(SubtitlePosition.BOTTOM)}>
            {renderSubtitleGroup(bottomSubtitles)}
          </div>
        )}
      </>
    );
  };

  if (src) {
    return (
      <div className={`relative w-full bg-black ${isFullscreen ? 'h-full' : 'aspect-video'}`}>
        <video 
          ref={ref} 
          src={src} 
          controls={!isGameActive}
          className="w-full h-full"
          onTimeUpdate={onTimeUpdate}
          onLoadedMetadata={onLoadedMetadata}
        />
        {isGameActive && <GameOverlay {...gameState} videoRef={ref as React.RefObject<HTMLVideoElement>} onRetryLevel={onRetryLevel} onNextLevel={onNextLevel} />}
        {!isGameActive && renderSubtitles()}
      </div>
    );
  }

  if (projectVideoName) {
    return (
      <div className="aspect-video w-full bg-black flex flex-col items-center justify-center text-center text-gray-400 p-4">
        <FilmIcon className="w-16 h-16 mb-4"/>
        <p className="text-lg font-semibold text-gray-300">Project Loaded</p>
        <p>Please upload "<span className="font-bold text-cyan-400">{projectVideoName}</span>" to continue editing.</p>
      </div>
    );
  }

  return (
    <div className="aspect-video w-full bg-black flex flex-col items-center justify-center text-gray-500">
      <UploadCloudIcon className="w-16 h-16 mb-4"/>
      <p className="text-lg">Upload a video to begin</p>
    </div>
  );
});

VideoPlayer.displayName = 'VideoPlayer';

export default VideoPlayer;