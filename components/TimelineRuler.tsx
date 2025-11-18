import React from 'react';

interface TimelineRulerProps {
    duration: number;
    onSeek: (time: number) => void;
}

const TimelineRuler: React.FC<TimelineRulerProps> = ({ duration, onSeek }) => {
    if (duration === 0) return null;

    const getInterval = (duration: number) => {
        if (duration < 10) return 1;
        if (duration < 60) return 5;
        if (duration < 300) return 30;
        if (duration < 600) return 60;
        return Math.floor(duration / 10);
    };

    const interval = getInterval(duration);
    const markers = Array.from({ length: Math.floor(duration / interval) + 1 }, (_, i) => i * interval);

    const handleRulerClick = (e: React.MouseEvent<HTMLDivElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        const percentage = clickX / rect.width;
        onSeek(duration * percentage);
    };
    
    const formatTime = (seconds: number) => {
        const date = new Date(0);
        date.setSeconds(seconds);
        if (duration < 3600) {
            return date.toISOString().substr(14, 5); // MM:SS
        }
        return date.toISOString().substr(11, 8); // HH:MM:SS
    }

    return (
        <div className="relative h-6 bg-gray-900/50 rounded-t-lg cursor-pointer" onClick={handleRulerClick}>
            {markers.map(time => (
                <div 
                    key={time} 
                    className="absolute h-full" 
                    style={{ left: `${(time / duration) * 100}%` }}
                >
                    <div className="w-px h-2 bg-gray-500"></div>
                    <span className="absolute text-xs text-gray-500" style={{ transform: 'translateX(-50%)' }}>
                        {formatTime(time)}
                    </span>
                </div>
            ))}
        </div>
    );
};

export default TimelineRuler;
