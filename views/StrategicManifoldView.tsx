
import React, { useState } from 'react';
import { User, UserRole, NicheType, NICHES } from '../types';
import { gemini } from '../geminiService';

// Added onReturn prop to interface to match usage in App.tsx and ensure architectural consistency
const StrategicManifoldView: React.FC<{ user: User; onReturn: () => void, niche?: NicheType }> = ({ user, onReturn, niche = NicheType.MECHANICAL }) => {
  const config = NICHES[niche];
  const [goal, setGoal] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [strategy, setStrategy] = useState<any>(null);
  const [potentialImage, setPotentialImage] = useState<string | null>(null);
  const [activePhase, setActivePhase] = useState<'S' | 'T' | 'A' | 'R' | null>(null);

  const isOwner = user.role === UserRole.SUPERADMIN || user.role === UserRole.VIP_FAMILY;
  if (!isOwner) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6">
        <div className="bg-slate-900 border border-amber-500/30 rounded-3xl p-10 max-w-md text-center space-y-5 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto text-amber-400">
            <i className="fas fa-lock text-2xl"></i>
          </div>
          <h2 className="text-xl font-orbitron font-black uppercase text-white">Owner Access Only</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            STAR Strategy is reserved exclusively for the platform owner.
          </p>
          <button
            type="button"
            onClick={onReturn}
            className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest transition-all"
          >
            Return to Command Center
          </button>
        </div>
      </div>
    );
  }

  const handleAnalyze = async () => {
    if (!goal.trim()) return;
    setIsAnalyzing(true);
    setPotentialImage(null);
    setActivePhase(null);
    try {
      const [stratResult, imgResult] = await Promise.all([
        gemini.generateStrategy(goal, niche),
        gemini.generatePotentialImage(goal)
      ]);
      if (stratResult && Array.isArray(stratResult.nodes)) {
        setStrategy(stratResult);
        if (stratResult.nodes[0]) setActivePhase(stratResult.nodes[0].phase);
      }
      setPotentialImage(imgResult);
    } catch {
      // handled via fallback inside geminiService
    } finally {
      setIsAnalyzing(false);
    }
  };

  const getPhaseData = (phase: string) => {
    switch (phase) {
      case 'S': return { icon: 'fa-bolt-lightning', label: 'Suggestion', symbol: 'S', name: 'Superman' };
      case 'T': return { icon: 'fa-cross', label: 'Trust', symbol: 'T', name: 'The Cross' };
      case 'A': return { icon: 'fa-atlas', label: 'Achievement', symbol: 'A', name: 'Atlas' };
      case 'R': return { icon: 'fa-dove', label: 'Resilience', symbol: 'R', name: 'The Robin' };
      default: return { icon: 'fa-star', label: 'Phase', symbol: '?', name: 'Node' };
    }
  };

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 space-y-8 pb-20 pt-4">
      <div className="bg-slate-900/90 backdrop-blur-3xl border border-white/5 rounded-[60px] p-12 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-500/5 rounded-full blur-[120px] pointer-events-none"></div>
        
        <div className="flex flex-col md:flex-row justify-between items-center gap-10 mb-16">
          <div className="flex flex-col items-start gap-4">
            {/* Added Return Button to match architectural consistency and fix type error in App.tsx */}
            <button onClick={onReturn} className="bg-slate-900 border border-white/10 px-4 py-2 rounded-xl text-[10px] font-orbitron text-slate-500 hover:text-white flex items-center gap-2 uppercase tracking-widest transition-all mb-2">
              <i className="fas fa-arrow-left"></i> Command
            </button>
            <div className="flex items-center gap-8">
              <div className="w-24 h-24 bg-blue-600 rounded-[35px] flex items-center justify-center text-white shadow-2xl relative group overflow-hidden">
                 <i className="fas fa-star text-4xl group-hover:scale-125 transition-transform duration-700"></i>
                 <div className="absolute inset-0 bg-white/20 animate-pulse opacity-0 group-hover:opacity-100"></div>
              </div>
              <div>
                <h2 className="text-4xl font-orbitron font-black text-white uppercase tracking-tighter">STAR <span className="text-blue-500">Manifold</span></h2>
                <p className="text-slate-500 text-[10px] font-orbitron uppercase tracking-[0.4em] mt-1">Sovereign Logic Generator (v2.6)</p>
              </div>
            </div>
          </div>
          
          <div className="flex bg-black/40 p-2 rounded-3xl border border-white/10 w-full md:w-auto">
             <input 
              type="text" 
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="What vision shall we project?"
              className="bg-transparent px-6 py-4 text-white text-sm outline-none w-full md:w-96 placeholder:text-slate-700 italic"
             />
             <button 
              onClick={handleAnalyze}
              disabled={isAnalyzing}
              className="bg-blue-600 hover:bg-blue-500 text-white px-10 rounded-2xl font-orbitron font-black text-[11px] uppercase tracking-widest transition-all shadow-xl shadow-blue-600/20 active:scale-95 whitespace-nowrap"
             >
              {isAnalyzing ? <i className="fas fa-sync fa-spin"></i> : 'Project'}
             </button>
          </div>
        </div>

        {!strategy && !isAnalyzing && (
          <div className="h-[500px] flex flex-col items-center justify-center text-center opacity-30 space-y-8">
             <i className="fas fa-satellite-dish text-8xl text-slate-800"></i>
             <p className="text-sm font-orbitron uppercase tracking-[0.5em] max-w-sm">Awaiting Architect Input for Sovereign Projection</p>
          </div>
        )}

        {isAnalyzing && (
          <div className="h-[500px] flex flex-col items-center justify-center text-center space-y-12">
             <div className="relative">
                <div className="w-32 h-32 border-4 border-blue-500/10 border-t-blue-500 rounded-full animate-spin"></div>
                <i className="fas fa-bolt absolute inset-0 flex items-center justify-center text-blue-500 animate-pulse text-2xl"></i>
             </div>
             <p className="text-blue-400 font-orbitron animate-pulse text-[11px] uppercase tracking-[0.5em]">Synchronizing STAR Logic Channels...</p>
          </div>
        )}

        {strategy && !isAnalyzing && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 animate-in fade-in duration-1000">
            <div className="lg:col-span-8 space-y-12">
               {/* STAR Journey Visualization */}
               <div className="grid grid-cols-4 gap-4">
                  {['S', 'T', 'A', 'R'].map(p => {
                    const data = getPhaseData(p);
                    const isActive = activePhase === p;
                    return (
                      <div 
                        key={p}
                        onClick={() => setActivePhase(p as any)}
                        className={`p-6 rounded-[35px] border-2 transition-all cursor-pointer flex flex-col items-center text-center gap-3 ${isActive ? 'bg-blue-600/10 border-blue-500 shadow-2xl scale-105' : 'bg-slate-950/50 border-white/5 hover:border-white/10'}`}
                      >
                         <div className={`text-3xl font-orbitron font-black ${isActive ? 'text-blue-400' : 'text-slate-800'}`}>{data.symbol}</div>
                         <div className={`text-[8px] font-orbitron uppercase font-black tracking-widest ${isActive ? 'text-white' : 'text-slate-600'}`}>{data.name}</div>
                      </div>
                    );
                  })}
               </div>

               {/* Detailed Nodes */}
               <div className="space-y-6">
                  {(strategy.nodes || []).map((node: any, i: number) => {
                    const data = getPhaseData(node.phase);
                    const isSelected = activePhase === node.phase;
                    return (
                      <div 
                        key={i} 
                        className={`bg-black/40 border-l-4 rounded-r-[40px] p-8 transition-all duration-700 ${isSelected ? 'border-blue-500 bg-blue-900/5' : 'border-white/5 opacity-50 grayscale scale-[0.98]'}`}
                      >
                         <div className="flex justify-between items-start mb-4">
                            <div className="flex items-center gap-4">
                               <div className="w-10 h-10 rounded-xl bg-slate-900 border border-white/10 flex items-center justify-center text-blue-500">
                                  <i className={`fas ${data.icon}`}></i>
                               </div>
                               <div>
                                  <h4 className="text-white font-bold text-lg uppercase font-orbitron tracking-tight">{node.title}</h4>
                                  <p className="text-[10px] text-slate-500 font-orbitron uppercase tracking-widest">Phase {node.phase} • {data.label}</p>
                               </div>
                            </div>
                            <span className="text-emerald-500 font-orbitron text-[8px] font-bold uppercase border border-emerald-500/20 px-3 py-1 rounded-full">{node.graceNote}</span>
                         </div>
                         <p className="text-sm text-slate-300 italic mb-4 leading-relaxed border-l-2 border-white/5 pl-6">"{node.action}"</p>
                         <div className="bg-slate-950/80 rounded-2xl p-4 flex items-center gap-3">
                            <i className="fas fa-arrow-trend-up text-blue-400 text-xs"></i>
                            <p className="text-[11px] text-blue-400/70 font-orbitron uppercase tracking-widest">Outcome: {node.outcome}</p>
                         </div>
                      </div>
                    );
                  })}
               </div>
            </div>

            <div className="lg:col-span-4 space-y-10">
               {potentialImage && (
                 <div className="bg-slate-950 border border-white/10 rounded-[50px] overflow-hidden shadow-2xl animate-in zoom-in duration-1000 group">
                    <div className="p-6 border-b border-white/5 flex items-center justify-between">
                       <span className="text-[9px] font-orbitron text-slate-500 uppercase tracking-widest font-bold">Projected Horizon</span>
                       <i className="fas fa-eye text-blue-500/20 group-hover:text-blue-500 transition-colors"></i>
                    </div>
                    <img src={potentialImage} className="w-full aspect-[4/3] object-cover grayscale opacity-50 group-hover:grayscale-0 group-hover:opacity-100 transition-all duration-1000" />
                    <div className="p-8 bg-black/40">
                       <p className="text-xs text-slate-400 italic leading-relaxed">"This is the freedom NEXus is engineering for your node."</p>
                    </div>
                 </div>
               )}

               <div className="bg-blue-600/10 border border-blue-500/20 rounded-[50px] p-10 space-y-6">
                  <h3 className="text-xs font-orbitron text-blue-400 uppercase tracking-widest font-bold">Architect's Grace</h3>
                  <div className="space-y-4">
                     {[
                       "Suggestion is the first move of sovereignty.",
                       "Trust is the foundation of the local Body.",
                       "Achievement is the Atlas of our shared potential.",
                       "Resilience is the Robin taking flight."
                     ].map((note, idx) => (
                       <div key={idx} className="flex items-start gap-4">
                          <div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-2"></div>
                          <p className="text-[11px] text-slate-300 italic">"{note}"</p>
                       </div>
                     ))}
                  </div>
               </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default StrategicManifoldView;
