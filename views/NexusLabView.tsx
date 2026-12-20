import React, { useState, useEffect } from 'react';
import { NEXusEffectMode, SystemAuditReport, MeshProtocolManifest, NicheType, NICHES } from '../types';
import { gemini } from '../geminiService';

interface NexusLabViewProps {
  setNexusMode: (mode: NEXusEffectMode) => void;
  setActiveCampaign: (campaign: any) => void;
  niche?: NicheType;
}

const NexusLabView: React.FC<NexusLabViewProps> = ({ setNexusMode, setActiveCampaign, niche = NicheType.MECHANICAL }) => {
  const config = NICHES[niche];
  const [integrityScore, setIntegrityScore] = useState(100);
  const [activeLog, setActiveLog] = useState<string[]>([]);
  const [isOverdriving, setIsOverdriving] = useState(false);
  const [isAuditing, setIsAuditing] = useState(false);
  const [lastAudit, setLastAudit] = useState<SystemAuditReport | null>(null);
  const [protocolManifest, setProtocolManifest] = useState<MeshProtocolManifest | null>(null);
  const [isFetchingProtocol, setIsFetchingProtocol] = useState(false);

  useEffect(() => {
    const logs = [
      `NEXus Lab Manifold Online for ${config.label}.`,
      "Architect Handshake verified: 2026 Protocol.",
      "Logic Sync: Standing by for probe...",
      "Integrity Score: Stable at 100%."
    ];
    
    let i = 0;
    const timer = setInterval(() => {
      if (i < logs.length) {
        setActiveLog(prev => [logs[i], ...prev].slice(0, 10));
        i++;
      } else {
        clearInterval(timer);
      }
    }, 1200);

    return () => clearInterval(timer);
  }, [niche]);

  const triggerEffect = (mode: NEXusEffectMode, message: string) => {
    setNexusMode(mode);
    setActiveCampaign({ id: Date.now().toString(), message });
  };

  const runAudit = async () => {
    setIsAuditing(true);
    setActiveLog(prev => ["SOVEREIGN_AUDIT_START: Fetching Blueprint State...", ...prev]);
    
    const stats = {
      verifiedSilos: JSON.parse(localStorage.getItem('nexus_verified_silos') || '[]').length,
      floodedSilos: JSON.parse(localStorage.getItem('nexus_flooded_silos') || '[]').length,
      timestamp: new Date().toISOString(),
      detectedComponents: ["AppRoot", "CommandDeck", "SignalHub", "AssetSolder", "SovereignTerminal"]
    };

    try {
      const result = await gemini.performSystemAudit(stats, niche);
      setIntegrityScore(result.integrityScore);
      setLastAudit({
        timestamp: stats.timestamp,
        integrityScore: result.integrityScore,
        integrity: result.integrityScore,
        status: result.status || 'OK',
        activeSilos: stats.verifiedSilos,
        vortexFlow: result.integrityScore * 0.42,
        leaks: result.leaks || [],
        repairPath: result.repairPath || '',
        dependencyWarnings: [],
        recommendations: result.repairPath ? [result.repairPath] : []
      });
      setActiveLog(prev => [`AUDIT_COMPLETE: Signal Integrity ${result.status}.`, ...prev]);
    } finally {
      setIsAuditing(false);
    }
  };

  const fetchProtocol = async () => {
    setIsFetchingProtocol(true);
    setActiveLog(prev => ["PROTOCOL_FETCH: Accessing 2026 Mesh Standards...", ...prev]);
    const manifest = await gemini.fetchMeshProtocol2026(niche);
    if (manifest) {
      setProtocolManifest(manifest);
      setActiveLog(prev => ["PROTOCOL_SYNC: Manifest V" + manifest.version + " received.", ...prev]);
    }
    setIsFetchingProtocol(false);
  };

  const handleOverdrive = () => {
    setIsOverdriving(true);
    triggerEffect(NEXusEffectMode.LOGIC_SYNC, "INITIATING SYSTEM OVERDRIVE. SYNCHRONIZING ALL NODES TO THE SOVEREIGN BLUEPRINT.");
    setTimeout(() => setIsOverdriving(false), 5000);
  };

  return (
    <div className="animate-in fade-in duration-1000 space-y-10 pb-20">
      <div className="flex justify-between items-end">
        <div className="space-y-2">
          <h2 className="text-5xl font-orbitron font-black text-white uppercase tracking-tighter">NEXus <span className="text-emerald-500">Lab</span></h2>
          <p className="text-slate-500 text-[10px] font-orbitron uppercase tracking-widest">Sovereign Effect Manifold & Self-Repair Deck</p>
        </div>
        <div className="flex gap-4">
           <button 
            onClick={fetchProtocol} disabled={isFetchingProtocol}
            className={`px-8 py-4 rounded-2xl border-2 font-orbitron font-black text-[10px] uppercase tracking-widest transition-all ${isFetchingProtocol ? 'bg-amber-600 border-amber-400 text-white animate-pulse' : 'bg-slate-900 border-white/10 text-slate-500 hover:text-white shadow-xl'}`}
           >
             {isFetchingProtocol ? 'FETCHING MANIFEST...' : 'FETCH 2026 PROTOCOL'}
           </button>
           <button 
            onClick={runAudit} disabled={isAuditing}
            className={`px-8 py-4 rounded-2xl border-2 font-orbitron font-black text-[10px] uppercase tracking-widest transition-all ${isAuditing ? 'bg-blue-600 border-blue-400 text-white animate-pulse' : 'bg-slate-900 border-white/10 text-slate-500 hover:text-white shadow-xl'}`}
           >
             {isAuditing ? 'VERIFYING BLUEPRINT...' : 'RUN SOVEREIGN AUDIT'}
           </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Core Control Panel */}
        <div className="lg:col-span-8 space-y-8">
           <div className="bg-[#0a0a0c] border border-emerald-500/20 rounded-[50px] p-10 md:p-16 shadow-2xl relative overflow-hidden">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.05)_0,transparent_80%)] pointer-events-none"></div>
              
              <div className="relative z-10 space-y-12">
                 {protocolManifest && (
                    <div className="bg-amber-500/10 border border-amber-500/30 rounded-3xl p-10 animate-in zoom-in shadow-inner">
                       <div className="flex justify-between items-start mb-6">
                          <h3 className="text-xl font-orbitron font-black text-white uppercase tracking-tighter">Mesh Manifest V{protocolManifest.version}</h3>
                          <span className="text-[10px] font-mono text-amber-400">UPDATED: {protocolManifest.lastUpdate}</span>
                       </div>
                       <div className="grid grid-cols-3 gap-6 mb-8">
                          <div className="p-4 bg-black/40 rounded-xl border border-white/5">
                             <div className="text-[8px] text-slate-500 uppercase font-black mb-1">Verification</div>
                             <div className="text-[10px] text-white italic">"{protocolManifest.standards.verification}"</div>
                          </div>
                          <div className="p-4 bg-black/40 rounded-xl border border-white/5">
                             <div className="text-[8px] text-slate-500 uppercase font-black mb-1">Encryption</div>
                             <div className="text-[10px] text-white italic">"{protocolManifest.standards.encryption}"</div>
                          </div>
                          <div className="p-4 bg-black/40 rounded-xl border border-white/5">
                             <div className="text-[8px] text-slate-500 uppercase font-black mb-1">Logistics</div>
                             <div className="text-[10px] text-white italic">"{protocolManifest.standards.logistics}"</div>
                          </div>
                       </div>
                       <div className="flex flex-wrap gap-2">
                          {protocolManifest.handshakeRequirements.map((req, i) => (
                             <span key={i} className="text-[8px] font-orbitron bg-amber-500/10 text-amber-500/80 px-3 py-1 rounded-full border border-amber-500/20 uppercase font-black">{req}</span>
                          ))}
                       </div>
                    </div>
                 )}

                 {lastAudit && (
                   <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-3xl p-10 flex items-center justify-between animate-in zoom-in shadow-inner">
                      <div className="flex items-center gap-8">
                         <div className="w-20 h-20 rounded-[30px] bg-emerald-600/20 flex items-center justify-center text-emerald-400 border border-emerald-500/20 shadow-xl">
                            <i className="fas fa-shield-check text-3xl"></i>
                         </div>
                         <div>
                            <div className="text-white font-black font-orbitron text-xl uppercase tracking-tighter">Blueprint Sync: {lastAudit.integrity}%</div>
                            <p className="text-[10px] text-slate-500 uppercase tracking-widest font-black">Status: {lastAudit.leaks.length === 0 ? 'NO LEAKS DETECTED' : `${lastAudit.leaks.length} VULNERABILITIES`}</p>
                         </div>
                      </div>
                      <div className="text-right">
                         <div className="text-[9px] text-slate-500 uppercase font-black mb-1">Architect Recommendation</div>
                         <div className="text-xs text-emerald-500 font-bold italic">"{lastAudit.recommendations?.[0] || 'Maintain current trajectory.'}"</div>
                      </div>
                   </div>
                 )}

                 <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                    {[
                      { mode: NEXusEffectMode.MASK, label: 'Signal Mask', icon: 'fa-user-ninja', msg: 'Hiding origin nodes from corporate scrapers.' },
                      { mode: NEXusEffectMode.TRAP, label: 'Vortex Trap', icon: 'fa-radiation', msg: 'Baiting unauthorized indexers into a recursive loop.' },
                      { mode: NEXusEffectMode.SHELF, label: 'Blueprint Shelf', icon: 'fa-book-bookmark', msg: 'Lifting local assets to the top of the neighbor index.' },
                      { mode: NEXusEffectMode.DOMINATION_DEMO, label: 'Sovereign View', icon: 'fa-dragon', msg: 'Projecting 2026 Architectural dominance.' }
                    ].map((effect) => (
                      <button 
                        key={effect.mode}
                        onClick={() => triggerEffect(effect.mode, effect.msg)}
                        className="bg-black/40 border border-white/5 p-10 rounded-[40px] flex flex-col items-center gap-6 hover:border-emerald-500/40 hover:bg-emerald-500/5 transition-all group shadow-inner"
                      >
                         <div className="w-20 h-20 rounded-[30px] bg-slate-800 flex items-center justify-center text-emerald-500 border border-white/5 group-hover:scale-110 group-hover:bg-emerald-600 group-hover:text-white transition-all shadow-2xl">
                            <i className={`fas ${effect.icon} text-3xl`}></i>
                         </div>
                         <div className="text-center">
                            <div className="text-[10px] font-orbitron font-black text-white uppercase tracking-[0.2em] mb-1">{effect.label}</div>
                            <div className="text-[8px] text-slate-700 uppercase font-black">Ready to Project</div>
                         </div>
                      </button>
                    ))}
                 </div>
              </div>
           </div>
        </div>

        {/* Logs & Diagnostics */}
        <div className="lg:col-span-4 space-y-8">
           <div className="bg-[#0a0a0c] border border-white/5 rounded-[50px] p-10 flex flex-col h-full shadow-2xl">
              <h3 className="text-[11px] font-orbitron font-black text-slate-500 uppercase tracking-widest mb-8 border-b border-white/5 pb-4">Diagnostic Signal Logs</h3>
              <div className="flex-grow space-y-6">
                 {activeLog.map((log, i) => (
                   <div key={i} className="flex gap-4 animate-in slide-in-from-left-4">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2 flex-shrink-0"></div>
                      <p className="text-[10px] text-slate-400 italic font-mono leading-relaxed">"{log}"</p>
                   </div>
                 ))}
              </div>
              <div className="pt-8 mt-8 border-t border-white/5">
                 <div className="flex justify-between text-[10px] font-orbitron text-slate-600 uppercase mb-4 font-black">
                    <span>Sovereign Integrity</span>
                    <span className="text-emerald-500">{integrityScore}%</span>
                 </div>
                 <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden shadow-inner">
                    <div className="h-full bg-emerald-500 shadow-[0_0_10px_#10b981]" style={{ width: `${integrityScore}%` }}></div>
                 </div>
              </div>
           </div>
        </div>
      </div>
    </div>
  );
};

export default NexusLabView;