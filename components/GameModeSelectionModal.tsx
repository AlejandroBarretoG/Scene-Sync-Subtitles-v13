import React, { useState } from 'react';
import { GameMode } from '../types';
import { Gamepad2Icon, CheckIcon } from './icons';

interface GameModeSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStartGame: (mode: GameMode) => void;
}

const GameModeSelectionModal: React.FC<GameModeSelectionModalProps> = ({ isOpen, onClose, onStartGame }) => {
  const [selectedMode, setSelectedMode] = useState<GameMode | null>(null);

  if (!isOpen) return null;

  const handleStart = () => {
    if (selectedMode !== null) {
      onStartGame(selectedMode);
    }
  };
  
  const modes = [
    {
        mode: GameMode.CLASSIC,
        title: "Classic Mode",
        description: "Confía en tu instinto. Marca los cortes de escena basándote únicamente en tu percepción. Tu feedback ayuda a entrenar nuestro sistema.",
    },
    {
        mode: GameMode.GUIDED,
        title: "Guided Mode",
        description: "Aprende y practica. Te mostraremos los cortes de escena que nuestro algoritmo detectó para que puedas entrenar tu ojo.",
    },
    {
        mode: GameMode.COMMUNITY_SYNC,
        title: "Community Sync",
        description: "El desafío definitivo. Distingue los cortes de escena reales del 'eco' de la comunidad. ¿Puedes evitar las trampas y encontrar la señal en el ruido?",
    },
  ];

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-gray-800 rounded-lg shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col">
        <header className="p-4 border-b border-gray-700 flex justify-between items-center">
          <h2 className="text-xl font-semibold">Select Game Mode</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white text-2xl leading-none">&times;</button>
        </header>
        <main className="p-6 flex-grow overflow-y-auto">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {modes.map(({mode, title, description}) => (
                    <div
                        key={mode}
                        onClick={() => setSelectedMode(mode)}
                        className={`p-6 bg-gray-900/50 rounded-lg cursor-pointer transition-all duration-200 border-2 ${selectedMode === mode ? 'border-cyan-500 scale-105 shadow-lg shadow-cyan-500/10' : 'border-gray-700 hover:border-gray-600'}`}
                    >
                        <div className="flex justify-between items-center mb-3">
                            <h3 className="font-bold text-lg text-white">{title}</h3>
                            <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${selectedMode === mode ? 'bg-cyan-500 border-cyan-400' : 'border-gray-600'}`}>
                                {selectedMode === mode && <CheckIcon className="w-4 h-4 text-white"/>}
                            </div>
                        </div>
                        <p className="text-sm text-gray-400">{description}</p>
                    </div>
                ))}
            </div>
        </main>
        <footer className="p-4 border-t border-gray-700 flex justify-end items-center gap-3">
          <button
            onClick={onClose}
            className="bg-gray-700 hover:bg-gray-600 text-gray-300 hover:text-white font-semibold px-4 py-2 rounded-md text-sm transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleStart}
            disabled={selectedMode === null}
            className="flex items-center gap-2 bg-purple-600 hover:bg-purple-500 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-semibold px-6 py-2 rounded-md text-sm transition-colors"
          >
            <Gamepad2Icon className="w-5 h-5" />
            Start Game
          </button>
        </footer>
      </div>
    </div>
  );
};

export default GameModeSelectionModal;
