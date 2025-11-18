
import React, { useState, useEffect, useRef } from 'react';
import { GlobalEnvironment, GlobalEnvironmentState } from '../types';
import { PlusIcon, SaveIcon, TrashIcon, UploadCloudIcon, XIcon, ChevronDownIcon, ChevronUpIcon, BotIcon } from './icons';

interface EnvironmentRepositoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  environments: GlobalEnvironment[];
  onSave: (environment: GlobalEnvironment) => void;
  onDelete: (environmentId: string) => void;
  onAnalyzeState: (environmentId: string, stateId: string) => Promise<void>;
}

const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = error => reject(error);
    });
};

const emptyEnvironment = (): GlobalEnvironment => ({
  id: `env_${Date.now()}`,
  name: '',
  description: '',
  states: [],
});

const emptyState = (): GlobalEnvironmentState => ({
  id: `state_${Date.now()}`,
  name: 'Default',
  description: '',
  referenceImages: [],
});

const EnvironmentRepositoryModal: React.FC<EnvironmentRepositoryModalProps> = ({ isOpen, onClose, environments, onSave, onDelete, onAnalyzeState }) => {
  const [editingEnvironment, setEditingEnvironment] = useState<GlobalEnvironment | null>(null);
  const [expandedStates, setExpandedStates] = useState<Set<string>>(new Set());
  const imageUploadRef = useRef<HTMLInputElement>(null);
  const [uploadTarget, setUploadTarget] = useState<{envId: string, stateId: string} | null>(null);
  const [analyzingStateId, setAnalyzingStateId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setEditingEnvironment(null);
      setExpandedStates(new Set());
      setAnalyzingStateId(null);
    }
  }, [isOpen]);
  
  useEffect(() => {
    if (editingEnvironment) {
      const updatedEnvironment = environments.find(e => e.id === editingEnvironment.id);
      if (updatedEnvironment) {
        setEditingEnvironment(JSON.parse(JSON.stringify(updatedEnvironment)));
      }
    }
  }, [environments]);

  if (!isOpen) return null;

  const handleAddNewEnvironment = () => {
    const newEnv = emptyEnvironment();
    newEnv.states.push(emptyState());
    setEditingEnvironment(newEnv);
    setExpandedStates(new Set([newEnv.states[0].id]));
  };

  const handleSelectEnvironment = (env: GlobalEnvironment) => {
    setEditingEnvironment(JSON.parse(JSON.stringify(env))); // Deep copy for editing
    setExpandedStates(new Set(env.states.length > 0 ? [env.states[0].id] : []));
  };
  
  const handleEnvironmentChange = (field: keyof GlobalEnvironment, value: any) => {
    if (!editingEnvironment) return;
    setEditingEnvironment({ ...editingEnvironment, [field]: value });
  };
  
  const handleStateChange = (stateId: string, field: keyof GlobalEnvironmentState, value: any) => {
    if (!editingEnvironment) return;
    const newStates = editingEnvironment.states.map(state => 
      state.id === stateId ? { ...state, [field]: value } : state
    );
    setEditingEnvironment({ ...editingEnvironment, states: newStates });
  };
  
  const handleAddState = () => {
    if (!editingEnvironment) return;
    const newState = emptyState();
    const newStates = [...editingEnvironment.states, newState];
    setEditingEnvironment({ ...editingEnvironment, states: newStates });
    setExpandedStates(prev => new Set(prev).add(newState.id));
  };

  const handleDeleteState = (stateId: string) => {
    if (!editingEnvironment || editingEnvironment.states.length <= 1) {
        alert("An environment must have at least one state.");
        return;
    }
    const newStates = editingEnvironment.states.filter(state => state.id !== stateId);
    setEditingEnvironment({ ...editingEnvironment, states: newStates });
  };

  const handleSaveEnvironment = () => {
    if (editingEnvironment && editingEnvironment.name.trim()) {
        onSave(editingEnvironment);
        setEditingEnvironment(null);
    } else {
        alert("Environment name cannot be empty.");
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !uploadTarget || !editingEnvironment) return;
    const files = Array.from(e.target.files);
    const base64Images = await Promise.all(files.map(fileToBase64));
    
    const newStates = editingEnvironment.states.map(state => {
      if (state.id === uploadTarget.stateId) {
        return { ...state, referenceImages: [...state.referenceImages, ...base64Images] };
      }
      return state;
    });
    setEditingEnvironment({ ...editingEnvironment, states: newStates });
    setUploadTarget(null);
    if (imageUploadRef.current) imageUploadRef.current.value = '';
  };

  const handleDeleteImage = (stateId: string, imageIndex: number) => {
    if (!editingEnvironment) return;
    const newStates = editingEnvironment.states.map(state => {
        if (state.id === stateId) {
            const newImages = state.referenceImages.filter((_, idx) => idx !== imageIndex);
            return { ...state, referenceImages: newImages };
        }
        return state;
    });
    setEditingEnvironment({ ...editingEnvironment, states: newStates });
  };
  
  const handleAutoAnalyze = async (stateId: string) => {
      if (!editingEnvironment) return;
      setAnalyzingStateId(stateId);
      await onAnalyzeState(editingEnvironment.id, stateId);
      setAnalyzingStateId(null);
  };

  const toggleState = (stateId: string) => {
    setExpandedStates(prev => {
        const newSet = new Set(prev);
        if (newSet.has(stateId)) {
            newSet.delete(stateId);
        } else {
            newSet.add(stateId);
        }
        return newSet;
    });
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-gray-800 rounded-lg shadow-2xl w-full max-w-6xl max-h-[90vh] flex flex-col">
        <header className="p-4 border-b border-gray-700 flex justify-between items-center flex-shrink-0">
          <h2 className="text-xl font-semibold">Environment Repository</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white text-2xl leading-none">&times;</button>
        </header>
        
        <div className="flex-grow flex min-h-0">
          {/* Left: Environment List */}
          <aside className="w-1/3 p-4 border-r border-gray-700 overflow-y-auto">
            <button onClick={handleAddNewEnvironment} className="w-full flex items-center justify-center gap-2 mb-4 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold py-2 px-4 rounded-md transition-colors text-sm">
                <PlusIcon className="w-4 h-4"/> Create New Environment
            </button>
            <ul className="space-y-2">
                {environments.map(env => (
                    <li key={env.id} onClick={() => handleSelectEnvironment(env)} className={`p-3 rounded-md cursor-pointer transition-colors ${editingEnvironment?.id === env.id ? 'bg-cyan-800/70' : 'bg-gray-700/50 hover:bg-gray-700'}`}>
                        <p className="font-semibold text-gray-200">{env.name}</p>
                        <p className="text-xs text-gray-400 truncate">{env.description}</p>
                    </li>
                ))}
            </ul>
          </aside>

          {/* Right: Editor */}
          <main className="w-2/3 p-6 overflow-y-auto">
            {editingEnvironment ? (
              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">Environment Name</label>
                  <input type="text" value={editingEnvironment.name} onChange={e => handleEnvironmentChange('name', e.target.value)} className="w-full bg-gray-900/70 border border-gray-600 rounded-md p-2 text-sm focus:ring-cyan-500 focus:border-cyan-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">Description</label>
                  <textarea value={editingEnvironment.description} onChange={e => handleEnvironmentChange('description', e.target.value)} rows={3} className="w-full bg-gray-900/70 border border-gray-600 rounded-md p-2 text-sm focus:ring-cyan-500 focus:border-cyan-500" />
                </div>
                
                <div className="space-y-3">
                    <h3 className="text-lg font-semibold border-b border-gray-700 pb-2">States</h3>
                    {editingEnvironment.states.map(state => {
                        const isAnalyzing = analyzingStateId === state.id;
                        return (
                            <div key={state.id} className="bg-gray-900/50 rounded-lg">
                                <div className="p-3 flex justify-between items-center cursor-pointer" onClick={() => toggleState(state.id)}>
                                    <input type="text" value={state.name} onClick={e => e.stopPropagation()} onChange={e => handleStateChange(state.id, 'name', e.target.value)} className="bg-transparent font-semibold focus:bg-gray-700/50 rounded p-1 outline-none"/>
                                    <div className="flex items-center">
                                        <button onClick={(e) => { e.stopPropagation(); handleDeleteState(state.id); }} className="p-1 text-red-500 hover:bg-red-500/20 rounded-full"><TrashIcon className="w-4 h-4"/></button>
                                        <button className="p-1 text-gray-400">{expandedStates.has(state.id) ? <ChevronUpIcon className="w-5 h-5"/> : <ChevronDownIcon className="w-5 h-5"/>}</button>
                                    </div>
                                </div>
                                {expandedStates.has(state.id) && (
                                    <div className="p-4 border-t border-gray-700/50 space-y-3">
                                        <div>
                                            <div className="flex justify-between items-center mb-1">
                                                <label className="block text-xs font-medium text-gray-400">State Description</label>
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); handleAutoAnalyze(state.id); }}
                                                    disabled={isAnalyzing || state.referenceImages.length === 0}
                                                    className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-indigo-600/50 text-indigo-300 hover:bg-indigo-600/80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                                    title={state.referenceImages.length === 0 ? "Upload an image to enable analysis" : "Generate description from images"}
                                                >
                                                    {isAnalyzing ? <div className="w-3 h-3 border-2 border-white/50 border-t-white rounded-full animate-spin"></div> : <BotIcon className="w-3 h-3" />}
                                                    <span>Auto-Analyze</span>
                                                </button>
                                            </div>
                                          <textarea value={state.description} onChange={e => handleStateChange(state.id, 'description', e.target.value)} rows={2} className="w-full bg-gray-700/50 border border-gray-600 rounded-md p-2 text-xs focus:ring-cyan-500 focus:border-cyan-500" />
                                        </div>
                                        <div>
                                          <label className="block text-xs font-medium text-gray-400 mb-1">Reference Images</label>
                                          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                                            {state.referenceImages.map((img, idx) => (
                                              <div key={idx} className="relative group aspect-square">
                                                <img src={img} className="w-full h-full object-cover rounded-md"/>
                                                <button onClick={() => handleDeleteImage(state.id, idx)} className="absolute top-1 right-1 bg-black/50 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"><XIcon className="w-3 h-3"/></button>
                                              </div>
                                            ))}
                                            <button onClick={() => { setUploadTarget({envId: editingEnvironment.id, stateId: state.id}); imageUploadRef.current?.click(); }} className="aspect-square flex items-center justify-center border-2 border-dashed border-gray-600 rounded-md hover:border-cyan-500 transition-colors">
                                                <UploadCloudIcon className="w-8 h-8 text-gray-500"/>
                                            </button>
                                          </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )
                    })}
                    <button onClick={handleAddState} className="w-full flex items-center justify-center gap-2 text-sm bg-gray-700/70 hover:bg-gray-700 py-2 rounded-md transition-colors">
                       <PlusIcon className="w-4 h-4"/> Add State
                    </button>
                </div>

              </div>
            ) : (
              <div className="flex items-center justify-center h-full text-gray-500">
                <p>Select an environment to edit or create a new one.</p>
              </div>
            )}
            <input type="file" ref={imageUploadRef} onChange={handleImageUpload} className="hidden" accept="image/*" multiple />
          </main>
        </div>
        
        {editingEnvironment && (
            <footer className="p-4 border-t border-gray-700 flex justify-between items-center flex-shrink-0">
              <button onClick={() => onDelete(editingEnvironment.id)} className="flex items-center gap-2 bg-red-600/80 hover:bg-red-600 text-white font-semibold px-4 py-2 rounded-md text-sm transition-colors">
                  <TrashIcon className="w-4 h-4" /> Delete Environment
              </button>
              <div className="flex items-center gap-3">
                  <button onClick={() => setEditingEnvironment(null)} className="bg-gray-700 hover:bg-gray-600 text-gray-300 font-semibold px-4 py-2 rounded-md text-sm transition-colors">Cancel</button>
                  <button onClick={handleSaveEnvironment} className="flex items-center gap-2 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold px-4 py-2 rounded-md text-sm transition-colors">
                      <SaveIcon className="w-4 h-4" /> Save Changes
                  </button>
              </div>
            </footer>
        )}
      </div>
    </div>
  );
};

export default EnvironmentRepositoryModal;
