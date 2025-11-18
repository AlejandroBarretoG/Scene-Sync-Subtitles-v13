import React, { useState, useEffect, useRef } from 'react';
import { GameMode } from '../types';
import { RotateCwIcon, ChevronRightIcon, SaveIcon } from './icons';

interface Feedback {
  text: string;
  id: number;
}

interface Hint {
    id: number;
    text: string;
    x: number;
    y: number;
}

interface GameOverlayProps {
  status: 'idle' | 'countdown' | 'playing' | 'level_transition' | 'finished';
  countdownMessage: string | null;
  hitCount: number;
  level: number;
  feedback: Feedback | null;
  gameMode: GameMode | null;
  communityHits: { time: number; count: number }[];
  guidedHits: number[];
  videoRef: React.RefObject<HTMLVideoElement>;
  onRetryLevel: () => void;
  onNextLevel: () => void;
}

const GameOverlay: React.FC<GameOverlayProps> = ({ status, countdownMessage, hitCount, level, feedback, gameMode, communityHits, guidedHits, videoRef, onRetryLevel, onNextLevel }) => {
  const [localFeedback, setLocalFeedback] = useState<Feedback | null>(null);
  const [visibleHints, setVisibleHints] = useState<Hint[]>([]);
  const hintsPlayed = useRef(new Set<number>());

  useEffect(() => {
    if (feedback) {
      setLocalFeedback(feedback);
      const timer = setTimeout(() => {
        setLocalFeedback(null);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [feedback]);
  
  useEffect(() => {
    if (status !== 'playing') {
      hintsPlayed.current.clear();
      setVisibleHints([]);
      return;
    }

    let animationFrameId: number;

    const checkHints = () => {
        if (!videoRef.current) return;
        const currentTime = videoRef.current.currentTime;

        const allHints = gameMode === GameMode.GUIDED 
            ? guidedHits.map((time, i) => ({ time, text: 'CUT', id: `g_${i}`}))
            : gameMode === GameMode.COMMUNITY_SYNC
            ? communityHits.map((hit, i) => ({ time: hit.time, text: `+${hit.count}`, id: `c_${i}`}))
            : [];
            
        allHints.forEach(hint => {
            if (currentTime >= hint.time && !hintsPlayed.current.has(hint.id as any)) {
                hintsPlayed.current.add(hint.id as any);

                const newHint: Hint = {
                    id: Date.now() + Math.random(),
                    text: hint.text,
                    x: Math.random() * 80 + 10, // 10% to 90%
                    y: Math.random() * 80 + 10,
                };

                setVisibleHints(prev => [...prev, newHint]);
                setTimeout(() => {
                    setVisibleHints(prev => prev.filter(h => h.id !== newHint.id));
                }, 300); // Hint visibility duration
            }
        });

        animationFrameId = requestAnimationFrame(checkHints);
    };
    
    animationFrameId = requestAnimationFrame(checkHints);

    return () => {
        cancelAnimationFrame(animationFrameId);
    };
  }, [status, gameMode, communityHits, guidedHits, videoRef]);


  const feedbackMessages = {
    "PERFECT!": "text-cyan-400",
    "GREAT!": "text-green-400",
    "NICE!": "text-yellow-400",
    "OKAY": "text-orange-400"
  };

  const renderCountdown = () => {
    if (status !== 'countdown' || !countdownMessage) return null;
    return (
      <div className="absolute inset-0 bg-black/70 flex items-center justify-center z-20 pointer-events-none">
        <h1
          key={countdownMessage}
          className="text-white text-6xl md:text-9xl font-bold font-['Impact'] animate-scale-up-and-fade"
          style={{ textShadow: '0 0 20px rgba(0, 255, 255, 0.7)' }}
        >
          {countdownMessage}
        </h1>
      </div>
    );
  };
  
  const renderFeedback = () => {
      if (!localFeedback) return null;
      const color = feedbackMessages[localFeedback.text as keyof typeof feedbackMessages] || "text-white";
      return (
          <div 
            key={localFeedback.id} 
            className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-5xl font-bold font-['Impact'] animate-scale-up-and-fade z-40 pointer-events-none ${color}`}
            style={{ textShadow: '2px 2px 5px black' }}
           >
              {localFeedback.text}
          </div>
      );
  };
  
  const renderHints = () => {
    return visibleHints.map(hint => (
        <div 
            key={hint.id}
            className="absolute text-3xl font-bold font-['Impact'] text-gray-400 animate-hint-fade z-30 pointer-events-none"
            style={{ 
                left: `${hint.x}%`, 
                top: `${hint.y}%`,
                transform: 'translate(-50%, -50%)',
                textShadow: '1px 1px 3px black'
            }}
        >
            {hint.text}
        </div>
    ));
  };


  const renderHUD = () => {
    if (status !== 'playing') return null;
    return (
      <div className="absolute top-4 right-4 bg-black/50 p-3 rounded-lg z-10 text-right pointer-events-none">
        <p className="text-sm text-gray-400">Level</p>
        <p className="text-3xl font-bold font-mono text-cyan-400">{level}</p>
        <p className="text-sm text-gray-400 mt-2">Hits</p>
        <p className="text-3xl font-bold font-mono text-yellow-400">{hitCount}</p>
      </div>
    );
  };

  const renderTransitionScreen = () => {
    if (status !== 'level_transition') return null;
     return (
        <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center z-20 space-y-6">
            <h2 className="text-5xl font-bold font-['Impact'] text-cyan-400">{countdownMessage}</h2>
            <div className="flex items-center gap-4">
                <button 
                    onClick={onRetryLevel}
                    className="flex items-center gap-2 bg-yellow-600 hover:bg-yellow-500 text-white font-semibold py-3 px-6 rounded-lg transition-transform hover:scale-105"
                >
                    <RotateCwIcon className="w-5 h-5" />
                    <span>Retry Level</span>
                </button>
                <button 
                    onClick={onNextLevel}
                    className="flex items-center gap-2 bg-green-600 hover:bg-green-500 text-white font-semibold py-3 px-6 rounded-lg transition-transform hover:scale-105"
                >
                    <span>Next Level</span>
                    <ChevronRightIcon className="w-5 h-5" />
                </button>
            </div>
        </div>
    );
  }
  
  const renderFinishedScreen = () => {
    if (status !== 'finished') return null;
    return (
        <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center z-20 space-y-6">
            <h2 className="text-6xl font-bold font-['Impact'] text-cyan-400">GAME OVER!</h2>
            <p className="text-2xl text-white">You marked <span className="font-bold text-yellow-400">{hitCount}</span> scenes.</p>
            <div className="flex items-center gap-4">
                 <button 
                    onClick={onRetryLevel}
                    className="flex items-center gap-2 bg-yellow-600/80 hover:bg-yellow-600 text-white font-semibold py-3 px-6 rounded-lg transition-transform hover:scale-105"
                >
                    <RotateCwIcon className="w-5 h-5" />
                    <span>Retry Last Level</span>
                </button>
                <button 
                    disabled={true} // Re-enable when save is separated from main button
                    className="flex items-center gap-2 bg-gray-600 text-white font-semibold py-3 px-6 rounded-lg"
                >
                    <SaveIcon className="w-5 h-5" />
                    <span>Finish & Save</span>
                </button>
            </div>
        </div>
    );
  };

  return (
    <>
      {renderHUD()}
      {renderFeedback()}
      {renderHints()}
      {status === 'countdown' && renderCountdown()}
      {status === 'level_transition' && renderTransitionScreen()}
      {status === 'finished' && renderFinishedScreen()}
       <style>{`
        @keyframes scale-up-and-fade {
          0% { transform: scale(0.5); opacity: 0; }
          50% { transform: scale(1.1); opacity: 1; }
          100% { transform: scale(1); opacity: 0; }
        }
        .animate-scale-up-and-fade {
          animation: scale-up-and-fade 1s ease-out forwards;
        }
        @keyframes hint-fade {
          0% { opacity: 0; transform: translate(-50%, -50%) scale(0.8); }
          50% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
          100% { opacity: 0; transform: translate(-50%, -50%) scale(1); }
        }
        .animate-hint-fade {
          animation: hint-fade 0.3s ease-out forwards;
        }
      `}</style>
    </>
  );
};

export default GameOverlay;