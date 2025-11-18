
import React from 'react';
import { LoaderIcon, XIcon, PauseIcon, PlayIcon } from './icons';

interface GlobalLoadingIndicatorProps {
  type: 'api' | 'local' | null;
  message: string | null;
  onCancel?: () => void;
  onPause?: () => void;
  isPaused?: boolean;
}

const GlobalLoadingIndicator: React.FC<GlobalLoadingIndicatorProps> = ({ type, message, onCancel, onPause, isPaused }) => {
  if (!type) {
    return null;
  }

  const colorClasses = type === 'api' 
    ? 'text-yellow-400' 
    : 'text-cyan-400';

  return (
    <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[100] bg-gray-900/80 backdrop-blur-sm p-4 rounded-lg shadow-2xl flex items-center gap-4">
      <LoaderIcon className={`w-6 h-6 animate-spin ${colorClasses}`} />
      <span className="text-sm font-semibold text-gray-200">{message}</span>
      <div className="flex items-center gap-1">
        {onPause && (
            <button
                onClick={onPause}
                className="p-1.5 text-gray-300 hover:text-white hover:bg-gray-700 rounded-full transition-colors"
                aria-label={isPaused ? "Resume process" : "Pause process"}
            >
                {isPaused ? <PlayIcon className="w-4 h-4" /> : <PauseIcon className="w-4 h-4" />}
            </button>
        )}
        {onCancel && (
            <button
            onClick={onCancel}
            className="p-1.5 text-gray-400 hover:text-white hover:bg-gray-700 rounded-full transition-colors"
            aria-label="Cancel process"
            >
            <XIcon className="w-4 h-4" />
            </button>
        )}
      </div>
    </div>
  );
};

export default GlobalLoadingIndicator;