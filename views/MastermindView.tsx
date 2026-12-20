import React, { useState, useEffect, useMemo } from 'react';
import { AppStructureNode, TechStackManifest, SystemAuditReport, NicheType, NICHES, NavigationIntent, User, PartListing, ISORequest } from '../types';
import { gemini } from '../geminiService';
import { getAllShops, getShopActivitySummary, MARKETPLACE_STORAGE_KEY } from '../utils/shopWorkspace';
import { ISO_STORAGE_KEY, safeReadCollection } from '../utils/communityMatch';

const TECH_MANIFEST: TechStackManifest = {
  framework: "React 19 (ES6 Hooks)",
  intelligence: "Gemini-3-Pro (Audit) & Gemini-3-Flash (Tools)",
  styling: "Tailwind CSS + Orbitron Typography",
  persistence: "LocalStorage + Puter.js Sovereign Backup Agent",
  audio: "PCM Streaming 16kHz/24kHz (Live API)"
};

interface SynergyFeatureItem {
  id: string;
  cat: string;
  title: string;
  desc: string;
  status: string;
  view: string;
  intent?: NavigationIntent;
}

const SYNERGY_FEATURES: SynergyFeatureItem[] = [
  { id: 'f1', cat: 'Core', title: 'SEO Landing Anchor', desc: 'The massive "SEARCH USED PARTS" SEO magnet.', status: 'Verified', view: 'landing' },
  { id: 'f2', cat: 'Wealth', title: 'Sovereign Yield Metric', desc: 'Real-time calculation of $ Rent / Month from silos.', status: 'Verified', view: 'dashboard' },
  { id: 'f3', cat: 'Wealth', title: 'Vortex Flow Gauge', desc: 'System-wide circulation of digital energy.', status: 'Verified', view: 'dashboard' },
  { id: 'f4', cat: 'Auth', title: 'Live Signal Audit', desc: 'Real-time Google search grounding for ranking proof.', status: 'Verified', view: 'authority' },
  { id: 'f5', cat: 'Auth', title: 'Solder Locking', desc: 'Persistent state commitment for SEO assets.', status: 'Verified', view: 'authority' },
  { id: 'f6', cat: 'Marketing', title: 'NEXus Flood Generator', desc: 'Massive long-tail keyword ingestion manifold.', status: 'Verified', view: 'marketing' },
  { id: 'f7', cat: 'Marketing', title: 'Signal Studio', desc: 'AI-assisted Ad creative with platform previews.', status: 'Verified', view: 'adstudio' },
  { id: 'f8', cat: 'Survival', title: 'Community Mesh P2P', desc: 'Grid-down neighborhood node discovery.', status: 'Verified', view: 'mesh' },
  { id: 'f9', cat: 'Survival', title: 'Architect Shield', desc: 'Emergency legal and medical logic vault.', status: 'Verified', view: 'safety' },
  { id: 'f10', cat: 'Intelligence', title: 'STAR Manifold', desc: 'Sovereign Strategy & Logic generator (S.T.A.R).', status: 'Verified', view: 'strategy' },
  { id: 'f11', cat: 'Intelligence', title: 'NEXus Live Audio', desc: 'Voice-active 24kHz PCM signal liaison.', status: 'Verified', view: 'ai-companion' },
  { id: 'f12', cat: 'Commerce', title: 'Wisdom Vault', desc: 'Decayed corporate manuals salvaged for neighbors.', status: 'Verified', view: 'marketplace', intent: { marketplaceOpenVault: true } },
  { id: 'f13', cat: 'Defense', title: 'Vault Shield / Trap', desc: 'Honey-pot and recursive loops for scrapers.', status: 'Verified', view: 'marketplace', intent: { marketplaceArmShield: true, marketplaceOpenVault: true } },
  { id: 'f14', cat: 'Community', title: 'Solution Journal', desc: 'NEXus-indexed technical blogs for authority.', status: 'Verified', view: 'blog' },
  { id: 'f15', cat: 'Community', title: 'Team Hub', desc: 'Staff delegation and spend limit manifold.', status: 'Verified', view: 'team' },
  { id: 'f16', cat: 'System', title: 'Mastermind Terminal', desc: 'The current architect view and blueprint control.', status: 'Verified', view: 'mastermind' },
  { id: 'f17', cat: 'System', title: 'Tactile Overdrive', desc: 'Fat-finger shop-floor accessibility engine.', status: 'Verified', view: 'profile' },
  { id: 'f18', cat: 'Bridge', title: 'Gravity Toll API', desc: 'Script-based logic extension for external sites.', status: 'Verified', view: 'partners' },
  { id: 'f19', cat: 'Bridge', title: 'Handshake Auth', desc: 'Architect security bypass protocol.', status: 'Verified', view: 'landing' },
  { id: 'f20', cat: 'Agent', title: 'Macro Agent Manifold', desc: 'Full AI control of virtual environment via automated macros.', status: 'Verified', view: 'lab' }
];

