
import React, { useState, useEffect } from 'react';
import { PartListing } from './types';

const MOCK_LISTINGS: PartListing[] = [
  {
    id: '1',
    title: '7.3 Powerstroke Injectors - Full Set',
    description: 'Freshly rebuilt set of stage 1 injectors. Perfect for a 1999-2003 Super Duty.',
    price: 1200,
    category: 'Diesel Parts',
    condition: 'rebuilt',
    sellerId: 's1',
    location: { lat: 49.2312, lng: -100.0152, city: 'Boissevain, MB' },
    images: ['https://picsum.photos/id/10/400/300']
  },
  {
    id: '2',
    title: 'Yamaha Banshee Frame - 1998',
    description: 'Straight frame, no cracks. Custom powder coat in royal blue.',
    price: 850,
    category: 'Motorcycle/Quad',
    condition: 'used',
    sellerId: 's2',
    location: { lat: 51.0447, lng: -114.0719, city: 'Calgary, AB' },
    images: ['https://picsum.photos/id/12/400/300']
  }
];

const MOCK_MANUALS = [
  { title: "Ford 7.3 Service Manual", category: "Engine", year: "1999-2003", url: "#" },
  { title: "Yamaha Banshee Electrical", category: "Quad", year: "1987-2006", url: "#" },
  { title: "John Deere 4020 Hydraulics", category: "Farm", year: "1963-1972", url: "#" }
];

