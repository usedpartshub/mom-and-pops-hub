
import React, { useState } from 'react';
import { NicheType, NICHES } from '../types';

const PartnerPortalView: React.FC<{ niche?: NicheType }> = ({ niche = NicheType.MECHANICAL }) => {
  const config = NICHES[niche];
  const [extUrl, setExtUrl] = useState('');
  const [isBridging, setIsBridging] = useState(false);
  const [bridgedNodes, setBridgedNodes] = useState<string[]>([]);

  const [copiedId, setCopiedId] = useState<string | null>(null);

  const startBridge = () => {
    if (!extUrl.trim()) return;
    setIsBridging(true);
    setTimeout(() => {
      setIsBridging(false);
      setBridgedNodes([extUrl, ...bridgedNodes]);
      setExtUrl('');
    }, 1800);
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    });
  };

  const scriptContent = `<script src="https://hub.${niche}.ca/v1/bridge.js?id=UPH_${btoa(extUrl || 'HUB').substring(0, 8)}"></script>\n<script>NEXus.bridge({ mode: 'sovereign', overlay: true });</script>`;

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-12 pb-24">
      <div className="flex flex-col md:flex-row justify-between items-end gap-6 mb-12">
        <div className="space-y-2">
           <h2 className="text-4xl md:text-6xl font-orbitron font-black text-white uppercase tracking-tighter leading-none">{config.label} <span className="text-blue-500">Overlay Hub</span></h2>
           <p className="text-slate-500 text-sm italic">"Bridge external {config.label} domains into the Sovereign NEXus manifold."</p>
        </div>
        <div className="bg-blue-600/10 border border-blue-500/20 px-8 py-4 rounded-3xl text-center shadow-xl">
          <div className="text-[10px] text-slate-500 font-orbitron uppercase tracking-widest font-black">Active Bridges</div>
          <div className="text-3xl font-black text-white font-orbitron">{bridgedNodes.length}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-7">
           <div className="bg-[#0f172a] border border-blue-500/20 rounded-[50px] p-12 shadow-2xl relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-10 opacity-5 pointer-events-none group-hover:rotate-12 transition-transform">
                 <i className="fas fa-layer-group text-[15rem] text-blue-500"></i>
              </div>
              
              <div className="relative z-10 space-y-10">
                 <div className="space-y-4">
                    <h3 className="text-2xl font-orbitron font-black text-white uppercase tracking-tighter">Gravity Toll Bridge</h3>
                    <p className="text-slate-400 text-sm italic leading-relaxed max-w-lg">
                       "Enter the URL of your existing shop, partner domain, or local classified. We generate a persistent NEXus overlay for immediate regional authority."
                    </p>
                 </div>

                 <div className="space-y-8 bg-black/40 p-10 rounded-[45px] border border-white/10 shadow-inner">
                    <div className="space-y-4">
                       <label className="text-[10px] font-orbitron text-slate-500 uppercase tracking-[0.4em] font-black block ml-2">External Target URL</label>
                       <div className="flex flex-col md:flex-row gap-4">
                          <input 
                            type="text" 
                            value={extUrl} 
                            onChange={(e) => setExtUrl(e.target.value)}
                            placeholder="e.g. https://www.your-current-shop.ca"
                            className="flex-grow bg-[#0f172a] border border-white/10 rounded-2xl px-6 py-5 text-white text-sm outline-none focus:border-blue-500 transition-all shadow-inner font-mono"
                          />
                          <button 
                            onClick={startBridge} 
                            disabled={isBridging || !extUrl.trim()}
                            className="bg-blue-600 hover:bg-blue-500 text-white px-10 py-5 rounded-2xl font-orbitron font-black text-xs uppercase tracking-[0.3em] transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-3 shadow-2xl"
                          >
                            {isBridging ? <i className="fas fa-sync fa-spin"></i> : <i className="fas fa-plug-circle-bolt"></i>}
                            {isBridging ? "BRIDGING..." : "INJECT SIGNAL"}
                          </button>
                       </div>
                    </div>

                    <div className="space-y-4 pt-8 border-t border-white/5">
                       <div className="flex justify-between items-center">
                          <p className="text-[9px] text-blue-500 font-orbitron uppercase tracking-widest font-black">Auto-Generated Injection Script</p>
                          <button 
                            onClick={() => copyToClipboard(scriptContent, 'script')}
                            className={`flex items-center gap-2 px-3 py-1 rounded-lg transition-all ${copiedId === 'script' ? 'text-emerald-500' : 'text-slate-500 hover:text-blue-500'}`}
                          >
                            <i className={`fas ${copiedId === 'script' ? 'fa-check' : 'fa-copy'}`}></i>
                            <span className="text-[8px] font-black uppercase tracking-widest">{copiedId === 'script' ? 'COPIED' : 'COPY'}</span>
                          </button>
                       </div>
                       <div className="bg-black/80 p-6 rounded-2xl border border-blue-500/20 font-mono text-[10px] text-blue-400/80 leading-relaxed group-hover:border-blue-500/50 transition-all select-all shadow-inner">
                          {`<script src="https://hub.usedpartshub.ca/v1/bridge.js?id=UPH_${btoa(extUrl || 'HUB').substring(0, 8)}"></script>`}<br/>
                          {`<script>NEXus.bridge({ mode: 'sovereign', overlay: true });</script>`}
                       </div>
                       <p className="text-[8px] text-slate-600 font-orbitron uppercase tracking-widest italic text-center">Copy this script into the &lt;head&gt; of your target domain.</p>
                    </div>
                 </div>
              </div>
           </div>
        </div>

        <div className="lg:col-span-5 space-y-8">
           <div className="bg-[#0f172a] border border-white/5 rounded-[50px] p-10 flex flex-col h-full shadow-2xl">
              <h3 className="text-[11px] font-orbitron font-black text-slate-500 uppercase tracking-widest mb-10 border-b border-white/5 pb-4">Bridge Connectivity Log</h3>
              
              <div className="flex-grow space-y-4">
                 {bridgedNodes.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center space-y-6 opacity-20 py-24">
                       <i className="fas fa-satellite-dish text-7xl text-slate-800"></i>
                       <p className="text-[10px] font-orbitron uppercase tracking-[0.5em] leading-relaxed">No Domain Overlays<br/>Currently Active</p>
                    </div>
                 ) : (
                    bridgedNodes.map((node, i) => (
                       <div key={i} className="bg-black/40 border border-white/5 p-6 rounded-3xl flex justify-between items-center group hover:bg-black/60 transition-all shadow-md">
                          <div className="flex items-center gap-5">
                             <div className="w-10 h-10 rounded-xl bg-blue-600/10 flex items-center justify-center text-blue-400 border border-blue-500/20 text-xs shadow-inner">
                                <i className="fas fa-link"></i>
                             </div>
                             <div>
                                <div className="text-white font-bold text-sm truncate max-w-[160px]">{node.replace('https://', '')}</div>
                                <div className="text-[8px] font-orbitron text-emerald-500 uppercase tracking-widest font-black">LINK_ESTABLISHED</div>
                             </div>
                          </div>
                          <div className="flex gap-2">
                             <button 
                               onClick={() => copyToClipboard(node, `node-${i}`)}
                               className={`p-3 transition-colors ${copiedId === `node-${i}` ? 'text-emerald-500' : 'text-slate-600 hover:text-blue-500'}`}
                             >
                                <i className={`fas ${copiedId === `node-${i}` ? 'fa-check' : 'fa-copy'}`}></i>
                             </button>
                             <button onClick={() => setBridgedNodes(bridgedNodes.filter(n => n !== node))} className="p-3 text-slate-800 hover:text-red-500 transition-colors">
                                <i className="fas fa-trash-can"></i>
                             </button>
                          </div>
                       </div>
                    ))
                 )}
              </div>
              <div className="mt-8 pt-8 border-t border-white/5 text-center">
                 <p className="text-[10px] text-slate-500 italic leading-relaxed px-6">
                    "External domains are the corporate walls. The Overlay is the window we climb through."
                 </p>
              </div>
           </div>
        </div>
      </div>
    </div>
  );
};

export default PartnerPortalView;
