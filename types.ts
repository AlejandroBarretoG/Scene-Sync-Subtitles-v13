export interface Subtitle {
  id: number;
  startTime: number;
  endTime: number;
  text: string;
  isReviewed?: boolean;
}

// Type for the parsed AI analysis JSON
export interface SceneAnalysis {
  sceneAnalysis: {
    generalAnalysis: {
      cameraMovement?: string;
    };
    narrativeAnalysis: any;
    elementAnalysis: {
      background: {
        description: string;
      };
      characters: {
        character_id: string;
        description: string;
        impliedAction: string;
      }[];
      keyObjects: {
        object_id: string;
        description: string;
        narrativeImportance: string;
      }[];
    };
    generationBlueprint: any;
  }
}

export interface GlobalCharacterAspect {
  id: string; // unique id for the aspect
  name: string; // e.g., "Standard Lab Coat", "Pickle Rick"
  description: string;
  referenceImages: string[]; // array of base64 data URLs
}

export interface GlobalCharacter {
  id: string; // unique id for the character
  name: string; // e.g., "Rick Sanchez"
  description: string;
  aspects: GlobalCharacterAspect[];
}

export interface GlobalEnvironmentState {
  id: string;
  name: string;
  description: string;
  referenceImages: string[];
}

export interface GlobalEnvironment {
  id:string;
  name: string;
  description: string;
  states: GlobalEnvironmentState[];
}

export interface GlobalObjectVariant {
  id: string;
  name: string;
  description: string;
  referenceImages: string[];
}

export interface GlobalObject {
  id: string;
  name: string;
  description: string;
  narrativeImportance: string;
  variants: GlobalObjectVariant[];
}

export interface Scene {
  id: number;
  startTime: number;
  endTime: number;
  isStartManuallySet?: boolean;
  isEndManuallySet?: boolean;
  startFrameThumbnail?: string;
  endFrameThumbnail?: string;
  isLocked?: boolean;
  analyses?: SceneAnalysis[];
  currentAnalysisIndex?: number;
  cleanedStartFrameThumbnails?: string[];
  currentCleanedStartFrameIndex?: number;
  cleanedEndFrameThumbnails?: string[];
  currentCleanedEndFrameIndex?: number;
  characterMappings?: { [key: string]: { characterId: string; aspectId: string } }; // Map from detected_id to global character and aspect
  environmentMapping?: { environmentId: string; stateId: string };
  objectMappings?: { [key: string]: { objectId: string; variantId: string } };
  cameraMovementOverride?: string;
}

export interface VideoFileMetadata {
  name: string;
  size: number;
  type: string;
  duration: number;
}

export enum SubtitlePosition {
  TOP = 'top',
  BOTTOM = 'bottom',
}

export interface TrackAppearanceSettings {
  position: SubtitlePosition;
  yOffset: number; // in pixels
}

export interface SubtitleAppearance {
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  backgroundColor: string;
  backgroundOpacity: number;
  hasTextShadow: boolean;
  trackSettings: {
    [trackId: string]: TrackAppearanceSettings;
  };
}

export interface ProjectData {
  version: string;
  videoFileMetadata: VideoFileMetadata;
  scenes: Scene[];
  dialogueTrack: Subtitle[];
  sfxTrack: Subtitle[];
  musicTrack: Subtitle[];
  audioAmbienceTrack: Subtitle[];
  videoAmbienceTrack: Subtitle[];
  globalCharacters: GlobalCharacter[];
  globalEnvironments: GlobalEnvironment[];
  globalObjects: GlobalObject[];
  subtitleAppearance?: SubtitleAppearance;
}

// Types for AI Audio Analysis
export interface DialogueEvent {
    startTime: number;
    endTime: number;
    speaker: string;
    tone: string;
    text: string;
}
export interface SoundEvent {
    startTime: number;
    endTime: number;
    description: string;
}
export interface AudioAnalysis {
    dialogue: DialogueEvent[];
    sfx: SoundEvent[];
    music: SoundEvent[];
    ambience: SoundEvent[];
}

// Type for saved scene file
export interface SavedScenesData {
  metadata: {
    version: string;
    videoFileName: string;
    detectionThreshold: number;
    processDate: string;
  };
  scenes: Scene[];
}

export enum GameMode {
  CLASSIC,
  GUIDED,
  COMMUNITY_SYNC,
}

// Type for sync game data file
export interface SyncGameData {
  metadata: {
    version: string;
    videoFileName: string;
    gameDate: string;
    gameMode?: GameMode;
  };
  syncPoints: number[];
  // Future extension:
  // communityData?: { time: number; count: number }[];
}