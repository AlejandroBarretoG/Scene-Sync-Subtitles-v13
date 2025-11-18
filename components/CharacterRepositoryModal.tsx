
import React, { useState, useEffect, useRef } from 'react';
import { GlobalCharacter, GlobalCharacterAspect } from '../types';
import { PlusIcon, SaveIcon, TrashIcon, UploadCloudIcon, XIcon, ChevronDownIcon, ChevronUpIcon, BotIcon } from './icons';

interface CharacterRepositoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  characters: GlobalCharacter[];
  onSave: (character: GlobalCharacter) => void;
  onDelete: (characterId: string) => void;
  onAnalyzeAspect: (characterId: string, aspectId: string) => Promise<void>;
}

const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = error => reject(error);
    });
};

const emptyCharacter = (): GlobalCharacter => ({
  id: `char_${Date.now()}`,
  name: '',
  description: '',
  aspects: [],
});

const emptyAspect = (): GlobalCharacterAspect => ({
  id: `aspect_${Date.now()}`,
  name: 'Default',
  description: '',
  referenceImages: [],
});

const CharacterRepositoryModal: React.FC<CharacterRepositoryModalProps> = ({ isOpen, onClose, characters, onSave, onDelete, onAnalyzeAspect }) => {
  const [editingCharacter, setEditingCharacter] = useState<GlobalCharacter | null>(null);
  const [expandedAspects, setExpandedAspects] = useState<Set<string>>(new Set());
  const imageUploadRef = useRef<HTMLInputElement>(null);
  const [uploadTarget, setUploadTarget] = useState<{charId: string, aspectId: string} | null>(null);
  const [analyzingAspectId, setAnalyzingAspectId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setEditingCharacter(null);
      setExpandedAspects(new Set());
      setAnalyzingAspectId(null);
    }
  }, [isOpen]);
  
  useEffect(() => {
    // When the character data is updated from outside (e.g., after AI analysis),
    // update the editing state if the character is currently being edited.
    if (editingCharacter) {
      const updatedCharacter = characters.find(c => c.id === editingCharacter.id);
      if (updatedCharacter) {
        setEditingCharacter(JSON.parse(JSON.stringify(updatedCharacter)));
      }
    }
  }, [characters]);


  if (!isOpen) return null;

  const handleAddNewCharacter = () => {
    const newChar = emptyCharacter();
    newChar.aspects.push(emptyAspect());
    setEditingCharacter(newChar);
    setExpandedAspects(new Set([newChar.aspects[0].id]));
  };

  const handleSelectCharacter = (char: GlobalCharacter) => {
    setEditingCharacter(JSON.parse(JSON.stringify(char))); // Deep copy for editing
    setExpandedAspects(new Set(char.aspects.length > 0 ? [char.aspects[0].id] : []));
  };
  
  const handleCharacterChange = (field: keyof GlobalCharacter, value: any) => {
    if (!editingCharacter) return;
    setEditingCharacter({ ...editingCharacter, [field]: value });
  };
  
  const handleAspectChange = (aspectId: string, field: keyof GlobalCharacterAspect, value: any) => {
    if (!editingCharacter) return;
    const newAspects = editingCharacter.aspects.map(aspect => 
      aspect.id === aspectId ? { ...aspect, [field]: value } : aspect
    );
    setEditingCharacter({ ...editingCharacter, aspects: newAspects });
  };
  
  const handleAddAspect = () => {
    if (!editingCharacter) return;
    const newAspect = emptyAspect();
    const newAspects = [...editingCharacter.aspects, newAspect];
    setEditingCharacter({ ...editingCharacter, aspects: newAspects });
    setExpandedAspects(prev => new Set(prev).add(newAspect.id));
  };

  const handleDeleteAspect = (aspectId: string) => {
    if (!editingCharacter || editingCharacter.aspects.length <= 1) {
        alert("A character must have at least one aspect.");
        return;
    }
    const newAspects = editingCharacter.aspects.filter(aspect => aspect.id !== aspectId);
    setEditingCharacter({ ...editingCharacter, aspects: newAspects });
  };

  const handleSaveCharacter = () => {
    if (editingCharacter && editingCharacter.name.trim()) {
        onSave(editingCharacter);
        setEditingCharacter(null);
    } else {
        alert("Character name cannot be empty.");
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !uploadTarget || !editingCharacter) return;
    const files = Array.from(e.target.files);
    const base64Images = await Promise.all(files.map(fileToBase64));
    
    const newAspects = editingCharacter.aspects.map(aspect => {
      if (aspect.id === uploadTarget.aspectId) {
        return { ...aspect, referenceImages: [...aspect.referenceImages, ...base64Images] };
      }
      return aspect;
    });
    setEditingCharacter({ ...editingCharacter, aspects: newAspects });
    setUploadTarget(null);
    if (imageUploadRef.current) imageUploadRef.current.value = '';
  };

  const handleDeleteImage = (aspectId: string, imageIndex: number) => {
    if (!editingCharacter) return;
    const newAspects = editingCharacter.aspects.map(aspect => {
        if (aspect.id === aspectId) {
            const newImages = aspect.referenceImages.filter((_, idx) => idx !== imageIndex);
            return { ...aspect, referenceImages: newImages };
        }
        return aspect;
    });
    setEditingCharacter({ ...editingCharacter, aspects: newAspects });
  };
  
  const handleAutoAnalyze = async (aspectId: string) => {
      if (!editingCharacter) return;
      setAnalyzingAspectId(aspectId);
      await onAnalyzeAspect(editingCharacter.id, aspectId);
      setAnalyzingAspectId(null);
  };

  const toggleAspect = (aspectId: string) => {
    setExpandedAspects(prev => {
        const newSet = new Set(prev);
        if (newSet.has(aspectId)) {
            newSet.delete(aspectId);
        } else {
            newSet.add(aspectId);
        }
        return newSet;
    });
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-gray-800 rounded-lg shadow-2xl w-full max-w-6xl max-h-[90vh] flex flex-col">
        <header className="p-4 border-b border-gray-700 flex justify-between items-center flex-shrink-0">
          <h2 className="text-xl font-semibold">Character Repository</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white text-2xl leading-none">&times;</button>
        </header>
        
        <div className="flex-grow flex min-h-0">
          {/* Left: Character List */}
          <aside className="w-1/3 p-4 border-r border-gray-700 overflow-y-auto">
            <button onClick={handleAddNewCharacter} className="w-full flex items-center justify-center gap-2 mb-4 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold py-2 px-4 rounded-md transition-colors text-sm">
                <PlusIcon className="w-4 h-4"/> Create New Character
            </button>
            <ul className="space-y-2">
                {characters.map(char => (
                    <li key={char.id} onClick={() => handleSelectCharacter(char)} className={`p-3 rounded-md cursor-pointer transition-colors ${editingCharacter?.id === char.id ? 'bg-cyan-800/70' : 'bg-gray-700/50 hover:bg-gray-700'}`}>
                        <p className="font-semibold text-gray-200">{char.name}</p>
                        <p className="text-xs text-gray-400 truncate">{char.description}</p>
                    </li>
                ))}
            </ul>
          </aside>

          {/* Right: Editor */}
          <main className="w-2/3 p-6 overflow-y-auto">
            {editingCharacter ? (
              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">Character Name</label>
                  <input type="text" value={editingCharacter.name} onChange={e => handleCharacterChange('name', e.target.value)} className="w-full bg-gray-900/70 border border-gray-600 rounded-md p-2 text-sm focus:ring-cyan-500 focus:border-cyan-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">Description</label>
                  <textarea value={editingCharacter.description} onChange={e => handleCharacterChange('description', e.target.value)} rows={3} className="w-full bg-gray-900/70 border border-gray-600 rounded-md p-2 text-sm focus:ring-cyan-500 focus:border-cyan-500" />
                </div>
                
                <div className="space-y-3">
                    <h3 className="text-lg font-semibold border-b border-gray-700 pb-2">Aspects</h3>
                    {editingCharacter.aspects.map(aspect => {
                        const isAnalyzing = analyzingAspectId === aspect.id;
                        return (
                            <div key={aspect.id} className="bg-gray-900/50 rounded-lg">
                                <div className="p-3 flex justify-between items-center cursor-pointer" onClick={() => toggleAspect(aspect.id)}>
                                    <input type="text" value={aspect.name} onClick={e => e.stopPropagation()} onChange={e => handleAspectChange(aspect.id, 'name', e.target.value)} className="bg-transparent font-semibold focus:bg-gray-700/50 rounded p-1 outline-none"/>
                                    <div className="flex items-center">
                                        <button onClick={(e) => { e.stopPropagation(); handleDeleteAspect(aspect.id); }} className="p-1 text-red-500 hover:bg-red-500/20 rounded-full"><TrashIcon className="w-4 h-4"/></button>
                                        <button className="p-1 text-gray-400">{expandedAspects.has(aspect.id) ? <ChevronUpIcon className="w-5 h-5"/> : <ChevronDownIcon className="w-5 h-5"/>}</button>
                                    </div>
                                </div>
                                {expandedAspects.has(aspect.id) && (
                                    <div className="p-4 border-t border-gray-700/50 space-y-3">
                                        <div>
                                            <div className="flex justify-between items-center mb-1">
                                                <label className="block text-xs font-medium text-gray-400">Aspect Description</label>
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); handleAutoAnalyze(aspect.id); }}
                                                    disabled={isAnalyzing || aspect.referenceImages.length === 0}
                                                    className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-indigo-600/50 text-indigo-300 hover:bg-indigo-600/80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                                    title={aspect.referenceImages.length === 0 ? "Upload an image to enable analysis" : "Generate description from images"}
                                                >
                                                    {isAnalyzing ? <div className="w-3 h-3 border-2 border-white/50 border-t-white rounded-full animate-spin"></div> : <BotIcon className="w-3 h-3" />}
                                                    <span>Auto-Analyze</span>
                                                </button>
                                            </div>
                                          <textarea value={aspect.description} onChange={e => handleAspectChange(aspect.id, 'description', e.target.value)} rows={2} className="w-full bg-gray-700/50 border border-gray-600 rounded-md p-2 text-xs focus:ring-cyan-500 focus:border-cyan-500" />
                                        </div>
                                        <div>
                                          <label className="block text-xs font-medium text-gray-400 mb-1">Reference Images</label>
                                          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                                            {aspect.referenceImages.map((img, idx) => (
                                              <div key={idx} className="relative group aspect-square">
                                                <img src={img} className="w-full h-full object-cover rounded-md"/>
                                                <button onClick={() => handleDeleteImage(aspect.id, idx)} className="absolute top-1 right-1 bg-black/50 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"><XIcon className="w-3 h-3"/></button>
                                              </div>
                                            ))}
                                            <button onClick={() => { setUploadTarget({charId: editingCharacter.id, aspectId: aspect.id}); imageUploadRef.current?.click(); }} className="aspect-square flex items-center justify-center border-2 border-dashed border-gray-600 rounded-md hover:border-cyan-500 transition-colors">
                                                <UploadCloudIcon className="w-8 h-8 text-gray-500"/>
                                            </button>
                                          </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )
                    })}
                    <button onClick={handleAddAspect} className="w-full flex items-center justify-center gap-2 text-sm bg-gray-700/70 hover:bg-gray-700 py-2 rounded-md transition-colors">
                       <PlusIcon className="w-4 h-4"/> Add Aspect
                    </button>
                </div>

              </div>
            ) : (
              <div className="flex items-center justify-center h-full text-gray-500">
                <p>Select a character to edit or create a new one.</p>
              </div>
            )}
            <input type="file" ref={imageUploadRef} onChange={handleImageUpload} className="hidden" accept="image/*" multiple />
          </main>
        </div>
        
        {editingCharacter && (
            <footer className="p-4 border-t border-gray-700 flex justify-between items-center flex-shrink-0">
              <button onClick={() => onDelete(editingCharacter.id)} className="flex items-center gap-2 bg-red-600/80 hover:bg-red-600 text-white font-semibold px-4 py-2 rounded-md text-sm transition-colors">
                  <TrashIcon className="w-4 h-4" /> Delete Character
              </button>
              <div className="flex items-center gap-3">
                  <button onClick={() => setEditingCharacter(null)} className="bg-gray-700 hover:bg-gray-600 text-gray-300 font-semibold px-4 py-2 rounded-md text-sm transition-colors">Cancel</button>
                  <button onClick={handleSaveCharacter} className="flex items-center gap-2 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold px-4 py-2 rounded-md text-sm transition-colors">
                      <SaveIcon className="w-4 h-4" /> Save Changes
                  </button>
              </div>
            </footer>
        )}
      </div>
    </div>
  );
};

export default CharacterRepositoryModal;