

import React, { useState } from 'react';
import { Scene, GlobalCharacter, GlobalEnvironment, GlobalObject } from '../types';
import { formatTimestamp } from '../services/subtitleParser';
import { PlayIcon, PauseIcon, TrashIcon, SetStartIcon, SetEndIcon, CheckIcon, ChevronDownIcon, ChevronUpIcon, ChevronLeftIcon, ChevronRightIcon, LockIcon, UnlockIcon, BotIcon, MagicWandIcon, PlusIcon, ChevronsLeftIcon, ChevronsRightIcon } from './icons';

interface SceneDisplayProps {
  scenes: Scene[];
  onDeleteScene: (id: number) => void;
  onInsertScene: (id: number) => void;
  onMergeScene: (sceneId: number, direction: 'into-previous' | 'into-next') => void;
  onPlayPauseScene: (scene: Scene) => void;
  onSetSceneStartTime: (id: number) => void;
  onSetSceneEndTime: (id: number) => void;
  isPlayingSceneId: number | null;
  updatedTimestampInfo: { sceneId: number; type: 'start' | 'end' } | null;
  expandedSceneIds: Set<number>;
  onToggleExpansion: (id: number) => void;
  capturingSceneId: number | null;
  onAdjustFrame: (sceneId: number, frameType: 'start' | 'end', frameCount: number) => void;
  isAdjustingFrame: boolean;
  onToggleSceneLock: (id: number) => void;
  onAnalyzeScene: (id: number) => void;
  analyzingSceneId: number | null;
  onCleanFrame: (sceneId: number, frameType: 'start' | 'end') => void;
  cleaningFrameInfo: { sceneId: number; type: 'start' | 'end' } | null;
  onNavigateAnalysis: (sceneId: number, direction: 'prev' | 'next') => void;
  onDeleteAnalysis: (sceneId: number) => void;
  onNavigateCleanedFrame: (sceneId: number, frameType: 'start' | 'end', direction: 'prev' | 'next') => void;
  onDeleteCleanedFrame: (sceneId: number, frameType: 'start' | 'end') => void;
  globalCharacters: GlobalCharacter[];
  onAssignCharacter: (sceneId: number, detectedCharacterId: string, globalCharacterId: string | null, aspectId: string | null) => void;
  onEditCharacter: () => void;
  globalEnvironments: GlobalEnvironment[];
  onAssignEnvironment: (sceneId: number, environmentId: string | null, stateId: string | null) => void;
  onEditEnvironment: () => void;
  globalObjects: GlobalObject[];
  onAssignObject: (sceneId: number, detectedObjectId: string, globalObjectId: string | null, variantId: string | null) => void;
  onEditObject: () => void;
  onSetCameraMovementOverride: (sceneId: number, movement: string | null) => void;
}

