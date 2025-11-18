
import React, { useState, useEffect, useRef } from 'react';
import { GlobalObject, GlobalObjectVariant } from '../types';
import { PlusIcon, SaveIcon, TrashIcon, UploadCloudIcon, XIcon, ChevronDownIcon, ChevronUpIcon, BotIcon } from './icons';

interface ObjectRepositoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  objects: GlobalObject[];
  onSave: (object: GlobalObject) => void;
  onDelete: (objectId: string) => void;
  onAnalyzeVariant: (objectId: string, variantId: string) => Promise<void>;
}

const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = error => reject(error);
    });
};

const emptyObject = (): GlobalObject => ({
  id: `obj_${Date.now()}`,
  name: '',
  description: '',
  narrativeImportance: '',
  variants: [],
});

const emptyVariant = (): GlobalObjectVariant => ({
  id: `variant_${Date.now()}`,
  name: 'Default',
  description: '',
  referenceImages: [],
});

const ObjectRepositoryModal: React.FC<ObjectRepositoryModalProps> = ({ isOpen, onClose, objects, onSave, onDelete, onAnalyzeVariant }) => {
  const [editingObject, setEditingObject] = useState<GlobalObject | null>(null);
  const [expandedVariants, setExpandedVariants] = useState<Set<string>>(new Set());
  const imageUploadRef = useRef<HTMLInputElement>(null);
  const [uploadTarget, setUploadTarget] = useState<{objId: string, variantId: string} | null>(null);
  const [analyzingVariantId, setAnalyzingVariantId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setEditingObject(null);
      setExpandedVariants(new Set());
      setAnalyzingVariantId(null);
    }
  }, [isOpen]);
  
  useEffect(() => {
    if (editingObject) {
      const updatedObject = objects.find(o => o.id === editingObject.id);
      if (updatedObject) {
        setEditingObject(JSON.parse(JSON.stringify(updatedObject)));
      }
    }
  }, [objects]);

  if (!isOpen) return null;

  const handleAddNewObject = () => {
    const newObj = emptyObject();
    newObj.variants.push(emptyVariant());
    setEditingObject(newObj);
    setExpandedVariants(new Set([newObj.variants[0].id]));
  };

  const handleSelectObject = (obj: GlobalObject) => {
    setEditingObject(JSON.parse(JSON.stringify(obj)));
    setExpandedVariants(new Set(obj.variants.length > 0 ? [obj.variants[0].id] : []));
  };
  
  const handleObjectChange = (field: keyof GlobalObject, value: any) => {
    if (!editingObject) return;
    setEditingObject({ ...editingObject, [field]: value });
  };
  
  const handleVariantChange = (variantId: string, field: keyof GlobalObjectVariant, value: any) => {
    if (!editingObject) return;
    const newVariants = editingObject.variants.map(variant => 
      variant.id === variantId ? { ...variant, [field]: value } : variant
    );
    setEditingObject({ ...editingObject, variants: newVariants });
  };
  
  const handleAddVariant = () => {
    if (!editingObject) return;
    const newVariant = emptyVariant();
    const newVariants = [...editingObject.variants, newVariant];
    setEditingObject({ ...editingObject, variants: newVariants });
    setExpandedVariants(prev => new Set(prev).add(newVariant.id));
  };

  const handleDeleteVariant = (variantId: string) => {
    if (!editingObject || editingObject.variants.length <= 1) {
        alert("An object must have at least one variant.");
        return;
    }
    const newVariants = editingObject.variants.filter(variant => variant.id !== variantId);
    setEditingObject({ ...editingObject, variants: newVariants });
  };

  const handleSaveObject = () => {
    if (editingObject && editingObject.name.trim()) {
        onSave(editingObject);
        setEditingObject(null);
    } else {
        alert("Object name cannot be empty.");
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !uploadTarget || !editingObject) return;
    const files = Array.from(e.target.files);
    const base64Images = await Promise.all(files.map(fileToBase64));
    
    const newVariants = editingObject.variants.map(variant => {
      if (variant.id === uploadTarget.variantId) {
        return { ...variant, referenceImages: [...variant.referenceImages, ...base64Images] };
      }
      return variant;
    });
    setEditingObject({ ...editingObject, variants: newVariants });
    setUploadTarget(null);
    if (imageUploadRef.current) imageUploadRef.current.value = '';
  };

  const handleDeleteImage = (variantId: string, imageIndex: number) => {
    if (!editingObject) return;
    const newVariants = editingObject.variants.map(variant => {
        if (variant.id === variantId) {
            const newImages = variant.referenceImages.filter((_, idx) => idx !== imageIndex);
            return { ...variant, referenceImages: newImages };
        }
        return variant;
    });
    setEditingObject({ ...editingObject, variants: newVariants });
  };
  
  const handleAutoAnalyze = async (variantId: string) => {
      if (!editingObject) return;
      setAnalyzingVariantId(variantId);
      await onAnalyzeVariant(editingObject.id, variantId);
      setAnalyzingVariantId(null);
  };

  const toggleVariant = (variantId: string) => {
    setExpandedVariants(prev => {
        const newSet = new Set(prev);
        if (newSet.has(variantId)) {
            newSet.delete(variantId);
        } else {
            newSet.add(variantId);
        }
        return newSet;
    });
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-gray-800 rounded-lg shadow-2xl w-full max-w-6xl max-h-[90vh] flex flex-col">
        <header className="p-4 border-b border-gray-700 flex justify-between items-center flex-shrink-0">
          <h2 className="text-xl font-semibold">Object Repository</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white text-2xl leading-none">&times;</button>
        </header>
        
        <div className="flex-grow flex min-h-0">
          {/* Left: Object List */}
          <aside className="w-1/3 p-4 border-r border-gray-700 overflow-y-auto">
            <button onClick={handleAddNewObject} className="w-full flex items-center justify-center gap-2 mb-4 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold py-2 px-4 rounded-md transition-colors text-sm">
                <PlusIcon className="w-4 h-4"/> Create New Object
            </button>
            <ul className="space-y-2">
                {objects.map(obj => (
                    <li key={obj.id} onClick={() => handleSelectObject(obj)} className={`p-3 rounded-md cursor-pointer transition-colors ${editingObject?.id === obj.id ? 'bg-cyan-800/70' : 'bg-gray-700/50 hover:bg-gray-700'}`}>
                        <p className="font-semibold text-gray-200">{obj.name}</p>
                        <p className="text-xs text-gray-400 truncate">{obj.description}</p>
                    </li>
                ))}
            </ul>
          </aside>

          {/* Right: Editor */}
          <main className="w-2/3 p-6 overflow-y-auto">
            {editingObject ? (
              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">Object Name</label>
                  <input type="text" value={editingObject.name} onChange={e => handleObjectChange('name', e.target.value)} className="w-full bg-gray-900/70 border border-gray-600 rounded-md p-2 text-sm focus:ring-cyan-500 focus:border-cyan-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">Overall Description</label>
                  <textarea value={editingObject.description} onChange={e => handleObjectChange('description', e.target.value)} rows={2} className="w-full bg-gray-900/70 border border-gray-600 rounded-md p-2 text-sm focus:ring-cyan-500 focus:border-cyan-500" />
                </div>
                 <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">Narrative Importance</label>
                  <input type="text" value={editingObject.narrativeImportance} onChange={e => handleObjectChange('narrativeImportance', e.target.value)} className="w-full bg-gray-900/70 border border-gray-600 rounded-md p-2 text-sm focus:ring-cyan-500 focus:border-cyan-500" placeholder="e.g., Plot device, background prop..." />
                </div>
                
                <div className="space-y-3">
                    <h3 className="text-lg font-semibold border-b border-gray-700 pb-2">Variants</h3>
                    {editingObject.variants.map(variant => {
                        const isAnalyzing = analyzingVariantId === variant.id;
                        return (
                            <div key={variant.id} className="bg-gray-900/50 rounded-lg">
                                <div className="p-3 flex justify-between items-center cursor-pointer" onClick={() => toggleVariant(variant.id)}>
                                    <input type="text" value={variant.name} onClick={e => e.stopPropagation()} onChange={e => handleVariantChange(variant.id, 'name', e.target.value)} className="bg-transparent font-semibold focus:bg-gray-700/50 rounded p-1 outline-none"/>
                                    <div className="flex items-center">
                                        <button onClick={(e) => { e.stopPropagation(); handleDeleteVariant(variant.id); }} className="p-1 text-red-500 hover:bg-red-500/20 rounded-full"><TrashIcon className="w-4 h-4"/></button>
                                        <button className="p-1 text-gray-400">{expandedVariants.has(variant.id) ? <ChevronUpIcon className="w-5 h-5"/> : <ChevronDownIcon className="w-5 h-5"/>}</button>
                                    </div>
                                </div>
                                {expandedVariants.has(variant.id) && (
                                    <div className="p-4 border-t border-gray-700/50 space-y-3">
                                        <div>
                                            <div className="flex justify-between items-center mb-1">
                                                <label className="block text-xs font-medium text-gray-400">Variant Description</label>
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); handleAutoAnalyze(variant.id); }}
                                                    disabled={isAnalyzing || variant.referenceImages.length === 0}
                                                    className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-indigo-600/50 text-indigo-300 hover:bg-indigo-600/80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                                    title={variant.referenceImages.length === 0 ? "Upload an image to enable analysis" : "Generate description from images"}
                                                >
                                                    {isAnalyzing ? <div className="w-3 h-3 border-2 border-white/50 border-t-white rounded-full animate-spin"></div> : <BotIcon className="w-3 h-3" />}
                                                    <span>Auto-Analyze</span>
                                                </button>
                                            </div>
                                          <textarea value={variant.description} onChange={e => handleVariantChange(variant.id, 'description', e.target.value)} rows={2} className="w-full bg-gray-700/50 border border-gray-600 rounded-md p-2 text-xs focus:ring-cyan-500 focus:border-cyan-500" />
                                        </div>
                                        <div>
                                          <label className="block text-xs font-medium text-gray-400 mb-1">Reference Images</label>
                                          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                                            {variant.referenceImages.map((img, idx) => (
                                              <div key={idx} className="relative group aspect-square">
                                                <img src={img} className="w-full h-full object-cover rounded-md"/>
                                                <button onClick={() => handleDeleteImage(variant.id, idx)} className="absolute top-1 right-1 bg-black/50 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"><XIcon className="w-3 h-3"/></button>
                                              </div>
                                            ))}
                                            <button onClick={() => { setUploadTarget({objId: editingObject.id, variantId: variant.id}); imageUploadRef.current?.click(); }} className="aspect-square flex items-center justify-center border-2 border-dashed border-gray-600 rounded-md hover:border-cyan-500 transition-colors">
                                                <UploadCloudIcon className="w-8 h-8 text-gray-500"/>
                                            </button>
                                          </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )
                    })}
                    <button onClick={handleAddVariant} className="w-full flex items-center justify-center gap-2 text-sm bg-gray-700/70 hover:bg-gray-700 py-2 rounded-md transition-colors">
                       <PlusIcon className="w-4 h-4"/> Add Variant
                    </button>
                </div>

              </div>
            ) : (
              <div className="flex items-center justify-center h-full text-gray-500">
                <p>Select an object to edit or create a new one.</p>
              </div>
            )}
            <input type="file" ref={imageUploadRef} onChange={handleImageUpload} className="hidden" accept="image/*" multiple />
          </main>
        </div>
        
        {editingObject && (
            <footer className="p-4 border-t border-gray-700 flex justify-between items-center flex-shrink-0">
              <button onClick={() => onDelete(editingObject.id)} className="flex items-center gap-2 bg-red-600/80 hover:bg-red-600 text-white font-semibold px-4 py-2 rounded-md text-sm transition-colors">
                  <TrashIcon className="w-4 h-4" /> Delete Object
              </button>
              <div className="flex items-center gap-3">
                  <button onClick={() => setEditingObject(null)} className="bg-gray-700 hover:bg-gray-600 text-gray-300 font-semibold px-4 py-2 rounded-md text-sm transition-colors">Cancel</button>
                  <button onClick={handleSaveObject} className="flex items-center gap-2 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold px-4 py-2 rounded-md text-sm transition-colors">
                      <SaveIcon className="w-4 h-4" /> Save Changes
                  </button>
              </div>
            </footer>
        )}
      </div>
    </div>
  );
};

export default ObjectRepositoryModal;