import React, { useState, useRef, useCallback, useEffect } from 'react';
import { Subtitle, Scene, ProjectData, VideoFileMetadata, GlobalCharacter, SceneAnalysis, GlobalCharacterAspect, GlobalEnvironment, GlobalEnvironmentState, GlobalObject, GlobalObjectVariant, AudioAnalysis, DialogueEvent, SoundEvent, SubtitleAppearance, SubtitlePosition, SavedScenesData, SyncGameData, GameMode } from './types';
import { formatTimestamp } from './services/subtitleParser';
import FileUpload from './components/FileUpload';
import VideoPlayer from './components/VideoPlayer';
import SubtitleDisplay from './components/SubtitleDisplay';
import SceneDisplay from './components/SceneDisplay';
import PromptEditorModal from './components/PromptEditorModal';
import CharacterRepositoryModal from './components/CharacterRepositoryModal';
import EnvironmentRepositoryModal from './components/EnvironmentRepositoryModal';
import ObjectRepositoryModal from './components/ObjectRepositoryModal';
import TimelineView from './components/TimelineView';
import SceneTimelineView from './components/SceneTimelineView';
import AppearanceSettingsModal from './components/AppearanceSettingsModal';
import GlobalLoadingIndicator from './components/GlobalLoadingIndicator';
import GameOverlay from './components/GameOverlay';
import GameModeSelectionModal from './components/GameModeSelectionModal';
import ApiUsageIndicator from './components/ApiUsageIndicator';
import { Wand2Icon, InfoIcon, SaveIcon, FolderOpenIcon, UploadIcon, DownloadIcon, SettingsIcon, UsersIcon, MountainIcon, PackageIcon, ClipboardListIcon, BotIcon, ChevronUpIcon, ChevronDownIcon, TranslateIcon, DialogueIcon, SfxIcon, MusicIcon, AmbienceIcon, FilmIcon, PlusIcon, TimelineIcon, ExpandIcon, PaletteIcon, UndoIcon, PlayIcon, SquareIcon, Gamepad2Icon } from './components/icons';
import { GoogleGenAI, Modality, Type } from "@google/genai";
import { defaultSceneAnalysisPrompt } from './services/defaultPrompts';

const getFrameSignature = (ctx: CanvasRenderingContext2D, width: number, height: number): { luminance: number, histogram: number[] } => {
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  let totalLuminance = 0;
  const histogram = new Array(16 * 16 * 16).fill(0);

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    
    // Luminance
    totalLuminance += 0.299 * r + 0.587 * g + 0.114 * b;

    // 4-bit per channel histogram (12-bit color)
    const rBin = r >> 4;
    const gBin = g >> 4;
    const bBin = b >> 4;
    const binIndex = (rBin << 8) + (gBin << 4) + bBin;
    histogram[binIndex]++;
  }

  const pixelCount = width * height;
  // Normalize histogram
  for (let i = 0; i < histogram.length; i++) {
      histogram[i] /= pixelCount;
  }
  
  return { 
    luminance: totalLuminance / pixelCount,
    histogram,
  };
};

const getFrameDiff = (sig1: { luminance: number, histogram: number[] }, sig2: { luminance: number, histogram: number[] }): number => {
    const lumDiff = Math.abs(sig1.luminance - sig2.luminance);
    
    let histDiff = 0;
    for (let i = 0; i < sig1.histogram.length; i++) {
        histDiff += Math.abs(sig1.histogram[i] - sig1.histogram[i]);
    }
    
    // Combine differences. Weight luminance difference more heavily.
    return (lumDiff * 0.7) + (histDiff * 0.3 * 100); // Scale histDiff to be more comparable
};

const defaultSubtitleAppearance: SubtitleAppearance = {
  fontFamily: 'Arial, sans-serif',
  fontSize: 24,
  fontWeight: 700,
  backgroundColor: '#000000',
  backgroundOpacity: 0.6,
  hasTextShadow: true,
  trackSettings: {
    dialogue: { position: SubtitlePosition.BOTTOM, yOffset: 16 },
    sfx: { position: SubtitlePosition.TOP, yOffset: 16 },
    music: { position: SubtitlePosition.TOP, yOffset: 16 },
    ambience: { position: SubtitlePosition.TOP, yOffset: 16 },
    video_ambience: { position: SubtitlePosition.TOP, yOffset: 16 },
  },
};

interface UndoableState {
  scenes: Scene[];
  dialogueTrack: Subtitle[];
  sfxTrack: Subtitle[];
  musicTrack: Subtitle[];
  audioAmbienceTrack: Subtitle[];
  videoAmbienceTrack: Subtitle[];
  globalCharacters: GlobalCharacter[];
  globalEnvironments: GlobalEnvironment[];
  globalObjects: GlobalObject[];
  subtitleAppearance: SubtitleAppearance;
}

const MAX_HISTORY_SIZE = 11; // 10 undo steps + current state

const createInitialState = (): UndoableState => ({
  scenes: [],
  dialogueTrack: [],
  sfxTrack: [],
  musicTrack: [],
  audioAmbienceTrack: [],
  videoAmbienceTrack: [],
  globalCharacters: [],
  globalEnvironments: [],
  globalObjects: [],
  subtitleAppearance: defaultSubtitleAppearance,
});

interface TrackListViewProps {
  audioTracks: { id: string; name: string; subtitles: Subtitle[]; icon: React.ReactNode; color: string; colorHex: string; visible: boolean; }[];
  isReviewedCompacted: boolean;
  setIsReviewedCompacted: React.Dispatch<React.SetStateAction<boolean>>;
  isProcessing: boolean;
  handleTranslateDialogue: () => void;
  handleCreateSubtitle: (trackId: string) => void;
  videoFile: File | null;
  toggleTrackVisibility: (trackId: string) => void;
  dialogueTrack: Subtitle[];
  handleUpdateSubtitle: (trackId: string, subtitle: Subtitle) => void;
  handleDeleteSubtitle: (trackId: string, subtitleId: number) => void;
  handleToggleSubtitleReviewed: (subtitleId: number) => void;
  handleSetSubtitleTimeToCurrent: (subtitleId: number) => void;
  videoRef: React.RefObject<HTMLVideoElement>;
  handleSeekVideo: (time: number) => void;
}

const TrackListView: React.FC<TrackListViewProps> = ({
  audioTracks,
  isReviewedCompacted,
  setIsReviewedCompacted,
  isProcessing,
  handleTranslateDialogue,
  handleCreateSubtitle,
  videoFile,
  toggleTrackVisibility,
  dialogueTrack,
  handleUpdateSubtitle,
  handleDeleteSubtitle,
  handleToggleSubtitleReviewed,
  handleSetSubtitleTimeToCurrent,
  videoRef,
  handleSeekVideo,
}) => {
    const reviewedDialogueCount = dialogueTrack.filter(sub => sub.isReviewed).length;

    return (
        <div className="space-y-4">
        {audioTracks.map(track => {
            const subtitlesToDisplay = track.id === 'dialogue' && isReviewedCompacted
                ? dialogueTrack.filter(sub => !sub.isReviewed)
                : track.subtitles;

            return (
                <div key={track.id} className="bg-gray-900/50 rounded-lg">
                    <div className="flex items-center justify-between p-3 border-b border-gray-700/50">
                        <div className="flex items-center gap-3">
                        <span className={track.color}>{track.icon}</span>
                        <h4 className={`font-semibold text-sm ${track.color}`}>{track.name}</h4>
                        </div>
                        <div className="flex items-center gap-2">
                        {track.id === 'dialogue' && (
                            <>
                            <button
                                onClick={() => setIsReviewedCompacted(!isReviewedCompacted)}
                                disabled={reviewedDialogueCount === 0 || isProcessing}
                                aria-label={isReviewedCompacted ? "Show all dialogue subtitles" : "Compact reviewed dialogue subtitles"}
                                className="flex items-center gap-1.5 bg-gray-700/50 hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed text-gray-300 hover:text-white px-3 py-1.5 rounded-md text-xs font-semibold transition-colors"
                            >
                                <span>
                                    {isReviewedCompacted ? `Show All (${reviewedDialogueCount} hidden)` : `Compact Reviewed (${reviewedDialogueCount})`}
                                </span>
                            </button>
                            <button
                                onClick={handleTranslateDialogue}
                                disabled={dialogueTrack.length === 0 || isProcessing}
                                aria-label="Translate dialogue track to English"
                                className="flex items-center gap-1.5 bg-gray-700/50 hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed text-gray-300 hover:text-white px-3 py-1.5 rounded-md text-xs font-semibold transition-colors"
                            >
                                <TranslateIcon className="w-4 h-4" />
                                <span>Translate</span>
                            </button>
                            </>
                        )}
                        <button
                            onClick={() => handleCreateSubtitle(track.id)}
                            disabled={!videoFile}
                            aria-label={`Add new subtitle to ${track.name}`}
                            className="flex items-center gap-1.5 bg-gray-700/50 hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed text-gray-300 hover:text-white px-3 py-1.5 rounded-md text-xs font-semibold transition-colors"
                        >
                            <PlusIcon className="w-4 h-4" />
                            <span>Add</span>
                        </button>
                        <button
                            onClick={() => toggleTrackVisibility(track.id)}
                            className="p-1.5 rounded-full text-gray-400 hover:text-white hover:bg-gray-700 transition-colors"
                            aria-label={track.visible ? `Hide ${track.name}` : `Show ${track.name}`}
                        >
                            {track.visible ? <ChevronUpIcon className="w-4 h-4" /> : <ChevronDownIcon className="w-4 h-4" />}
                        </button>
                        </div>
                    </div>
                    {track.visible && (
                    <div className="p-2">
                        <SubtitleDisplay 
                            subtitles={subtitlesToDisplay} 
                            videoRef={videoRef}
                            onUpdateSubtitle={(sub) => handleUpdateSubtitle(track.id, sub)}
                            onDeleteSubtitle={(subId) => handleDeleteSubtitle(track.id, subId)}
                            onToggleReviewed={track.id === 'dialogue' ? handleToggleSubtitleReviewed : undefined}
                            onSetTimeToCurrent={track.id === 'dialogue' ? handleSetSubtitleTimeToCurrent : undefined}
                            onTimeAdjust={handleSeekVideo}
                        />
                    </div>
                    )}
                </div>
            );
        })}
        </div>
    );
  };

const TracksPanel = ({
  anySubtitlesExist, handleSaveSubtitles, loadSubtitlesInputRef, handleSubtitleFileSelected, 
  setIsAppearanceSettingsOpen, videoFile, handleToggleFullscreen, isFullscreen, 
  setIsTimelineView, isTimelineView, setIsTracksExpanded, isTracksExpanded, audioTracks, 
  videoRef, videoDuration, currentTime, isReviewedCompacted, setIsReviewedCompacted, 
  isProcessing, handleTranslateDialogue, handleCreateSubtitle, toggleTrackVisibility, 
  dialogueTrack, handleUpdateSubtitle, handleDeleteSubtitle, handleToggleSubtitleReviewed, 
  handleSetSubtitleTimeToCurrent, handleSeekVideo
}: any) => (
    <div className="p-4 sm:p-6">
        <div>
        <div className="flex justify-between items-center mb-3 border-b border-gray-700 pb-2">
            <h3 className="text-md font-semibold text-gray-300">Generated Tracks</h3>
              <div className="flex items-center space-x-2">
                <button
                  onClick={handleSaveSubtitles}
                  aria-label="Save all audio tracks"
                  disabled={!anySubtitlesExist}
                  className="flex items-center gap-1.5 bg-gray-700/50 hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed text-gray-300 hover:text-white px-3 py-1.5 rounded-md text-xs font-semibold transition-colors"
                >
                    <SaveIcon className="w-4 h-4" />
                    <span>Save</span>
                </button>
                <button
                    onClick={() => loadSubtitlesInputRef.current?.click()}
                    aria-label="Load audio tracks"
                    className="flex items-center gap-1.5 bg-gray-700/50 hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed text-gray-300 hover:text-white px-3 py-1.5 rounded-md text-xs font-semibold transition-colors"
                >
                    <FolderOpenIcon className="w-4 h-4" />
                    <span>Load</span>
                </button>
                <input type="file" ref={loadSubtitlesInputRef} onChange={handleSubtitleFileSelected} className="hidden" accept=".json" />
                <div className="border-l border-gray-700 h-5 mx-1"></div>
                <button
                    onClick={() => setIsAppearanceSettingsOpen(true)}
                    disabled={!videoFile}
                    className="p-1.5 rounded-full text-gray-400 hover:text-white hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    aria-label="Appearance Settings"
                >
                    <PaletteIcon className="w-4 h-4" />
                </button>
                <button
                    onClick={handleToggleFullscreen}
                    disabled={!videoFile}
                    className={`p-1.5 rounded-full text-gray-400 hover:text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${isFullscreen ? 'bg-cyan-600/50' : 'hover:bg-gray-700'}`}
                    aria-label={isFullscreen ? "Exit Focus Mode" : "Enter Focus Mode"}
                >
                    <ExpandIcon className="w-4 h-4" />
                </button>
                <button
                    onClick={() => setIsTimelineView(!isTimelineView)}
                      disabled={!anySubtitlesExist}
                    className={`p-1.5 rounded-full text-gray-400 hover:text-white  transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${isTimelineView ? 'bg-cyan-600/50' : 'hover:bg-gray-700'}`}
                    aria-label={isTimelineView ? "Switch to List View" : "Switch to Timeline View"}
                >
                    <TimelineIcon className="w-4 h-4" />
                </button>
                <button
                    onClick={() => setIsTracksExpanded(!isTracksExpanded)}
                      disabled={!anySubtitlesExist}
                    className="p-1.5 rounded-full text-gray-400 hover:text-white hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    aria-label={isTracksExpanded ? "Collapse tracks" : "Expand tracks"}
                >
                    {isTracksExpanded ? <ChevronUpIcon className="w-4 h-4" /> : <ChevronDownIcon className="w-4 h-4" />}
                </button>
              </div>
        </div>
        {!anySubtitlesExist ? (
            <div className="text-center text-gray-500 py-8 bg-gray-900/50 rounded-lg">
                Generate audio or ambience tracks to activate the timeline.
            </div>
        ) : isTracksExpanded ? (
          isTimelineView ? (
            <TimelineView 
              tracks={audioTracks}
              videoRef={videoRef}
              duration={videoDuration}
              currentTime={currentTime}
            />
          ) : (
            <TrackListView 
              audioTracks={audioTracks}
              isReviewedCompacted={isReviewedCompacted}
              setIsReviewedCompacted={setIsReviewedCompacted}
              isProcessing={isProcessing}
              handleTranslateDialogue={handleTranslateDialogue}
              handleCreateSubtitle={handleCreateSubtitle}
              videoFile={videoFile}
              toggleTrackVisibility={toggleTrackVisibility}
              dialogueTrack={dialogueTrack}
              handleUpdateSubtitle={handleUpdateSubtitle}
              handleDeleteSubtitle={handleDeleteSubtitle}
              handleToggleSubtitleReviewed={handleToggleSubtitleReviewed}
              handleSetSubtitleTimeToCurrent={handleSetSubtitleTimeToCurrent}
              videoRef={videoRef}
              handleSeekVideo={handleSeekVideo}
            />
          )
        ) : null}
      </div>
    </div>
);

