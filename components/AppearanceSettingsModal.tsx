import React, { useState, useEffect } from 'react';
import { SubtitleAppearance, SubtitlePosition, TrackAppearanceSettings } from '../types';
import { SaveIcon } from './icons';

interface AudioTrackInfo {
    id: string;
    name: string;
    colorHex: string;
}

interface AppearanceSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: SubtitleAppearance;
  onSave: (newSettings: SubtitleAppearance) => void;
  onReset: () => void;
  audioTracks: AudioTrackInfo[];
}

const hexToRgba = (hex: string, alpha: number) => {
    if (!/^#([A-Fa-f0-9]{3}){1,2}$/.test(hex)) return `rgba(0,0,0,${alpha})`;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const AppearanceSettingsModal: React.FC<AppearanceSettingsModalProps> = ({ isOpen, onClose, settings, onSave, onReset, audioTracks }) => {
  const [localSettings, setLocalSettings] = useState(settings);

  useEffect(() => {
    if (isOpen) {
      // Ensure all tracks have a setting, merging with defaults if needed
      const newTrackSettings = { ...settings.trackSettings };
      audioTracks.forEach(track => {
        if (!newTrackSettings[track.id]) {
            newTrackSettings[track.id] = { position: SubtitlePosition.BOTTOM, yOffset: 16 };
        }
      });
      setLocalSettings({ ...settings, trackSettings: newTrackSettings });
    }
  }, [settings, isOpen, audioTracks]);

  if (!isOpen) return null;

  const handleSave = () => {
    onSave(localSettings);
    onClose();
  };
  
  const handleReset = () => {
    onReset();
    onClose();
  };

  const handleTrackSettingChange = (trackId: string, field: keyof TrackAppearanceSettings, value: any) => {
    setLocalSettings(prev => ({
        ...prev,
        trackSettings: {
            ...prev.trackSettings,
            [trackId]: {
                ...prev.trackSettings[trackId],
                [field]: value
            }
        }
    }));
  };

  const fonts = [
    { name: "Arial", family: "Arial, sans-serif" },
    { name: "Verdana", family: "Verdana, sans-serif" },
    { name: "Impact", family: "Impact, sans-serif" },
    { name: "Roboto Condensed", family: "'Roboto Condensed', sans-serif" },
    { name: "Oswald", family: "'Oswald', sans-serif" },
  ];

  const renderControl = (label: string, control: React.ReactNode, value?: string | number) => (
    <div className="flex justify-between items-center">
        <label className="text-sm text-gray-400">{label}</label>
        <div className="flex items-center gap-2">
            {value !== undefined && <span className="text-xs font-mono bg-gray-900/50 rounded px-2 py-1">{value}</span>}
            {control}
        </div>
    </div>
  );

  const renderPreviewSubtitles = () => {
    const topSubs = [];
    const bottomSubs = [];

    for (const track of audioTracks) {
        const trackSetting = localSettings.trackSettings[track.id];
        if (trackSetting.position === SubtitlePosition.TOP) {
            topSubs.push(track);
        } else {
            bottomSubs.push(track);
        }
    }
    
    const renderGroup = (subs: AudioTrackInfo[], position: SubtitlePosition) => {
        if (subs.length === 0) return null;

        const yOffset = localSettings.trackSettings[subs[0].id]?.yOffset || 16;
        const style: React.CSSProperties = {
            position: 'absolute',
            left: '50%',
            transform: 'translateX(-50%)',
            width: '100%',
            maxWidth: '90%',
            textAlign: 'center',
        };
        if (position === SubtitlePosition.TOP) {
            style.top = `${yOffset}px`;
        } else {
            style.bottom = `${yOffset}px`;
        }

        return (
            <div style={style}>
                {subs.map(track => (
                    <p
                        key={track.id}
                        className="p-1.5 rounded-md inline-block"
                        style={{
                            color: track.colorHex,
                            fontFamily: localSettings.fontFamily,
                            fontSize: `${localSettings.fontSize}px`,
                            fontWeight: localSettings.fontWeight,
                            backgroundColor: hexToRgba(localSettings.backgroundColor, localSettings.backgroundOpacity),
                            textShadow: localSettings.hasTextShadow ? '2px 2px 4px rgba(0,0,0,0.8)' : 'none',
                            marginBottom: '0.5rem',
                            lineHeight: 1.2
                        }}
                    >
                        {track.name}
                    </p>
                ))}
            </div>
        );
    };

    return (
        <>
            {renderGroup(topSubs, SubtitlePosition.TOP)}
            {renderGroup(bottomSubs, SubtitlePosition.BOTTOM)}
        </>
    );
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-gray-800 rounded-lg shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col">
        <header className="p-4 border-b border-gray-700 flex justify-between items-center">
          <h2 className="text-xl font-semibold">Subtitle Appearance Settings</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white text-2xl leading-none">&times;</button>
        </header>
        <main className="p-6 flex-grow overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Left: Controls */}
            <div className="space-y-6">
                <div>
                    <h3 className="text-lg font-semibold mb-3 text-cyan-400">General Style</h3>
                    <div className="space-y-4 bg-gray-900/50 p-4 rounded-lg">
                        {renderControl("Font Family", (
                            <select
                                value={localSettings.fontFamily}
                                onChange={(e) => setLocalSettings({...localSettings, fontFamily: e.target.value})}
                                className="bg-gray-700 border border-gray-600 rounded-md p-1.5 text-sm focus:ring-cyan-500 focus:border-cyan-500"
                            >
                                {fonts.map(font => <option key={font.name} value={font.family}>{font.name}</option>)}
                            </select>
                        ))}
                        {renderControl("Font Size", (
                            <input type="range" min="12" max="48" step="1" value={localSettings.fontSize} onChange={(e) => setLocalSettings({...localSettings, fontSize: parseInt(e.target.value)})} className="w-32" />
                        ), `${localSettings.fontSize}px`)}

                        {renderControl("Font Weight", (
                            <input type="range" min="300" max="900" step="100" value={localSettings.fontWeight} onChange={(e) => setLocalSettings({...localSettings, fontWeight: parseInt(e.target.value)})} className="w-32" />
                        ), localSettings.fontWeight)}

                        {renderControl("Background Color", (
                            <input type="color" value={localSettings.backgroundColor} onChange={(e) => setLocalSettings({...localSettings, backgroundColor: e.target.value})} className="w-10 h-8 p-0 border-none rounded bg-gray-700 cursor-pointer" />
                        ))}
                        
                        {renderControl("Background Opacity", (
                            <input type="range" min="0" max="1" step="0.05" value={localSettings.backgroundOpacity} onChange={(e) => setLocalSettings({...localSettings, backgroundOpacity: parseFloat(e.target.value)})} className="w-32" />
                        ), localSettings.backgroundOpacity.toFixed(2))}
                        
                         {renderControl("Text Shadow", (
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input type="checkbox" checked={localSettings.hasTextShadow} onChange={(e) => setLocalSettings({...localSettings, hasTextShadow: e.target.checked})} className="sr-only peer" />
                                <div className="w-11 h-6 bg-gray-600 rounded-full peer peer-focus:ring-2 peer-focus:ring-cyan-500 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-600"></div>
                            </label>
                        ))}
                    </div>
                </div>
                 <div>
                    <h3 className="text-lg font-semibold mb-3 text-cyan-400">Track Positioning</h3>
                    <div className="space-y-4 bg-gray-900/50 p-4 rounded-lg">
                       {audioTracks.map(track => {
                        const trackSetting = localSettings.trackSettings[track.id];
                        if (!trackSetting) return null;

                        return (
                            <div key={track.id} className="p-3 bg-gray-800/60 rounded-md">
                                <p className={`font-semibold text-sm mb-3 ${track.color}`}>{track.name}</p>
                                <div className="space-y-3">
                                    {renderControl("Position", (
                                        <div className="flex items-center gap-2 bg-gray-700 p-1 rounded-full text-xs">
                                           <button 
                                            onClick={() => handleTrackSettingChange(track.id, 'position', SubtitlePosition.TOP)}
                                            className={`px-3 py-1 rounded-full ${trackSetting.position === SubtitlePosition.TOP ? 'bg-cyan-600 text-white' : 'text-gray-300'}`}
                                           >Top</button>
                                           <button 
                                            onClick={() => handleTrackSettingChange(track.id, 'position', SubtitlePosition.BOTTOM)}
                                            className={`px-3 py-1 rounded-full ${trackSetting.position === SubtitlePosition.BOTTOM ? 'bg-cyan-600 text-white' : 'text-gray-300'}`}
                                           >Bottom</button>
                                        </div>
                                    ))}
                                    {renderControl("Y-Offset", (
                                        <input type="range" min="0" max="200" step="1" value={trackSetting.yOffset} onChange={(e) => handleTrackSettingChange(track.id, 'yOffset', parseInt(e.target.value))} className="w-32" />
                                    ), `${trackSetting.yOffset}px`)}
                                </div>
                            </div>
                        )
                       })}
                    </div>
                </div>
            </div>

            {/* Right: Preview */}
            <div className="flex flex-col items-center justify-center bg-gray-900/50 rounded-lg p-4">
                <div className="relative w-full aspect-video bg-gray-700 rounded-md overflow-hidden flex items-center justify-center">
                    <img src="https://placehold.co/600x400/2d3748/e2e8f0?text=Video+Preview" className="w-full h-full object-cover opacity-50" alt="Video placeholder"/>
                    {renderPreviewSubtitles()}
                </div>
                <p className="text-xs text-gray-500 mt-2">Adjust settings to see changes here.</p>
            </div>
        </main>
        <footer className="p-4 border-t border-gray-700 flex justify-between items-center">
            <button
                onClick={handleReset}
                className="bg-gray-600 hover:bg-gray-500 text-white font-semibold px-4 py-2 rounded-md text-sm transition-colors"
            >
                Reset to Default
            </button>
          <div className="flex items-center gap-3">
              <button
                onClick={onClose}
                className="bg-gray-700 hover:bg-gray-600 text-gray-300 hover:text-white font-semibold px-4 py-2 rounded-md text-sm transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                className="flex items-center gap-2 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold px-4 py-2 rounded-md text-sm transition-colors"
              >
                <SaveIcon className="w-4 h-4"/>
                Save & Apply
              </button>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default AppearanceSettingsModal;