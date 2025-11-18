import React, { useState, useRef, useLayoutEffect } from 'react';
import { Subtitle } from '../types';
import { formatTimestamp, timeStringToSeconds } from '../services/subtitleParser';
import { TrashIcon, PencilIcon, SaveIcon, XIcon, CheckIcon, SetStartIcon, SetEndIcon, ChevronLeftIcon, ChevronRightIcon, ChevronsLeftIcon, ChevronsRightIcon, RewindIcon, FastForwardIcon, ClockIcon } from './icons';


interface SubtitleDisplayProps {
  subtitles: Subtitle[];
  videoRef: React.RefObject<HTMLVideoElement>;
  onUpdateSubtitle: (subtitle: Subtitle) => void;
  onDeleteSubtitle: (subtitleId: number) => void;
  onToggleReviewed?: (subtitleId: number) => void;
  onSetTimeToCurrent?: (subtitleId: number) => void;
  onTimeAdjust?: (time: number) => void;
}

const SubtitleDisplay: React.FC<SubtitleDisplayProps> = ({ subtitles, videoRef, onUpdateSubtitle, onDeleteSubtitle, onToggleReviewed, onSetTimeToCurrent, onTimeAdjust }) => {
  const [editingSub, setEditingSub] = useState<Subtitle | null>(null);
  const [editFormState, setEditFormState] = useState({ startTime: '', endTime: '', text: '' });
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const scrollPositionRef = useRef<number | null>(null);
  
  const handleSubtitleClick = (time: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = time;
      videoRef.current.pause();
    }
  };

  useLayoutEffect(() => {
    if (scrollContainerRef.current && scrollPositionRef.current !== null) {
      scrollContainerRef.current.scrollTop = scrollPositionRef.current;
      scrollPositionRef.current = null; // Reset after restoring
    }
  }, [subtitles]);

  if (subtitles.length === 0) {
    return <div className="text-center text-gray-500 py-8">No subtitles to display. Use the "Add" button to create one.</div>;
  }
  
  const handleEditClick = (sub: Subtitle) => {
    setEditingSub(sub);
    setEditFormState({
        startTime: formatTimestamp(sub.startTime),
        endTime: formatTimestamp(sub.endTime),
        text: sub.text,
    });
  };

  const handleCancelEdit = () => {
    setEditingSub(null);
  };

  const handleSaveEdit = () => {
    if (!editingSub) return;

    const newStartTime = timeStringToSeconds(editFormState.startTime);
    const newEndTime = timeStringToSeconds(editFormState.endTime);

    if (isNaN(newStartTime) || isNaN(newEndTime)) {
        alert("Invalid time format. Please use HH:MM:SS,ms.");
        return;
    }

    if (newStartTime >= newEndTime) {
        alert("Start time must be before end time.");
        return;
    }

    if (scrollContainerRef.current) {
      scrollPositionRef.current = scrollContainerRef.current.scrollTop;
    }

    onUpdateSubtitle({
        ...editingSub,
        startTime: newStartTime,
        endTime: newEndTime,
        text: editFormState.text,
    });
    setEditingSub(null);
  };

  const handleDeleteClick = (subId: number) => {
    if (window.confirm("Are you sure you want to delete this subtitle?")) {
        if (scrollContainerRef.current) {
            scrollPositionRef.current = scrollContainerRef.current.scrollTop;
        }
        onDeleteSubtitle(subId);
    }
  };
  
  const handleAdjustTime = (field: 'startTime' | 'endTime', frameCount: number) => {
      const FRAME_RATE = 30;
      const timeAdjustment = frameCount * (1 / FRAME_RATE);
      const currentTimeString = editFormState[field];
      const currentTimeInSeconds = timeStringToSeconds(currentTimeString);
      if (isNaN(currentTimeInSeconds)) return;
      const newTimeInSeconds = Math.max(0, currentTimeInSeconds + timeAdjustment);
      const newTimeString = formatTimestamp(newTimeInSeconds);
      setEditFormState(prevState => ({ ...prevState, [field]: newTimeString }));
      if (onTimeAdjust) {
          onTimeAdjust(newTimeInSeconds);
      }
  };

  const handleSetTimeToCurrent = (field: 'startTime' | 'endTime') => {
      if (!videoRef.current) return;
      const currentTime = videoRef.current.currentTime;
      const newTimeString = formatTimestamp(currentTime);
      setEditFormState(prevState => ({ ...prevState, [field]: newTimeString }));
  };

  const IconButton: React.FC<{
      onClick: () => void;
      children: React.ReactNode;
      ariaLabel: string;
      className?: string;
  }> = ({ onClick, children, ariaLabel, className = "" }) => (
      <button
          onClick={onClick}
          aria-label={ariaLabel}
          className={`p-1.5 rounded-full text-gray-300 hover:text-white hover:bg-gray-600/50 transition-colors ${className}`}
      >
          {children}
      </button>
  );

  const TimeAdjuster: React.FC<{
    onAdjust: (frameCount: number) => void;
    onSetToCurrent: () => void;
    setTimeIcon: React.ReactNode;
  }> = ({ onAdjust, onSetToCurrent, setTimeIcon }) => (
      <div className="flex items-center justify-center space-x-1 mt-1">
          <IconButton onClick={() => onAdjust(-24)} ariaLabel="Adjust 24 frames back"> <RewindIcon className="w-4 h-4" /> </IconButton>
          <IconButton onClick={() => onAdjust(-6)} ariaLabel="Adjust six frames back"> <ChevronsLeftIcon className="w-4 h-4" /> </IconButton>
          <IconButton onClick={() => onAdjust(-1)} ariaLabel="Adjust one frame back"> <ChevronLeftIcon className="w-4 h-4" /> </IconButton>
          <IconButton onClick={onSetToCurrent} ariaLabel="Set time to current playhead"> {setTimeIcon} </IconButton>
          <IconButton onClick={() => onAdjust(1)} ariaLabel="Adjust one frame forward"> <ChevronRightIcon className="w-4 h-4" /> </IconButton>
          <IconButton onClick={() => onAdjust(6)} ariaLabel="Adjust six frames forward"> <ChevronsRightIcon className="w-4 h-4" /> </IconButton>
          <IconButton onClick={() => onAdjust(24)} ariaLabel="Adjust 24 frames forward"> <FastForwardIcon className="w-4 h-4" /> </IconButton>
      </div>
  );

  return (
    <div ref={scrollContainerRef} className="max-h-96 overflow-y-auto pr-2">
      <ul className="space-y-2">
        {subtitles.map((sub) => {
          if (editingSub?.id === sub.id) {
            // EDIT MODE
            return (
              <li key={sub.id} className="p-3 bg-gray-700/80 rounded-lg ring-2 ring-cyan-500">
                <div className="flex items-start space-x-3 mb-2">
                    <div className="flex-1">
                        <label className="text-xs text-gray-400 font-semibold px-1">Start Time</label>
                        <input 
                            type="text"
                            value={editFormState.startTime}
                            onChange={(e) => setEditFormState({...editFormState, startTime: e.target.value })}
                            className="w-full bg-gray-900/70 border border-gray-600 rounded-md p-1.5 font-mono text-xs text-center text-cyan-400 focus:ring-cyan-500 focus:border-cyan-500"
                        />
                         <TimeAdjuster
                            onAdjust={(count) => handleAdjustTime('startTime', count)}
                            onSetToCurrent={() => handleSetTimeToCurrent('startTime')}
                            setTimeIcon={<SetStartIcon className="w-5 h-5" />}
                        />
                    </div>
                     <div className="flex-1">
                        <label className="text-xs text-gray-400 font-semibold px-1">End Time</label>
                        <input 
                            type="text"
                            value={editFormState.endTime}
                            onChange={(e) => setEditFormState({...editFormState, endTime: e.target.value })}
                            className="w-full bg-gray-900/70 border border-gray-600 rounded-md p-1.5 font-mono text-xs text-center text-cyan-400 focus:ring-cyan-500 focus:border-cyan-500"
                        />
                        <TimeAdjuster
                            onAdjust={(count) => handleAdjustTime('endTime', count)}
                            onSetToCurrent={() => handleSetTimeToCurrent('endTime')}
                            setTimeIcon={<SetEndIcon className="w-5 h-5" />}
                        />
                    </div>
                </div>

                <textarea 
                  value={editFormState.text}
                  onChange={(e) => setEditFormState({...editFormState, text: e.target.value })}
                  rows={2}
                  className="w-full bg-gray-900/70 border border-gray-600 rounded-md p-2 text-sm focus:ring-cyan-500 focus:border-cyan-500"
                />
                <div className="flex justify-end items-center gap-2 mt-2">
                    <button onClick={handleCancelEdit} className="flex items-center gap-1.5 text-gray-300 hover:text-white bg-gray-600/50 hover:bg-gray-600 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors">
                        <XIcon className="w-4 h-4" /> Cancel
                    </button>
                    <button onClick={handleSaveEdit} className="flex items-center gap-1.5 text-white bg-cyan-600 hover:bg-cyan-500 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors">
                        <SaveIcon className="w-4 h-4" /> Save
                    </button>
                </div>
              </li>
            )
          }

          // DISPLAY MODE
          return (
            <li
              key={sub.id}
              className={`group cursor-pointer p-3 ${sub.isReviewed ? 'bg-green-900/20' : 'bg-gray-900/50 hover:bg-gray-700/70'} rounded-lg transition-colors duration-200`}
            >
              <div className="flex items-start space-x-4">
                <div onClick={() => handleSubtitleClick(sub.startTime)} className="font-mono text-xs text-cyan-400 mt-1 flex-shrink-0">{formatTimestamp(sub.startTime)}</div>
                <p onClick={() => handleSubtitleClick(sub.startTime)} className="text-sm text-gray-300 flex-1">{sub.text}</p>
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    {onSetTimeToCurrent && (
                      <button 
                          onClick={() => onSetTimeToCurrent(sub.id)} 
                          className="p-1.5 rounded-full text-yellow-400 hover:text-yellow-300 hover:bg-gray-600/50 transition-colors"
                          aria-label="Set time to current playhead"
                          title="Set time to current playhead"
                      >
                          <ClockIcon className="w-4 h-4"/>
                      </button>
                    )}
                    {onToggleReviewed && (
                      <button 
                          onClick={() => onToggleReviewed(sub.id)} 
                          className={`p-1.5 rounded-full hover:bg-gray-600/50 transition-colors ${sub.isReviewed ? 'text-green-400' : 'text-gray-400'}`}
                          aria-label={sub.isReviewed ? "Mark as not reviewed" : "Mark as reviewed"}
                      >
                          <CheckIcon className="w-4 h-4"/>
                      </button>
                    )}
                    <button onClick={() => handleEditClick(sub)} className="p-1.5 rounded-full text-gray-300 hover:text-white hover:bg-gray-600/50 transition-colors" aria-label="Edit subtitle">
                        <PencilIcon className="w-4 h-4"/>
                    </button>
                     <button onClick={() => handleDeleteClick(sub.id)} className="p-1.5 rounded-full text-red-400 hover:text-white hover:bg-red-500/50 transition-colors" aria-label="Delete subtitle">
                        <TrashIcon className="w-4 h-4"/>
                    </button>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  );
};

export default SubtitleDisplay;