const SYSTEM_MAP: AppStructureNode[] = [
  { id: 'app', label: 'HUB_CORE', file: 'App.tsx', dependencies: ['types', 'gemini'], stateDependencies: ['verifiedSilos', 'floodedSilos', 'nexusMode'], role: 'state', description: "Central state manifold. All persistent signals route through here." },
  { id: 'types', label: 'SYSTEM_BONES', file: 'types.ts', dependencies: [], stateDependencies: [], role: 'logic', description: "Source of truth for all system interfaces and enums." },
  { id: 'gemini', label: 'AI_MANIFOLD', file: 'geminiService.ts', dependencies: ['types'], stateDependencies: [], role: 'logic', description: "Neural bridge. Controls the Sovereign Bypass and Audit logic." },
  { id: 'dash', label: 'COMMAND_DECK', file: 'DashboardView.tsx', dependencies: ['app'], stateDependencies: ['verifiedSilos', 'floodedSilos'], role: 'ui', description: "Translates state signals into visual Wealth and Integrity metrics." },
  { id: 'marketing', label: 'SIGNAL_HUB', file: 'MarketingHub.tsx', dependencies: ['app', 'gemini'], stateDependencies: ['floodedSilos'], role: 'bridge', description: "Mass-ingestion generator for long-tail search silos." },
  { id: 'authority', label: 'ASSET_SOLDER', file: 'AuthorityManifoldView.tsx', dependencies: ['app', 'gemini'], stateDependencies: ['verifiedSilos'], role: 'bridge', description: "Validates and locks SEO ranking assets into the Hub state." },
  { id: 'mastermind', label: 'SOVEREIGN_TERMINAL', file: 'MastermindView.tsx', dependencies: ['app', 'types'], stateDependencies: [], role: 'ui', description: "This view. The Architect's direct control point for the blueprint." }
];

