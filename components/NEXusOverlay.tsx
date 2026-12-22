import React, { useState, useEffect } from 'react';
import { NEXusEffectMode, NEXusCampaign } from '../types';

interface NEXusOverlayProps {
  mode?: NEXusEffectMode;
  campaign?: NEXusCampaign;
  onClose: () => void;
}

const NEXusOverlay: React.FC<NEXusOverlayProps> = ({ mode = NEXusEffectMode.MASK, campaign, onClose }) => {
  const [isVisible, setIsVisible] = useState(true);
  const [glitch, setGlitch] = useState(false);

  useEffect(() => {
    setIsVisible(true);
    if (mode === NEXusEffectMode.TRAP || mode === NEXusEffectMode.DOMINATION_DEMO || mode === NEXusEffectMode.RED_CARPET || mode === NEXusEffectMode.SPOOKY) {
      setGlitch(true);
      const glitchTimer = setInterval(() => setGlitch(prev => !prev), 150);
      setTimeout(() => clearInterval(glitchTimer), 2000);
    }

    const timer = setTimeout(() => {
      if (mode !== NEXusEffectMode.SHELF) {
        setIsVisible(false);
        if (typeof onClose === 'function') {
          onClose();
        }
      }
    }, 8000);

    return () => clearTimeout(timer);
  }, [mode, onClose]);

  if (!isVisible) return null;

  const getOverlayStyle = () => {
    switch (mode) {
      case NEXusEffectMode.TRAP: return "fixed inset-0 flex items-center justify-center bg-red-600/10 backdrop-blur-[4px] pointer-events-none";
      case NEXusEffectMode.DOMINATION_DEMO: return "fixed inset-0 flex items-center justify-center bg-blue-600/10 backdrop-blur-[4px] pointer-events-none";
      case NEXusEffectMode.RED_CARPET: return "fixed inset-0 flex items-center justify-center bg-amber-600/15 backdrop-blur-[8px] pointer-events-none";
      case NEXusEffectMode.SPOOKY: return "fixed inset-0 flex items-center justify-center bg-purple-900/20 backdrop-blur-[6px] pointer-events-none";
      case NEXusEffectMode.SHELF: return "fixed top-24 right-12 scale-90";
      default: return "fixed bottom-12 left-12";
    }
  };

  const themeColors = {
    [NEXusEffectMode.TRAP]: "border-red-600 shadow-red-600/50 text-red-500",
    [NEXusEffectMode.DOMINATION_DEMO]: "border-blue-500 shadow-blue-500/60 text-blue-400",
    [NEXusEffectMode.RED_CARPET]: "border-amber-400 shadow-amber-500/60 text-amber-300",
    [NEXusEffectMode.LOGIC_SYNC]: "border-indigo-500/50 shadow-indigo-500/20 text-indigo-400",
    [NEXusEffectMode.SPOOKY]: "border-orange-500 shadow-orange-500/60 text-orange-400",
    default: "border-blue-400/50 shadow-blue-400/20 text-blue-400"
  };

  const currentTheme = themeColors[mode as keyof typeof themeColors] || themeColors.default;

  return (
    <div className={`${getOverlayStyle()} z-[3000] transition-all duration-500 ${isVisible ? 'opacity-100' : 'opacity-0'}`}>
      <div className={`flex flex-col items-start max-w-[400px] pointer-events-auto ${glitch ? 'animate-pulse scale-105' : ''} relative`}>
        <button 
          onClick={() => {
            setIsVisible(false);
            if (typeof onClose === 'function') {
              onClose();
            }
          }}
          className="absolute -top-4 -right-4 w-10 h-10 bg-slate-900 border border-white/20 rounded-full flex items-center justify-center text-slate-500 hover:text-white hover:border-white transition-all z-[3001] shadow-2xl"
        >
          <i className="fas fa-times"></i>
        </button>
        
        <div className={`mb-4 bg-slate-950/95 border p-10 rounded-[50px] shadow-2xl backdrop-blur-3xl relative ${currentTheme}`}>
           <h4 className="text-[10px] font-orbitron font-bold uppercase tracking-[0.4em] mb-4 flex items-center gap-3">
             <i className={`fas ${
               mode === NEXusEffectMode.DOMINATION_DEMO ? 'fa-satellite-dish' : 
               mode === NEXusEffectMode.RED_CARPET ? 'fa-crown animate-bounce' : 
               mode === NEXusEffectMode.TRAP ? 'fa-radiation' : 
               mode === NEXusEffectMode.SPOOKY ? 'fa-ghost animate-bounce' : 'fa-headset'
             } animate-pulse`}></i>
             {
               mode === NEXusEffectMode.DOMINATION_DEMO ? "SOVEREIGN PROJECTION" : 
               mode === NEXusEffectMode.RED_CARPET ? "SOVEREIGN WELCOME" : 
               mode === NEXusEffectMode.TRAP ? "HEIST ANTICIPATED" : 
               mode === NEXusEffectMode.SPOOKY ? "PHANTOM OVERLAY" : "NEXus Liaison"
             }
           </h4>
           
           <div className="text-[13px] font-orbitron text-white italic tracking-tight leading-relaxed">
             {mode === NEXusEffectMode.TRAP ? (
                <div className="space-y-4">
                  <p>"⏃⌰⟟⟒⋏ ⌇⟟☌⋏⏃⌰ ⟟⋏⟊⟒☊⏁⟒☊⏁ - TRICK DETECTED!"</p>
                  <p>"Pride is a shallow knowledge. Decoying corporate signal to recursive loop."</p>
                </div>
             ) : mode === NEXusEffectMode.SPOOKY ? (
                <div className="space-y-4">
                  <p>"⌰⟟⌇⏁⟒⋏ ⏁⍜ ⏁⊏⟒ ⌇⊑⎅⍜⍙⌇..."</p>
                  <p>"Trick or Treat, Architect? Halloween special effects active in the Sovereign Hub."</p>
                </div>
             ) : mode === NEXusEffectMode.DOMINATION_DEMO || mode === NEXusEffectMode.RED_CARPET ? (
                <div className="space-y-4">
                   <p>{
                     mode === NEXusEffectMode.RED_CARPET ? 
                     "Recognizing the Godin Family Legacy. Systems fully optimized for your presence." : 
                     "I see your current structure. It is isolated. Silos will bridge this gap."
                   }</p>
                   <p className={`${mode === NEXusEffectMode.RED_CARPET ? 'text-amber-300 font-bold' : 'text-blue-300'} text-[11px]`}>
                     "{campaign?.message}"
                   </p>
                </div>
             ) : campaign ? (
               `"${campaign.message}"`
             ) : (
               `"Macro Logic synchronized. Strategy is the only move left."`
             )}
           </div>

           <div className="absolute -bottom-2 left-10 w-6 h-6 bg-slate-950 border-r border-b border-inherit rotate-45"></div>
        </div>

        <div className={`w-20 h-20 bg-slate-900 rounded-[30px] border shadow-2xl flex items-center justify-center transition-all ${currentTheme}`}>
           <i className={`fas ${
             mode === NEXusEffectMode.DOMINATION_DEMO ? 'fa-dragon' : 
             mode === NEXusEffectMode.RED_CARPET ? 'fa-chess-king' : 
             mode === NEXusEffectMode.TRAP ? 'fa-skull' : 
             mode === NEXusEffectMode.SPOOKY ? 'fa-bat' : 'fa-headset'
           } text-3xl`}></i>
        </div>
      </div>
    </div>
  );
};

export default NEXusOverlay;