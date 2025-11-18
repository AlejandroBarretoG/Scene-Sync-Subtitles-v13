
import React, { useState, useEffect } from 'react';

interface PromptEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  prompt: string;
  onSave: (newPrompt: string) => void;
  onReset: () => void;
}

const PromptEditorModal: React.FC<PromptEditorModalProps> = ({ isOpen, onClose, prompt, onSave, onReset }) => {
  const [editedPrompt, setEditedPrompt] = useState(prompt);

  useEffect(() => {
    if (isOpen) {
      setEditedPrompt(prompt);
    }
  }, [prompt, isOpen]);

  if (!isOpen) {
    return null;
  }

  const handleSave = () => {
    onSave(editedPrompt);
    onClose();
  };

  const handleReset = () => {
    onReset();
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-gray-800 rounded-lg shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col">
        <header className="p-4 border-b border-gray-700 flex justify-between items-center">
          <h2 className="text-xl font-semibold">AI Prompt Editor</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white text-2xl leading-none">&times;</button>
        </header>
        <main className="p-4 flex-grow overflow-y-auto">
          <p className="text-sm text-gray-400 mb-3">
            This is the prompt used to instruct the AI for scene analysis. You can modify it to change how the analysis is performed. Changes will be saved for this session.
          </p>
          <textarea
            value={editedPrompt}
            onChange={(e) => setEditedPrompt(e.target.value)}
            className="w-full h-[60vh] bg-gray-900/70 border border-gray-600 rounded-md p-3 font-mono text-sm text-gray-300 focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500 outline-none"
            spellCheck="false"
          />
        </main>
        <footer className="p-4 border-t border-gray-700 flex justify-end items-center gap-3">
            <button
                onClick={handleReset}
                className="bg-gray-600 hover:bg-gray-500 text-white font-semibold px-4 py-2 rounded-md text-sm transition-colors"
            >
                Reset to Default
            </button>
          <button
            onClick={onClose}
            className="bg-gray-700 hover:bg-gray-600 text-gray-300 hover:text-white font-semibold px-4 py-2 rounded-md text-sm transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="bg-cyan-600 hover:bg-cyan-500 text-white font-semibold px-4 py-2 rounded-md text-sm transition-colors"
          >
            Save Changes
          </button>
        </footer>
      </div>
    </div>
  );
};

export default PromptEditorModal;
