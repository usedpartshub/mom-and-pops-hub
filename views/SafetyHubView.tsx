
import React, { useState } from 'react';
import { NicheType, NICHES } from '../types';

const SafetyHubView: React.FC<{ onRespawn: () => void, niche?: NicheType }> = ({ onRespawn, niche = NicheType.MECHANICAL }) => {
  const config = NICHES[niche];
  const [showProtection, setShowProtection] = useState(false);
  const [isMeshActive, setIsMeshActive] = useState(false);

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-8 pb-20">
      <div className="bg-red-600/10 border border-red-500/30 rounded-3xl p-8 holographic-glow relative overflow-hidden">
        <div className="absolute -right-10 -top-10 w-40 h-40 bg-red-600/20 rounded-full blur-3xl animate-pulse"></div>
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 bg-red-600 rounded-2xl flex items-center justify-center shadow-lg shadow-red-600/40">
              <i className="fas fa-kit-medical text-3xl text-white"></i>
            </div>
            <div>
              <h2 className="text-3xl font-orbitron font-bold text-red-500 tracking-tighter uppercase">{config.label} Safety <span className="text-xs text-white/50 block mt-1">Era 2026</span></h2>
              <p className="text-slate-400 text-sm">NEXus is your emergency spotter. Grid-down prepared for {config.label}.</p>
            </div>
          </div>
          <div className="flex gap-4">
            <button 
              onClick={onRespawn}
              className="bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] px-8 py-3 rounded-xl font-bold transition-all shadow-xl flex items-center gap-2"
            >
              <i className="fas fa-satellite-dish"></i> INITIALIZE RESPAWN
            </button>
            <button 
              onClick={() => setShowProtection(true)}
              className="bg-white/5 border border-white/10 text-slate-400 font-orbitron text-[10px] px-6 py-3 rounded-xl font-bold transition-all hover:bg-white/10 hover:text-white flex items-center gap-2"
            >
              <i className="fas fa-shield-halved"></i> SHIELD DOCS
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <SafetyCard 
          icon="fas fa-tower-broadcast" 
          title="Grid-Down: MESH" 
          color="blue"
          steps={["Switch to Bluetooth P2P", "Enable 2G/3G low-frequency", "Turn node into emitted station", "Sync with Boissevain Mesh"]}
        />
        <SafetyCard 
          icon="fas fa-droplet" 
          title="Medical: Bleeding" 
          color="red"
          steps={["Apply direct pressure", "Elevate above heart", "Use clean gauze/cloth", "Apply tourniquet only if critical"]}
        />
        <SafetyCard 
          icon="fas fa-fire-extinguisher" 
          title="Fire: Shop Risks" 
          color="orange"
          steps={["Class B: Gas/Oil (No Water!)", "Class C: Electrical (Cut Power)", "Class D: Metals (Specialized)", "Always maintain escape paths"]}
        />
        <SafetyCard 
          icon="fas fa-gavel" 
          title="Legal: Rule Compliance" 
          color="emerald"
          steps={["Boissevain local ordinances", "Waiver sign-off is mandatory", "Document shop inventory", "Safety gear must be worn"]}
        />
      </div>

      {showProtection && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xl flex items-center justify-center p-4">
           <div className="bg-slate-900 border border-blue-500/30 rounded-3xl w-full max-w-2xl p-8 relative overflow-hidden animate-in zoom-in-95 duration-300 shadow-[0_0_100px_rgba(37,99,235,0.2)]">
              <div className="absolute top-0 right-0 p-4">
                <button onClick={() => setShowProtection(false)} className="text-slate-500 hover:text-white transition-colors text-2xl">
                  <i className="fas fa-times"></i>
                </button>
              </div>
              <div className="mb-8">
                <h3 className="text-2xl font-orbitron font-bold text-blue-400 mb-2">The Architect's Shield</h3>
                <p className="text-[10px] text-slate-500 font-orbitron uppercase tracking-widest">Sovereign Integrity Document</p>
              </div>
              <div className="space-y-6 text-sm text-slate-300 leading-relaxed max-h-[60vh] overflow-y-auto pr-4 custom-scrollbar">
                 <p className="font-bold border-l-2 border-blue-500 pl-4">Statement of Intent:</p>
                 <p>
                   Mom and Pop's Hub and the NEXus extension are protected by the **Safety Switch**. In case of emergency, the community can respond for all of us. This is a "Hello Accessible" style community—built for the grid down but resilient enough for the stars.
                 </p>
                 <p className="italic">
                   "Expected through the door, but coming through the windows. Micro to Macro. We live as one."
                 </p>
              </div>
              <div className="mt-8 pt-6 border-t border-white/5">
                 <button 
                  onClick={() => setShowProtection(false)}
                  className="w-full bg-blue-600 hover:bg-blue-500 text-white font-orbitron font-bold py-4 rounded-xl shadow-xl transition-all"
                 >
                    ACKNOWLEDGE THE MISSION
                 </button>
              </div>
           </div>
        </div>
      )}
    </div>
  );
};

const SafetyCard = ({ icon, title, steps, color }: any) => (
  <div className={`bg-slate-900/50 border border-${color}-500/20 rounded-2xl p-6 hover:border-${color}-500/50 transition-all group`}>
    <div className={`w-12 h-12 rounded-xl bg-${color}-500/10 flex items-center justify-center text-${color}-500 mb-4 border border-${color}-500/20 group-hover:scale-110 transition-transform`}>
      <i className={`${icon} text-xl`}></i>
    </div>
    <h3 className="text-sm font-bold mb-4 font-orbitron uppercase tracking-tight">{title}</h3>
    <ul className="space-y-2">
      {steps.map((step: string, i: number) => (
        <li key={i} className="flex items-start gap-2 text-[10px] text-slate-400 leading-tight">
          <span className={`text-${color}-500 mt-0.5`}>•</span>
          {step}
        </li>
      ))}
    </ul>
  </div>
);

export default SafetyHubView;