const ScenesPanel = ({
  scenes, handleSaveScenes, isProcessing, loadScenesInputRef, handleSceneFileSelected,
  handleToggleSequentialPlay, isSequentialPlay, setIsSceneTimelineView, isSceneTimelineView,
  setIsScenesExpanded, isScenesExpanded, videoRef, videoDuration, currentTime, isPlayingSceneId,
  handleDeleteScene, handleInsertScene, handleMergeScene, handlePlayPauseScene, 
  handleSetSceneStartTime, handleSetSceneEndTime, updatedTimestampInfo, expandedSceneIds, 
  handleToggleSceneExpansion, capturingSceneId, handleAdjustFrame, isAdjustingFrame, 
  handleToggleSceneLock, handleAnalyzeScene, analyzingSceneId, handleCleanFrame, 
  cleaningFrameInfo, handleNavigateAnalysis, handleDeleteAnalysis, 
  handleNavigateCleanedFrame, handleDeleteCleanedFrame, globalCharacters, 
  handleAssignCharacterToScene, setIsCharacterRepoOpen, globalEnvironments, 
  handleAssignEnvironmentToScene, setIsEnvironmentRepoOpen, globalObjects, 
  handleAssignObjectToScene, setIsObjectRepoOpen, handleSetCameraMovementOverride
}: any) => (
  <div className="p-4 sm:p-6">
      <div>
          <div className="flex justify-between items-center mb-3 border-b border-gray-700 pb-2">
              <h3 className="text-md font-semibold text-gray-300">Detected Scenes</h3>
              <div className="flex items-center space-x-2">
                  <button
                    onClick={handleSaveScenes}
                    disabled={scenes.length === 0 || isProcessing}
                    aria-label="Save scenes"
                    className="flex items-center gap-1.5 bg-gray-700/50 hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed text-gray-300 hover:text-white px-3 py-1.5 rounded-md text-xs font-semibold transition-colors"
                  >
                      <SaveIcon className="w-4 h-4" />
                      <span>Save</span>
                  </button>
                  <button
                      onClick={() => loadScenesInputRef.current?.click()}
                      disabled={isProcessing}
                      aria-label="Load scenes"
                      className="flex items-center gap-1.5 bg-gray-700/50 hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed text-gray-300 hover:text-white px-3 py-1.5 rounded-md text-xs font-semibold transition-colors"
                  >
                      <FolderOpenIcon className="w-4 h-4" />
                      <span>Load</span>
                  </button>
                  <button
                      onClick={handleToggleSequentialPlay}
                      disabled={scenes.length === 0 || isProcessing}
                      aria-label={isSequentialPlay ? 'Stop sequential playback' : 'Start sequential playback'}
                      className="flex items-center gap-1.5 bg-gray-700/50 hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed text-gray-300 hover:text-white px-3 py-1.5 rounded-md text-xs font-semibold transition-colors"
                  >
                      {isSequentialPlay ? <SquareIcon className="w-4 h-4 text-red-400" /> : <PlayIcon className="w-4 h-4" />}
                      <span>{isSequentialPlay ? 'Stop' : 'Play All'}</span>
                  </button>
                  <input type="file" ref={loadScenesInputRef} onChange={handleSceneFileSelected} className="hidden" accept=".json" />
                  <div className="border-l border-gray-700 h-5 mx-1"></div>
                  <button
                      onClick={() => setIsSceneTimelineView(!isSceneTimelineView)}
                      disabled={scenes.length === 0}
                      className={`p-1.5 rounded-full text-gray-400 hover:text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${isSceneTimelineView ? 'bg-cyan-600/50' : 'hover:bg-gray-700'}`}
                      aria-label={isSceneTimelineView ? "Switch to List View" : "Switch to Timeline View"}
                  >
                      <TimelineIcon className="w-4 h-4" />
                  </button>
                  <button
                      onClick={() => setIsScenesExpanded(!isScenesExpanded)}
                      disabled={scenes.length === 0}
                      className="p-1.5 rounded-full text-gray-400 hover:text-white hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      aria-label={isScenesExpanded ? "Collapse scenes" : "Expand scenes"}
                  >
                      {isScenesExpanded ? <ChevronUpIcon className="w-4 h-4" /> : <ChevronDownIcon className="w-4 h-4" />}
                  </button>
              </div>
          </div>
          {scenes.length === 0 ? (
              <div className="text-center text-gray-500 py-8 bg-gray-900/50 rounded-lg">
                  Detect scenes from the video to see them here.
              </div>
          ) : isScenesExpanded ? (
              isSceneTimelineView ? (
                  <SceneTimelineView 
                      scenes={scenes}
                      videoRef={videoRef}
                      duration={videoDuration}
                      currentTime={currentTime}
                      isPlayingSceneId={isPlayingSceneId}
                  />
              ) : (
                  <SceneDisplay 
                    scenes={scenes} 
                    onDeleteScene={handleDeleteScene}
                    onInsertScene={handleInsertScene}
                    onMergeScene={handleMergeScene}
                    onPlayPauseScene={handlePlayPauseScene}
                    isPlayingSceneId={isPlayingSceneId}
                    onSetSceneStartTime={handleSetSceneStartTime}
                    onSetSceneEndTime={handleSetSceneEndTime}
                    updatedTimestampInfo={updatedTimestampInfo}
                    expandedSceneIds={expandedSceneIds}
                    onToggleExpansion={handleToggleSceneExpansion}
                    capturingSceneId={capturingSceneId}
                    onAdjustFrame={handleAdjustFrame}
                    isAdjustingFrame={isAdjustingFrame}
                    onToggleSceneLock={handleToggleSceneLock}
                    onAnalyzeScene={handleAnalyzeScene}
                    analyzingSceneId={analyzingSceneId}
                    onCleanFrame={handleCleanFrame}
                    cleaningFrameInfo={cleaningFrameInfo}
                    onNavigateAnalysis={handleNavigateAnalysis}
                    onDeleteAnalysis={handleDeleteAnalysis}
                    onNavigateCleanedFrame={handleNavigateCleanedFrame}
                    onDeleteCleanedFrame={handleDeleteCleanedFrame}
                    globalCharacters={globalCharacters}
                    onAssignCharacter={handleAssignCharacterToScene}
                    onEditCharacter={() => setIsCharacterRepoOpen(true)}
                    globalEnvironments={globalEnvironments}
                    onAssignEnvironment={handleAssignEnvironmentToScene}
                    onEditEnvironment={() => setIsEnvironmentRepoOpen(true)}
                    globalObjects={globalObjects}
                    onAssignObject={handleAssignObjectToScene}
                    onEditObject={() => setIsObjectRepoOpen(true)}
                    onSetCameraMovementOverride={handleSetCameraMovementOverride}
                  />
              )
          ) : null}
      </div>
  </div>
);