const SceneDisplay: React.FC<SceneDisplayProps> = ({ 
    scenes, 
    onDeleteScene, 
    onInsertScene,
    onMergeScene,
    onPlayPauseScene, 
    isPlayingSceneId, 
    onSetSceneStartTime, 
    onSetSceneEndTime,
    updatedTimestampInfo,
    expandedSceneIds,
    onToggleExpansion,
    capturingSceneId,
    onAdjustFrame,
    isAdjustingFrame,
    onToggleSceneLock,
    onAnalyzeScene,
    analyzingSceneId,
    onCleanFrame,
    cleaningFrameInfo,
    onNavigateAnalysis,
    onDeleteAnalysis,
    onNavigateCleanedFrame,
    onDeleteCleanedFrame,
    globalCharacters,
    onAssignCharacter,
    onEditCharacter,
    globalEnvironments,
    onAssignEnvironment,
    onEditEnvironment,
    globalObjects,
    onAssignObject,
    onEditObject,
    onSetCameraMovementOverride
}) => {
  if (scenes.length === 0) {
    return null;
  }

  const IconButton: React.FC<{
    onClick: (e: React.MouseEvent) => void;
    children: React.ReactNode;
    className?: string;
    ariaLabel: string;
    disabled?: boolean;
  }> = ({ onClick, children, className = '', ariaLabel, disabled = false }) => (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClick(e);
      }}
      aria-label={ariaLabel}
      disabled={disabled}
      className={`p-1.5 rounded-full transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed ${className}`}
    >
      {children}
    </button>
  );

  const Timestamp: React.FC<{
    time: number;
    isUpdated: boolean;
    isManuallySet: boolean;
  }> = ({ time, isUpdated, isManuallySet }) => (
    <span className={`flex items-center gap-1 font-mono text-xs transition-colors duration-300 ${isUpdated ? 'text-green-400' : isManuallySet ? 'text-yellow-400' : 'text-gray-400'}`}>
      {formatTimestamp(time)}
      {isUpdated && <CheckIcon className="w-3 h-3" />}
    </span>
  );
  
  const Navigator: React.FC<{
      count: number;
      index: number;
      onPrev: () => void;
      onNext: () => void;
      onDelete: () => void;
      disabled?: boolean;
  }> = ({ count, index, onPrev, onNext, onDelete, disabled }) => {
      if (count <= 0) return null;
      return (
          <div className="flex items-center justify-center gap-2 mt-2">
              <IconButton onClick={onPrev} ariaLabel="Previous" disabled={disabled || count <= 1} className="text-gray-300 hover:text-white hover:bg-gray-700">
                  <ChevronLeftIcon className="w-4 h-4" />
              </IconButton>
              <span className="font-mono text-xs text-gray-400">{index + 1} / {count}</span>
              <IconButton onClick={onNext} ariaLabel="Next" disabled={disabled || count <= 1} className="text-gray-300 hover:text-white hover:bg-gray-700">
                  <ChevronRightIcon className="w-4 h-4" />
              </IconButton>
              <div className="border-l border-gray-700 h-4 mx-1"></div>
              <IconButton onClick={onDelete} ariaLabel="Delete current item" disabled={disabled} className="text-red-500 hover:bg-red-500/20">
                  <TrashIcon className="w-4 h-4" />
              </IconButton>
          </div>
      );
  };


  const ExpandedDetails: React.FC<{ scene: Scene, sceneIndex: number }> = ({ scene, sceneIndex }) => {
    const [isAnalysisVisible, setIsAnalysisVisible] = useState(true);
    const [isMovementManagementVisible, setIsMovementManagementVisible] = useState(true);
    const [isCharManagementVisible, setIsCharManagementVisible] = useState(true);
    const [isEnvManagementVisible, setIsEnvManagementVisible] = useState(true);
    const [isObjManagementVisible, setIsObjManagementVisible] = useState(true);
    const [dropHighlight, setDropHighlight] = useState<'start' | 'end' | null>(null);
    const isCapturing = capturingSceneId === scene.id;
    const isAnalyzing = analyzingSceneId === scene.id;
    
    const handleDragStart = (e: React.DragEvent, frameType: 'start' | 'end') => {
        e.dataTransfer.setData('application/json', JSON.stringify({ sceneId: scene.id, frameType }));
        e.dataTransfer.effectAllowed = 'move';
    };

    const handleDrop = (e: React.DragEvent, dropFrameType: 'start' | 'end') => {
        e.preventDefault();
        setDropHighlight(null);
        try {
            const data = JSON.parse(e.dataTransfer.getData('application/json'));
            if (data.sceneId === scene.id && data.frameType !== dropFrameType) {
                if (data.frameType === 'end' && dropFrameType === 'start') {
                    onMergeScene(scene.id, 'into-previous');
                } else if (data.frameType === 'start' && dropFrameType === 'end') {
                    onMergeScene(scene.id, 'into-next');
                }
            }
        } catch (err) {
            console.error("Drop error", err);
        }
    };
    
    const handleDragOver = (e: React.DragEvent, dropFrameType: 'start' | 'end') => {
        e.preventDefault();
        try {
            const data = JSON.parse(e.dataTransfer.getData('application/json') || '{}');
            if (data.sceneId === scene.id && data.frameType !== dropFrameType) {
                setDropHighlight(dropFrameType);
            }
        } catch {}
    };


    if (isCapturing) {
        return (
            <div className="flex items-center justify-center p-4 bg-gray-900/50 mt-2 rounded-b-lg">
                <div className="w-4 h-4 border-2 border-gray-400 border-t-transparent rounded-full animate-spin mr-2"></div>
                <span className="text-sm text-gray-400">Capturing frames...</span>
            </div>
        )
    }

    if (!scene.startFrameThumbnail) return null;

    const duration = scene.endTime - scene.startTime;
    const FRAME_RATE = 30; // Based on the frame adjustment logic
    const frameCount = Math.round(duration * FRAME_RATE);
    
    const FrameAdjuster: React.FC<{
      thumbnail: string | undefined;
      alt: string;
      onAdjust: (frameCount: number) => void;
      disabled?: boolean
    }> = ({ thumbnail, alt, onAdjust, disabled = false }) => (
        <div className="relative group">
            <img src={thumbnail} alt={alt} className="w-full object-contain rounded-md bg-black" />
            <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex justify-between items-center px-2">
                <div className="flex items-center gap-1">
                    <IconButton 
                        onClick={() => onAdjust(-6)} 
                        ariaLabel="Adjust six frames back" 
                        className="text-white bg-black/50 hover:bg-black/80"
                        disabled={isAdjustingFrame || disabled}
                    >
                        <ChevronsLeftIcon className="w-5 h-5" />
                    </IconButton>
                    <IconButton 
                        onClick={() => onAdjust(-1)} 
                        ariaLabel="Adjust one frame back" 
                        className="text-white bg-black/50 hover:bg-black/80"
                        disabled={isAdjustingFrame || disabled}
                    >
                        <ChevronLeftIcon className="w-5 h-5" />
                    </IconButton>
                </div>
                <div className="flex items-center gap-1">
                    <IconButton 
                        onClick={() => onAdjust(1)} 
                        ariaLabel="Adjust one frame forward" 
                        className="text-white bg-black/50 hover:bg-black/80"
                        disabled={isAdjustingFrame || disabled}
                    >
                        <ChevronRightIcon className="w-5 h-5" />
                    </IconButton>
                    <IconButton 
                        onClick={() => onAdjust(6)} 
                        ariaLabel="Adjust six frames forward" 
                        className="text-white bg-black/50 hover:bg-black/80"
                        disabled={isAdjustingFrame || disabled}
                    >
                        <ChevronsRightIcon className="w-5 h-5" />
                    </IconButton>
                </div>
            </div>
        </div>
    );

    const FrameSectionContent: React.FC<{
        title: string;
        frameType: 'start' | 'end';
        thumbnail: string | undefined;
        cleanedThumbnails: string[] | undefined;
        currentCleanedIndex: number | undefined;
        onAdjust: (frameCount: number) => void;
        adjustDisabled: boolean;
    }> = ({ title, frameType, thumbnail, cleanedThumbnails, currentCleanedIndex, onAdjust, adjustDisabled }) => {
        const isCleaning = cleaningFrameInfo?.sceneId === scene.id && cleaningFrameInfo?.type === frameType;
        const currentCleanedThumbnail = cleanedThumbnails?.[currentCleanedIndex ?? 0];
        const anyOperationRunning = cleaningFrameInfo !== null || analyzingSceneId !== null;

        return (
            <>
                <div className="flex justify-between items-center text-xs text-gray-400 px-1">
                    <span>{title}</span>
                    <div className="flex items-center gap-1">
                        {frameType === 'start' && (
                            <button
                                onClick={() => onAnalyzeScene(scene.id)}
                                disabled={isAnalyzing || anyOperationRunning}
                                className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-indigo-600/50 text-indigo-300 hover:bg-indigo-600/80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                aria-label="Analyze frame"
                            >
                                {isAnalyzing ? <div className="w-3 h-3 border-2 border-white/50 border-t-white rounded-full animate-spin"></div> : <BotIcon className="w-3 h-3" />}
                                <span>Analyze</span>
                            </button>
                        )}
                        <button
                            onClick={() => onCleanFrame(scene.id, frameType)}
                            disabled={isCleaning || anyOperationRunning}
                            className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-teal-600/50 text-teal-300 hover:bg-teal-600/80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                            aria-label="Clean background"
                        >
                            {isCleaning ? <div className="w-3 h-3 border-2 border-white/50 border-t-white rounded-full animate-spin"></div> : <MagicWandIcon className="w-3 h-3" />}
                            <span>Clean</span>
                        </button>
                    </div>
                </div>
                <FrameAdjuster thumbnail={thumbnail} alt={`${title} frame`} onAdjust={onAdjust} disabled={adjustDisabled} />
                {isCleaning && (
                    <div className="flex items-center justify-center p-2 bg-gray-800/70 rounded-md">
                        <div className="w-4 h-4 border-2 border-gray-400 border-t-transparent rounded-full animate-spin mr-2"></div>
                        <span className="text-sm text-gray-400">Cleaning background...</span>
                    </div>
                )}
                {currentCleanedThumbnail && (
                    <div>
                        <img src={currentCleanedThumbnail} alt={`Cleaned ${title} frame`} className="w-full object-contain rounded-md bg-black mt-2" />
                        <Navigator
                            count={cleanedThumbnails?.length || 0}
                            index={currentCleanedIndex ?? 0}
                            onPrev={() => onNavigateCleanedFrame(scene.id, frameType, 'prev')}
                            onNext={() => onNavigateCleanedFrame(scene.id, frameType, 'next')}
                            onDelete={() => onDeleteCleanedFrame(scene.id, frameType)}
                            disabled={isCleaning || analyzingSceneId !== null}
                        />
                    </div>
                )}
            </>
        );
    };

    const hasAnalyses = scene.analyses && scene.analyses.length > 0;
    const currentAnalysisIndex = scene.currentAnalysisIndex ?? 0;
    const currentAnalysis = hasAnalyses ? scene.analyses?.[currentAnalysisIndex] : undefined;
    const detectedMovement = currentAnalysis?.sceneAnalysis?.generalAnalysis?.cameraMovement;
    const detectedCharacters = currentAnalysis?.sceneAnalysis?.elementAnalysis?.characters;
    const backgroundDescription = currentAnalysis?.sceneAnalysis?.elementAnalysis?.background?.description;
    const detectedObjects = currentAnalysis?.sceneAnalysis?.elementAnalysis?.keyObjects;

    const cameraMovements = [
        "Estático", "Paneo (Pan)", "Paneo Barrido (Whip Pan)", "Tilt",
        "Travelling In", "Travelling Out", "Travelling Lateral",
        "Zoom In", "Zoom Out", "Grúa / Crane", "Cámara en Mano (Handheld)", "Steadicam / Gimbal"
    ];

    return (
        <div className="p-3 bg-gray-900/50 mt-2 rounded-b-lg space-y-3">
            <div className="text-center text-xs font-semibold text-gray-300">
                Duration: <span className="font-mono text-cyan-400">{duration.toFixed(2)}s</span>
                 <span className="text-gray-600 mx-2">|</span>
                Frames: <span className="font-mono text-cyan-400">~{frameCount}</span>
            </div>
            <div className="flex justify-between items-start gap-2">
                <div
                    onDragOver={(e) => handleDragOver(e, 'start')}
                    onDragLeave={() => setDropHighlight(null)}
                    onDrop={(e) => handleDrop(e, 'start')}
                    className={`w-1/2 space-y-2 p-1 rounded-lg transition-all ${dropHighlight === 'start' ? 'ring-2 ring-yellow-400 bg-yellow-400/20' : ''}`}
                >
                    <div
                        draggable={!scene.isLocked && sceneIndex > 0}
                        onDragStart={(e) => handleDragStart(e, 'start')}
                        className={!scene.isLocked && sceneIndex > 0 ? 'cursor-move' : 'cursor-default'}
                    >
                         <FrameSectionContent
                            title="Start Frame"
                            frameType="start"
                            thumbnail={scene.startFrameThumbnail}
                            cleanedThumbnails={scene.cleanedStartFrameThumbnails}
                            currentCleanedIndex={scene.currentCleanedStartFrameIndex}
                            onAdjust={(count) => onAdjustFrame(scene.id, 'start', count)}
                            adjustDisabled={scene.isLocked || sceneIndex === 0}
                        />
                    </div>
                </div>
                 <div
                    onDragOver={(e) => handleDragOver(e, 'end')}
                    onDragLeave={() => setDropHighlight(null)}
                    onDrop={(e) => handleDrop(e, 'end')}
                    className={`w-1/2 space-y-2 p-1 rounded-lg transition-all ${dropHighlight === 'end' ? 'ring-2 ring-yellow-400 bg-yellow-400/20' : ''}`}
                >
                    <div
                        draggable={!scene.isLocked && sceneIndex < scenes.length - 1}
                        onDragStart={(e) => handleDragStart(e, 'end')}
                        className={!scene.isLocked && sceneIndex < scenes.length - 1 ? 'cursor-move' : 'cursor-default'}
                    >
                        <FrameSectionContent
                            title="End Frame"
                            frameType="end"
                            thumbnail={scene.endFrameThumbnail}
                            cleanedThumbnails={scene.cleanedEndFrameThumbnails}
                            currentCleanedIndex={scene.currentCleanedEndFrameIndex}
                            onAdjust={(count) => onAdjustFrame(scene.id, 'end', count)}
                            adjustDisabled={scene.isLocked || sceneIndex === scenes.length - 1}
                        />
                    </div>
                </div>
            </div>
            {(isAnalyzing || hasAnalyses) && (
                <div className="mt-2 p-3 bg-gray-800/70 rounded-md">
                    <div className="flex justify-between items-center mb-1">
                        <h4 className="text-sm font-semibold text-gray-300">Cinematographic Analysis</h4>
                         <IconButton
                            onClick={(e) => { e.stopPropagation(); setIsAnalysisVisible(!isAnalysisVisible); }}
                            ariaLabel={isAnalysisVisible ? "Collapse analysis" : "Expand analysis"}
                            className="text-gray-400 hover:text-white"
                         >
                            {isAnalysisVisible ? <ChevronUpIcon className="w-4 h-4" /> : <ChevronDownIcon className="w-4 h-4" />}
                         </IconButton>
                    </div>
                    {isAnalysisVisible && (
                        <>
                            {isAnalyzing ? (
                                <div className="flex items-center gap-2 text-sm text-gray-400">
                                    <div className="w-4 h-4 border-2 border-gray-400 border-t-transparent rounded-full animate-spin"></div>
                                    <span>Generating description...</span>
                                </div>
                            ) : (
                                currentAnalysis && (
                                <>
                                    <pre className="text-xs text-gray-400 whitespace-pre-wrap font-mono max-h-60 overflow-y-auto p-2 bg-black/30 rounded-md">
                                        {JSON.stringify(currentAnalysis, null, 2)}
                                    </pre>
                                    <Navigator
                                        count={scene.analyses?.length || 0}
                                        index={currentAnalysisIndex}
                                        onPrev={() => onNavigateAnalysis(scene.id, 'prev')}
                                        onNext={() => onNavigateAnalysis(scene.id, 'next')}
                                        onDelete={() => onDeleteAnalysis(scene.id)}
                                        disabled={isAnalyzing}
                                    />
                                </>
                                )
                            )}
                        </>
                    )}
                </div>
            )}

            {detectedMovement && (
                <div className="mt-2 p-3 bg-gray-800/70 rounded-md">
                    <div className="flex justify-between items-center mb-2">
                        <h4 className="text-sm font-semibold text-gray-300">Camera Movement Management</h4>
                        <IconButton
                            onClick={(e) => { e.stopPropagation(); setIsMovementManagementVisible(!isMovementManagementVisible); }}
                            ariaLabel={isMovementManagementVisible ? "Collapse camera movement" : "Expand camera movement"}
                            className="text-gray-400 hover:text-white"
                        >
                            {isMovementManagementVisible ? <ChevronUpIcon className="w-4 h-4" /> : <ChevronDownIcon className="w-4 h-4" />}
                        </IconButton>
                    </div>
                    {isMovementManagementVisible && (
                        <div className="p-3 bg-gray-900/50 rounded-lg space-y-2">
                            <div>
                                <p className="text-xs font-semibold text-cyan-400 mb-1">AI Detected Movement</p>
                                <p className="text-xs text-gray-400 italic">"{detectedMovement}"</p>
                            </div>
                            <div className="flex items-center gap-2">
                                <select
                                    value={scene.cameraMovementOverride || ''}
                                    onChange={(e) => onSetCameraMovementOverride(scene.id, e.target.value || null)}
                                    className="w-full bg-gray-700 border border-gray-600 text-gray-200 text-sm rounded-md focus:ring-cyan-500 focus:border-cyan-500 block p-1.5"
                                >
                                    <option value="">-- Manual Override --</option>
                                    {cameraMovements.map(move => (
                                        <option key={move} value={move}>{move}</option>
                                    ))}
                                </select>
                            </div>
                             {scene.cameraMovementOverride && (
                                <p className="text-xs text-yellow-400">
                                    Override: <span className="font-bold">{scene.cameraMovementOverride}</span>
                                </p>
                            )}
                        </div>
                    )}
                </div>
            )}

            {backgroundDescription && (
                <div className="mt-2 p-3 bg-gray-800/70 rounded-md">
                    <div className="flex justify-between items-center mb-2">
                        <h4 className="text-sm font-semibold text-gray-300">Environment Management</h4>
                        <IconButton
                            onClick={(e) => { e.stopPropagation(); setIsEnvManagementVisible(!isEnvManagementVisible); }}
                            ariaLabel={isEnvManagementVisible ? "Collapse environment" : "Expand environment"}
                            className="text-gray-400 hover:text-white"
                        >
                            {isEnvManagementVisible ? <ChevronUpIcon className="w-4 h-4" /> : <ChevronDownIcon className="w-4 h-4" />}
                        </IconButton>
                    </div>
                    {isEnvManagementVisible && (
                        <div className="p-3 bg-gray-900/50 rounded-lg space-y-2">
                            <div>
                                <p className="text-xs font-semibold text-cyan-400 mb-1">Detected Background</p>
                                <p className="text-xs text-gray-400 italic">"{backgroundDescription}"</p>
                            </div>
                            
                            <div className="flex items-center gap-2">
                                <select
                                    value={scene.environmentMapping?.environmentId || ''}
                                    onChange={(e) => {
                                        const newEnvId = e.target.value;
                                        if (!newEnvId) {
                                            onAssignEnvironment(scene.id, null, null);
                                            return;
                                        }
                                        const env = globalEnvironments.find(ge => ge.id === newEnvId);
                                        const defaultStateId = env?.states[0]?.id || null;
                                        onAssignEnvironment(scene.id, newEnvId, defaultStateId);
                                    }}
                                    className="w-full bg-gray-700 border border-gray-600 text-gray-200 text-sm rounded-md focus:ring-cyan-500 focus:border-cyan-500 block p-1.5"
                                >
                                    <option value="">Assign to Global Environment...</option>
                                    {globalEnvironments.map(env => (
                                        <option key={env.id} value={env.id}>{env.name}</option>
                                    ))}
                                </select>
                                <button onClick={onEditEnvironment} className="p-1.5 bg-gray-700 hover:bg-gray-600 rounded-md" aria-label="Add or edit environments">
                                    <PlusIcon className="w-4 h-4" />
                                </button>
                            </div>

                            {scene.environmentMapping?.environmentId && globalEnvironments.find(e => e.id === scene.environmentMapping?.environmentId)?.states.length > 0 && (
                                <select
                                    value={scene.environmentMapping?.stateId || ''}
                                    onChange={(e) => onAssignEnvironment(scene.id, scene.environmentMapping!.environmentId, e.target.value)}
                                    className="w-full bg-gray-700 border border-gray-600 text-gray-200 text-sm rounded-md focus:ring-cyan-500 focus:border-cyan-500 block p-1.5"
                                >
                                    {globalEnvironments.find(e => e.id === scene.environmentMapping?.environmentId)?.states.map(state => (
                                        <option key={state.id} value={state.id}>{state.name}</option>
                                    ))}
                                </select>
                            )}

                            {(() => {
                                const mapping = scene.environmentMapping;
                                const assignedEnv = globalEnvironments.find(ge => ge.id === mapping?.environmentId);
                                const assignedState = assignedEnv?.states.find(s => s.id === mapping?.stateId);
                                if (assignedEnv && assignedState) {
                                    return (
                                        <p className="text-xs text-green-400">
                                            Assigned to: <span className="font-bold">{assignedEnv.name} ({assignedState.name})</span>
                                        </p>
                                    );
                                }
                                return null;
                            })()}
                        </div>
                    )}
                </div>
            )}

            {detectedCharacters && detectedCharacters.length > 0 && (
                <div className="mt-2 p-3 bg-gray-800/70 rounded-md">
                     <div className="flex justify-between items-center mb-2">
                        <h4 className="text-sm font-semibold text-gray-300">Character Management</h4>
                        <IconButton
                            onClick={(e) => { e.stopPropagation(); setIsCharManagementVisible(!isCharManagementVisible); }}
                            ariaLabel={isCharManagementVisible ? "Collapse characters" : "Expand characters"}
                            className="text-gray-400 hover:text-white"
                        >
                            {isCharManagementVisible ? <ChevronUpIcon className="w-4 h-4" /> : <ChevronDownIcon className="w-4 h-4" />}
                        </IconButton>
                    </div>
                    {isCharManagementVisible && (
                        <div className="space-y-4">
                            {detectedCharacters.map(char => {
                                const mapping = scene.characterMappings?.[char.character_id];
                                const assignedCharacter = globalCharacters.find(gc => gc.id === mapping?.characterId);
                                const assignedAspect = assignedCharacter?.aspects.find(a => a.id === mapping?.aspectId);

                                const handleCharacterSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
                                    const newCharId = e.target.value;
                                    if (!newCharId) {
                                        onAssignCharacter(scene.id, char.character_id, null, null);
                                        return;
                                    }
                                    const character = globalCharacters.find(gc => gc.id === newCharId);
                                    // Assign first aspect by default
                                    const defaultAspectId = character?.aspects[0]?.id || null; 
                                    onAssignCharacter(scene.id, char.character_id, newCharId, defaultAspectId);
                                };

                                const handleAspectSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
                                    const newAspectId = e.target.value;
                                    if (assignedCharacter) {
                                        onAssignCharacter(scene.id, char.character_id, assignedCharacter.id, newAspectId);
                                    }
                                };
                                
                                return (
                                    <div key={char.character_id} className="p-3 bg-gray-900/50 rounded-lg space-y-2">
                                        <div>
                                            <p className="text-xs font-semibold text-cyan-400 mb-1">Detected: <span className="font-mono">{char.character_id}</span></p>
                                            <p className="text-xs text-gray-400 italic">"{char.description}"</p>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <select
                                                value={mapping?.characterId || ''}
                                                onChange={handleCharacterSelect}
                                                className="w-full bg-gray-700 border border-gray-600 text-gray-200 text-sm rounded-md focus:ring-cyan-500 focus:border-cyan-500 block p-1.5"
                                            >
                                                <option value="">Assign to Global Character...</option>
                                                {globalCharacters.map(gc => (
                                                    <option key={gc.id} value={gc.id}>{gc.name}</option>
                                                ))}
                                            </select>
                                            <button onClick={onEditCharacter} className="p-1.5 bg-gray-700 hover:bg-gray-600 rounded-md" aria-label="Add or edit characters">
                                                <PlusIcon className="w-4 h-4" />
                                            </button>
                                        </div>
                                        {assignedCharacter && assignedCharacter.aspects.length > 0 && (
                                            <select
                                                value={mapping?.aspectId || ''}
                                                onChange={handleAspectSelect}
                                                className="w-full bg-gray-700 border border-gray-600 text-gray-200 text-sm rounded-md focus:ring-cyan-500 focus:border-cyan-500 block p-1.5"
                                            >
                                                {assignedCharacter.aspects.map(aspect => (
                                                    <option key={aspect.id} value={aspect.id}>{aspect.name}</option>
                                                ))}
                                            </select>
                                        )}
                                        {assignedCharacter && assignedAspect && (
                                            <p className="text-xs text-green-400">
                                                Assigned to: <span className="font-bold">{assignedCharacter.name} ({assignedAspect.name})</span>
                                            </p>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
            
            {detectedObjects && detectedObjects.length > 0 && (
                <div className="mt-2 p-3 bg-gray-800/70 rounded-md">
                     <div className="flex justify-between items-center mb-2">
                        <h4 className="text-sm font-semibold text-gray-300">Object Management</h4>
                        <IconButton
                            onClick={(e) => { e.stopPropagation(); setIsObjManagementVisible(!isObjManagementVisible); }}
                            ariaLabel={isObjManagementVisible ? "Collapse objects" : "Expand objects"}
                            className="text-gray-400 hover:text-white"
                        >
                            {isObjManagementVisible ? <ChevronUpIcon className="w-4 h-4" /> : <ChevronDownIcon className="w-4 h-4" />}
                        </IconButton>
                    </div>
                    {isObjManagementVisible && (
                        <div className="space-y-4">
                            {detectedObjects.map(obj => {
                                const mapping = scene.objectMappings?.[obj.object_id];
                                const assignedObject = globalObjects.find(go => go.id === mapping?.objectId);
                                const assignedVariant = assignedObject?.variants.find(v => v.id === mapping?.variantId);

                                const handleObjectSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
                                    const newObjId = e.target.value;
                                    if (!newObjId) {
                                        onAssignObject(scene.id, obj.object_id, null, null);
                                        return;
                                    }
                                    const object = globalObjects.find(go => go.id === newObjId);
                                    const defaultVariantId = object?.variants[0]?.id || null; 
                                    onAssignObject(scene.id, obj.object_id, newObjId, defaultVariantId);
                                };

                                const handleVariantSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
                                    const newVariantId = e.target.value;
                                    if (assignedObject) {
                                        onAssignObject(scene.id, obj.object_id, assignedObject.id, newVariantId);
                                    }
                                };
                                
                                return (
                                    <div key={obj.object_id} className="p-3 bg-gray-900/50 rounded-lg space-y-2">
                                        <div>
                                            <p className="text-xs font-semibold text-cyan-400 mb-1">Detected: <span className="font-mono">{obj.object_id}</span></p>
                                            <p className="text-xs text-gray-400 italic">"{obj.description}"</p>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <select
                                                value={mapping?.objectId || ''}
                                                onChange={handleObjectSelect}
                                                className="w-full bg-gray-700 border border-gray-600 text-gray-200 text-sm rounded-md focus:ring-cyan-500 focus:border-cyan-500 block p-1.5"
                                            >
                                                <option value="">Assign to Global Object...</option>
                                                {globalObjects.map(go => (
                                                    <option key={go.id} value={go.id}>{go.name}</option>
                                                ))}
                                            </select>
                                            <button onClick={onEditObject} className="p-1.5 bg-gray-700 hover:bg-gray-600 rounded-md" aria-label="Add or edit objects">
                                                <PlusIcon className="w-4 h-4" />
                                            </button>
                                        </div>
                                        {assignedObject && assignedObject.variants.length > 0 && (
                                            <select
                                                value={mapping?.variantId || ''}
                                                onChange={handleVariantSelect}
                                                className="w-full bg-gray-700 border border-gray-600 text-gray-200 text-sm rounded-md focus:ring-cyan-500 focus:border-cyan-500 block p-1.5"
                                            >
                                                {assignedObject.variants.map(variant => (
                                                    <option key={variant.id} value={variant.id}>{variant.name}</option>
                                                ))}
                                            </select>
                                        )}
                                        {assignedObject && assignedVariant && (
                                            <p className="text-xs text-green-400">
                                                Assigned to: <span className="font-bold">{assignedObject.name} ({assignedVariant.name})</span>
                                            </p>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
        </div>
    )
  }


  return (
    <div className={`max-h-[84vh] overflow-y-auto pr-2 bg-gray-900/50 rounded-lg p-2`}>
      <ul className="space-y-2">
        {scenes.map((scene, index) => {
          const isStartUpdated = updatedTimestampInfo?.sceneId === scene.id && updatedTimestampInfo?.type === 'start';
          const isEndUpdated = updatedTimestampInfo?.sceneId === scene.id && updatedTimestampInfo?.type === 'end';
          const isExpanded = expandedSceneIds.has(scene.id);
          const isCapturing = capturingSceneId !== null;
          const isDisabled = isCapturing || isAdjustingFrame || analyzingSceneId !== null || cleaningFrameInfo !== null;

          return (
            <li
              key={scene.id}
              className={`rounded-lg transition-all duration-300 ${
                  scene.isLocked
                  ? 'ring-2 ring-blue-500 bg-gray-700/50'
                  : isPlayingSceneId === scene.id 
                  ? 'bg-cyan-900/50 ring-2 ring-cyan-500' 
                  : 'bg-gray-800/60 hover:bg-gray-700/80'
              }`}
            >
              <div 
                className={`flex items-center space-x-3 p-2 cursor-pointer ${ isExpanded ? 'rounded-t-lg' : 'rounded-lg' }`}
                onClick={() => onPlayPauseScene(scene)}
              >
                {scene.startFrameThumbnail ? (
                  <img src={scene.startFrameThumbnail} alt={`Scene ${scene.id} thumbnail`} className="w-24 h-14 object-cover rounded-md bg-black flex-shrink-0" />
                ) : (
                  <div className="w-24 h-14 rounded-md bg-black flex-shrink-0" />
                )}
                
                <div className="flex-grow flex flex-col justify-center min-w-0">
                  <span className="font-semibold text-gray-200 text-sm truncate">Scene {scene.id}</span>
                  <div className="flex items-center gap-1.5">
                    <Timestamp time={scene.startTime} isUpdated={isStartUpdated} isManuallySet={!!scene.isStartManuallySet} />
                    <span className="text-gray-500">&rarr;</span>
                    <Timestamp time={scene.endTime} isUpdated={isEndUpdated} isManuallySet={!!scene.isEndManuallySet} />
                  </div>
                </div>

                <div className="flex items-center space-x-0.5 bg-gray-900/50 rounded-full">
                   <IconButton
                    onClick={() => onSetSceneStartTime(scene.id)}
                    ariaLabel="Set scene start from playhead"
                    className="text-gray-300 hover:text-white hover:bg-gray-700"
                    disabled={index === 0 || isDisabled || scene.isLocked}
                  >
                    <SetStartIcon className="w-5 h-5" />
                  </IconButton>
                   <IconButton
                    onClick={() => onSetSceneEndTime(scene.id)}
                    ariaLabel="Set scene end from playhead"
                    className="text-gray-300 hover:text-white hover:bg-gray-700"
                    disabled={index === scenes.length - 1 || isDisabled || scene.isLocked}
                  >
                    <SetEndIcon className="w-5 h-5" />
                  </IconButton>
                  <IconButton
                    onClick={() => onToggleSceneLock(scene.id)}
                    ariaLabel={scene.isLocked ? 'Unlock scene' : 'Lock scene'}
                    className={scene.isLocked ? "text-blue-400 hover:bg-blue-400/20" : "text-gray-300 hover:text-white hover:bg-gray-700"}
                    disabled={isDisabled}
                  >
                    {scene.isLocked ? <UnlockIcon className="w-5 h-5" /> : <LockIcon className="w-5 h-5" />}
                  </IconButton>
                  <IconButton
                    onClick={() => onInsertScene(scene.id)}
                    ariaLabel="Insert new scene after this one"
                    className="text-green-400 hover:bg-green-400/20"
                    disabled={index === scenes.length - 1 || isDisabled || (scenes[index+1] && scenes[index+1].isLocked)}
                  >
                    <PlusIcon className="w-5 h-5" />
                  </IconButton>
                  <div className="border-l border-gray-700 h-5 mx-1"></div>
                  <IconButton
                    onClick={() => onPlayPauseScene(scene)}
                    ariaLabel={isPlayingSceneId === scene.id ? 'Pause scene' : 'Play scene'}
                    className="text-cyan-400 hover:bg-cyan-400/20"
                    disabled={isDisabled}
                  >
                    {isPlayingSceneId === scene.id ? <PauseIcon className="w-5 h-5" /> : <PlayIcon className="w-5 h-5" />}
                  </IconButton>
                  <IconButton
                    onClick={() => onDeleteScene(scene.id)}
                    ariaLabel="Delete scene"
                    className="text-red-500 hover:bg-red-500/20"
                    disabled={isDisabled || scene.isLocked}
                  >
                    <TrashIcon className="w-5 h-5" />
                  </IconButton>
                   <div className="border-l border-gray-700 h-5 mx-1"></div>
                  <IconButton
                    onClick={() => onToggleExpansion(scene.id)}
                    ariaLabel={isExpanded ? 'Collapse scene details' : 'Expand scene details'}
                    className="text-gray-300 hover:text-white hover:bg-gray-700"
                    disabled={isDisabled && capturingSceneId !== scene.id}
                  >
                    {isExpanded ? <ChevronUpIcon className="w-5 h-5" /> : <ChevronDownIcon className="w-5 h-5" />}
                  </IconButton>
                </div>
              </div>
              {isExpanded && <ExpandedDetails scene={scene} sceneIndex={index} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default SceneDisplay;