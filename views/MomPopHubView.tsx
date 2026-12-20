
import React, { useState } from 'react';
import { NicheType, NICHES } from '../types';

const MomPopHubView: React.FC<{ onNavigate: (view: any, context?: string) => void, niche?: NicheType }> = ({ onNavigate, niche = NicheType.MECHANICAL }) => {
  const config = NICHES[niche];
  const [selectedOpportunity, setSelectedOpportunity] = useState<any>(null);
  const [activeGuide, setActiveGuide] = useState<string | null>(null);

  const OPPORTUNITIES = [
    { id: 1, title: `${config.label} Resilience Recovery`, demand: "High", icon: config.icon, x: "20%", y: "40%", desc: `The ${config.label} sector is a maze of silence. Corporate towers don't reach here, and corporate trucks won't come. You are the link. Use your gear to rescue neighbors—I handle the signal.`, gear: "Kinetic Ropes, GPS Spotter", potential: "Neighborhood Gratitude + $150" },
    { id: 2, title: "The Morning Spark", demand: "Extreme", icon: "fas fa-bolt", x: "65%", y: "30%", desc: "When the frost bites, the city stays still. You are the heartbeat. Mobile cold-start services are the service gap corporate shops are too lazy to fill. No marketing needed—I draft your flyers.", gear: "ECU-Safe Jump Packs", potential: "Direct Cash + Loyalty" },
    { id: 3, title: `${config.label} Alchemist`, demand: "Critical", icon: config.icon, x: "45%", y: "60%", desc: `Neighbors are looking for the 'old magic'—specialized ${config.label} work. This is a neglected silo in MB. You provide the hands; I provide the SEO.`, gear: "Mig/Tig, Tube Bender", potential: "Legacy Projects" },
    { id: 4, title: `The ${config.label} Oracle`, demand: "High", icon: "fas fa-microchip", x: "30%", y: "75%", desc: `A ${config.label} project is a puzzle of pressure. You hold the key. Diagnostics for ${config.categories[0]} and ${config.categories[1]} are a massive gap. Let's position your shop as the local authority.`, gear: "Diagnostic Hub, Logic", potential: "Authority + Trust" }
  ];

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-8 pb-20">
      <div className="flex flex-col md:flex-row justify-between items-end gap-6">
        <div>
          <h2 className="text-3xl font-orbitron font-bold mb-2">Mom & Pop <span className="text-blue-500">Spark Hub</span></h2>
          <p className="text-slate-400 text-sm italic">"Bridging the gaps between corporate silence and neighborhood resilience."</p>
        </div>
        <div className="bg-slate-900 border border-white/10 px-4 py-2 rounded-xl text-center shadow-lg border-b-2 border-b-blue-500/50">
          <div className="text-[10px] text-slate-500 font-orbitron uppercase">Regional Signal Strength</div>
          <div className="text-sm font-bold text-blue-400">BOISSEVAIN PRIME</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-slate-900/50 border border-white/10 rounded-3xl p-8 holographic-glow relative min-h-[500px]">
            <h3 className="text-lg font-orbitron font-bold mb-6 flex items-center gap-2">
              <i className="fas fa-satellite text-blue-500"></i> Local Service Gaps (The Hidden Map)
            </h3>
            <div className="bg-slate-800 rounded-3xl h-80 relative overflow-hidden border border-blue-500/20 shadow-inner">
               <div className="absolute inset-0 bg-slate-950 flex items-center justify-center opacity-40">
                  <i className="fas fa-map-marked-alt text-6xl text-slate-800"></i>
               </div>
               
               {OPPORTUNITIES.map(opt => (
                 <button 
                  key={opt.id}
                  onClick={() => setSelectedOpportunity(opt)}
                  className="absolute group transition-all" 
                  style={{ top: opt.y, left: opt.x }}
                 >
                   <div className="relative">
                      <div className="absolute inset-0 w-12 h-12 bg-blue-500/20 rounded-full animate-ping -translate-x-1/2 -translate-y-1/2"></div>
                      <div className={`w-10 h-10 rounded-full shadow-[0_0_15px_rgba(59,130,246,0.8)] border-2 border-white flex items-center justify-center transition-transform group-hover:scale-125 ${selectedOpportunity?.id === opt.id ? 'bg-blue-600 scale-125' : 'bg-slate-900'}`}>
                         <i className={`${opt.icon} text-[12px] text-white`}></i>
                      </div>
                   </div>
                 </button>
               ))}

               {selectedOpportunity && (
                 <div className="absolute bottom-4 left-4 right-4 bg-slate-900/95 backdrop-blur-md p-6 rounded-2xl border border-blue-500/40 animate-in slide-in-from-bottom-2 shadow-2xl z-20">
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="bg-blue-600/10 text-blue-400 text-[9px] font-bold px-2 py-0.5 rounded uppercase font-orbitron tracking-widest">Blueprint Identified</span>
                        </div>
                        <h4 className="text-white text-lg font-bold">{selectedOpportunity.title}</h4>
                      </div>
                      <button onClick={() => setSelectedOpportunity(null)} className="text-slate-500 hover:text-white transition-colors"><i className="fas fa-times"></i></button>
                    </div>
                    <p className="text-slate-300 text-xs mb-4 leading-relaxed">{selectedOpportunity.desc}</p>
                    <div className="flex gap-3">
                       <button 
                        onClick={() => onNavigate('adstudio', selectedOpportunity.title)}
                        className="flex-grow bg-blue-600 hover:bg-blue-500 text-white font-orbitron font-bold py-3 rounded-xl text-xs transition-all flex items-center justify-center gap-2"
                       >
                          <i className="fas fa-broadcast-tower"></i> IGNITE SIGNAL STUDIO
                       </button>
                       <button 
                        onClick={() => onNavigate('marketplace', selectedOpportunity.title)}
                        className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-6 rounded-xl text-xs transition-all border border-white/10"
                       >
                          <i className="fas fa-search"></i> FIND PARTS
                       </button>
                    </div>
                 </div>
               )}
            </div>
          </div>
        </div>

        <div className="space-y-6">
           <div className="bg-gradient-to-br from-indigo-900/60 via-slate-900 to-blue-900/60 border border-blue-500/30 rounded-3xl p-8 relative overflow-hidden group shadow-2xl">
              <h3 className="text-xs font-orbitron text-blue-400 uppercase tracking-widest font-bold mb-4">The Family Blueprint</h3>
              <p className="text-slate-200 text-sm leading-relaxed mb-6 italic">
                "We aren't building a wall; we are forging a link. This is how we lead by example."
              </p>
              <button 
                onClick={() => onNavigate('blog')}
                className="w-full bg-blue-600 hover:bg-blue-500 text-white font-orbitron font-bold py-3 rounded-xl transition-all shadow-xl shadow-blue-600/30"
              >
                STUDY THE JOURNAL
              </button>
           </div>
        </div>
      </div>
    </div>
  );
};

export default MomPopHubView;