export default function App() {
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  
  const [visibleAudioTracks, setVisibleAudioTracks] = useState(new Set(['dialogue', 'sfx', 'music', 'ambience', 'video_ambience']));

  const [globalLoadingState, setGlobalLoadingState] = useState<{ type: 'api' | 'local' | null; message: string | null }>({ type: null, message: null });
  const [detectionThreshold, setDetectionThreshold] = useState(10);
  const [playbackRange, setPlaybackRange] = useState<{ start: number, end: number } | null>(null);
  const [isPlayingSceneId, setIsPlayingSceneId] = useState<number | null>(null);
  const [updatedTimestampInfo, setUpdatedTimestampInfo] = useState<{ sceneId: number; type: 'start' | 'end' } | null>(null);
  const [expandedSceneIds, setExpandedSceneIds] = useState(new Set<number>());
  const [capturingSceneId, setCapturingSceneId] = useState<number | null>(null);
  const [isAdjustingFrame, setIsAdjustingFrame] = useState(false);
  const [analyzingSceneId, setAnalyzingSceneId] = useState<number | null>(null);
  const [cleaningFrameInfo, setCleaningFrameInfo] = useState<{ sceneId: number; type: 'start' | 'end' } | null>(null);
  const [projectVideoName, setProjectVideoName] = useState<string | null>(null);
  const [isPromptEditorOpen, setIsPromptEditorOpen] = useState(false);
  const [isCharacterRepoOpen, setIsCharacterRepoOpen] = useState(false);
  const [isEnvironmentRepoOpen, setIsEnvironmentRepoOpen] = useState(false);
  const [isObjectRepoOpen, setIsObjectRepoOpen] = useState(false);
  const [sceneAnalysisPrompt, setSceneAnalysisPrompt] = useState(defaultSceneAnalysisPrompt);
  const [isTracksExpanded, setIsTracksExpanded] = useState(true);
  const [isScenesExpanded, setIsScenesExpanded] = useState(true);
  const [isTimelineView, setIsTimelineView] = useState(true);
  const [isSceneTimelineView, setIsSceneTimelineView] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isAppearanceSettingsOpen, setIsAppearanceSettingsOpen] = useState(false);
  const [activeFocusTab, setActiveFocusTab] = useState<'tracks' | 'scenes'>('tracks');
  const [isSequentialPlay, setIsSequentialPlay] = useState(false);
  const [isProcessPaused, setIsProcessPaused] = useState(false);
  const [apiUsage, setApiUsage] = useState({ calls: 0, imageAnalyses: 0, audioAnalyses: 0, textAnalyses: 0 });
  const [isReviewedCompacted, setIsReviewedCompacted] = useState(false);
  
  const [historyState, setHistoryState] = useState<{history: UndoableState[], index: number}>(() => ({
    history: [createInitialState()],
    index: 0,
  }));
  
  const [isGameModeModalOpen, setIsGameModeModalOpen] = useState(false);
  const [gameState, setGameState] = useState<{
    isActive: boolean;
    level: number;
    status: 'idle' | 'countdown' | 'playing' | 'level_transition' | 'finished';
    countdownMessage: string | null;
    userHits: number[];
    feedback: { text: string; id: number } | null;
    gameMode: GameMode | null;
    communityHits: { time: number, count: number }[];
    guidedHits: number[];
    currentLevelHitStartIndex: number;
  }>({
    isActive: false,
    level: 1,
    status: 'idle',
    countdownMessage: null,
    userHits: [],
    feedback: null,
    gameMode: null,
    communityHits: [],
    guidedHits: [],
    currentLevelHitStartIndex: 0,
  });

  const setState = useCallback((updater: (prevState: UndoableState) => UndoableState) => {
    setHistoryState(prev => {
        const currentState = prev.history[prev.index];
        if (!currentState) return prev; // Guard against race conditions on init
        const newState = updater(currentState);

        const newHistory = prev.history.slice(0, prev.index + 1);
        newHistory.push(newState);

        if (newHistory.length > MAX_HISTORY_SIZE) {
            newHistory.shift();
        }

        return {
            history: newHistory,
            index: newHistory.length - 1
        };
    });
  }, []);

  const undo = () => {
    setHistoryState(prev => {
        if (prev.index > 0) {
            return { ...prev, index: prev.index - 1 };
        }
        return prev;
    });
  };

  const { history, index: historyIndex } = historyState;
  const currentState = history[historyIndex];
  const canUndo = historyIndex > 0;
  const isProcessing = globalLoadingState.type !== null;

  const videoRef = useRef<HTMLVideoElement>(null);
  const scenePauseRef = useRef(false);
  const loadScenesInputRef = useRef<HTMLInputElement>(null);
  const importProjectInputRef = useRef<HTMLInputElement>(null);
  const loadSubtitlesInputRef = useRef<HTMLInputElement>(null);
  const updateTimeoutRef = useRef<number | null>(null);
  const appContainerRef = useRef<HTMLDivElement>(null);
  const cancelProcessingRef = useRef(false);
  const isPausedRef = useRef(false);

  const { scenes, dialogueTrack, sfxTrack, musicTrack, audioAmbienceTrack, videoAmbienceTrack, globalCharacters, globalEnvironments, globalObjects, subtitleAppearance } = currentState;
  
  const logApiCall = (type: 'image' | 'audio' | 'text') => {
    setApiUsage(prev => {
        const newUsage = { ...prev, calls: prev.calls + 1 };
        if (type === 'image') newUsage.imageAnalyses++;
        if (type === 'audio') newUsage.audioAnalyses++;
        if (type === 'text') newUsage.textAnalyses++;
        return newUsage;
    });
  };

  const resetApiUsage = () => {
    setApiUsage({ calls: 0, imageAnalyses: 0, audioAnalyses: 0, textAnalyses: 0 });
  };
  
  const handlePlayPauseScene = useCallback((scene: Scene) => {
    const video = videoRef.current;
    if (!video) return;

    if (isPlayingSceneId === scene.id) {
        video.pause();
        setIsPlayingSceneId(null);
        setPlaybackRange(null);
    } else {
        video.currentTime = scene.startTime;
        setPlaybackRange({ start: scene.startTime, end: scene.endTime });
        setIsPlayingSceneId(scene.id);
        video.play();
    }
  }, [isPlayingSceneId]);


  useEffect(() => {
    const video = videoRef.current;
    if (!video || !playbackRange) return;

    const checkTime = () => {
      if (video.currentTime >= playbackRange.end) {
        scenePauseRef.current = true;
        video.pause();
        const currentSceneId = isPlayingSceneId;
        setIsPlayingSceneId(null);
        setPlaybackRange(null);
        
        if (isSequentialPlay && currentSceneId !== null) {
          const currentSceneIndex = scenes.findIndex(s => s.id === currentSceneId);
          if (currentSceneIndex !== -1 && currentSceneIndex < scenes.length - 1) {
              const nextScene = scenes[currentSceneIndex + 1];
              handlePlayPauseScene(nextScene);
          } else {
              setIsSequentialPlay(false); // Reached the end
          }
        }
      }
    };
    
    const handlePause = () => {
      if (scenePauseRef.current) {
        scenePauseRef.current = false;
        return;
      }
      setIsPlayingSceneId(null);
      setPlaybackRange(null);
      if (isSequentialPlay) {
        setIsSequentialPlay(false);
      }
    }

    video.addEventListener('timeupdate', checkTime);
    video.addEventListener('pause', handlePause);

    return () => {
      video.removeEventListener('timeupdate', checkTime);
      video.removeEventListener('pause', handlePause);
    };
  }, [playbackRange, isSequentialPlay, scenes, handlePlayPauseScene, isPlayingSceneId]);
  
  const resetProjectState = () => {
    setVideoFile(null);
    setVideoUrl(null);
    setAudioFile(null);
    setHistoryState({ history: [createInitialState()], index: 0 });
    setGlobalLoadingState({ type: null, message: null });
    setPlaybackRange(null);
    setIsPlayingSceneId(null);
    setExpandedSceneIds(new Set());
    setProjectVideoName(null);
    setCurrentTime(0);
    setVideoDuration(0);
    setIsSequentialPlay(false);
  };

  const handleVideoUpload = (file: File) => {
    if (projectVideoName && file.name !== projectVideoName) {
      alert(`Wrong video file. Please upload "${projectVideoName}".`);
      return;
    }
    setVideoFile(file);
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
    if (!projectVideoName) {
      // Reset dependent state only if it's a new project
      setHistoryState({ history: [createInitialState()], index: 0 });
      setAudioFile(null);
    }
    setProjectVideoName(null); // Clear after successful upload
  };

  const handleAudioUpload = (file: File) => {
    setAudioFile(file);
    setState(prev => ({
        ...prev,
        dialogueTrack: [],
        sfxTrack: [],
        musicTrack: [],
        audioAmbienceTrack: [],
    }));
  };

  const handleInsertScene = (sceneId: number) => {
    setState(prev => {
        const sceneIndex = prev.scenes.findIndex(s => s.id === sceneId);
        if (sceneIndex < 0 || sceneIndex === prev.scenes.length - 1) return prev;

        const currentScene = prev.scenes[sceneIndex];
        const nextScene = prev.scenes[sceneIndex + 1];

        if (nextScene.isLocked) {
            alert("Cannot insert a scene before a locked scene.");
            return prev;
        }

        if (nextScene.endTime - nextScene.startTime <= 1) {
            alert("The next scene is too short to insert a new scene before it.");
            return prev;
        }

        const newSceneStartTime = currentScene.endTime;
        const newSceneEndTime = newSceneStartTime + 1;
        const newNextSceneStartTime = newSceneEndTime;

        const newScene: Scene = {
            id: -1, // Temporary ID, will be re-indexed
            startTime: newSceneStartTime,
            endTime: newSceneEndTime,
            isStartManuallySet: true,
            isEndManuallySet: true,
        };

        const scenesCopy = JSON.parse(JSON.stringify(prev.scenes));
        
        // Update the next scene
        scenesCopy[sceneIndex + 1].startTime = newNextSceneStartTime;
        scenesCopy[sceneIndex + 1].isStartManuallySet = true;
        
        // Insert the new scene
        scenesCopy.splice(sceneIndex + 1, 0, newScene);
        
        // Re-index all scenes
        const updatedScenes = scenesCopy.map((s, index) => ({ ...s, id: index + 1 }));

        return { ...prev, scenes: updatedScenes };
    });
  };

  const handleDeleteScene = (sceneIdToDelete: number) => {
    setState(prev => {
        const prevScenes = prev.scenes;
        const sceneIndex = prevScenes.findIndex(s => s.id === sceneIdToDelete);
        if (sceneIndex === -1) return prev;

        let newScenes = [...prevScenes];
        const sceneToDelete = newScenes[sceneIndex];
        
        if (sceneToDelete.isLocked) return prev;

        if (sceneIndex > 0) {
            newScenes[sceneIndex - 1].endTime = sceneToDelete.endTime;
            // Preserve the manually set status
            newScenes[sceneIndex - 1].isEndManuallySet = sceneToDelete.isEndManuallySet;
        } else if (newScenes.length > 1) {
            newScenes[1].startTime = 0;
            // If the first scene is deleted, the new first scene's start time is not considered manually set
            newScenes[1].isStartManuallySet = false; 
        }
        
        const updatedScenes = newScenes.filter(s => s.id !== sceneIdToDelete)
                        .map((s, index) => ({ ...s, id: index + 1 }));

        return { ...prev, scenes: updatedScenes };
    });
  };

  const handleMergeScene = (sceneId: number, direction: 'into-previous' | 'into-next') => {
    setState(prev => {
      const sceneIndex = prev.scenes.findIndex(s => s.id === sceneId);
      if (sceneIndex === -1) return prev;

      const sceneToMerge = prev.scenes[sceneIndex];
      if (sceneToMerge.isLocked) return prev;

      if (direction === 'into-previous') {
        if (sceneIndex === 0) return prev; // Cannot merge first scene into previous
        const prevScene = prev.scenes[sceneIndex - 1];
        if (prevScene.isLocked) return prev;
        
        const newScenes = [...prev.scenes];
        newScenes[sceneIndex - 1].endTime = sceneToMerge.endTime;
        newScenes[sceneIndex - 1].isEndManuallySet = sceneToMerge.isEndManuallySet;

        const updatedScenes = newScenes.filter(s => s.id !== sceneId)
                                        .map((s, index) => ({ ...s, id: index + 1 }));
        return { ...prev, scenes: updatedScenes };

      } else { // 'into-next'
        if (sceneIndex === prev.scenes.length - 1) return prev; // Cannot merge last scene into next
        const nextScene = prev.scenes[sceneIndex + 1];
        if (nextScene.isLocked) return prev;
        
        const newScenes = [...prev.scenes];
        newScenes[sceneIndex + 1].startTime = sceneToMerge.startTime;
        newScenes[sceneIndex + 1].isStartManuallySet = sceneToMerge.isStartManuallySet;

        const updatedScenes = newScenes.filter(s => s.id !== sceneId)
                                        .map((s, index) => ({ ...s, id: index + 1 }));
        return { ...prev, scenes: updatedScenes };
      }
    });
  };

  const handleToggleSceneLock = (sceneId: number) => {
    setState(prev => ({
        ...prev,
        scenes: prev.scenes.map(s =>
            s.id === sceneId ? { ...s, isLocked: !s.isLocked } : s
        )
    }));
  };

  const showUpdateConfirmation = (sceneId: number, type: 'start' | 'end') => {
    if (updateTimeoutRef.current) {
        clearTimeout(updateTimeoutRef.current);
    }
    setUpdatedTimestampInfo({ sceneId, type });
    updateTimeoutRef.current = window.setTimeout(() => {
        setUpdatedTimestampInfo(null);
    }, 2000);
  };

  const handleSetSceneStartTime = (sceneId: number) => {
    if (!videoRef.current) return;
    const { scenes } = currentState;

    const sceneIndex = scenes.findIndex(s => s.id === sceneId);
    if (sceneIndex <= 0) return;

    const prevScene = scenes[sceneIndex - 1];
    const currentScene = scenes[sceneIndex];

    if (currentScene.isLocked) return;

    const currentTime = videoRef.current.currentTime;

    if (currentTime >= currentScene.endTime) {
      alert("Invalid start time. The new time must be before the current scene's end.");
      return;
    }
    if (prevScene.isLocked && currentTime < prevScene.endTime) {
      alert("Invalid start time. Cannot overlap with a locked scene.");
      return;
    }
    if (!prevScene.isLocked && currentTime <= prevScene.startTime) {
      alert("Invalid start time. The new time must be after the previous scene's start.");
      return;
    }

    setState(prev => {
        const newScenes = JSON.parse(JSON.stringify(prev.scenes));
        if (!prevScene.isLocked) {
          newScenes[sceneIndex - 1].endTime = currentTime;
          newScenes[sceneIndex - 1].isEndManuallySet = true;
        }
        newScenes[sceneIndex].startTime = currentTime;
        newScenes[sceneIndex].isStartManuallySet = true;
        return { ...prev, scenes: newScenes };
    });
    showUpdateConfirmation(sceneId, 'start');
  };

  const handleSetSceneEndTime = (sceneId: number) => {
      if (!videoRef.current) return;
      const { scenes } = currentState;

      const sceneIndex = scenes.findIndex(s => s.id === sceneId);
      if (sceneIndex < 0 || sceneIndex === scenes.length - 1) return;

      const currentScene = scenes[sceneIndex];
      const nextScene = scenes[sceneIndex + 1];

      if (currentScene.isLocked) return;

      const currentTime = videoRef.current.currentTime;

      if (currentTime <= currentScene.startTime) {
          alert("Invalid end time. The new time must be after the current scene's start.");
          return;
      }
      if (nextScene.isLocked && currentTime > nextScene.startTime) {
        alert("Invalid end time. Cannot overlap with a locked scene.");
        return;
      }
      if (!nextScene.isLocked && currentTime >= nextScene.endTime) {
          alert("Invalid end time. The new time must be before the next scene's end.");
          return;
      }

      setState(prev => {
          const newScenes = JSON.parse(JSON.stringify(prev.scenes));
          if (!nextScene.isLocked) {
            newScenes[sceneIndex + 1].startTime = currentTime;
            newScenes[sceneIndex + 1].isStartManuallySet = true;
          }
          newScenes[sceneIndex].endTime = currentTime;
          newScenes[sceneIndex].isEndManuallySet = true;
          return { ...prev, scenes: newScenes };
      });
      showUpdateConfirmation(sceneId, 'end');
  };

  const handleSaveScenes = () => {
    if (currentState.scenes.length === 0) return;

    const dataToSave: SavedScenesData = {
        metadata: {
            version: "1.1.0", // Image saving version
            videoFileName: videoFile?.name || "unknown",
            detectionThreshold: detectionThreshold,
            processDate: new Date().toISOString(),
        },
        scenes: currentState.scenes,
    };

    const sceneData = JSON.stringify(dataToSave, null, 2);
    const blob = new Blob([sceneData], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    
    const sceneCount = currentState.scenes.length;
    const baseName = videoFile?.name.split('.')[0] || 'video';
    a.download = `${baseName}-TI${detectionThreshold}-CI${sceneCount}-scenes.json`;
    
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSceneFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
        try {
            const content = event.target?.result as string;
            const loadedData = JSON.parse(content);
            
            let loadedScenes: Scene[];

            if (loadedData.metadata && Array.isArray(loadedData.scenes)) {
                loadedScenes = loadedData.scenes;
                if (typeof loadedData.metadata.detectionThreshold === 'number') {
                    setDetectionThreshold(loadedData.metadata.detectionThreshold);
                }
            } else if (Array.isArray(loadedData)) {
                loadedScenes = loadedData;
            } else {
                throw new Error('Invalid format');
            }

            if (loadedScenes.every(s => 'id' in s && 'startTime' in s && 'endTime' in s)) {
                setState(prev => ({...prev, scenes: loadedScenes}));
            } else {
                alert('Invalid scene data within the file.');
            }
        } catch (error) {
            alert('Error parsing scene file. It might be corrupted or in an unknown format.');
            console.error(error);
        }
    };
    reader.readAsText(file);
    if (loadScenesInputRef.current) {
        loadScenesInputRef.current.value = '';
    }
  };

  const seekToAndCapture = useCallback(async (time: number) => {
    return new Promise<string>((resolve, reject) => {
        const video = videoRef.current;
        if (!video) return reject("No video element");

        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject("No canvas context");
        
        const originalTime = video.currentTime;
        video.currentTime = time;
        
        const onSeeked = () => {
            video.removeEventListener('seeked', onSeeked);
            requestAnimationFrame(() => {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                // No need to restore original time here as this is for capture
                resolve(canvas.toDataURL('image/jpeg', 0.85));
            });
        };
        video.addEventListener('seeked', onSeeked);
    });
}, []);

  const handleToggleSceneExpansion = async (sceneId: number) => {
    const newExpandedIds = new Set(expandedSceneIds);
    const isCurrentlyExpanded = newExpandedIds.has(sceneId);

    if (isCurrentlyExpanded) {
      newExpandedIds.delete(sceneId);
      setExpandedSceneIds(newExpandedIds);
      return;
    }
    
    // Expand first, then load data if needed
    newExpandedIds.add(sceneId);
    setExpandedSceneIds(newExpandedIds);
    
    const scene = currentState.scenes.find(s => s.id === sceneId);
    if (!scene || !videoRef.current) return;

    // If frames are already loaded, we're done.
    if (scene.startFrameThumbnail && scene.endFrameThumbnail) {
        return;
    }
    
    setCapturingSceneId(sceneId);

    // Only capture what's missing.
    const startFramePromise = scene.startFrameThumbnail 
        ? Promise.resolve(scene.startFrameThumbnail) 
        : seekToAndCapture(scene.startTime);

    let endTimeForCapture = scene.endTime;
    if (videoRef.current && scene.endTime >= videoRef.current.duration) {
      // To capture the very last frame, seek to slightly before the end.
      endTimeForCapture = Math.max(0, videoRef.current.duration - 0.1);
    }

    const endFramePromise = scene.endFrameThumbnail
        ? Promise.resolve(scene.endFrameThumbnail)
        : seekToAndCapture(endTimeForCapture);
    
    const [startFrame, endFrame] = await Promise.all([startFramePromise, endFramePromise]);
    
    setState(prev => ({
        ...prev,
        scenes: prev.scenes.map(s => 
            s.id === sceneId 
            ? { ...s, startFrameThumbnail: startFrame, endFrameThumbnail: endFrame } 
            : s
        )
    }));
    setCapturingSceneId(null);
  };

  const handleAdjustFrame = async (sceneId: number, frameType: 'start' | 'end', frameCount: number) => {
    if (!videoRef.current) return;
    const { scenes } = currentState;
    
    const sceneIndex = scenes.findIndex(s => s.id === sceneId);
    if (sceneIndex === -1) return;

    const currentScene = scenes[sceneIndex];
    if (currentScene.isLocked) return;

    setIsAdjustingFrame(true);

    const FRAME_RATE = 30; // A reasonable assumption
    const frameDuration = 1 / FRAME_RATE;
    
    const timeAdjustment = frameCount * frameDuration;
    let newTime;

    if (frameType === 'start') {
        const prevScene = sceneIndex > 0 ? scenes[sceneIndex - 1] : null;
        newTime = currentScene.startTime + timeAdjustment;

        if (newTime < 0 || newTime >= currentScene.endTime || (prevScene && !prevScene.isLocked && newTime <= prevScene.startTime) || (prevScene && prevScene.isLocked && newTime < prevScene.endTime)) {
            setIsAdjustingFrame(false);
            return;
        }
        
        const newStartThumbnail = await seekToAndCapture(newTime);
        
        setState(prev => ({
            ...prev,
            scenes: prev.scenes.map((s, i) => {
                if (i === sceneIndex) return {...s, startTime: newTime, isStartManuallySet: true, startFrameThumbnail: newStartThumbnail};
                if (i === sceneIndex - 1 && !s.isLocked) return {...s, endTime: newTime, isEndManuallySet: true, endFrameThumbnail: newStartThumbnail};
                return s;
            })
        }));

    } else { // 'end'
        const nextScene = sceneIndex < scenes.length - 1 ? scenes[sceneIndex + 1] : null;
        newTime = currentScene.endTime + timeAdjustment;

        if (newTime > videoRef.current.duration || newTime <= currentScene.startTime || (nextScene && !nextScene.isLocked && newTime >= nextScene.endTime) || (nextScene && nextScene.isLocked && newTime > nextScene.startTime)) {
            setIsAdjustingFrame(false);
            return;
        }

        let timeForCapture = newTime;
        if (videoRef.current && newTime >= videoRef.current.duration) {
            newTime = videoRef.current.duration; // Clamp the time value itself
            timeForCapture = Math.max(0, newTime - 0.1); // Use a slightly earlier time for the actual capture
        }
        const newEndThumbnail = await seekToAndCapture(timeForCapture);

        setState(prev => ({
            ...prev,
            scenes: prev.scenes.map((s, i) => {
                if (i === sceneIndex) return {...s, endTime: newTime, isEndManuallySet: true, endFrameThumbnail: newEndThumbnail};
                if (i === sceneIndex + 1 && !s.isLocked) return {...s, startTime: newTime, isStartManuallySet: true, startFrameThumbnail: newEndThumbnail};
                return s;
            })
        }));
    }

    setIsAdjustingFrame(false);
  };

  const handleAnalyzeScene = async (sceneId: number) => {
    const scene = currentState.scenes.find(s => s.id === sceneId);
    if (!scene || !scene.startFrameThumbnail || !scene.endFrameThumbnail) return;

    setAnalyzingSceneId(sceneId);
    try {
      logApiCall('image');
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
      
      const startImagePart = {
        inlineData: {
          mimeType: 'image/jpeg',
          data: scene.startFrameThumbnail.split(',')[1],
        },
      };
      const endImagePart = {
        inlineData: {
          mimeType: 'image/jpeg',
          data: scene.endFrameThumbnail.split(',')[1],
        },
      };

      const textPart = { text: sceneAnalysisPrompt };

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: { parts: [startImagePart, endImagePart, textPart] },
        config: {
          responseMimeType: "application/json",
        },
      });

      let analysisObject: SceneAnalysis;
      try {
        const rawJson = response.text
          .replace(/```json/g, '')
          .replace(/```/g, '')
          .trim();
        analysisObject = JSON.parse(rawJson);
        
        if (!analysisObject.sceneAnalysis?.elementAnalysis) {
          throw new Error("Parsed JSON does not match expected schema.");
        }
      } catch (e) {
        console.error("Failed to parse JSON response from AI:", e);
        console.error("Raw response:", response.text);
        const errorAnalysis = { sceneAnalysis: { error: `Error: Could not parse AI response as JSON.\n\nRaw response:\n${response.text}` } };
        analysisObject = errorAnalysis as any;
      }
      
      setState(prev => ({
          ...prev,
          scenes: prev.scenes.map(s => {
            if (s.id === sceneId) {
              const newAnalyses = [...(s.analyses || [])];
              newAnalyses.push(analysisObject);
              return { ...s, analyses: newAnalyses, currentAnalysisIndex: newAnalyses.length - 1 };
            }
            return s;
        })
      }));
    } catch (error) {
      console.error("Error analyzing scene:", error);
      alert("Failed to analyze scene. Please check the console for details.");
    } finally {
      setAnalyzingSceneId(null);
    }
  };

  const handleCleanFrame = async (sceneId: number, frameType: 'start' | 'end') => {
    const scene = currentState.scenes.find(s => s.id === sceneId);
    if (!scene) return;

    const frameToClean = frameType === 'start' ? scene.startFrameThumbnail : scene.endFrameThumbnail;
    if (!frameToClean) return;

    setCleaningFrameInfo({ sceneId, type: frameType });
    try {
      logApiCall('image');
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });

      const imagePart = {
        inlineData: {
          mimeType: 'image/jpeg',
          data: frameToClean.split(',')[1],
        },
      };
      const textPart = {
        text: "In this image, identify the main subjects (people, prominent objects) and remove them. Intelligently fill in the background where the subjects were removed, maintaining a natural and coherent appearance. Output only the modified image."
      };
      
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: { parts: [imagePart, textPart] },
        config: {
            responseModalities: [Modality.IMAGE],
        },
      });

      for (const part of response.candidates[0].content.parts) {
        if (part.inlineData) {
          const base64ImageBytes = part.inlineData.data;
          const imageUrl = `data:image/png;base64,${base64ImageBytes}`;

          setState(prev => ({
              ...prev,
              scenes: prev.scenes.map(s => {
                if (s.id === sceneId) {
                  if (frameType === 'start') {
                    const newThumbnails = [...(s.cleanedStartFrameThumbnails || [])];
                    newThumbnails.push(imageUrl);
                    return { ...s, cleanedStartFrameThumbnails: newThumbnails, currentCleanedStartFrameIndex: newThumbnails.length - 1 };
                  } else {
                    const newThumbnails = [...(s.cleanedEndFrameThumbnails || [])];
                    newThumbnails.push(imageUrl);
                    return { ...s, cleanedEndFrameThumbnails: newThumbnails, currentCleanedEndFrameIndex: newThumbnails.length - 1 };
                  }
                }
                return s;
            })
          }));
          break;
        }
      }
    } catch (error) {
      console.error("Error cleaning frame:", error);
      alert("Failed to clean frame. Please check the console for details.");
    } finally {
      setCleaningFrameInfo(null);
    }
  };

  const handleNavigateAnalysis = (sceneId: number, direction: 'prev' | 'next') => {
    setState(prev => ({...prev, scenes: prev.scenes.map(s => {
      if (s.id === sceneId && s.analyses) {
        const currentIndex = s.currentAnalysisIndex ?? 0;
        const newIndex = direction === 'next'
          ? (currentIndex + 1) % s.analyses.length
          : (currentIndex - 1 + s.analyses.length) % s.analyses.length;
        return { ...s, currentAnalysisIndex: newIndex };
      }
      return s;
    })}));
  };

  const handleDeleteAnalysis = (sceneId: number) => {
    setState(prev => ({...prev, scenes: prev.scenes.map(s => {
      if (s.id === sceneId && s.analyses) {
        const currentIndex = s.currentAnalysisIndex ?? 0;
        const newAnalyses = s.analyses.filter((_, i) => i !== currentIndex);
        if (newAnalyses.length === 0) {
          const { analyses, currentAnalysisIndex, ...rest } = s;
          return { ...rest };
        }
        const newIndex = Math.max(0, currentIndex - 1);
        return { ...s, analyses: newAnalyses, currentAnalysisIndex: newIndex };
      }
      return s;
    })}));
  };

  const handleNavigateCleanedFrame = (sceneId: number, frameType: 'start' | 'end', direction: 'prev' | 'next') => {
    setState(prev => ({ ...prev, scenes: prev.scenes.map(s => {
      if (s.id === sceneId) {
        if (frameType === 'start' && s.cleanedStartFrameThumbnails) {
          const currentIndex = s.currentCleanedStartFrameIndex ?? 0;
          const newIndex = direction === 'next'
            ? (currentIndex + 1) % s.cleanedStartFrameThumbnails.length
            : (currentIndex - 1 + s.cleanedStartFrameThumbnails.length) % s.cleanedStartFrameThumbnails.length;
          return { ...s, currentCleanedStartFrameIndex: newIndex };
        }
        if (frameType === 'end' && s.cleanedEndFrameThumbnails) {
          const currentIndex = s.currentCleanedEndFrameIndex ?? 0;
          const newIndex = direction === 'next'
            ? (currentIndex + 1) % s.cleanedEndFrameThumbnails.length
            : (currentIndex - 1 + s.cleanedEndFrameThumbnails.length) % s.cleanedEndFrameThumbnails.length;
          return { ...s, currentCleanedEndFrameIndex: newIndex };
        }
      }
      return s;
    })}));
  };

  const handleDeleteCleanedFrame = (sceneId: number, frameType: 'start' | 'end') => {
    setState(prev => ({...prev, scenes: prev.scenes.map(s => {
      if (s.id === sceneId) {
        if (frameType === 'start' && s.cleanedStartFrameThumbnails) {
          const currentIndex = s.currentCleanedStartFrameIndex ?? 0;
          const newThumbnails = s.cleanedStartFrameThumbnails.filter((_, i) => i !== currentIndex);
          if (newThumbnails.length === 0) {
             const { cleanedStartFrameThumbnails, currentCleanedStartFrameIndex, ...rest } = s;
             return { ...rest };
          }
          const newIndex = Math.max(0, currentIndex - 1);
          return { ...s, cleanedStartFrameThumbnails: newThumbnails, currentCleanedStartFrameIndex: newIndex };
        }
        if (frameType === 'end' && s.cleanedEndFrameThumbnails) {
          const currentIndex = s.currentCleanedEndFrameIndex ?? 0;
          const newThumbnails = s.cleanedEndFrameThumbnails.filter((_, i) => i !== currentIndex);
          if (newThumbnails.length === 0) {
            const { cleanedEndFrameThumbnails, currentCleanedEndFrameIndex, ...rest } = s;
            return { ...rest };
          }
          const newIndex = Math.max(0, currentIndex - 1);
          return { ...s, cleanedEndFrameThumbnails: newThumbnails, currentCleanedEndFrameIndex: newIndex };
        }
      }
      return s;
    })}));
  };

  const handleProcess = useCallback(async () => {
    if (!videoRef.current || !videoRef.current.duration || videoRef.current.duration === Infinity) {
        alert("Please wait for the video metadata to load.");
        return;
    }
    const startTime = Date.now();
    setGlobalLoadingState({ type: 'local', message: 'Detecting scenes... (0%)' });
    setState(prev => ({ ...prev, scenes: [] }));
    setExpandedSceneIds(new Set());

    cancelProcessingRef.current = false;
    isPausedRef.current = false;
    setIsProcessPaused(false);

    const video = videoRef.current;
    
    const canvas = document.createElement('canvas');
    const DOWNSCALE_WIDTH = 128;
    canvas.width = DOWNSCALE_WIDTH;
    canvas.height = DOWNSCALE_WIDTH * (video.videoHeight / video.videoWidth);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    if (!ctx) {
        alert("Could not create canvas context for processing.");
        setGlobalLoadingState({ type: null, message: null });
        return;
    }

    const seekTo = (time: number) => new Promise<void>((resolve, reject) => {
        if (!videoRef.current) return reject("No video element");
        const video = videoRef.current;
        video.currentTime = time;

        const onSeeked = () => {
            cleanup();
            requestAnimationFrame(() => resolve());
        };
        const onError = (e: Event) => {
            cleanup();
            reject(e);
        };
        const cleanup = () => {
            video.removeEventListener('seeked', onSeeked);
            video.removeEventListener('error', onError);
        };

        video.addEventListener('seeked', onSeeked);
        video.addEventListener('error', onError);
    });

    try {
        await seekTo(0);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        let previousSignature = getFrameSignature(ctx, canvas.width, canvas.height);
        let lastThumbnailUrl = canvas.toDataURL('image/jpeg', 0.8);
        let lastCutTime = 0;
        const detectedScenes: Scene[] = [];
        const FPS_TO_CHECK = 2;
        const timeStep = 1 / FPS_TO_CHECK;
        
        for (let time = timeStep; time < video.duration; time += timeStep) {
            // Pause loop
            while (isPausedRef.current) {
                const currentProgress = Math.round((time / video.duration) * 100);
                const elapsedSeconds = ((Date.now() - startTime) / 1000).toFixed(1);
                setGlobalLoadingState(prev => ({ ...prev, message: `Detecting scenes... (${currentProgress}%) [${elapsedSeconds}s] (Paused)` }));
                await new Promise(resolve => setTimeout(resolve, 200));
            }

            // Cancellation check
            if (cancelProcessingRef.current) {
                setState(prev => ({ ...prev, scenes: [] }));
                setGlobalLoadingState({ type: 'local', message: 'Scene detection cancelled.' });
                setTimeout(() => setGlobalLoadingState({ type: null, message: null }), 2500);
                return; // Exit function
            }
            
            await seekTo(time);

            if (!videoRef.current) break; // Video element gone
            ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
            const currentSignature = getFrameSignature(ctx, canvas.width, canvas.height);
            const diff = getFrameDiff(currentSignature, previousSignature);
            
            if (diff > detectionThreshold) {
                detectedScenes.push({
                    id: detectedScenes.length + 1,
                    startTime: lastCutTime,
                    endTime: time,
                    startFrameThumbnail: lastThumbnailUrl,
                });
                lastCutTime = time;
                lastThumbnailUrl = canvas.toDataURL('image/jpeg', 0.8);
            }
            previousSignature = currentSignature;

            const currentProgress = Math.round((time / video.duration) * 100);
            const elapsedSeconds = ((Date.now() - startTime) / 1000).toFixed(1);
            setGlobalLoadingState(prev => ({ ...prev, message: `Detecting scenes... (${currentProgress}%) [${elapsedSeconds}s]` }));
        }

        // Final check for cancellation before finalizing
        if (cancelProcessingRef.current) {
            setState(prev => ({ ...prev, scenes: [] }));
            setGlobalLoadingState({ type: 'local', message: 'Scene detection cancelled.' });
            setTimeout(() => setGlobalLoadingState({ type: null, message: null }), 2500);
            return;
        }

        // Add the last scene
        if (lastCutTime < video.duration) {
            detectedScenes.push({
                id: detectedScenes.length + 1,
                startTime: lastCutTime,
                endTime: video.duration,
                startFrameThumbnail: lastThumbnailUrl,
            });
        }
        
        // Populate end frame thumbnails
        for (let i = 0; i < detectedScenes.length - 1; i++) {
            detectedScenes[i].endFrameThumbnail = detectedScenes[i+1].startFrameThumbnail;
        }

        // Capture end frame for the very last scene
        if (detectedScenes.length > 0) {
            setGlobalLoadingState(prev => ({ ...prev, message: `Finalizing last scene...` }));
            const lastScene = detectedScenes[detectedScenes.length - 1];
            let timeForCapture = lastScene.endTime;
            if (video.duration > 0 && timeForCapture >= video.duration) {
                timeForCapture = Math.max(0, video.duration - 0.1);
            }
            await seekTo(timeForCapture);
            if (videoRef.current) {
                ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
                const lastEndThumbnail = canvas.toDataURL('image/jpeg', 0.8);
                detectedScenes[detectedScenes.length - 1].endFrameThumbnail = lastEndThumbnail;
            }
        }

        const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
        setGlobalLoadingState({ type: 'local', message: `Detected ${detectedScenes.length} scenes in ${totalTime}s.` });
        setState(prev => ({ ...prev, scenes: detectedScenes }));
        setTimeout(() => setGlobalLoadingState({ type: null, message: null }), 2500);

    } catch (e) {
        console.error("Error during scene detection:", e);
        setGlobalLoadingState({ type: 'local', message: 'An error occurred during detection.' });
        setTimeout(() => setGlobalLoadingState({ type: null, message: null }), 2500);
    }
  }, [detectionThreshold, setState]);

  const handleCancelProcess = () => {
    cancelProcessingRef.current = true;
  };

  const handlePauseProcess = () => {
    isPausedRef.current = !isPausedRef.current;
    setIsProcessPaused(isPausedRef.current);
  };
  
  const handleAnalyzeAudio = async () => {
    if (!audioFile) {
        alert("Please upload an audio file first.");
        return;
    }
    setGlobalLoadingState({ type: 'api', message: 'Analyzing audio...' });
    setState(prev => ({...prev, dialogueTrack: [], sfxTrack: [], musicTrack: [], audioAmbienceTrack: []}));

    try {
        logApiCall('audio');
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });

        const audioData = await audioFile.arrayBuffer();
        const base64Audio = btoa(new Uint8Array(audioData).reduce((data, byte) => data + String.fromCharCode(byte), ''));

        const audioPart = {
            inlineData: {
                mimeType: audioFile.type,
                data: base64Audio,
            },
        };

        const audioAnalysisPrompt = `You are a professional transcriber and sound designer. Your task is to analyze the provided audio file and produce a detailed script in a single JSON object. Identify all sound events and categorize them into 'dialogue', 'sfx' (sound effects), 'music', and 'ambience'. For each event, provide precise 'startTime' and 'endTime' in seconds.
- For 'dialogue', transcribe spoken words verbatim. Identify the speaker (e.g., "SPEAKER_A") and tone (e.g., "happy").
- For 'sfx', describe discrete sound effects (e.g., "[door slams shut]").
- For 'music', describe musical events and changes (e.g., "[suspenseful music fades in]").
- For 'ambience', describe continuous background sounds that establish the environment (e.g., "[wind blowing softly]", "[city traffic hums]").
Strictly adhere to the provided JSON schema. Do not add any extra text or explanations outside of the JSON object.`;

        const audioAnalysisSchema = {
            type: Type.OBJECT,
            properties: {
                dialogue: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            startTime: { type: Type.NUMBER, description: "Start time in seconds." },
                            endTime: { type: Type.NUMBER, description: "End time in seconds." },
                            speaker: { type: Type.STRING, description: "Speaker identifier." },
                            tone: { type: Type.STRING, description: "Emotional tone." },
                            text: { type: Type.STRING, description: "Verbatim transcription." },
                        },
                        required: ["startTime", "endTime", "speaker", "tone", "text"]
                    }
                },
                sfx: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            startTime: { type: Type.NUMBER, description: "Start time in seconds." },
                            endTime: { type: Type.NUMBER, description: "End time in seconds." },
                            description: { type: Type.STRING, description: "Sound effect description." },
                        },
                        required: ["startTime", "endTime", "description"]
                    }
                },
                music: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            startTime: { type: Type.NUMBER, description: "Start time in seconds." },
                            endTime: { type: Type.NUMBER, description: "End time in seconds." },
                            description: { type: Type.STRING, description: "Music event description." },
                        },
                        required: ["startTime", "endTime", "description"]
                    }
                },
                 ambience: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            startTime: { type: Type.NUMBER, description: "Start time in seconds." },
                            endTime: { type: Type.NUMBER, description: "End time in seconds." },
                            description: { type: Type.STRING, description: "Ambience description." },
                        },
                        required: ["startTime", "endTime", "description"]
                    }
                }
            }
        };

        const response = await ai.models.generateContent({
            model: 'gemini-2.5-pro',
            contents: [{ parts: [audioPart, { text: audioAnalysisPrompt }] }],
            config: {
                responseMimeType: "application/json",
                responseSchema: audioAnalysisSchema,
            },
        });

        const analysisResult = JSON.parse(response.text) as AudioAnalysis;
        
        let idCounter = 1;
        const newTracks: Partial<UndoableState> = {};
        
        if (analysisResult.dialogue) {
            newTracks.dialogueTrack = analysisResult.dialogue.map(e => ({
                id: idCounter++,
                startTime: e.startTime,
                endTime: e.endTime,
                text: `${e.speaker} (${e.tone}): ${e.text}`
            }));
        }
        if (analysisResult.sfx) {
            newTracks.sfxTrack = analysisResult.sfx.map(e => ({
                id: idCounter++,
                startTime: e.startTime,
                endTime: e.endTime,
                text: e.description
            }));
        }
        if (analysisResult.music) {
            newTracks.musicTrack = analysisResult.music.map(e => ({
                id: idCounter++,
                startTime: e.startTime,
                endTime: e.endTime,
                text: e.description
            }));
        }
        if (analysisResult.ambience) {
            newTracks.audioAmbienceTrack = analysisResult.ambience.map(e => ({
                id: idCounter++,
                startTime: e.startTime,
                endTime: e.endTime,
                text: e.description
            }));
        }
        
        setState(prev => ({...prev, ...newTracks}));

    } catch (error) {
        console.error("Error analyzing audio:", error);
        alert("Failed to analyze audio and create script. Check the console for details.");
    } finally {
        setGlobalLoadingState({ type: null, message: null });
    }
  };

  const handleGenerateSubtitlesFromScenes = async () => {
    if (currentState.scenes.length === 0) {
        alert("Please detect scenes first before generating subtitles from them.");
        return;
    }
    setGlobalLoadingState({ type: 'api', message: 'Generating ambience... (0%)' });
    setState(prev => ({ ...prev, videoAmbienceTrack: [] }));

    try {
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
        const generatedSubtitles: Subtitle[] = [];
        
        const delayBetweenRequests = 4100;

        for (let i = 0; i < currentState.scenes.length; i++) {
            const scene = currentState.scenes[i];
            const currentProgress = Math.round(((i + 1) / currentState.scenes.length) * 100);
            setGlobalLoadingState(prev => ({ ...prev, message: `Generating ambience... (${currentProgress}%)` }));
            
            if (!scene.startFrameThumbnail) continue;
            
            logApiCall('image');
            const imagePart = {
                inlineData: {
                    mimeType: 'image/jpeg',
                    data: scene.startFrameThumbnail.split(',')[1],
                },
            };
            const textPart = { text: "Based on this single image from a video scene, describe the potential soundscape. What sounds would you expect to hear? Describe it concisely inside brackets, like an accessibility subtitle. For example: [Dramatic music swells] or [Wind howls softly]." };
            
            const response = await ai.models.generateContent({
                model: 'gemini-2.5-flash',
                contents: { parts: [imagePart, textPart] },
            });
            
            generatedSubtitles.push({
                id: scene.id,
                startTime: scene.startTime,
                endTime: scene.endTime,
                text: response.text.trim(),
            });

            if (i < currentState.scenes.length - 1) {
                await new Promise(resolve => setTimeout(resolve, delayBetweenRequests));
            }
        }
        setState(prev => ({ ...prev, videoAmbienceTrack: generatedSubtitles }));
    } catch (error) {
        console.error("Error generating subtitles from scenes:", error);
        let errorMessage = "Failed to generate subtitles from scenes. Check the console for details.";
        if (error instanceof Error && (error.message.includes('429') || /resource.*exhausted/i.test(error.message))) {
            errorMessage = "Rate limit exceeded: Too many requests were sent to the AI in a short period. The process has been stopped. Please wait a moment and try again.";
        }
        alert(errorMessage);
    } finally {
        setGlobalLoadingState({ type: null, message: null });
    }
  };

  const handleSaveSubtitles = () => {
    const dataToSave = {
      dialogueTrack: currentState.dialogueTrack,
      sfxTrack: currentState.sfxTrack,
      musicTrack: currentState.musicTrack,
      audioAmbienceTrack: currentState.audioAmbienceTrack,
      videoAmbienceTrack: currentState.videoAmbienceTrack
    };
    const data = JSON.stringify(dataToSave, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${videoFile?.name.split('.')[0] || 'video'}-audio-tracks.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSubtitleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
        try {
            const content = event.target?.result as string;
            const loadedData = JSON.parse(content);
            setState(prev => ({
                ...prev,
                dialogueTrack: loadedData.dialogueTrack || [],
                sfxTrack: loadedData.sfxTrack || [],
                musicTrack: loadedData.musicTrack || [],
                audioAmbienceTrack: loadedData.audioAmbienceTrack || [],
                videoAmbienceTrack: loadedData.videoAmbienceTrack || [],
            }));
        } catch (error) {
            alert('Error parsing audio tracks file.');
            console.error(error);
        }
    };
    reader.readAsText(file);
    if (loadSubtitlesInputRef.current) {
      loadSubtitlesInputRef.current.value = '';
    }
  };

  const handleTranslateDialogue = async () => {
    if (currentState.dialogueTrack.length === 0) {
        alert("No dialogue to translate.");
        return;
    }
    setGlobalLoadingState({ type: 'api', message: 'Translating dialogue...' });

    try {
        logApiCall('text');
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });

        const subtitlesJson = JSON.stringify(currentState.dialogueTrack);
        const translationPrompt = `Translate the 'text' field of each object in the following JSON array to English. Return the entire JSON array with only the 'text' fields translated, keeping all other fields (id, startTime, endTime) identical. Do not add any extra text, explanations, or markdown formatting outside of the JSON array itself.`;
        
        const subtitleSchema = {
            type: Type.OBJECT,
            properties: {
                id: { type: Type.INTEGER },
                startTime: { type: Type.NUMBER },
                endTime: { type: Type.NUMBER },
                text: { type: Type.STRING },
            },
            required: ["id", "startTime", "endTime", "text"],
        };

        const responseSchema = {
            type: Type.ARRAY,
            items: subtitleSchema,
        };

        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: [{ parts: [{ text: translationPrompt }, { text: subtitlesJson }] }],
            config: {
                responseMimeType: "application/json",
                responseSchema: responseSchema,
            },
        });

        const translatedSubtitles = JSON.parse(response.text) as Subtitle[];
        setState(prev => ({ ...prev, dialogueTrack: translatedSubtitles }));

    } catch (error) {
        console.error("Error translating speech:", error);
        alert("Failed to translate speech subtitles. Check the console for details.");
    } finally {
        setGlobalLoadingState({ type: null, message: null });
    }
};
  
  const handleExportProject = () => {
    if (!videoFile || !videoRef.current) {
      alert("Please upload a video first.");
      return;
    }

    const videoMetadata: VideoFileMetadata = {
      name: videoFile.name,
      size: videoFile.size,
      type: videoFile.type,
      duration: videoRef.current.duration,
    };

    const projectData: ProjectData = {
      version: "3.2.0", // Positioning settings version
      videoFileMetadata: videoMetadata,
      ...currentState
    };

    const dataStr = JSON.stringify(projectData, null, 2);
    const blob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${videoFile.name.split('.')[0]}-project.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportReport = () => {
    if (!videoFile || !videoRef.current || currentState.scenes.length === 0) {
      alert("Please upload a video and process scenes first.");
      return;
    }

    const videoMetadata = {
      name: videoFile.name,
      size: videoFile.size,
      type: videoFile.type,
      duration: videoRef.current.duration,
    };

    const FRAME_RATE = 30;
    const { scenes, globalCharacters, globalEnvironments, globalObjects } = currentState;

    const getCharacterInfo = (mapping: { characterId: string; aspectId: string } | undefined) => {
      if (!mapping) return { name: 'N/A', aspect: 'N/A' };
      const char = globalCharacters.find(c => c.id === mapping.characterId);
      const aspect = char?.aspects.find(a => a.id === mapping.aspectId);
      return { name: char?.name || 'Unknown', aspect: aspect?.name || 'Unknown' };
    };

    const getEnvironmentInfo = (mapping: { environmentId: string; stateId: string } | undefined) => {
        if (!mapping) return 'N/A';
        const env = globalEnvironments.find(e => e.id === mapping.environmentId);
        const state = env?.states.find(s => s.id === mapping.stateId);
        return `${env?.name || 'Unknown'} (${state?.name || 'Unknown'})`;
    };
    
    const getObjectInfo = (mapping: { objectId: string; variantId: string } | undefined) => {
        if (!mapping) return { name: 'N/A', variant: 'N/A' };
        const obj = globalObjects.find(o => o.id === mapping.objectId);
        const variant = obj?.variants.find(v => v.id === mapping.variantId);
        return { name: obj?.name || 'Unknown', variant: variant?.name || 'Unknown' };
    };

    let reportHtml = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Scene Analysis Report: ${videoMetadata.name}</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <style>
    body { font-family: sans-serif; }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .no-print { display: none; }
    }
    .break-after { page-break-after: always; }
  </style>
</head>
<body class="bg-gray-100 text-gray-800">
  <div class="container mx-auto p-8">
    <header class="mb-8 border-b pb-4">
      <h1 class="text-4xl font-bold">Scene Analysis Report</h1>
      <h2 class="text-2xl text-gray-600">${videoMetadata.name}</h2>
    </header>

    <section class="mb-8 bg-white p-6 rounded-lg shadow">
      <h3 class="text-xl font-semibold mb-4">Video Information</h3>
      <div class="grid grid-cols-2 gap-4">
        <div><strong class="text-gray-600">File Name:</strong> ${videoMetadata.name}</div>
        <div><strong class="text-gray-600">File Size:</strong> ${(videoMetadata.size / 1024 / 1024).toFixed(2)} MB</div>
        <div><strong class="text-gray-600">File Type:</strong> ${videoMetadata.type}</div>
        <div><strong class="text-gray-600">Duration:</strong> ${videoMetadata.duration.toFixed(2)}s</div>
      </div>
    </section>

    <main>
      <h2 class="text-3xl font-bold mb-6">Scene Breakdown</h2>
`;

    scenes.forEach((scene, index) => {
      const duration = scene.endTime - scene.startTime;
      const frameCount = Math.round(duration * FRAME_RATE);
      const currentAnalysis = scene.analyses && scene.analyses.length > 0 ? scene.analyses[scene.currentAnalysisIndex ?? 0] : null;

      reportHtml += `
      <div class="bg-white p-6 rounded-lg shadow mb-8 ${index < scenes.length - 1 ? 'break-after' : ''}">
        <h3 class="text-2xl font-bold text-cyan-700 border-b pb-2 mb-4">Scene ${scene.id}</h3>
        
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6 text-center">
          <div class="bg-gray-50 p-3 rounded"><strong class="block text-gray-500 text-sm">Start Time</strong> ${formatTimestamp(scene.startTime)}</div>
          <div class="bg-gray-50 p-3 rounded"><strong class="block text-gray-500 text-sm">End Time</strong> ${formatTimestamp(scene.endTime)}</div>
          <div class="bg-gray-50 p-3 rounded"><strong class="block text-gray-500 text-sm">Duration</strong> ${duration.toFixed(2)}s</div>
          <div class="bg-gray-50 p-3 rounded"><strong class="block text-gray-500 text-sm">Frames</strong> ~${frameCount}</div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          <div>
            <h4 class="font-semibold mb-2">Start Frame</h4>
            <img src="${scene.startFrameThumbnail || ''}" class="w-full rounded-md shadow-md mb-2">
            ${scene.cleanedStartFrameThumbnails ? `<h5 class="text-sm font-semibold mt-4 mb-2">Cleaned Start Frame</h5><img src="${scene.cleanedStartFrameThumbnails[scene.currentCleanedStartFrameIndex ?? 0]}" class="w-full rounded-md shadow-md">` : ''}
          </div>
          <div>
            <h4 class="font-semibold mb-2">End Frame</h4>
            <img src="${scene.endFrameThumbnail || ''}" class="w-full rounded-md shadow-md mb-2">
            ${scene.cleanedEndFrameThumbnails ? `<h5 class="text-sm font-semibold mt-4 mb-2">Cleaned End Frame</h5><img src="${scene.cleanedEndFrameThumbnails[scene.currentCleanedEndFrameIndex ?? 0]}" class="w-full rounded-md shadow-md">` : ''}
          </div>
        </div>
      `;

      if (currentAnalysis || scene.cameraMovementOverride) {
        reportHtml += `<h4 class="text-lg font-semibold mb-3 mt-6 border-t pt-4">Management Data</h4>`;

        const detectedMovement = currentAnalysis?.sceneAnalysis?.generalAnalysis?.cameraMovement;
        if (detectedMovement || scene.cameraMovementOverride) {
            reportHtml += `
            <div class="mb-4">
              <h5 class="font-semibold text-gray-700">Camera Movement</h5>
              <div class="bg-gray-50 p-3 rounded-md mt-1">
                <p><strong class="text-sm text-gray-500">AI Detected:</strong> ${detectedMovement || 'N/A'}</p>
                <p><strong class="text-sm text-gray-500">Manual Override:</strong> ${scene.cameraMovementOverride || 'None'}</p>
              </div>
            </div>
            `;
        }

        const backgroundDescription = currentAnalysis?.sceneAnalysis?.elementAnalysis?.background?.description;
        if (backgroundDescription || scene.environmentMapping) {
            reportHtml += `
            <div class="mb-4">
              <h5 class="font-semibold text-gray-700">Environment</h5>
              <div class="bg-gray-50 p-3 rounded-md mt-1">
                <p><strong class="text-sm text-gray-500">AI Description:</strong> ${backgroundDescription ? `"${backgroundDescription}"` : 'N/A'}</p>
                <p><strong class="text-sm text-gray-500">Assigned Global:</strong> ${getEnvironmentInfo(scene.environmentMapping)}</p>
              </div>
            </div>
            `;
        }

        const detectedCharacters = currentAnalysis?.sceneAnalysis?.elementAnalysis?.characters;
        if (detectedCharacters && detectedCharacters.length > 0) {
            reportHtml += `
            <div class="mb-4">
                <h5 class="font-semibold text-gray-700">Characters</h5>
                <div class="overflow-x-auto mt-1">
                <table class="w-full text-left text-sm">
                    <thead class="bg-gray-100">
                    <tr>
                        <th class="p-2">Detected ID</th>
                        <th class="p-2">AI Description</th>
                        <th class="p-2">Assigned Global Character</th>
                        <th class="p-2">Assigned Aspect</th>
                    </tr>
                    </thead>
                    <tbody class="divide-y">
            `;
            detectedCharacters.forEach(char => {
                const assignment = getCharacterInfo(scene.characterMappings?.[char.character_id]);
                reportHtml += `
                    <tr class="bg-white hover:bg-gray-50">
                        <td class="p-2 font-mono">${char.character_id}</td>
                        <td class="p-2">${char.description}</td>
                        <td class="p-2 font-semibold">${assignment.name}</td>
                        <td class="p-2">${assignment.aspect}</td>
                    </tr>
                `;
            });
            reportHtml += `
                    </tbody>
                </table>
                </div>
            </div>
            `;
        }

        const detectedObjects = currentAnalysis?.sceneAnalysis?.elementAnalysis?.keyObjects;
        if (detectedObjects && detectedObjects.length > 0) {
             reportHtml += `
            <div class="mb-4">
                <h5 class="font-semibold text-gray-700">Key Objects</h5>
                <div class="overflow-x-auto mt-1">
                <table class="w-full text-left text-sm">
                    <thead class="bg-gray-100">
                    <tr>
                        <th class="p-2">Detected ID</th>
                        <th class="p-2">AI Description</th>
                        <th class="p-2">Assigned Global Object</th>
                        <th class="p-2">Assigned Variant</th>
                    </tr>
                    </thead>
                    <tbody class="divide-y">
            `;
            detectedObjects.forEach(obj => {
                const assignment = getObjectInfo(scene.objectMappings?.[obj.object_id]);
                reportHtml += `
                    <tr class="bg-white hover:bg-gray-50">
                        <td class="p-2 font-mono">${obj.object_id}</td>
                        <td class="p-2">${obj.description}</td>
                        <td class="p-2 font-semibold">${assignment.name}</td>
                        <td class="p-2">${assignment.variant}</td>
                    </tr>
                `;
            });
            reportHtml += `
                    </tbody>
                </table>
                </div>
            </div>
            `;
        }
      }

      reportHtml += `</div>`;
    });

    reportHtml += `
    </main>
  </div>
</body>
</html>
    `;

    const blob = new Blob([reportHtml], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${videoFile.name.split('.')[0]}-report.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportProjectSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const projectData = JSON.parse(content) as any;
        
        if (projectData.videoFileMetadata && Array.isArray(projectData.scenes)) {
          resetProjectState();
          
          const migratedScenes = projectData.scenes.map((s: any) => {
              const newScene = { ...s };
              // Migration for characterMappings from string to object
              if (s.characterMappings) {
                const newMappings: { [key: string]: { characterId: string; aspectId: string } } = {};
                for (const key in s.characterMappings) {
                    if (typeof s.characterMappings[key] === 'string') {
                        const charId = s.characterMappings[key];
                        const character = projectData.globalCharacters?.find((gc: GlobalCharacter) => gc.id === charId);
                        const aspectId = character?.aspects[0]?.id; // Default to first aspect
                        if (charId && aspectId) {
                          newMappings[key] = { characterId: charId, aspectId };
                        }
                    } else {
                       newMappings[key] = s.characterMappings[key];
                    }
                }
                newScene.characterMappings = newMappings;
              }

              // Migrate string analysis to object
              if (s.analysis && !s.analyses) {
                  try {
                    newScene.analyses = [JSON.parse(s.analysis)];
                  } catch {
                    newScene.analyses = [{ sceneAnalysis: { error: `Could not parse old analysis string.` } }];
                  }
                  newScene.currentAnalysisIndex = 0;
                  delete newScene.analysis;
              } else if (s.analyses && s.analyses.length > 0 && typeof s.analyses[0] === 'string') {
                  newScene.analyses = s.analyses.map((analysisString: string) => {
                      try {
                          return JSON.parse(analysisString);
                      } catch {
                          return { sceneAnalysis: { error: "Failed to parse old analysis string.", analysis: analysisString } };
                      }
                  });
              }
              
              if (s.cleanedStartFrameThumbnail && !s.cleanedStartFrameThumbnails) {
                  newScene.cleanedStartFrameThumbnails = [s.cleanedStartFrameThumbnail];
                  newScene.currentCleanedStartFrameIndex = 0;
                  delete newScene.cleanedStartFrameThumbnail;
              }
              if (s.cleanedEndFrameThumbnail && !s.cleanedEndFrameThumbnails) {
                  newScene.cleanedEndFrameThumbnails = [s.cleanedEndFrameThumbnail];
                  newScene.currentCleanedEndFrameIndex = 0;
                  delete newScene.cleanedEndFrameThumbnail;
              }
              return newScene;
          });

          // Merge loaded appearance settings with defaults to ensure new fields are present
          const loadedAppearance = projectData.subtitleAppearance || {};
          const finalAppearance = {
            ...defaultSubtitleAppearance,
            ...loadedAppearance,
            trackSettings: {
                ...defaultSubtitleAppearance.trackSettings,
                ...(loadedAppearance.trackSettings || {})
            }
          };
          
          const loadedState: UndoableState = {
            scenes: migratedScenes as Scene[],
            dialogueTrack: projectData.dialogueTrack || projectData.originalSubtitles || [],
            sfxTrack: projectData.sfxTrack || [],
            musicTrack: projectData.musicTrack || [],
            audioAmbienceTrack: projectData.audioAmbienceTrack || [],
            videoAmbienceTrack: projectData.videoAmbienceTrack || projectData.adaptedSubtitles || [],
            globalCharacters: projectData.globalCharacters || [],
            globalEnvironments: projectData.globalEnvironments || [],
            globalObjects: projectData.globalObjects || [],
            subtitleAppearance: finalAppearance,
          };
          setHistoryState({ history: [loadedState], index: 0 });
          setProjectVideoName(projectData.videoFileMetadata.name);
        } else {
          alert("Invalid project file format.");
        }
      } catch (error) {
        alert("Error parsing project file.");
        console.error(error);
      }
    };
    reader.readAsText(file);
    if (importProjectInputRef.current) {
      importProjectInputRef.current.value = '';
    }
  };

  const handleSaveGlobalCharacter = (character: GlobalCharacter) => {
    setState(prev => {
        const index = prev.globalCharacters.findIndex(c => c.id === character.id);
        if (index > -1) {
            const newChars = [...prev.globalCharacters];
            newChars[index] = character;
            return { ...prev, globalCharacters: newChars };
        } else {
            return { ...prev, globalCharacters: [...prev.globalCharacters, character] };
        }
    });
  };

  const handleDeleteGlobalCharacter = (characterId: string) => {
    if (confirm("Are you sure you want to delete this character? This will unassign it from all scenes and cannot be undone.")) {
        setState(prev => {
            const newGlobalCharacters = prev.globalCharacters.filter(c => c.id !== characterId);
            const newScenes = prev.scenes.map(scene => {
                if (scene.characterMappings) {
                    const newMappings = { ...scene.characterMappings };
                    Object.keys(newMappings).forEach(key => {
                        if (newMappings[key].characterId === characterId) {
                            delete newMappings[key];
                        }
                    });
                    return { ...scene, characterMappings: newMappings };
                }
                return scene;
            });
            return { ...prev, globalCharacters: newGlobalCharacters, scenes: newScenes };
        });
    }
  };
  
  const handleAnalyzeAspectDescription = async (characterId: string, aspectId: string) => {
    const character = currentState.globalCharacters.find(c => c.id === characterId);
    const aspect = character?.aspects.find(a => a.id === aspectId);

    if (!aspect || aspect.referenceImages.length === 0) {
        alert("Please upload at least one reference image for this aspect before analyzing.");
        return;
    }

    try {
        logApiCall('image');
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
        
        const imageParts = aspect.referenceImages.map(base64Image => ({
            inlineData: {
                mimeType: base64Image.startsWith('data:image/png') ? 'image/png' : 'image/jpeg',
                data: base64Image.split(',')[1],
            },
        }));

        const textPart = { text: "Based on the provided image(s), write a detailed description of the character's appearance. Focus on clothing, physical features, hairstyle, and any notable accessories or equipment." };
        
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: { parts: [...imageParts, textPart] },
        });

        const newDescription = response.text;
        
        setState(prev => ({
            ...prev,
            globalCharacters: prev.globalCharacters.map(char => {
                if (char.id === characterId) {
                    const newAspects = char.aspects.map(asp => {
                        if (asp.id === aspectId) {
                            return { ...asp, description: newDescription };
                        }
                        return asp;
                    });
                    return { ...char, aspects: newAspects };
                }
                return char;
            })
        }));

    } catch (error) {
        console.error("Error analyzing aspect:", error);
        alert("Failed to generate aspect description. Check the console for details.");
    }
  };

  const handleAssignCharacterToScene = (sceneId: number, detectedCharacterId: string, globalCharacterId: string | null, aspectId: string | null) => {
    setState(prev => ({ ...prev, scenes: prev.scenes.map(s => {
        if (s.id === sceneId) {
            const newMappings = { ...(s.characterMappings || {}) };
            if (globalCharacterId && aspectId) {
                newMappings[detectedCharacterId] = { characterId: globalCharacterId, aspectId: aspectId };
            } else {
                delete newMappings[detectedCharacterId];
            }
            return { ...s, characterMappings: newMappings };
        }
        return s;
    })}));
  };

  const handleSaveGlobalEnvironment = (environment: GlobalEnvironment) => {
    setState(prev => {
      const index = prev.globalEnvironments.findIndex(e => e.id === environment.id);
      if (index > -1) {
        const newEnvs = [...prev.globalEnvironments];
        newEnvs[index] = environment;
        return { ...prev, globalEnvironments: newEnvs };
      } else {
        return { ...prev, globalEnvironments: [...prev.globalEnvironments, environment] };
      }
    });
  };

  const handleDeleteGlobalEnvironment = (environmentId: string) => {
    if (confirm("Are you sure you want to delete this environment? This will unassign it from all scenes and cannot be undone.")) {
      setState(prev => {
        const newGlobalEnvironments = prev.globalEnvironments.filter(e => e.id !== environmentId);
        const newScenes = prev.scenes.map(scene => {
            if (scene.environmentMapping?.environmentId === environmentId) {
                const { environmentMapping, ...rest } = scene;
                return rest;
            }
            return scene;
        });
        return { ...prev, globalEnvironments: newGlobalEnvironments, scenes: newScenes };
      });
    }
  };

  const handleAnalyzeEnvironmentStateDescription = async (environmentId: string, stateId: string) => {
    const environment = currentState.globalEnvironments.find(e => e.id === environmentId);
    const state = environment?.states.find(s => s.id === stateId);

    if (!state || state.referenceImages.length === 0) {
      alert("Please upload at least one reference image for this state before analyzing.");
      return;
    }
    
    try {
        logApiCall('image');
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
        
        const imageParts = state.referenceImages.map(base64Image => ({
            inlineData: {
                mimeType: base64Image.startsWith('data:image/png') ? 'image/png' : 'image/jpeg',
                data: base64Image.split(',')[1],
            },
        }));

        const textPart = { text: "Based on the provided image(s), write a detailed description of the environment. Focus on architecture, time of day, weather, flora, and overall atmosphere." };
        
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: { parts: [...imageParts, textPart] },
        });

        const newDescription = response.text;
        
        setState(prev => ({...prev, globalEnvironments: prev.globalEnvironments.map(env => {
            if (env.id === environmentId) {
                const newStates = env.states.map(st => {
                    if (st.id === stateId) {
                        return { ...st, description: newDescription };
                    }
                    return st;
                });
                return { ...env, states: newStates };
            }
            return env;
        })}));

    } catch (error) {
        console.error("Error analyzing environment state:", error);
        alert("Failed to generate state description. Check the console for details.");
    }
  };
  
  const handleAssignEnvironmentToScene = (sceneId: number, environmentId: string | null, stateId: string | null) => {
    setState(prev => ({...prev, scenes: prev.scenes.map(s => {
      if (s.id === sceneId) {
        if (environmentId && stateId) {
          return { ...s, environmentMapping: { environmentId, stateId } };
        } else {
          const { environmentMapping, ...rest } = s;
          return rest;
        }
      }
      return s;
    })}));
  };

  const handleSaveGlobalObject = (object: GlobalObject) => {
    setState(prev => {
      const index = prev.globalObjects.findIndex(o => o.id === object.id);
      if (index > -1) {
        const newObjs = [...prev.globalObjects];
        newObjs[index] = object;
        return { ...prev, globalObjects: newObjs };
      } else {
        return { ...prev, globalObjects: [...prev.globalObjects, object] };
      }
    });
  };

  const handleDeleteGlobalObject = (objectId: string) => {
    if (confirm("Are you sure you want to delete this object? This will unassign it from all scenes and cannot be undone.")) {
      setState(prev => {
        const newGlobalObjects = prev.globalObjects.filter(o => o.id !== objectId);
        const newScenes = prev.scenes.map(scene => {
            if (scene.objectMappings) {
                const newMappings = { ...scene.objectMappings };
                Object.keys(newMappings).forEach(key => {
                    if (newMappings[key].objectId === objectId) {
                    delete newMappings[key];
                    }
                });
                return { ...scene, objectMappings: newMappings };
            }
            return scene;
        });
        return { ...prev, globalObjects: newGlobalObjects, scenes: newScenes };
      });
    }
  };

  const handleAnalyzeObjectVariantDescription = async (objectId: string, variantId: string) => {
    const object = currentState.globalObjects.find(o => o.id === objectId);
    const variant = object?.variants.find(v => v.id === variantId);

    if (!variant || variant.referenceImages.length === 0) {
      alert("Please upload at least one reference image for this variant before analyzing.");
      return;
    }

    try {
        logApiCall('image');
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
        
        const imageParts = variant.referenceImages.map(base64Image => ({
            inlineData: {
                mimeType: base64Image.startsWith('data:image/png') ? 'image/png' : 'image/jpeg',
                data: base64Image.split(',')[1],
            },
        }));

        const textPart = { text: "Based on the provided image(s), write a detailed description of the object. Focus on its materials, shape, color, condition, and any distinct features." };
        
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: { parts: [...imageParts, textPart] },
        });

        const newDescription = response.text;
        
        setState(prev => ({...prev, globalObjects: prev.globalObjects.map(obj => {
            if (obj.id === objectId) {
                const newVariants = obj.variants.map(v => {
                    if (v.id === variantId) {
                        return { ...v, description: newDescription };
                    }
                    return v;
                });
                return { ...obj, variants: newVariants };
            }
            return obj;
        })}));

    } catch (error) {
        console.error("Error analyzing object variant:", error);
        alert("Failed to generate variant description. Check the console for details.");
    }
  };

  const handleAssignObjectToScene = (sceneId: number, detectedObjectId: string, globalObjectId: string | null, variantId: string | null) => {
    setState(prev => ({ ...prev, scenes: prev.scenes.map(s => {
        if (s.id === sceneId) {
            const newMappings = { ...(s.objectMappings || {}) };
            if (globalObjectId && variantId) {
                newMappings[detectedObjectId] = { objectId: globalObjectId, variantId: variantId };
            } else {
                delete newMappings[detectedObjectId];
            }
            return { ...s, objectMappings: newMappings };
        }
        return s;
    })}));
  };

  const handleSetCameraMovementOverride = (sceneId: number, movement: string | null) => {
    setState(prev => ({...prev, scenes: prev.scenes.map(s => {
      if (s.id === sceneId) {
        if (movement) {
          return { ...s, cameraMovementOverride: movement };
        }
        const { cameraMovementOverride, ...rest } = s;
        return rest;
      }
      return s;
    })}));
  };

  const toggleTrackVisibility = (trackId: string) => {
    setVisibleAudioTracks(prev => {
        const newSet = new Set(prev);
        if (newSet.has(trackId)) {
            newSet.delete(trackId);
        } else {
            newSet.add(trackId);
        }
        return newSet;
    });
  };

  const handleUpdateSubtitle = useCallback((trackId: string, updatedSubtitle: Subtitle) => {
    setState(prev => {
        const newState = { ...prev };
        const getUpdatedTrack = (track: Subtitle[]) => track.map(sub => 
            sub.id === updatedSubtitle.id ? updatedSubtitle : sub
        ).sort((a,b) => a.startTime - b.startTime);

        switch (trackId) {
            case 'dialogue': newState.dialogueTrack = getUpdatedTrack(prev.dialogueTrack); break;
            case 'sfx': newState.sfxTrack = getUpdatedTrack(prev.sfxTrack); break;
            case 'music': newState.musicTrack = getUpdatedTrack(prev.musicTrack); break;
            case 'ambience': newState.audioAmbienceTrack = getUpdatedTrack(prev.audioAmbienceTrack); break;
            case 'video_ambience': newState.videoAmbienceTrack = getUpdatedTrack(prev.videoAmbienceTrack); break;
        }
        return newState;
    });
  }, [setState]);

  const handleDeleteSubtitle = useCallback((trackId: string, subtitleId: number) => {
    setState(prev => {
        const newState = { ...prev };
        const getUpdatedTrack = (track: Subtitle[]) => track.filter(sub => sub.id !== subtitleId);
        
        switch (trackId) {
            case 'dialogue': newState.dialogueTrack = getUpdatedTrack(prev.dialogueTrack); break;
            case 'sfx': newState.sfxTrack = getUpdatedTrack(prev.sfxTrack); break;
            case 'music': newState.musicTrack = getUpdatedTrack(prev.musicTrack); break;
            case 'ambience': newState.audioAmbienceTrack = getUpdatedTrack(prev.audioAmbienceTrack); break;
            case 'video_ambience': newState.videoAmbienceTrack = getUpdatedTrack(prev.videoAmbienceTrack); break;
        }
        return newState;
    });
  }, [setState]);

  const handleCreateSubtitle = useCallback((trackId: string) => {
    if (!videoRef.current) return;
    const currentTime = videoRef.current.currentTime;
    
    setState(prev => {
        const allSubs = [...prev.dialogueTrack, ...prev.sfxTrack, ...prev.musicTrack, ...prev.audioAmbienceTrack, ...prev.videoAmbienceTrack];
        const maxId = allSubs.reduce((max, sub) => Math.max(max, sub.id), 0);

        const newSubtitle: Subtitle = {
            id: maxId + 1,
            startTime: currentTime,
            endTime: currentTime + 3, // default duration
            text: "[New Subtitle]",
        };

        const newState = { ...prev };
        const getUpdatedTrack = (track: Subtitle[]) => [...track, newSubtitle].sort((a, b) => a.startTime - b.startTime);

        switch (trackId) {
            case 'dialogue': newState.dialogueTrack = getUpdatedTrack(prev.dialogueTrack); break;
            case 'sfx': newState.sfxTrack = getUpdatedTrack(prev.sfxTrack); break;
            case 'music': newState.musicTrack = getUpdatedTrack(prev.musicTrack); break;
            case 'ambience': newState.audioAmbienceTrack = getUpdatedTrack(prev.audioAmbienceTrack); break;
            case 'video_ambience': newState.videoAmbienceTrack = getUpdatedTrack(prev.videoAmbienceTrack); break;
        }
        return newState;
    });
  }, [setState]);

  const handleToggleSubtitleReviewed = useCallback((subtitleId: number) => {
    setState(prev => {
      const newDialogueTrack = prev.dialogueTrack.map(sub =>
        sub.id === subtitleId ? { ...sub, isReviewed: !sub.isReviewed } : sub
      );
      return { ...prev, dialogueTrack: newDialogueTrack };
    });
  }, [setState]);

  const handleSetSubtitleTimeToCurrent = useCallback((subtitleId: number) => {
    if (!videoRef.current) return;
    const currentTime = videoRef.current.currentTime;
    
    setState(prev => {
      const newDialogueTrack = prev.dialogueTrack.map(sub =>
        sub.id === subtitleId ? { ...sub, startTime: currentTime, endTime: currentTime } : sub
      ).sort((a, b) => a.startTime - b.startTime);
      return { ...prev, dialogueTrack: newDialogueTrack };
    });
  }, [setState]);

  const handleToggleSequentialPlay = () => {
    if (isSequentialPlay) {
        // Stop playback
        setIsSequentialPlay(false);
        if (videoRef.current) videoRef.current.pause();
        setIsPlayingSceneId(null);
        setPlaybackRange(null);
    } else {
        // Start playback
        if (!videoRef.current || scenes.length === 0) return;
        const currentTime = videoRef.current.currentTime;
        
        let sceneToPlay = scenes.find(s => currentTime >= s.startTime && currentTime < s.endTime);
        if (!sceneToPlay) {
            sceneToPlay = scenes.find(s => s.startTime >= currentTime);
        }
        if (!sceneToPlay) {
            sceneToPlay = scenes[0];
        }

        if (sceneToPlay) {
            setIsSequentialPlay(true);
            handlePlayPauseScene(sceneToPlay);
        }
    }
  };

  const handleSeekVideo = (time: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = time;
    }
  };

  // --- START SCENE SYNC GAME LOGIC ---
  const levelConfig = {
    1: { duration: 10, start: 0 }, // Level 1: 10 seconds
    2: { duration: 20, start: 10 }, // Level 2: 20 seconds
    3: { duration: 60, start: 30 }, // Level 3: 1 minute
    // Level 4 is the rest of the video
  };

  const runCountdown = useCallback((messages: string[], onComplete: () => void) => {
    let index = 0;
    const interval = setInterval(() => {
        if (index < messages.length) {
            setGameState(prev => ({ ...prev, countdownMessage: messages[index] }));
            index++;
        } else {
            clearInterval(interval);
            onComplete();
        }
    }, 1000);
  }, []);

  const startGameLevel = useCallback((level: number) => {
      const video = videoRef.current;
      if (!video) return;

      const levelStart = levelConfig[level as keyof typeof levelConfig]?.start ?? (levelConfig[3].start + levelConfig[3].duration);
      
      if (levelStart >= video.duration) {
          if (videoRef.current) videoRef.current.pause();
          setGameState(prev => ({ ...prev, status: 'finished', countdownMessage: null }));
          return;
      }
      
      video.currentTime = levelStart;
      setGameState(prev => ({ 
          ...prev, 
          level, 
          status: 'playing', 
          countdownMessage: null,
          currentLevelHitStartIndex: prev.userHits.length 
      }));
      video.play();
  }, [videoDuration]);

  const handleStartGame = (mode: GameMode) => {
    if (!videoRef.current) return;
    videoRef.current.pause();
    setIsGameModeModalOpen(false);

    let guidedHits: number[] = [];
    let communityHits: { time: number; count: number }[] = [];

    if (mode === GameMode.GUIDED) {
      guidedHits = scenes.map(scene => scene.endTime);
    } else if (mode === GameMode.COMMUNITY_SYNC) {
      // Simulate community data: some accurate, some near misses, some random "traps"
      const realCuts = scenes.map(scene => scene.endTime);
      communityHits = realCuts.flatMap(cut => [
          { time: cut, count: Math.floor(Math.random() * 10) + 5 }, // Accurate hit
          { time: cut - 0.5, count: Math.floor(Math.random() * 5) + 1 }, // Near miss (early)
          { time: cut + 0.3, count: Math.floor(Math.random() * 4) + 1 }, // Near miss (late)
      ]);
      // Add some random traps
      for (let i = 0; i < scenes.length; i++) {
        communityHits.push({ time: Math.random() * videoDuration, count: Math.floor(Math.random() * 3) + 1 });
      }
    }
    
    setGameState({
        isActive: true,
        level: 1,
        status: 'countdown',
        countdownMessage: 'GET READY!',
        userHits: [],
        feedback: null,
        gameMode: mode,
        guidedHits,
        communityHits,
        currentLevelHitStartIndex: 0
    });

    const messages = ["3", "2", "1", "GO!"];
    setTimeout(() => {
        runCountdown(messages, () => startGameLevel(1));
    }, 1000);
  };
  
  const handleStopGame = () => {
    if (videoRef.current) videoRef.current.pause();
    setGameState(prev => ({ ...prev, status: 'finished' }));
  };

  const handleRetryLevel = () => {
      const levelToRetry = gameState.level;
      
      setGameState(prev => ({
          ...prev,
          status: 'countdown',
          userHits: prev.userHits.slice(0, prev.currentLevelHitStartIndex),
      }));

      const messages = ["RETRYING LEVEL", "3", "2", "1", "GO!"];
      runCountdown(messages, () => startGameLevel(levelToRetry));
  };
  
  const handleProceedToNextLevel = () => {
      const nextLevel = gameState.level + 1;

      setGameState(prev => ({ ...prev, status: 'countdown' }));
      
      const messages = ["NEXT LEVEL", "3", "2", "1", "GO!"];
      runCountdown(messages, () => startGameLevel(nextLevel));
  };

  useEffect(() => {
      const handleKeyDown = (event: KeyboardEvent) => {
          if (gameState.status !== 'playing' || !videoRef.current) return;

          if (event.code === 'Space') {
              event.preventDefault();
              const feedbackMessages = ["PERFECT!", "GREAT!", "NICE!", "OKAY"];
              const randomMsg = feedbackMessages[Math.floor(Math.random() * feedbackMessages.length)];
              
              setGameState(prev => ({
                  ...prev,
                  userHits: [...prev.userHits, videoRef.current!.currentTime],
                  feedback: { text: randomMsg, id: Date.now() },
              }));
          }
      };
      
      if (gameState.isActive) {
          window.addEventListener('keydown', handleKeyDown);
      }

      return () => {
          window.removeEventListener('keydown', handleKeyDown);
      };
  }, [gameState.status, gameState.isActive]);

  useEffect(() => {
      const video = videoRef.current;
      if (!video || gameState.status !== 'playing' || !videoDuration) return;

      const checkLevelEnd = () => {
          const currentLevel = gameState.level;
          const config = levelConfig[currentLevel as keyof typeof levelConfig];
          
          if (!config) { // This means we are in the last level (or beyond)
              if (video.currentTime >= video.duration - 0.2) { // 0.2s buffer
                   handleStopGame();
              }
              return;
          }

          const levelEndTime = config.start + config.duration;
          if (video.currentTime >= levelEndTime) {
              video.pause();
              setGameState(prev => ({ ...prev, status: 'level_transition', countdownMessage: `LEVEL ${currentLevel} COMPLETE!` }));
          }
      };

      video.addEventListener('timeupdate', checkLevelEnd);

      return () => {
          video.removeEventListener('timeupdate', checkLevelEnd);
      }

  }, [gameState.status, gameState.level, videoDuration]);
  
  const handleSaveSyncData = () => {
    if (gameState.userHits.length === 0) return;
    const dataToSave: SyncGameData = {
        metadata: {
            version: "1.0.0",
            videoFileName: videoFile?.name || "unknown",
            gameDate: new Date().toISOString(),
            gameMode: gameState.gameMode ?? undefined,
        },
        syncPoints: gameState.userHits,
    };
    const data = JSON.stringify(dataToSave, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${videoFile?.name.split('.')[0] || 'video'}-sync-game.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };
  // --- END SCENE SYNC GAME LOGIC ---

  const anySubtitlesExist = dialogueTrack.length > 0 || sfxTrack.length > 0 || musicTrack.length > 0 || audioAmbienceTrack.length > 0 || videoAmbienceTrack.length > 0;
  
  const audioTracks = [
    { id: 'dialogue', name: 'Dialogue', subtitles: dialogueTrack, icon: <DialogueIcon className="w-5 h-5" />, color: 'text-cyan-400', colorHex: '#22d3ee', visible: visibleAudioTracks.has('dialogue') },
    { id: 'sfx', name: 'SFX', subtitles: sfxTrack, icon: <SfxIcon className="w-5 h-5" />, color: 'text-orange-400', colorHex: '#fb923c', visible: visibleAudioTracks.has('sfx') },
    { id: 'music', name: 'Music', subtitles: musicTrack, icon: <MusicIcon className="w-5 h-5" />, color: 'text-purple-400', colorHex: '#c084fc', visible: visibleAudioTracks.has('music') },
    { id: 'ambience', name: 'Ambience (from Audio)', subtitles: audioAmbienceTrack, icon: <AmbienceIcon className="w-5 h-5" />, color: 'text-green-400', colorHex: '#4ade80', visible: visibleAudioTracks.has('ambience') },
    { id: 'video_ambience', name: 'Ambience (from Video)', subtitles: videoAmbienceTrack, icon: <FilmIcon className="w-5 h-5" />, color: 'text-yellow-400', colorHex: '#facc15', visible: visibleAudioTracks.has('video_ambience') },
  ];

  const getActiveSubtitles = (time: number) => {
    const activeSubs: ({ text: string; colorHex: string; trackId: string; })[] = [];
    audioTracks.forEach(track => {
        if (track.visible) {
            track.subtitles.forEach(sub => {
                if (time >= sub.startTime && time <= sub.endTime) {
                    activeSubs.push({ text: sub.text, colorHex: track.colorHex, trackId: track.id });
                }
            });
        }
    });
    return activeSubs;
  };
  
  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
        appContainerRef.current?.requestFullscreen();
    } else {
        document.exitFullscreen();
    }
  };

  useEffect(() => {
    const handleFullscreenChange = () => {
        setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  return (
    <div ref={appContainerRef} className={`min-h-screen bg-gray-900 text-gray-200 font-sans ${isFullscreen ? 'bg-black' : ''}`}>
       <GlobalLoadingIndicator 
          type={globalLoadingState.type} 
          message={globalLoadingState.message} 
          onCancel={globalLoadingState.type === 'local' ? handleCancelProcess : undefined}
          onPause={globalLoadingState.type === 'local' ? handlePauseProcess : undefined}
          isPaused={isProcessPaused}
       />
       <ApiUsageIndicator usage={apiUsage} onReset={resetApiUsage} />
       <PromptEditorModal 
          isOpen={isPromptEditorOpen}
          onClose={() => setIsPromptEditorOpen(false)}
          prompt={sceneAnalysisPrompt}
          onSave={setSceneAnalysisPrompt}
          onReset={() => setSceneAnalysisPrompt(defaultSceneAnalysisPrompt)}
      />
       <CharacterRepositoryModal 
          isOpen={isCharacterRepoOpen}
          onClose={() => setIsCharacterRepoOpen(false)}
          characters={globalCharacters}
          onSave={handleSaveGlobalCharacter}
          onDelete={handleDeleteGlobalCharacter}
          onAnalyzeAspect={handleAnalyzeAspectDescription}
       />
       <EnvironmentRepositoryModal
          isOpen={isEnvironmentRepoOpen}
          onClose={() => setIsEnvironmentRepoOpen(false)}
          environments={globalEnvironments}
          onSave={handleSaveGlobalEnvironment}
          onDelete={handleDeleteGlobalEnvironment}
          onAnalyzeState={handleAnalyzeEnvironmentStateDescription}
       />
       <ObjectRepositoryModal
          isOpen={isObjectRepoOpen}
          onClose={() => setIsObjectRepoOpen(false)}
          objects={globalObjects}
          onSave={handleSaveGlobalObject}
          onDelete={handleDeleteGlobalObject}
          onAnalyzeVariant={handleAnalyzeObjectVariantDescription}
       />
       <AppearanceSettingsModal
          isOpen={isAppearanceSettingsOpen}
          onClose={() => setIsAppearanceSettingsOpen(false)}
          settings={subtitleAppearance}
          onSave={(newSettings) => setState(prev => ({ ...prev, subtitleAppearance: newSettings }))}
          onReset={() => setState(prev => ({...prev, subtitleAppearance: defaultSubtitleAppearance}))}
          audioTracks={audioTracks}
       />
       <GameModeSelectionModal
          isOpen={isGameModeModalOpen}
          onClose={() => setIsGameModeModalOpen(false)}
          onStartGame={handleStartGame}
       />
      <header className={`bg-gray-900/80 backdrop-blur-sm border-b border-gray-700 sticky top-0 z-10 ${isFullscreen ? 'hidden' : ''}`}>
        <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-3 flex justify-between items-center">
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Scene-Sync <span className="text-cyan-400">Editor</span>
          </h1>
          <div className="flex items-center space-x-2">
             <button
                onClick={() => setIsObjectRepoOpen(true)}
                className="flex items-center gap-2 bg-gray-700/80 hover:bg-gray-700 text-gray-300 hover:text-white font-semibold px-4 py-2 rounded-md text-sm transition-colors"
              >
                <PackageIcon className="w-4 h-4" />
                <span>Objects</span>
            </button>
            <button
                onClick={() => setIsEnvironmentRepoOpen(true)}
                className="flex items-center gap-2 bg-gray-700/80 hover:bg-gray-700 text-gray-300 hover:text-white font-semibold px-4 py-2 rounded-md text-sm transition-colors"
              >
                <MountainIcon className="w-4 h-4" />
                <span>Environments</span>
            </button>
            <button
                onClick={() => setIsCharacterRepoOpen(true)}
                className="flex items-center gap-2 bg-gray-700/80 hover:bg-gray-700 text-gray-300 hover:text-white font-semibold px-4 py-2 rounded-md text-sm transition-colors"
              >
                <UsersIcon className="w-4 h-4" />
                <span>Characters</span>
            </button>
            <button
                onClick={() => setIsPromptEditorOpen(true)}
                className="flex items-center gap-2 bg-gray-700/80 hover:bg-gray-700 text-gray-300 hover:text-white font-semibold px-4 py-2 rounded-md text-sm transition-colors"
              >
                <SettingsIcon className="w-4 h-4" />
                <span>AI Settings</span>
            </button>
            <div className="border-l border-gray-700 h-6"></div>
            <button
              onClick={undo}
              disabled={!canUndo}
              className="flex items-center gap-2 bg-gray-700/80 hover:bg-gray-700 text-gray-300 hover:text-white font-semibold px-4 py-2 rounded-md text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <UndoIcon className="w-4 h-4" />
              <span>Undo</span>
            </button>
            <input type="file" ref={importProjectInputRef} onChange={handleImportProjectSelected} className="hidden" accept=".json" />
            <button
              onClick={() => importProjectInputRef.current?.click()}
              className="flex items-center gap-2 bg-gray-700/80 hover:bg-gray-700 text-gray-300 hover:text-white font-semibold px-4 py-2 rounded-md text-sm transition-colors"
            >
              <UploadIcon className="w-4 h-4" />
              <span>Import</span>
            </button>
            <button
              onClick={handleExportReport}
              disabled={!videoFile || scenes.length === 0}
              className="flex items-center gap-2 bg-gray-700/80 hover:bg-gray-700 text-gray-300 hover:text-white font-semibold px-4 py-2 rounded-md text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <ClipboardListIcon className="w-4 h-4" />
              <span>Report</span>
            </button>
            <button
              onClick={handleExportProject}
              disabled={!videoFile}
              className="flex items-center gap-2 bg-cyan-600 hover:bg-cyan-500 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-semibold px-4 py-2 rounded-md text-sm transition-colors"
            >
              <DownloadIcon className="w-4 h-4" />
              <span>Export</span>
            </button>
          </div>
        </div>
      </header>
      <main className={`container mx-auto p-4 sm:p-6 lg:p-8 ${isFullscreen ? 'p-0 h-screen max-w-full' : ''}`}>
        <div className={`grid grid-cols-1 ${isFullscreen ? 'lg:grid-cols-12 h-full gap-4 p-4' : 'lg:grid-cols-12 gap-8'}`}>
          {/* Left Column: Controls */}
          <div className={`lg:col-span-4 space-y-6 ${isFullscreen ? 'hidden' : ''}`}>
            <div className="bg-gray-800 rounded-lg p-6 shadow-lg">
              <h2 className="text-lg font-semibold mb-4 border-b border-gray-700 pb-2">1. Upload Files</h2>
              <div className="space-y-4">
                <FileUpload onFileSelect={handleVideoUpload} accept="video/*" label="Upload Video" file={videoFile} />
                <FileUpload onFileSelect={handleAudioUpload} accept="audio/*" label="Upload Audio" file={audioFile} />
              </div>
            </div>

            <div className="bg-gray-800 rounded-lg p-6 shadow-lg">
              <div className="flex justify-between items-center mb-4 border-b border-gray-700 pb-2">
                  <h2 className="text-lg font-semibold">2. Process</h2>
                  <button
                      onClick={handleToggleFullscreen}
                      disabled={!videoFile}
                      className={`p-2 rounded-full text-gray-400 hover:text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${isFullscreen ? 'bg-cyan-600/50' : 'hover:bg-gray-700'}`}
                      aria-label={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
                  >
                      <ExpandIcon className="w-5 h-5" />
                  </button>
              </div>
               <div className="space-y-3 mb-4">
                  <div className="flex justify-between items-center">
                      <label htmlFor="threshold" className="block text-sm font-medium text-gray-300">
                          Detection Sensitivity
                      </label>
                      <span className="text-sm font-mono bg-gray-900/50 rounded-md px-2 py-1 text-cyan-400">
                          {detectionThreshold}
                      </span>
                  </div>
                  <input
                      id="threshold"
                      type="range"
                      min="1"
                      max="30"
                      step="1"
                      value={detectionThreshold}
                      onChange={(e) => setDetectionThreshold(Number(e.target.value))}
                      disabled={isProcessing}
                      className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer disabled:opacity-50"
                  />
                  <p className="flex items-center gap-2 text-xs text-gray-500">
                      <InfoIcon className="w-4 h-4 flex-shrink-0"/>
                      <span>Lower values detect more subtle scene changes.</span>
                  </p>
                </div>
              <button 
                onClick={handleProcess}
                disabled={!videoFile || isProcessing}
                className="w-full flex items-center justify-center gap-2 bg-cyan-600 hover:bg-cyan-500 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-bold py-3 px-4 rounded-lg transition-all duration-300 transform hover:scale-105 disabled:scale-100 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:ring-opacity-75"
              >
                <Wand2Icon className="w-5 h-5" />
                Detect Scenes
              </button>
              <div className="mt-4 space-y-3 pt-4 border-t border-gray-700">
                 <h3 className="text-md font-semibold text-center text-gray-400">Analyze Audio</h3>
                 <button 
                    onClick={handleAnalyzeAudio}
                    disabled={!audioFile || isProcessing}
                    className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-semibold py-2.5 px-4 rounded-lg transition-colors"
                  >
                    <BotIcon className="w-5 h-5" />
                    Analyze Audio
                  </button>
                  <button 
                    onClick={handleGenerateSubtitlesFromScenes}
                    disabled={scenes.length === 0 || isProcessing}
                    className="w-full flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-500 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-semibold py-2.5 px-4 rounded-lg transition-colors"
                  >
                    <BotIcon className="w-5 h-5" />
                    Analyze Ambience (from Video)
                  </button>
              </div>
              <div className="mt-4 pt-4 border-t border-gray-700">
                <button 
                    onClick={gameState.isActive ? handleStopGame : () => setIsGameModeModalOpen(true)}
                    disabled={!videoFile || isProcessing || (gameState.isActive && gameState.status === 'countdown')}
                    className={`w-full flex items-center justify-center gap-2 font-bold py-3 px-4 rounded-lg transition-all duration-300 transform hover:scale-105 disabled:scale-100 focus:outline-none focus:ring-2 focus:ring-opacity-75 ${
                        gameState.isActive
                        ? 'bg-red-600 hover:bg-red-500 disabled:bg-gray-600 focus:ring-red-400'
                        : 'bg-purple-600 hover:bg-purple-500 disabled:bg-gray-600 focus:ring-purple-400'
                    }`}
                >
                    <Gamepad2Icon className="w-5 h-5" />
                    {gameState.isActive ? 'Stop Scene Sync Game' : 'Start Scene Sync Game'}
                </button>
                {gameState.status === 'finished' && (
                    <button
                        onClick={handleSaveSyncData}
                        disabled={gameState.userHits.length === 0}
                        className="mt-3 w-full flex items-center justify-center gap-2 bg-gray-700/80 hover:bg-gray-700 disabled:opacity-50 text-white font-semibold py-2.5 px-4 rounded-lg transition-colors"
                    >
                        <SaveIcon className="w-4 h-4" />
                        Save Sync Data ({gameState.userHits.length} hits)
                    </button>
                )}
              </div>
            </div>
          </div>

          {/* Center/Main Column */}
          <div className={`${isFullscreen ? 'lg:col-span-9' : 'lg:col-span-8'}`}>
            <div className={`bg-gray-800 rounded-lg shadow-lg overflow-hidden ${isFullscreen ? 'h-full flex flex-col' : ''}`}>
                <VideoPlayer 
                  src={videoUrl} 
                  ref={videoRef}
                  projectVideoName={projectVideoName} 
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  onLoadedMetadata={(e) => setVideoDuration(e.currentTarget.duration)}
                  activeSubtitles={getActiveSubtitles(currentTime)}
                  subtitleAppearance={subtitleAppearance}
                  isFullscreen={isFullscreen}
                  isGameActive={gameState.isActive}
                  gameState={{
                      status: gameState.status,
                      countdownMessage: gameState.countdownMessage,
                      hitCount: gameState.userHits.length,
                      level: gameState.level,
                      feedback: gameState.feedback,
                      gameMode: gameState.gameMode,
                      communityHits: gameState.communityHits,
                      guidedHits: gameState.guidedHits,
                  }}
                  onRetryLevel={handleRetryLevel}
                  onNextLevel={handleProceedToNextLevel}
                />
                
                {isFullscreen ? (
                  <>
                    {anySubtitlesExist && (
                      <div className="p-2 sm:p-4 bg-gray-800 border-t border-b border-gray-700 flex-shrink-0">
                          <TimelineView
                              tracks={audioTracks}
                              videoRef={videoRef}
                              duration={videoDuration}
                              currentTime={currentTime}
                          />
                      </div>
                    )}
                    <div className='flex-grow overflow-y-auto'>
                        {/* Scenes Panel is now in the right-hand tabbed view in fullscreen */}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="bg-gray-800">
                      <TracksPanel
                        anySubtitlesExist={anySubtitlesExist}
                        handleSaveSubtitles={handleSaveSubtitles}
                        loadSubtitlesInputRef={loadSubtitlesInputRef}
                        handleSubtitleFileSelected={handleSubtitleFileSelected}
                        setIsAppearanceSettingsOpen={setIsAppearanceSettingsOpen}
                        videoFile={videoFile}
                        handleToggleFullscreen={handleToggleFullscreen}
                        isFullscreen={isFullscreen}
                        setIsTimelineView={setIsTimelineView}
                        isTimelineView={isTimelineView}
                        setIsTracksExpanded={setIsTracksExpanded}
                        isTracksExpanded={isTracksExpanded}
                        audioTracks={audioTracks}
                        videoRef={videoRef}
                        videoDuration={videoDuration}
                        currentTime={currentTime}
                        isReviewedCompacted={isReviewedCompacted}
                        setIsReviewedCompacted={setIsReviewedCompacted}
                        isProcessing={isProcessing}
                        handleTranslateDialogue={handleTranslateDialogue}
                        handleCreateSubtitle={handleCreateSubtitle}
                        toggleTrackVisibility={toggleTrackVisibility}
                        dialogueTrack={dialogueTrack}
                        handleUpdateSubtitle={handleUpdateSubtitle}
                        handleDeleteSubtitle={handleDeleteSubtitle}
                        handleToggleSubtitleReviewed={handleToggleSubtitleReviewed}
                        handleSetSubtitleTimeToCurrent={handleSetSubtitleTimeToCurrent}
                        handleSeekVideo={handleSeekVideo}
                      />
                    </div>
                    <div>
                      <ScenesPanel
                        scenes={scenes}
                        handleSaveScenes={handleSaveScenes}
                        isProcessing={isProcessing}
                        loadScenesInputRef={loadScenesInputRef}
                        handleSceneFileSelected={handleSceneFileSelected}
                        handleToggleSequentialPlay={handleToggleSequentialPlay}
                        isSequentialPlay={isSequentialPlay}
                        setIsSceneTimelineView={setIsSceneTimelineView}
                        isSceneTimelineView={isSceneTimelineView}
                        setIsScenesExpanded={setIsScenesExpanded}
                        isScenesExpanded={isScenesExpanded}
                        videoRef={videoRef}
                        videoDuration={videoDuration}
                        currentTime={currentTime}
                        isPlayingSceneId={isPlayingSceneId}
                        handleDeleteScene={handleDeleteScene}
                        handleInsertScene={handleInsertScene}
                        handleMergeScene={handleMergeScene}
                        handlePlayPauseScene={handlePlayPauseScene}
                        handleSetSceneStartTime={handleSetSceneStartTime}
                        handleSetSceneEndTime={handleSetSceneEndTime}
                        updatedTimestampInfo={updatedTimestampInfo}
                        expandedSceneIds={expandedSceneIds}
                        handleToggleSceneExpansion={handleToggleSceneExpansion}
                        capturingSceneId={capturingSceneId}
                        handleAdjustFrame={handleAdjustFrame}
                        isAdjustingFrame={isAdjustingFrame}
                        handleToggleSceneLock={handleToggleSceneLock}
                        handleAnalyzeScene={handleAnalyzeScene}
                        analyzingSceneId={analyzingSceneId}
                        handleCleanFrame={handleCleanFrame}
                        cleaningFrameInfo={cleaningFrameInfo}
                        handleNavigateAnalysis={handleNavigateAnalysis}
                        handleDeleteAnalysis={handleDeleteAnalysis}
                        handleNavigateCleanedFrame={handleNavigateCleanedFrame}
                        handleDeleteCleanedFrame={handleDeleteCleanedFrame}
                        globalCharacters={globalCharacters}
                        handleAssignCharacterToScene={handleAssignCharacterToScene}
                        setIsCharacterRepoOpen={setIsCharacterRepoOpen}
                        globalEnvironments={globalEnvironments}
                        handleAssignEnvironmentToScene={handleAssignEnvironmentToScene}
                        setIsEnvironmentRepoOpen={setIsEnvironmentRepoOpen}
                        globalObjects={globalObjects}
                        handleAssignObjectToScene={handleAssignObjectToScene}
                        setIsObjectRepoOpen={setIsObjectRepoOpen}
                        handleSetCameraMovementOverride={handleSetCameraMovementOverride}
                      />
                    </div>
                  </>
                )}
            </div>
          </div>

          {/* Right Column (Fullscreen only) */}
          {isFullscreen && (
              <div className="lg:col-span-3 h-full flex flex-col min-h-0">
                  <div className="bg-gray-800 rounded-lg shadow-lg flex-grow flex flex-col">
                      {/* TAB CONTROLS */}
                      <div className="flex-shrink-0 border-b border-gray-700 px-2 sm:px-4">
                          <nav className="flex space-x-2" aria-label="Tabs">
                              <button
                                  onClick={() => setActiveFocusTab('tracks')}
                                  aria-current={activeFocusTab === 'tracks' ? 'page' : undefined}
                                  className={`whitespace-nowrap py-3 px-2 border-b-2 font-semibold text-sm transition-colors ${
                                      activeFocusTab === 'tracks' 
                                      ? 'border-cyan-500 text-cyan-400' 
                                      : 'border-transparent text-gray-400 hover:text-white hover:border-gray-500'
                                  }`}
                              >
                                  Generated Tracks
                              </button>
                              <button
                                  onClick={() => setActiveFocusTab('scenes')}
                                  aria-current={activeFocusTab === 'scenes' ? 'page' : undefined}
                                  className={`whitespace-nowrap py-3 px-2 border-b-2 font-semibold text-sm transition-colors ${
                                      activeFocusTab === 'scenes'
                                      ? 'border-cyan-500 text-cyan-400'
                                      : 'border-transparent text-gray-400 hover:text-white hover:border-gray-500'
                                  }`}
                              >
                                  Detected Scenes
                              </button>
                          </nav>
                      </div>

                       {/* TAB CONTENT */}
                      <div className="flex-grow overflow-y-auto">
                        {/* TRACKS TAB PANE */}
                        <div className={`${activeFocusTab === 'tracks' ? 'block' : 'hidden'} h-full`}>
                            <div className="p-4 sm:p-6 h-full flex flex-col">
                                <div className="flex justify-between items-center mb-3 flex-shrink-0">
                                    <h3 className="text-md font-semibold text-gray-300">Tracks Controls</h3>
                                    <div className="flex items-center space-x-2">
                                        <button onClick={handleSaveSubtitles} aria-label="Save all audio tracks" disabled={!anySubtitlesExist} className="flex items-center gap-1.5 bg-gray-700/50 hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed text-gray-300 hover:text-white px-3 py-1.5 rounded-md text-xs font-semibold transition-colors"> <SaveIcon className="w-4 h-4" /> <span>Save</span> </button>
                                        <button onClick={() => loadSubtitlesInputRef.current?.click()} aria-label="Load audio tracks" className="flex items-center gap-1.5 bg-gray-700/50 hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed text-gray-300 hover:text-white px-3 py-1.5 rounded-md text-xs font-semibold transition-colors"> <FolderOpenIcon className="w-4 h-4" /> <span>Load</span> </button>
                                        <div className="border-l border-gray-700 h-5 mx-1"></div>
                                        <button onClick={() => setIsAppearanceSettingsOpen(true)} disabled={!videoFile} className="p-1.5 rounded-full text-gray-400 hover:text-white hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed" aria-label="Appearance Settings"> <PaletteIcon className="w-4 h-4" /> </button>
                                        <button onClick={handleToggleFullscreen} className="p-1.5 rounded-full text-gray-400 hover:text-white transition-colors bg-cyan-600/50" aria-label="Exit Focus Mode"> <ExpandIcon className="w-4 h-4" /> </button>
                                    </div>
                                </div>
                                <div className="flex-grow overflow-y-auto pr-2">
                                    {!anySubtitlesExist ? ( <div className="text-center text-gray-500 py-8 bg-gray-900/50 rounded-lg"> Generate audio or ambience tracks to view them here. </div> ) : ( <TrackListView 
                                        audioTracks={audioTracks}
                                        isReviewedCompacted={isReviewedCompacted}
                                        setIsReviewedCompacted={setIsReviewedCompacted}
                                        isProcessing={isProcessing}
                                        handleTranslateDialogue={handleTranslateDialogue}
                                        handleCreateSubtitle={handleCreateSubtitle}
                                        videoFile={videoFile}
                                        toggleTrackVisibility={toggleTrackVisibility}
                                        dialogueTrack={dialogueTrack}
                                        handleUpdateSubtitle={handleUpdateSubtitle}
                                        handleDeleteSubtitle={handleDeleteSubtitle}
                                        handleToggleSubtitleReviewed={handleToggleSubtitleReviewed}
                                        handleSetSubtitleTimeToCurrent={handleSetSubtitleTimeToCurrent}
                                        videoRef={videoRef}
                                        handleSeekVideo={handleSeekVideo}
                                      /> )}
                                </div>
                            </div>
                        </div>

                        {/* SCENES TAB PANE */}
                        <div className={`${activeFocusTab === 'scenes' ? 'block' : 'hidden'} h-full`}>
                          <div className="p-4 sm:p-6 h-full flex flex-col">
                              <div className="flex justify-between items-center mb-3 border-b border-gray-700 pb-2 flex-shrink-0">
                                  <h3 className="text-md font-semibold text-gray-300">Scenes Controls</h3>
                                  <div className="flex items-center space-x-2">
                                      <button onClick={handleSaveScenes} disabled={scenes.length === 0 || isProcessing} aria-label="Save scenes" className="flex items-center gap-1.5 bg-gray-700/50 hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed text-gray-300 hover:text-white px-3 py-1.5 rounded-md text-xs font-semibold transition-colors"> <SaveIcon className="w-4 h-4" /> <span>Save</span> </button>
                                      <button onClick={() => loadScenesInputRef.current?.click()} disabled={isProcessing} aria-label="Load scenes" className="flex items-center gap-1.5 bg-gray-700/50 hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed text-gray-300 hover:text-white px-3 py-1.5 rounded-md text-xs font-semibold transition-colors"> <FolderOpenIcon className="w-4 h-4" /> <span>Load</span> </button>
                                  </div>
                              </div>
                              <div className="flex-grow overflow-y-auto">
                                  {scenes.length === 0 ? (
                                      <div className="text-center text-gray-500 py-8 bg-gray-900/50 rounded-lg"> Detect scenes from the video to see them here. </div>
                                  ) : (
                                      <SceneDisplay 
                                        scenes={scenes} 
                                        onDeleteScene={handleDeleteScene}
                                        onInsertScene={handleInsertScene}
                                        onMergeScene={handleMergeScene}
                                        onPlayPauseScene={handlePlayPauseScene}
                                        isPlayingSceneId={isPlayingSceneId}
                                        onSetSceneStartTime={handleSetSceneStartTime}
                                        onSetSceneEndTime={handleSetSceneEndTime}
                                        updatedTimestampInfo={updatedTimestampInfo}
                                        expandedSceneIds={expandedSceneIds}
                                        onToggleExpansion={handleToggleSceneExpansion}
                                        capturingSceneId={capturingSceneId}
                                        onAdjustFrame={handleAdjustFrame}
                                        isAdjustingFrame={isAdjustingFrame}
                                        onToggleSceneLock={handleToggleSceneLock}
                                        onAnalyzeScene={handleAnalyzeScene}
                                        analyzingSceneId={analyzingSceneId}
                                        onCleanFrame={handleCleanFrame}
                                        cleaningFrameInfo={cleaningFrameInfo}
                                        onNavigateAnalysis={handleNavigateAnalysis}
                                        onDeleteAnalysis={handleDeleteAnalysis}
                                        onNavigateCleanedFrame={handleNavigateCleanedFrame}
                                        onDeleteCleanedFrame={handleDeleteCleanedFrame}
                                        globalCharacters={globalCharacters}
                                        onAssignCharacter={handleAssignCharacterToScene}
                                        onEditCharacter={() => setIsCharacterRepoOpen(true)}
                                        globalEnvironments={globalEnvironments}
                                        onAssignEnvironment={handleAssignEnvironmentToScene}
                                        onEditEnvironment={() => setIsEnvironmentRepoOpen(true)}
                                        globalObjects={globalObjects}
                                        onAssignObject={handleAssignObjectToScene}
                                        onEditObject={() => setIsObjectRepoOpen(true)}
                                        onSetCameraMovementOverride={handleSetCameraMovementOverride}
                                      />
                                  )}
                              </div>
                          </div>
                        </div>
                      </div>
                  </div>
              </div>
          )}
        </div>
      </main>
    </div>
  );
}