const MarketplaceView: React.FC<{ initialSearch?: string }> = ({ initialSearch = '' }) => {
  const [searchTerm, setSearchTerm] = useState(initialSearch);
  const [showManuals, setShowManuals] = useState(false);
  const [vaultTrapActive, setVaultTrapActive] = useState(false);
  const [selectedManual, setSelectedManual] = useState<typeof MOCK_MANUALS[0] | null>(null);
  const [filteredListings, setFilteredListings] = useState(MOCK_LISTINGS);

  useEffect(() => {
    const results = MOCK_LISTINGS.filter(l => 
      l.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
      l.description.toLowerCase().includes(searchTerm.toLowerCase())
    );
    setFilteredListings(results);
  }, [searchTerm]);

  const toggleTrap = () => {
    setVaultTrapActive(!vaultTrapActive);
  };

  return (
    <div className="animate-in fade-in zoom-in-95 duration-500">
      <div className="mb-8 bg-slate-900/50 border border-white/10 rounded-[40px] p-8 holographic-glow overflow-hidden relative">
        <div className="absolute top-0 right-0 w-64 h-64 bg-blue-600/10 rounded-full blur-[80px] -z-10"></div>
        
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6 mb-8">
          <div>
            <h2 className="text-3xl font-orbitron font-bold tracking-tighter uppercase leading-none">USED<br/><span className="text-blue-500 text-5xl">PARTS HUB</span></h2>
          </div>
          <div className="flex gap-4">
            <button 
              onClick={() => setShowManuals(!showManuals)}
              className={`px-8 py-4 rounded-2xl border font-orbitron text-[10px] flex items-center gap-3 transition-all uppercase tracking-widest ${showManuals ? 'bg-indigo-600 border-indigo-400 text-white shadow-lg' : 'bg-slate-800 border-white/10 text-slate-400 hover:text-white'}`}
            >
              <i className="fas fa-book-open"></i> WISDOM VAULT
            </button>
            <button 
              onClick={toggleTrap}
              className={`px-8 py-4 rounded-2xl border font-orbitron text-[10px] flex items-center gap-3 transition-all uppercase tracking-widest ${vaultTrapActive ? 'bg-red-600 border-red-400 text-white animate-pulse' : 'bg-slate-800 border-white/10 text-slate-400 hover:text-white'}`}
            >
              <i className={`fas ${vaultTrapActive ? 'fa-shield-virus' : 'fa-shield-halved'}`}></i> {vaultTrapActive ? 'TRAP ACTIVE' : 'VAULT SHIELD'}
            </button>
          </div>
        </div>

        <div className="flex flex-col md:flex-row gap-4">
          <div className="relative flex-grow">
            <i className="fas fa-search absolute left-6 top-1/2 -translate-y-1/2 text-slate-500"></i>
            <input 
              type="text" 
              placeholder="Search local parts nodes..."
              className="w-full bg-slate-800/80 border border-white/10 rounded-3xl py-5 pl-14 pr-6 text-white focus:outline-none focus:border-blue-500 transition-all shadow-inner text-lg"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        {showManuals && (
          <div className={`mt-8 border rounded-[40px] p-10 animate-in slide-in-from-top-4 shadow-2xl transition-all duration-700 ${vaultTrapActive ? 'bg-red-950/20 border-red-500/50' : 'bg-slate-900/80 border-indigo-500/30'}`}>
            <div className="flex justify-between items-center mb-8">
               <div className="flex items-center gap-6">
                  <div className={`w-16 h-16 rounded-[25px] flex items-center justify-center text-2xl transition-all ${vaultTrapActive ? 'bg-red-600 text-white animate-spin-slow' : 'bg-indigo-600/20 text-indigo-400 border border-indigo-500/20'}`}>
                    <i className={`fas ${vaultTrapActive ? 'fa-spinner' : 'fa-vault'}`}></i>
                  </div>
                  <div>
                    <h3 className="font-orbitron font-bold text-xl text-white uppercase tracking-tighter">{vaultTrapActive ? 'Honey-pot Mode Active' : 'Sanctuary Vault'}</h3>
                    <p className="text-[10px] text-slate-500 font-orbitron uppercase tracking-widest">{vaultTrapActive ? 'Decoying Corporate Scrapers...' : 'Community Preserved Wisdom'}</p>
                  </div>
               </div>
               {vaultTrapActive && <div className="text-[9px] font-orbitron text-red-500 animate-pulse font-black uppercase tracking-[0.4em]">Time Displacement Logic Engaged</div>}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {MOCK_MANUALS.map((manual, idx) => (
                <div 
                  key={idx} 
                  onClick={() => !vaultTrapActive && setSelectedManual(manual)}
                  className={`p-6 rounded-3xl border transition-all group cursor-pointer active:scale-95 ${vaultTrapActive ? 'bg-black/40 border-red-500/20 grayscale' : 'bg-slate-950 border-white/5 hover:bg-indigo-900/10 hover:border-indigo-500/30'}`}
                >
                  <h4 className="text-sm font-bold text-white mb-2">{vaultTrapActive ? `DECOY_${idx+100}_BLUEPRINT` : manual.title}</h4>
                  <p className="text-[10px] text-slate-600 font-orbitron uppercase">{vaultTrapActive ? 'Recursive Logic Fragment' : `${manual.category} • ${manual.year}`}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* MANUAL VIEWER MODAL */}
      {selectedManual && (
        <div className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-2xl flex items-center justify-center p-4 md:p-10 overflow-y-auto">
          <div className="bg-[#0a0a0c] border border-indigo-500/20 rounded-[50px] w-full max-w-4xl shadow-2xl animate-in zoom-in-95 my-auto flex flex-col overflow-hidden">
             <div className="p-10 md:p-16 flex justify-between items-start border-b border-white/5 bg-indigo-900/10">
                <div className="space-y-4">
                   <div className="text-[10px] font-orbitron text-indigo-400 uppercase tracking-[0.4em] font-black">WISDOM_VAULT // CLONED_BLUEPRINT</div>
                   <h3 className="text-3xl md:text-5xl font-orbitron font-black text-white uppercase tracking-tighter leading-none">{selectedManual.title}</h3>
                   <div className="flex gap-4">
                      <span className="text-[10px] font-orbitron bg-indigo-500/20 text-indigo-400 px-3 py-1 rounded-lg border border-indigo-500/30 uppercase tracking-widest">{selectedManual.category}</span>
                      <span className="text-[10px] font-orbitron bg-slate-800 text-slate-400 px-3 py-1 rounded-lg border border-white/5 uppercase tracking-widest">{selectedManual.year}</span>
                   </div>
                </div>
                <button onClick={() => setSelectedManual(null)} className="w-16 h-16 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-slate-500 hover:text-white hover:bg-red-500/20 hover:border-red-500/50 transition-all">
                   <i className="fas fa-times text-2xl"></i>
                </button>
             </div>
             
             <div className="p-10 md:p-16 space-y-12 overflow-y-auto custom-scrollbar">
                <div className="bg-white/5 border border-white/5 rounded-[40px] p-10 space-y-8">
                   <div className="flex items-center gap-4 text-indigo-400">
                      <i className="fas fa-shield-halved text-2xl"></i>
                      <h4 className="text-[10px] font-orbitron uppercase tracking-widest font-black">Sovereign Integrity Verified</h4>
                   </div>
                   <div className="space-y-6 text-slate-300 leading-relaxed italic">
                      <p className="text-lg">"This document has been successfully salvaged from a decaying corporate repository and cloned into our local sanctuary. We have stripped all tracking beacons and enterprise telemetry."</p>
                      <div className="h-px bg-white/5 w-full"></div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-10 not-italic">
                         <div className="space-y-4">
                            <h5 className="text-[9px] font-orbitron text-slate-500 uppercase font-black">Technical Summary</h5>
                            <p className="text-sm">Complete diagnostic logic for {selectedManual.title}. Includes wiring schematics, torque specifications, and regional repair hacks developed by the neighborhood.</p>
                         </div>
                         <div className="space-y-4">
                            <h5 className="text-[9px] font-orbitron text-slate-500 uppercase font-black">Safety Protocol</h5>
                            <p className="text-sm">Always verify hydraulic pressure before disconnect. Use regional-grade solder for all electrical bridges. Trust the neighborhood wisdom over corporate manuals.</p>
                         </div>
                      </div>
                   </div>
                </div>

                <div className="bg-black/40 border border-white/5 rounded-[40px] p-10 flex flex-col items-center justify-center gap-8 text-center">
                   <i className="fas fa-file-pdf text-6xl text-slate-800"></i>
                   <div className="space-y-2">
                      <h4 className="text-xl font-orbitron font-black text-white uppercase tracking-tighter">PDF_SIGNAL_LOCKED</h4>
                      <p className="text-xs text-slate-500 italic">"The full binary clone is ready for offline study."</p>
                   </div>
                   <button className="bg-indigo-600 hover:bg-indigo-500 text-white px-12 py-5 rounded-2xl font-orbitron font-black text-xs uppercase tracking-widest transition-all shadow-xl">DOWNLOAD_FOR_OFFLINE</button>
                </div>

                <div className="pt-12 border-t border-white/5 text-center">
                   <p className="text-[10px] font-orbitron text-slate-700 uppercase tracking-[0.5em]">Mom and Pop's Hub // Wisdom Vault // Cloned Logic // 2026</p>
                </div>
             </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
        {filteredListings.map(listing => (
          <div key={listing.id} className="group bg-slate-900/50 border border-white/10 rounded-[35px] overflow-hidden hover:border-blue-500/50 transition-all hover:shadow-2xl">
            <div className="relative h-56 overflow-hidden">
              <img src={listing.images[0]} alt={listing.title} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" />
              <div className="absolute bottom-6 right-6 bg-black/80 backdrop-blur-md px-5 py-2 rounded-2xl border border-white/10">
                <span className="text-white font-black text-lg">${listing.price}</span>
              </div>
            </div>
            <div className="p-8">
              <h3 className="text-xl font-bold text-white group-hover:text-blue-400 transition-colors uppercase font-orbitron tracking-tighter mb-4">{listing.title}</h3>
              <p className="text-slate-400 text-sm italic mb-8 leading-relaxed">"{listing.description}"</p>
              <button className="w-full bg-blue-600 hover:bg-blue-500 text-white py-4 rounded-2xl font-orbitron font-bold text-[11px] uppercase tracking-widest transition-all">
                SECURE SIGNAL
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default MarketplaceView;
