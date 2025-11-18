
import React, { useState } from 'react';
import { BotIcon, RotateCwIcon, XIcon } from './icons';

interface ApiUsage {
    calls: number;
    imageAnalyses: number;
    audioAnalyses: number;
    textAnalyses: number;
}

interface ApiUsageIndicatorProps {
  usage: ApiUsage;
  onReset: () => void;
}

const ApiUsageIndicator: React.FC<ApiUsageIndicatorProps> = ({ usage, onReset }) => {
    const [isExpanded, setIsExpanded] = useState(false);

    if (!isExpanded) {
        return (
            <button
                onClick={() => setIsExpanded(true)}
                className="fixed bottom-4 right-4 z-50 bg-gray-800/80 backdrop-blur-sm text-yellow-400 p-3 rounded-full shadow-lg hover:bg-gray-700 transition-colors"
                aria-label="Show API Usage"
            >
                <BotIcon className="w-6 h-6" />
                {usage.calls > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-5 w-5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-yellow-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-5 w-5 bg-yellow-500 text-white text-xs items-center justify-center">{usage.calls}</span>
                    </span>
                )}
            </button>
        )
    }

    return (
        <div className="fixed bottom-4 right-4 z-50 bg-gray-800/90 backdrop-blur-sm rounded-lg shadow-2xl w-64 text-sm text-gray-300 border border-gray-700">
            <header className="p-2 border-b border-gray-700 flex justify-between items-center">
                <h3 className="font-semibold text-yellow-400 flex items-center gap-2">
                    <BotIcon className="w-4 h-4"/>
                    API Usage
                </h3>
                <div>
                    <button onClick={onReset} className="p-1 text-gray-400 hover:text-white hover:bg-gray-700 rounded-full" aria-label="Reset usage counter"><RotateCwIcon className="w-4 h-4" /></button>
                    <button onClick={() => setIsExpanded(false)} className="p-1 text-gray-400 hover:text-white hover:bg-gray-700 rounded-full" aria-label="Close usage indicator"><XIcon className="w-4 h-4" /></button>
                </div>
            </header>
            <main className="p-3 space-y-2">
                <div className="flex justify-between"><span>Total Calls:</span> <span className="font-mono">{usage.calls}</span></div>
                <div className="flex justify-between"><span>Image Analysis:</span> <span className="font-mono">{usage.imageAnalyses}</span></div>
                <div className="flex justify-between"><span>Audio Analysis:</span> <span className="font-mono">{usage.audioAnalyses}</span></div>
                <div className="flex justify-between"><span>Text Analysis:</span> <span className="font-mono">{usage.textAnalyses}</span></div>
            </main>
        </div>
    );
};

export default ApiUsageIndicator;
