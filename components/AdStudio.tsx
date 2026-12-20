
import React, { useState, useEffect } from 'react';
import { gemini } from '../geminiService';
import { AdCreative, NicheType, NICHES, NavigationIntent } from '../types';

interface AdStudioProps {
  dummyMode?: boolean;
  niche?: NicheType;
  intent?: NavigationIntent;
}

const SAVED_ADS_KEY = 'nexus_saved_ads';

const AdStudio: React.FC<AdStudioProps> = ({ dummyMode = false, niche = NicheType.MECHANICAL, intent }) => {
  const config = NICHES[niche];
  const [details, setDetails] = useState(
    intent?.adPrefill
      ? `Local ${config.label} spotlight: ${intent.adPrefill}. Serving neighbors reliably—reach out for fast local service.`
      : ''
  );
  const [platform, setPlatform] = useState<'facebook' | 'instagram' | 'google'>('facebook');
  const [isGenerating, setIsGenerating] = useState(false);
  const [ad, setAd] = useState<AdCreative | null>(null);
  const [savedAds, setSavedAds] = useState<AdCreative[]>(() => {
    try {
      const saved = localStorage.getItem(SAVED_ADS_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_ADS_KEY, JSON.stringify(savedAds));
    } catch {
      // ignore storage errors
    }
  }, [savedAds]);

  useEffect(() => {
    if (intent?.adPrefill) {
      setDetails(`Local ${config.label} spotlight: ${intent.adPrefill}. Serving neighbors reliably—reach out for fast local service.`);
    }
  }, [intent?.nonce]);

  const presets = config.categories.map(cat => ({
    label: cat,
    val: `High-quality ${cat} services in Boissevain. Professional and local. Contact us for a quote.`
  }));

  const handleGenerate = async () => {
    if (!details.trim()) return;
    setIsGenerating(true);
    setAd(null);
    setJustSaved(false);
    try {
      const result = await gemini.generateAd(details, platform, dummyMode, niche);
      if (result) {
        setAd({ ...result, id: Date.now().toString(), platform });
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSave = () => {
    if (!ad) return;
    setSavedAds(prev => [ad, ...prev.filter(item => item.id !== ad.id)].slice(0, 20));
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 3000);
  };

  const handleDownload = () => {
    if (!ad) return;
    const content = `
PLATFORM: ${ad.platform.toUpperCase()}
TITLE: ${ad.title}
BODY: ${ad.body}
VISUAL SUGGESTION: ${ad.suggestedVisual}
CTA: ${ad.callToAction}
NEIGHBOR AUDIT: ${ad.neighborAudit || 'N/A'}
    `;
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `HUB_AD_${platform.toUpperCase()}_${Date.now()}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 space-y-10 pb-20">
      <div className="flex flex-col md:flex-row justify-between items-end gap-6">
        <div className="space-y-2">
          <h2 className="text-4xl font-orbitron font-black text-white uppercase tracking-tighter">Signal <span className="text-blue-500">Studio</span></h2>
          <p className="text-slate-400 text-sm italic">"NEXus-assisted marketing for neighborhood sovereignty."</p>
        </div>
        <div className="flex items-center gap-2 bg-blue-600/10 border border-blue-500/20 px-4 py-2 rounded-xl">
           <i className="fas fa-satellite-dish text-blue-500 text-xs animate-pulse"></i>
           <span className="text-[10px] font-orbitron font-bold text-blue-400 uppercase tracking-widest">Injest Frequency: Local_MB</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
        {/* Left: Signal Injest */}
        <div className="space-y-8">
           <div className={`bg-slate-900/80 border rounded-[40px] p-8 md:p-10 shadow-2xl relative overflow-hidden group transition-colors ${dummyMode ? 'border-red-500/30 bg-red-950/10' : 'border-white/5'}`}>
              <div className="absolute top-0 right-0 w-40 h-40 bg-blue-500/5 rounded-full blur-3xl -z-10 transition-all group-hover:bg-blue-500/10"></div>
              
              <h3 className={`text-xs font-orbitron font-bold uppercase tracking-widest mb-8 flex items-center gap-3 ${dummyMode ? 'text-red-500' : 'text-blue-400'}`}>
                <i className={`fas ${dummyMode ? 'fa-user-ninja' : 'fa-keyboard'}`}></i> {dummyMode ? 'TAMPERED SIGNAL DETECTED' : 'Injest Signal Data'}
              </h3>

              <div className="space-y-6">
                <div className="flex flex-wrap gap-2 mb-4">
                  {presets.map(p => (
                    <button 
                      key={p.label}
                      onClick={() => setDetails(p.val)}
                      className="text-[9px] font-orbitron font-black border border-white/10 text-slate-500 px-4 py-2 rounded-xl hover:bg-white/5 hover:text-white transition-all uppercase tracking-widest"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <textarea 
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    placeholder={dummyMode ? "⏃⌰⟟⟒⋏ ⌇⟟☌⋏⏃⌰..." : "Describe the neighborly value you are offering..."}
                    className={`w-full h-48 bg-black/40 border rounded-3xl p-6 text-white text-sm outline-none focus:ring-2 transition-all placeholder:text-slate-800 italic ${dummyMode ? 'border-red-500/20 focus:ring-red-500/50' : 'border-white/10 focus:ring-blue-500/50'}`}
                  />
                  <div className="absolute bottom-4 right-6 text-[10px] font-orbitron text-slate-700 uppercase tracking-widest font-black">
                    Logic Manifold Open
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  {['facebook', 'instagram', 'google'].map((p) => (
                    <button
                      key={p}
                      onClick={() => setPlatform(p as any)}
                      className={`py-4 rounded-2xl border font-orbitron text-[10px] uppercase font-bold tracking-widest transition-all ${
                        platform === p ? 'bg-blue-600 border-blue-500 text-white shadow-xl shadow-blue-600/30' : 'bg-slate-800/50 border-white/5 text-slate-500 hover:text-white'
                      }`}
                    >
                      <i className={`fab fa-${p} mr-2 text-xs`}></i> {p}
                    </button>
                  ))}
                </div>

                <button 
                  onClick={handleGenerate}
                  disabled={isGenerating || !details.trim()}
                  className={`w-full py-6 rounded-3xl font-orbitron font-black text-sm uppercase tracking-[0.4em] shadow-2xl transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-4 group ${dummyMode ? 'bg-red-600 text-white' : 'bg-white text-slate-900'}`}
                >
                  {isGenerating ? <i className="fas fa-cog animate-spin"></i> : <i className={`fas ${dummyMode ? 'fa-radiation' : 'fa-bolt'} group-hover:scale-125 transition-transform`}></i>}
                  {isGenerating ? (dummyMode ? "⏃⌰⟟⟒⋏ ⌿⍀⍜☊⟒⌇⌇⟟⋏⋏⋏" : "NEXus Anticipating...") : (dummyMode ? "⏃⌰⟟⟒⋏ ⟟⋏⟊⟒☊⏁" : "PROJECT SIGNAL")}
                </button>
              </div>
           </div>

           {/* NEXus Neighbor Audit */}
           {ad && (
             <div className={`border rounded-[40px] p-8 animate-in slide-in-from-left-4 duration-700 ${dummyMode ? 'bg-red-900/10 border-red-500/20' : 'bg-indigo-900/10 border-indigo-500/20'}`}>
                <div className="flex items-center gap-4 mb-4">
                   <div className={`w-10 h-10 rounded-xl flex items-center justify-center border ${dummyMode ? 'bg-red-500/20 border-red-500/30 text-red-400' : 'bg-indigo-500/20 border-indigo-500/30 text-indigo-400'}`}>
                      <i className={`fas ${dummyMode ? 'fa-skull' : 'fa-brain'} text-xs animate-pulse`}></i>
                   </div>
                   <h4 className={`text-[10px] font-orbitron font-bold uppercase tracking-widest ${dummyMode ? 'text-red-400' : 'text-indigo-400'}`}>{dummyMode ? '⏃⌰⟟⟒⋏ ⏃⎍⎅⟟⏁' : 'NEXus Neighbor Audit'}</h4>
                </div>
                <p className={`text-sm italic leading-relaxed border-l-2 pl-6 ${dummyMode ? 'text-red-100/70 border-red-500/30' : 'text-indigo-100/70 border-indigo-500/30'}`}>
                  "{ad.neighborAudit || 'Audit complete.'}"
                </p>
             </div>
           )}
        </div>

        {/* Right: Holographic Preview */}
        <div className={`flex flex-col items-center justify-start min-h-[600px] bg-slate-950/50 border rounded-[50px] p-8 md:p-12 relative overflow-hidden group transition-colors ${dummyMode ? 'border-red-500/20' : 'border-white/5'}`}>
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(59,130,246,0.03)_0,transparent_80%)] pointer-events-none"></div>
          
          {!ad && !isGenerating && (
            <div className="flex flex-col items-center justify-center h-full text-center space-y-6 opacity-40 group-hover:opacity-60 transition-opacity">
              <div className="relative">
                <i className={`fas ${dummyMode ? 'fa-user-ninja' : 'fa-bullhorn'} text-7xl text-slate-800`}></i>
                <div className="absolute -top-2 -right-2 w-4 h-4 bg-blue-500 rounded-full animate-ping"></div>
              </div>
              <div className="space-y-2">
                <p className="text-[10px] font-orbitron uppercase tracking-[0.4em] max-w-[250px]">{dummyMode ? "⏃⌰⟟⟒⋏ ⍙⏃⟟⏁⟟⋏⋏..." : "Waiting for signal injest..."}</p>
                <p className="text-[8px] font-orbitron text-slate-500 uppercase tracking-widest max-w-[200px] mx-auto leading-relaxed">
                  Enter your part details or select a preset on the left to project your signal.
                </p>
              </div>
            </div>
          )}

          {isGenerating && (
            <div className="flex flex-col items-center justify-center h-full space-y-8">
              <div className="relative">
                 <div className={`w-24 h-24 border-4 border-t-transparent rounded-full animate-spin ${dummyMode ? 'border-red-500/20 border-t-red-500' : 'border-blue-500/20 border-t-blue-500'}`}></div>
                 <i className={`fas ${dummyMode ? 'fa-skull' : 'fa-satellite-dish'} absolute inset-0 flex items-center justify-center animate-pulse ${dummyMode ? 'text-red-500' : 'text-blue-500'}`}></i>
              </div>
              <p className={`font-orbitron animate-pulse text-[10px] uppercase tracking-[0.3em] ${dummyMode ? 'text-red-400' : 'text-blue-400'}`}>
                {dummyMode ? "⏃⌰⟟⟒⋏ ⌇⟟⋏⏃⌰ ⌇⊬⋏☊..." : "Calculating Logic Vectors..."}
              </p>
            </div>
          )}

          {ad && !isGenerating && (
            <div className="w-full max-w-sm animate-in zoom-in-95 duration-700">
              <div className="flex items-center justify-between mb-8">
                 <div className="text-[8px] font-orbitron text-slate-500 uppercase tracking-[0.5em] font-black">{dummyMode ? "⏃⌰⟟⟒⋏ ⌿⍀⍜⟊⟒☊⏁⟟⍜⋏" : `Holographic Projection: ${platform}`}</div>
                 <div className={`w-2 h-2 rounded-full animate-pulse ${dummyMode ? 'bg-red-500' : 'bg-emerald-500'}`}></div>
              </div>

              {/* Platform Specific Mockups */}
              {platform === 'facebook' && (
                <div className="bg-white text-black rounded-3xl overflow-hidden shadow-2xl scale-100 origin-top">
                  <div className="p-4 flex items-center gap-3 border-b border-slate-100">
                    <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center text-white shadow-lg shadow-blue-600/20">
                      <i className={`fas ${dummyMode ? 'fa-skull' : 'fa-store'}`}></i>
                    </div>
                    <div>
                      <div className="text-sm font-black tracking-tight leading-none mb-1">MOM & <span className="text-blue-600">POP'S</span> HUB Node</div>
                      <div className="text-[9px] text-slate-400 flex items-center gap-1 uppercase font-bold tracking-tighter">Sponsored • <i className="fas fa-globe-americas"></i></div>
                    </div>
                  </div>
                  <div className={`p-4 text-[13px] leading-relaxed text-slate-800 ${dummyMode ? 'italic font-serif text-red-800' : ''}`}>
                    {ad.body}
                  </div>
                  <div className="bg-slate-100 h-56 flex flex-col items-center justify-center p-8 text-center border-y border-slate-200 relative">
                    <div className={`absolute inset-0 pointer-events-none ${dummyMode ? 'bg-red-600/10' : 'bg-blue-600/5'}`}></div>
                    <i className={`fas ${dummyMode ? 'fa-user-ninja' : 'fa-image'} text-4xl text-slate-300 mb-3`}></i>
                    <p className="text-[10px] text-slate-500 italic leading-tight px-4 uppercase font-orbitron tracking-tighter">"NEXus Suggestion: {ad.suggestedVisual}"</p>
                  </div>
                  <div className="p-4 flex justify-between items-center bg-slate-50">
                    <div>
                      <div className="text-[9px] uppercase text-slate-400 font-black tracking-widest mb-1">MomPopsHub.ca</div>
                      <div className={`text-sm font-black text-slate-900 tracking-tighter uppercase ${dummyMode ? 'text-red-600' : ''}`}>{ad.title}</div>
                    </div>
                    <button className="bg-slate-200 hover:bg-slate-300 px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shadow-sm">
                      {ad.callToAction}
                    </button>
                  </div>
                </div>
              )}

              {platform === 'instagram' && (
                <div className={`bg-[#121212] text-white rounded-[40px] overflow-hidden shadow-2xl border aspect-[9/16] max-h-[500px] flex flex-col relative group ${dummyMode ? 'border-red-500/30' : 'border-white/10'}`}>
                  <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/80 z-10"></div>
                  <div className="p-6 flex items-center gap-3 relative z-20">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-yellow-400 via-red-500 to-purple-600 p-[2px]">
                       <div className="w-full h-full bg-black rounded-full flex items-center justify-center text-[10px]">
                          <i className={`fas ${dummyMode ? 'fa-user-ninja' : 'fa-tools'}`}></i>
                       </div>
                    </div>
                    <span className="text-xs font-bold font-orbitron tracking-widest">{dummyMode ? 'alien_agent' : 'hub_mechanic'}</span>
                  </div>
                  <div className="flex-grow flex flex-col items-center justify-center text-center p-8 relative z-20">
                     <div className="w-full h-full absolute inset-0 bg-slate-800 flex items-center justify-center opacity-40">
                        <i className={`fas ${dummyMode ? 'fa-radiation' : 'fa-camera'} text-5xl`}></i>
                     </div>
                     <h3 className={`text-2xl font-black uppercase tracking-tighter mb-4 shadow-xl ${dummyMode ? 'text-red-500 italic' : ''}`}>{ad.title}</h3>
                     <p className="text-xs italic leading-relaxed opacity-90 mb-8 max-w-[200px]">"{ad.body?.substring(0, 100) || ''}..."</p>
                  </div>
                  <div className="p-8 flex flex-col items-center gap-2 relative z-20 mt-auto">
                    <i className="fas fa-chevron-up text-xs animate-bounce mb-2"></i>
                    <button className={`w-full backdrop-blur-md border py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest ${dummyMode ? 'bg-red-600/20 border-red-500/20 text-red-400' : 'bg-white/20 border-white/20'}`}>
                      {ad.callToAction}
                    </button>
                  </div>
                </div>
              )}

              {platform === 'google' && (
                <div className="bg-white text-black rounded-2xl p-6 shadow-2xl space-y-4">
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded-full bg-slate-100 flex items-center justify-center text-[8px] text-slate-400">
                      <i className="fas fa-lock"></i>
                    </div>
                    <span className="text-[10px] text-slate-600">MomPopsHub.ca</span>
                  </div>
                  <div>
                    <h3 className={`text-blue-700 text-lg hover:underline cursor-pointer leading-tight mb-1 font-sans ${dummyMode ? 'text-red-700' : ''}`}>
                       {ad.title} - Professional Service Boissevain
                    </h3>
                    <p className={`text-slate-700 text-xs leading-relaxed font-sans ${dummyMode ? 'italic text-red-900' : ''}`}>
                       {ad.body}
                    </p>
                  </div>
                  <div className="flex gap-4 pt-2 border-t border-slate-100">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded border uppercase tracking-widest ${dummyMode ? 'bg-red-500/10 text-red-500 border-red-500/20' : 'text-slate-400 border-transparent'}`}>AD</span>
                    <span className={`text-[10px] font-bold uppercase cursor-pointer hover:underline ${dummyMode ? 'text-red-600' : 'text-blue-600'}`}>{ad.callToAction}</span>
                  </div>
                </div>
              )}

              <div className="flex gap-4 mt-12 w-full animate-in slide-in-from-bottom-4 delay-300">
                <button 
                  onClick={handleSave}
                  className={`flex-grow py-5 rounded-2xl border font-orbitron font-bold text-[9px] uppercase tracking-widest flex items-center justify-center gap-3 shadow-xl transition-all ${justSaved ? 'bg-emerald-600 border-emerald-400 text-white' : dummyMode ? 'bg-red-900 text-white border-red-500/30' : 'bg-slate-800 hover:bg-slate-700 text-white border-white/10'}`}
                >
                  <i className={`fas ${justSaved ? 'fa-check' : dummyMode ? 'fa-skull' : 'fa-bookmark'}`}></i>
                  {justSaved ? "SAVED TO COLLECTION" : (dummyMode ? "⏃⌰⟟⟒⋏ ⌇⏃⎍⟒" : "SAVE SIGNAL")}
                </button>
                <button 
                  onClick={handleDownload}
                  title="Download Ad Text"
                  className={`p-5 border rounded-2xl transition-all shadow-xl ${dummyMode ? 'bg-red-600/20 text-red-400 border-red-500/20 hover:bg-red-600 hover:text-white' : 'bg-blue-600/20 text-blue-400 border-blue-500/20 hover:bg-blue-600 hover:text-white'}`}
                >
                  <i className="fas fa-file-export"></i>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {savedAds.length > 0 && (
        <div className="bg-slate-900/60 border border-white/10 rounded-[36px] p-8 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <h3 className="text-xs font-orbitron font-black uppercase tracking-widest text-blue-400">
              Saved Ad Signals ({savedAds.length})
            </h3>
            <span className="text-[10px] text-slate-500 font-mono">Click any card to load preview</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {savedAds.map(saved => (
              <div
                key={saved.id}
                onClick={() => {
                  setAd(saved);
                  setPlatform(saved.platform);
                }}
                className="p-5 rounded-2xl bg-black/50 border border-white/10 hover:border-blue-500/40 transition-all cursor-pointer space-y-2 relative group"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-orbitron uppercase tracking-widest text-emerald-400 font-bold">
                    {saved.platform}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setSavedAds(prev => prev.filter(item => item.id !== saved.id));
                    }}
                    title="Remove saved ad"
                    className="text-slate-600 hover:text-red-400 transition-colors"
                  >
                    <i className="fas fa-trash text-xs"></i>
                  </button>
                </div>
                <div className="text-sm font-bold text-white truncate">{saved.title}</div>
                <p className="text-xs text-slate-400 line-clamp-2">{saved.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default AdStudio;