const MastermindView: React.FC<{
  setView?: (v: any, intent?: NavigationIntent) => void;
  user?: any;
  allUsers?: User[];
  niche?: NicheType;
  onOpenCompanion?: () => void;
}> = ({ setView, user, allUsers = [], niche = NicheType.MECHANICAL, onOpenCompanion }) => {
  const config = NICHES[niche];
  const [activeTab, setActiveTab] = useState<'blueprint' | 'synergy' | 'shops' | 'skunk' | 'manifest'>('synergy');
  const [shopSearch, setShopSearch] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);
  const [selectedNode, setSelectedNode] = useState<AppStructureNode | null>(SYSTEM_MAP[0]);
  const [selectedFeature, setSelectedFeature] = useState<typeof SYNERGY_FEATURES[0] | null>(null);
  const [auditReport, setAuditReport] = useState<SystemAuditReport | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);

  useEffect(() => {
    const bump = () => setRefreshTick(t => t + 1);
    window.addEventListener('nexus:shops-updated', bump);
    window.addEventListener('nexus:sync-hydrated', bump);
    return () => {
      window.removeEventListener('nexus:shops-updated', bump);
      window.removeEventListener('nexus:sync-hydrated', bump);
    };
  }, []);

  const shopRows = useMemo(() => {
    const shops = getAllShops();
    const listings = safeReadCollection<PartListing>(MARKETPLACE_STORAGE_KEY);
    const requests = safeReadCollection<ISORequest>(ISO_STORAGE_KEY);
    return shops.map(shop => ({
      shop,
      summary: getShopActivitySummary(shop, listings, requests),
    }));
  }, [refreshTick, activeTab]);

  const filteredShopRows = useMemo(() => {
    const q = shopSearch.trim().toLowerCase();
    if (!q) return shopRows;
    return shopRows.filter(({ shop }) =>
      shop.name.toLowerCase().includes(q) ||
      shop.ownerName.toLowerCase().includes(q) ||
      shop.ownerEmail.toLowerCase().includes(q) ||
      shop.region.toLowerCase().includes(q)
    );
  }, [shopRows, shopSearch]);

  const shopTotals = useMemo(() => {
    return shopRows.reduce(
      (acc, { summary }) => ({
        shops: acc.shops + 1,
        seats: acc.seats + summary.seatsUsed,
        liveListings: acc.liveListings + summary.liveListingsCount,
        soldListings: acc.soldListings + summary.soldListingsCount,
        openRequests: acc.openRequests + summary.openRequestsCount,
      }),
      { shops: 0, seats: 0, liveListings: 0, soldListings: 0, openRequests: 0 }
    );
  }, [shopRows]);
  const [offGridReport, setOffGridReport] = useState<{
    timestamp: string;
    macrosCount: number;
    contractsCount: number;
    outboxCount: number;
    meshNodesCount: number;
  } | null>(null);

  const initiateOffGridProtocol = () => {
    const safeCount = (key: string) => {
      try {
        const raw = localStorage.getItem(key);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed.length : 0;
      } catch {
        return 0;
      }
    };
    setOffGridReport({
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      macrosCount: safeCount('nexus_macros'),
      contractsCount: safeCount('nexus_mini_contracts'),
      outboxCount: safeCount('nexus_mesh_outbox'),
      meshNodesCount: safeCount('nexus_mesh_nodes')
    });
  };

  const handleBackup = () => {
    const backup = {
      timestamp: new Date().toISOString(),
      silos: localStorage.getItem('nexus_verified_silos'),
      floods: localStorage.getItem('nexus_flooded_silos'),
      features: SYNERGY_FEATURES,
      niche: niche
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `HUB_RECOVERY_SNAPSHOT_${niche}_${Date.now()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const runSovereignAudit = async () => {
    setIsAuditing(true);
    try {
      const stats = {
        verifiedCount: JSON.parse(localStorage.getItem('nexus_verified_silos') || '[]').length,
        floodedCount: JSON.parse(localStorage.getItem('nexus_flooded_silos') || '[]').length,
        timestamp: new Date().toISOString()
      };
      const report = await gemini.performSystemAudit(stats, niche);
      setAuditReport(report);
    } catch (e) {
      console.error(e);
    } finally {
      setIsAuditing(false);
    }
  };

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 space-y-10 pb-24 text-left">
      <div className="flex flex-col md:flex-row justify-between items-end gap-6">
        <div className="space-y-2">
          <h2 className="text-5xl font-orbitron font-black text-white uppercase tracking-tighter">Mastermind <span className="text-amber-500">Terminal</span></h2>
          <p className="text-slate-500 text-[10px] font-orbitron uppercase tracking-widest">Sovereign Integrity & Blueprint Matrix</p>
        </div>
        <div className="flex gap-4">
           <button 
             onClick={runSovereignAudit} 
             disabled={isAuditing}
             className="bg-blue-600/10 border border-blue-500/30 text-blue-500 px-6 py-3 rounded-xl text-[10px] font-orbitron uppercase tracking-widest font-black hover:bg-blue-600 hover:text-white transition-all shadow-xl"
           >
             {isAuditing ? <i className="fas fa-sync fa-spin"></i> : <i className="fas fa-satellite-dish mr-2"></i>}
             {isAuditing ? 'AUDITING...' : 'RUN AUDIT'}
           </button>
           <div className="flex bg-slate-900/80 border border-white/5 p-1 rounded-2xl shadow-xl overflow-x-auto no-scrollbar backdrop-blur-md">
              {[
                { id: 'synergy', label: 'Synergy Map', activeCls: 'bg-emerald-600 text-white shadow-lg' },
                { id: 'shops', label: `All Shops (${shopRows.length})`, activeCls: 'bg-pink-600 text-white shadow-lg' },
                { id: 'blueprint', label: 'Logic Map', activeCls: 'bg-blue-600 text-white shadow-lg' },
                { id: 'skunk', label: 'Skunkworks', activeCls: 'bg-amber-600 text-white shadow-lg' },
                { id: 'manifest', label: 'Manifest', activeCls: 'bg-indigo-600 text-white shadow-lg' }
              ].map(t => (
                <button key={t.id} onClick={() => setActiveTab(t.id as any)} className={`px-6 py-3 rounded-xl text-[10px] font-orbitron uppercase tracking-widest transition-all whitespace-nowrap ${activeTab === t.id ? t.activeCls : 'text-slate-500 hover:text-white'}`}>
                   {t.label}
                </button>
              ))}
           </div>
        </div>
      </div>

      {auditReport && (
        <div className="bg-blue-600/10 border border-blue-500/30 rounded-[40px] p-10 animate-in zoom-in shadow-2xl">
           <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-orbitron font-black text-white uppercase tracking-tighter">Sovereign Audit Result: {auditReport.integrityScore}%</h3>
              <button onClick={() => setAuditReport(null)} className="text-slate-500 hover:text-white transition-colors"><i className="fas fa-times"></i></button>
           </div>
           <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-4">
                 <p className="text-[10px] font-orbitron text-blue-400 uppercase tracking-widest font-black">Status: {auditReport.status}</p>
                 <p className="text-sm text-slate-300 italic leading-relaxed">"{auditReport.repairPath}"</p>
              </div>
              <div className="bg-black/40 p-6 rounded-2xl border border-white/5">
                 <div className="text-[10px] font-orbitron text-red-400 uppercase tracking-widest font-black mb-4">Detected Leaks:</div>
                 <div className="space-y-2">
                    {auditReport.leaks?.map((leak: string, i: number) => (
                      <div key={i} className="text-[11px] text-slate-400 flex items-center gap-2"><i className="fas fa-triangle-exclamation text-red-500/50"></i> {leak}</div>
                    ))}
                 </div>
              </div>
           </div>
        </div>
      )}

      {activeTab === 'synergy' && (
        <div className="space-y-12 animate-in fade-in zoom-in-95 duration-700">
           <div className="bg-[#0a0a0c]/80 border border-emerald-500/20 rounded-[50px] p-10 md:p-16 shadow-2xl relative overflow-hidden">
              <div className="absolute top-0 right-0 p-16 opacity-5 pointer-events-none group-hover:rotate-12 transition-transform duration-1000"><i className="fas fa-microchip text-[20rem] text-emerald-500"></i></div>
              <div className="text-center space-y-4 mb-16">
                 <h3 className="text-3xl font-orbitron font-black text-white uppercase tracking-tighter">System Synergy Document</h3>
                 <p className="text-slate-500 text-lg italic max-w-2xl mx-auto">"Every signal is interconnected. We are the body, in many parts. As One."</p>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                 {SYNERGY_FEATURES.map((feature) => (
                   <div 
                     key={feature.id} 
                     onClick={() => setSelectedFeature(feature)}
                     className="bg-black/40 border border-white/5 p-8 rounded-[35px] hover:border-emerald-500/30 transition-all group relative overflow-hidden flex flex-col justify-between cursor-pointer active:scale-95"
                   >
                      <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:scale-125 transition-transform"><i className="fas fa-check-circle text-emerald-500"></i></div>
                      <div>
                        <div className="text-[8px] font-orbitron text-emerald-500 uppercase tracking-widest font-black mb-2">{feature.cat}</div>
                        <h4 className="text-lg font-orbitron font-black text-white uppercase tracking-tight mb-2 group-hover:text-emerald-400 transition-colors">{feature.title}</h4>
                        <p className="text-xs text-slate-500 italic leading-relaxed">"{feature.desc}"</p>
                      </div>
                      <div className="mt-6 flex items-center justify-between border-t border-white/5 pt-4">
                        <span className="text-[8px] text-slate-700 uppercase font-black">{feature.status}</span>
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500/50 shadow-[0_0_8px_#10b981]"></div>
                      </div>
                   </div>
                 ))}
              </div>
           </div>
           
           <div className="bg-slate-900/40 border border-white/10 p-10 rounded-[40px] flex flex-col md:flex-row justify-between items-center gap-8 shadow-xl">
              <div className="flex items-center gap-8">
                 <div className="w-16 h-16 bg-blue-600 rounded-3xl flex items-center justify-center text-white shadow-xl shadow-blue-600/20"><i className="fas fa-download"></i></div>
                 <div>
                    <h4 className="text-xl font-orbitron font-black text-white uppercase tracking-tighter leading-none">Export Logic</h4>
                    <p className="text-xs text-slate-500 italic">"Save the current Sovereign state to a physical file."</p>
                 </div>
              </div>
              <button onClick={handleBackup} className="bg-blue-600 hover:bg-blue-500 text-white px-12 py-5 rounded-2xl font-orbitron font-black text-xs uppercase tracking-widest transition-all shadow-xl">DOWNLOAD_SNAPSHOT</button>
           </div>

           {selectedFeature && (
             <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 md:p-10 bg-black/95 backdrop-blur-2xl animate-in fade-in duration-300">
               <div className="bg-[#0a0a0c] border border-emerald-500/30 rounded-[60px] w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col shadow-[0_0_150px_rgba(16,185,129,0.15)]">
                 <div className="p-10 md:p-16 flex justify-between items-start border-b border-white/5">
                   <div className="space-y-4">
                     <div className="text-[10px] font-orbitron text-emerald-500 uppercase tracking-[0.4em] font-black">{selectedFeature.cat} // SYNERGY_LOGIC</div>
                     <h3 className="text-4xl md:text-6xl font-orbitron font-black text-white uppercase tracking-tighter leading-none">{selectedFeature.title}</h3>
                   </div>
                   <button 
                     onClick={() => setSelectedFeature(null)}
                     className="w-16 h-16 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-slate-500 hover:text-white hover:bg-red-500/20 hover:border-red-500/50 transition-all"
                   >
                     <i className="fas fa-times text-2xl"></i>
                   </button>
                 </div>
                 
                 <div className="flex-1 overflow-y-auto p-10 md:p-16 space-y-12 custom-scrollbar">
                   <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
                     <div className="md:col-span-2 space-y-8">
                       <div className="space-y-4">
                         <h4 className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest font-black">Sovereign Specification</h4>
                         <p className="text-xl text-slate-300 leading-relaxed font-light italic">"{selectedFeature.desc}"</p>
                       </div>
                       
                       <div className="bg-white/5 border border-white/5 rounded-[40px] p-10 space-y-6">
                         <h4 className="text-[10px] font-orbitron text-emerald-500 uppercase tracking-widest font-black">Neural Blueprint Analysis</h4>
                         <div className="space-y-4 text-sm text-slate-400 leading-relaxed">
                           <p>This module operates as a critical node within the Mom and Pop's Hub ecosystem. Its primary function is to maintain regional sovereignty while ensuring seamless signal propagation across the mesh network.</p>
                           <p>Architectural Integrity: High. This feature utilizes the STAR manifold logic to ensure that every byte of data serves the collective mission of independence from corporate "Enterprise" constraints.</p>
                         </div>
                       </div>

                       {selectedFeature.view && (
                         <button 
                           onClick={() => {
                             if (selectedFeature.view === 'ai-companion') {
                               setSelectedFeature(null);
                               onOpenCompanion?.();
                             } else if (selectedFeature.view === 'mastermind') {
                               setSelectedFeature(null);
                             } else {
                               setView?.(selectedFeature.view, selectedFeature.intent);
                             }
                           }}
                           className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-orbitron font-black py-6 rounded-3xl text-sm uppercase tracking-[0.3em] transition-all shadow-xl flex items-center justify-center gap-4 group"
                         >
                           <i className="fas fa-external-link-alt group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform"></i>
                           {selectedFeature.view === 'ai-companion' ? 'OPEN AI COMPANION' : 'GO TO SOURCE DOCUMENT'}
                         </button>
                       )}
                     </div>
                     
                     <div className="space-y-8">
                       <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-[40px] p-8 space-y-6">
                         <h4 className="text-[10px] font-orbitron text-emerald-500 uppercase tracking-widest font-black">System Status</h4>
                         <div className="space-y-4">
                           <div className="flex justify-between items-center">
                             <span className="text-[10px] text-slate-500 uppercase font-bold">Integrity</span>
                             <span className="text-[10px] text-emerald-400 font-black">100%</span>
                           </div>
                           <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden">
                             <div className="w-full h-full bg-emerald-500 shadow-[0_0_8px_#10b981]"></div>
                           </div>
                           <div className="flex justify-between items-center">
                             <span className="text-[10px] text-slate-500 uppercase font-bold">Deployment</span>
                             <span className="text-[10px] text-emerald-400 font-black">{selectedFeature.status}</span>
                           </div>
                         </div>
                       </div>
                       
                       <div className="bg-black/40 border border-white/5 rounded-[40px] p-8 space-y-6">
                         <h4 className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest font-black">Logic Neighbors</h4>
                         <div className="flex flex-wrap gap-2">
                           {['MESH_P2P', 'VORTEX_FLOW', 'STAR_LOGIC'].map(tag => (
                             <span key={tag} className="bg-white/5 px-3 py-1.5 rounded-xl text-[8px] font-orbitron text-slate-500 uppercase border border-white/5">{tag}</span>
                           ))}
                         </div>
                       </div>
                     </div>
                   </div>
                   
                   <div className="pt-12 border-t border-white/5 text-center">
                     <p className="text-[10px] font-orbitron text-slate-700 uppercase tracking-[0.5em]">Mom and Pop's Hub // Sovereign Document // 2026</p>
                   </div>
                 </div>
               </div>
             </div>
           )}
        </div>
      )}

      {activeTab === 'shops' && (
        <div className="space-y-8 animate-in fade-in duration-500">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 tabular-nums">
            <div className="bg-[#0a0a0c] border border-pink-500/20 rounded-3xl p-6">
              <div className="text-[9px] font-orbitron uppercase tracking-widest text-slate-400">Active Shops</div>
              <div className="text-3xl font-orbitron font-black text-pink-400 mt-1">{shopTotals.shops}</div>
            </div>
            <div className="bg-[#0a0a0c] border border-white/10 rounded-3xl p-6">
              <div className="text-[9px] font-orbitron uppercase tracking-widest text-slate-400">Total Seats</div>
              <div className="text-3xl font-orbitron font-black text-white mt-1">{shopTotals.seats}</div>
            </div>
            <div className="bg-[#0a0a0c] border border-blue-500/20 rounded-3xl p-6">
              <div className="text-[9px] font-orbitron uppercase tracking-widest text-slate-400">Live Listings</div>
              <div className="text-3xl font-orbitron font-black text-blue-400 mt-1">{shopTotals.liveListings}</div>
            </div>
            <div className="bg-[#0a0a0c] border border-emerald-500/20 rounded-3xl p-6">
              <div className="text-[9px] font-orbitron uppercase tracking-widest text-slate-400">Sold Items</div>
              <div className="text-3xl font-orbitron font-black text-emerald-400 mt-1">{shopTotals.soldListings}</div>
            </div>
            <div className="bg-[#0a0a0c] border border-cyan-500/20 rounded-3xl p-6">
              <div className="text-[9px] font-orbitron uppercase tracking-widest text-slate-400">Open Needs (ISO)</div>
              <div className="text-3xl font-orbitron font-black text-cyan-400 mt-1">{shopTotals.openRequests}</div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-4">
            <input
              type="text"
              value={shopSearch}
              onChange={(e) => setShopSearch(e.target.value)}
              placeholder="Filter shops by business name, owner, email, or region..."
              className="flex-grow bg-[#0a0a0c] border border-white/10 rounded-2xl px-5 py-3.5 text-sm text-white outline-none focus:border-pink-500"
            />
            <div className="text-xs text-slate-400 font-mono shrink-0">
              Registered Member Accounts: {allUsers.length}
            </div>
          </div>

          <div className="bg-[#0a0a0c] border border-white/10 rounded-[32px] overflow-hidden shadow-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-black/60 text-[10px] font-orbitron text-slate-400 uppercase tracking-widest font-black">
                  <tr>
                    <th className="px-6 py-4">Shop & Region</th>
                    <th className="px-6 py-4">Owner</th>
                    <th className="px-6 py-4">Plan Tier</th>
                    <th className="px-6 py-4">Seats Used</th>
                    <th className="px-6 py-4">Live / Sold</th>
                    <th className="px-6 py-4">Open ISO</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-sm">
                  {filteredShopRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-12 text-center text-slate-400 text-xs">
                        {shopRows.length === 0
                          ? 'No Shop Workspaces have been opened yet. Members can launch one from the Team / Shop tab.'
                          : 'No shops match your search filter.'}
                      </td>
                    </tr>
                  ) : (
                    filteredShopRows.map(({ shop, summary }) => {
                      const activeSeats = shop.members.filter(m => m.status === 'active').length;
                      const pendingSeats = shop.members.length - activeSeats;
                      return (
                        <tr key={shop.id} className="hover:bg-white/5 transition-colors">
                          <td className="px-6 py-5">
                            <div className="font-bold text-white">{shop.name}</div>
                            <div className="text-xs text-slate-400">
                              {shop.region} · {NICHES[shop.niche]?.label || shop.niche}
                            </div>
                          </td>
                          <td className="px-6 py-5">
                            <div className="text-white font-medium">{shop.ownerName}</div>
                            <div className="text-xs text-slate-400 font-mono">{shop.ownerEmail}</div>
                          </td>
                          <td className="px-6 py-5">
                            <span className="px-3 py-1 rounded-full bg-pink-500/15 border border-pink-500/30 text-pink-300 text-[10px] font-orbitron uppercase font-bold">
                              {summary.allowance.planLabel}
                            </span>
                          </td>
                          <td className="px-6 py-5 tabular-nums">
                            <div className="text-white font-bold">
                              {summary.seatsUsed} / {summary.allowance.maxSeats === Infinity ? '∞' : summary.allowance.maxSeats}
                            </div>
                            {pendingSeats > 0 && (
                              <div className="text-[10px] text-amber-400">{pendingSeats} pending invite</div>
                            )}
                          </td>
                          <td className="px-6 py-5 tabular-nums">
                            <span className="text-blue-400 font-bold">{summary.liveListingsCount} live</span>
                            <span className="text-slate-600 mx-1.5">/</span>
                            <span className="text-emerald-400 font-bold">{summary.soldListingsCount} sold</span>
                            {summary.featuredCount > 0 && (
                              <div className="text-[10px] text-amber-400">{summary.featuredCount} featured</div>
                            )}
                          </td>
                          <td className="px-6 py-5 tabular-nums font-bold text-cyan-400">
                            {summary.openRequestsCount}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'blueprint' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 animate-in slide-in-from-bottom-8">
           <div className="lg:col-span-8 space-y-8">
              <div className="bg-[#0a0a0c]/80 border border-blue-500/20 rounded-[50px] p-12 min-h-[600px] relative overflow-hidden flex flex-col items-center justify-center">
                 <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(59,130,246,0.05)_0,transparent_80%)] pointer-events-none"></div>
                 <div className="relative w-full h-full flex flex-wrap justify-center gap-10">
                    {SYSTEM_MAP.map(node => (
                      <div 
                        key={node.id} 
                        onClick={() => setSelectedNode(node)}
                        className={`w-40 h-40 rounded-[40px] border-2 flex flex-col items-center justify-center text-center p-6 cursor-pointer transition-all hover:scale-110 shadow-2xl relative group ${selectedNode?.id === node.id ? 'bg-blue-600 border-white text-white' : 'bg-slate-900 border-white/10 text-slate-500'}`}
                      >
                         <i className={`fas ${node.role === 'state' ? 'fa-database' : node.role === 'bridge' ? 'fa-link' : 'fa-microchip'} text-2xl mb-4`}></i>
                         <div className="text-[10px] font-orbitron font-black uppercase tracking-tighter">{node.label}</div>
                      </div>
                    ))}
                 </div>
              </div>
           </div>
           
           <div className="lg:col-span-4 h-full">
              <div className="bg-slate-900/80 border border-white/10 rounded-[50px] p-10 h-full shadow-2xl space-y-10 animate-in slide-in-from-right-8">
                 <h3 className="text-[10px] font-orbitron text-blue-400 uppercase tracking-widest font-black border-b border-white/5 pb-4">Logic Breakdown</h3>
                 {selectedNode ? (
                    <div className="space-y-10">
                       <h4 className="text-2xl font-orbitron font-black text-white uppercase tracking-tighter leading-tight">{selectedNode.label}</h4>
                       <p className="text-sm text-slate-400 italic leading-relaxed border-l-2 border-blue-500/20 pl-6">"{selectedNode.description}"</p>
                       <div className="space-y-4">
                          <div className="text-[9px] font-orbitron text-slate-600 uppercase font-black tracking-widest">Dependencies:</div>
                          <div className="flex flex-wrap gap-2">
                             {selectedNode.dependencies.map(d => (
                               <span key={d} className="bg-white/5 px-3 py-1.5 rounded-xl text-[8px] font-orbitron text-slate-400 uppercase border border-white/5">{d}</span>
                             ))}
                          </div>
                       </div>
                    </div>
                 ) : (
                    <div className="flex flex-col items-center justify-center h-full opacity-20 text-center space-y-6">
                       <i className="fas fa-fingerprint text-6xl"></i>
                       <p className="text-[10px] uppercase font-orbitron tracking-widest">Select Node for Logic Path</p>
                    </div>
                 )}
              </div>
           </div>
        </div>
      )}

      {activeTab === 'skunk' && (
        <div className="bg-[#0a0a0c]/80 border border-amber-500/20 rounded-[50px] p-12 md:p-20 shadow-2xl relative overflow-hidden text-center space-y-10">
           <h3 className="text-4xl font-orbitron font-black text-white uppercase tracking-tighter leading-none">Skunkworks Terminal</h3>
           <p className="text-slate-400 text-lg italic max-w-2xl mx-auto leading-relaxed">
             "Managing experimental survival protocols and off-grid logic paths. We are the change manifested. As One."
           </p>
           <button
             onClick={initiateOffGridProtocol}
             className="bg-amber-600 hover:bg-amber-500 text-white px-12 py-6 rounded-[30px] font-orbitron font-black text-xs uppercase tracking-[0.35em] shadow-2xl transition-all active:scale-95"
           >
             INITIATE_OFF_GRID_PROTOCOL
           </button>

           {offGridReport && (
             <div className="max-w-3xl mx-auto bg-black/50 border border-amber-500/30 rounded-3xl p-8 text-left space-y-6 animate-in zoom-in-95">
               <div className="flex flex-wrap items-center justify-between gap-3">
                 <div className="text-xs font-orbitron font-black text-amber-400 uppercase tracking-widest">
                   Off-Grid Readiness Snapshot · {offGridReport.timestamp}
                 </div>
                 <button
                   onClick={() => setView?.('mesh')}
                   className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-orbitron uppercase tracking-widest"
                 >
                   Open Mesh Survival
                 </button>
               </div>
               <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                 <div className="bg-white/5 rounded-2xl p-4 border border-white/5">
                   <div className="text-[10px] text-slate-400 uppercase font-orbitron">Macros Ready</div>
                   <div className="text-2xl font-black text-white font-orbitron mt-1">{offGridReport.macrosCount}</div>
                 </div>
                 <div className="bg-white/5 rounded-2xl p-4 border border-white/5">
                   <div className="text-[10px] text-slate-400 uppercase font-orbitron">Mini Contracts</div>
                   <div className="text-2xl font-black text-emerald-400 font-orbitron mt-1">{offGridReport.contractsCount}</div>
                 </div>
                 <div className="bg-white/5 rounded-2xl p-4 border border-white/5">
                   <div className="text-[10px] text-slate-400 uppercase font-orbitron">Morse Queue</div>
                   <div className="text-2xl font-black text-amber-400 font-orbitron mt-1">{offGridReport.outboxCount}</div>
                 </div>
                 <div className="bg-white/5 rounded-2xl p-4 border border-white/5">
                   <div className="text-[10px] text-slate-400 uppercase font-orbitron">P2P Nodes</div>
                   <div className="text-2xl font-black text-blue-400 font-orbitron mt-1">{offGridReport.meshNodesCount}</div>
                 </div>
               </div>
             </div>
           )}
        </div>
      )}

      {activeTab === 'manifest' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 animate-in fade-in zoom-in-95">
           {Object.entries(TECH_MANIFEST).map(([key, val]) => (
             <div key={key} className="bg-slate-900 border border-indigo-500/20 rounded-[40px] p-10 space-y-6 shadow-2xl group hover:border-indigo-500 transition-all">
                <div className="flex justify-between items-center">
                   <h4 className="text-[10px] font-orbitron text-indigo-400 uppercase tracking-[0.3em] font-black">{key}</h4>
                   <i className="fas fa-terminal text-slate-800 group-hover:text-indigo-500 transition-colors"></i>
                </div>
                <div className="text-2xl font-black text-white font-orbitron tracking-tighter leading-tight uppercase">{val}</div>
             </div>
           ))}
        </div>
      )}
    </div>
  );
};

export default MastermindView;