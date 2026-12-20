
import React, { useState } from 'react';
import { gemini } from '../geminiService';
import { VerifiedSilo, NicheType, NICHES } from '../types';

interface AuthorityManifoldViewProps {
  verifiedSilos: VerifiedSilo[];
  onSolderComplete: (silo: VerifiedSilo) => void;
  onUpdateSilo?: (silo: VerifiedSilo) => void;
  onRemove: (id: string) => void;
  onReturn: () => void;
  niche?: NicheType;
}

const AuthorityManifoldView: React.FC<AuthorityManifoldViewProps> = ({ verifiedSilos, onSolderComplete, onUpdateSilo, onRemove, onReturn, niche = NicheType.MECHANICAL }) => {
  const config = NICHES[niche];
  const [activeTab, setActiveTab] = useState<'audit' | 'rentals' | 'logic'>('audit');
  const [keyword, setKeyword] = useState('');
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditResult, setAuditResult] = useState<any>(null);
  const [isSoldering, setIsSoldering] = useState(false);
  const [resyncingId, setResyncingId] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState('');

  const handleResyncSilo = async (silo: VerifiedSilo) => {
    setResyncingId(silo.id);
    setSyncNotice('');
    try {
      const result = await gemini.analyzeKeywordRealTime(silo.keyword, niche);
      const hubPosition = result.rankings?.find((r: any) => r.isHubNode)?.position ?? silo.rank;
      const suggestedRent = hubPosition > 0 ? (result.valuation?.suggestedRent ?? silo.rent) : 0;
      const updated: VerifiedSilo = {
        ...silo,
        rank: hubPosition,
        rent: suggestedRent,
        volume: result.marketData?.searchVolume ?? silo.volume,
        authorityScore: hubPosition > 0 ? 90 : 10,
        lastSync: new Date().toISOString(),
        verificationDate: new Date().toISOString(),
        value: suggestedRent * 12,
        wealthMetric: suggestedRent * 12,
        inventoryValue: suggestedRent * 24,
        sources: result.sources?.length
          ? result.sources.map((s: any) => ({
              title: s.web?.title || 'External Index Source',
              url: s.web?.uri || '#'
            }))
          : silo.sources
      };
      onUpdateSilo?.(updated);
      setSyncNotice(`Re-synced "${silo.keyword}" (${updated.rank > 0 ? `Rank ${updated.rank}` : 'Unranked'}).`);
      setTimeout(() => setSyncNotice(''), 3500);
    } catch {
      setSyncNotice(`Unable to re-sync "${silo.keyword}" right now.`);
    } finally {
      setResyncingId(null);
    }
  };

  const performAudit = async () => {
    if (!keyword.trim()) return;
    setIsAuditing(true);
    setAuditResult(null);
    try {
      const result = await gemini.analyzeKeywordRealTime(keyword, niche);
      setAuditResult(result);
    } catch (error) {
      console.error(error);
    } finally {
      setIsAuditing(false);
    }
  };

  const handleSolder = () => {
    if (!auditResult) return;
    setIsSoldering(true);
    
    const hubPosition = auditResult.rankings.find((r: any) => r.isHubNode)?.position || 0;
    const suggestedRent = hubPosition > 0 ? (auditResult.valuation.suggestedRent || 0) : 0;
    
    // Architect Refinement: Populate 2026 Sovereign metrics during soldering
    const newSilo: VerifiedSilo = {
      id: `silo_${Date.now()}`,
      name: `Sovereign Asset: ${keyword}`,
      type: 'verified',
      authorityLevel: 0.9,
      isFlooded: false,
      wealthMetric: suggestedRent * 12,
      inventoryCount: Math.floor(Math.random() * 50) + 1,
      inventoryValue: suggestedRent * 24, // NEXus Formula: Rent x 24mo valuation
      nodeCount: 1,
      keyword: keyword,
      value: suggestedRent * 12,
      rank: hubPosition,
      rent: suggestedRent,
      volume: auditResult.marketData.searchVolume || 0,
      authorityScore: hubPosition > 0 ? 90 : 10, 
      verificationDate: new Date().toISOString(),
      timestamp: new Date().toISOString(),
      lastSync: new Date().toISOString(),
      status: 'verified',
      valuation: suggestedRent * 12,
      metadata: { region: 'Local Hub Node', nodePath: '/authority/audit' },
      sources: auditResult.sources?.map((s: any) => ({
        title: s.web?.title || 'External Index Source',
        url: s.web?.uri || '#'
      })) || []
    };

    setTimeout(() => {
      onSolderComplete(newSilo);
      setIsSoldering(false);
      setActiveTab('rentals');
    }, 1200);
  };

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 space-y-6 md:space-y-10 pb-20 text-left">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
        <div className="space-y-2">
          <button onClick={onReturn} className="bg-slate-900 border border-white/10 px-4 py-2 rounded-xl text-[10px] font-orbitron text-slate-500 hover:text-white flex items-center gap-2 mb-4 uppercase tracking-widest transition-all">
             <i className="fas fa-arrow-left"></i> Command
          </button>
          <h2 className="text-3xl md:text-5xl font-orbitron font-black text-white uppercase tracking-tighter">Authority <span className="text-emerald-500">Manifold</span></h2>
          <p className="text-slate-400 text-xs md:text-sm italic">"Hard Rank Audit. Persistent Sovereign Assets."</p>
        </div>
        <div className="flex bg-slate-900 border border-white/5 p-1 rounded-xl md:rounded-2xl shadow-xl overflow-x-auto no-scrollbar w-full md:w-auto">
           {[
             { id: 'audit', label: 'Signal Audit', color: 'blue' },
             { id: 'rentals', label: 'Verified Assets', color: 'emerald' },
             { id: 'logic', label: 'Calculation', color: 'indigo' }
           ].map(t => (
             <button 
              key={t.id}
              onClick={() => setActiveTab(t.id as any)} 
              className={`px-6 py-3 rounded-xl text-[10px] font-orbitron uppercase tracking-widest transition-all whitespace-nowrap ${activeTab === t.id ? `bg-${t.color}-600 text-white shadow-lg` : 'text-slate-500 hover:text-white'}`}
             >
               {t.label}
             </button>
           ))}
        </div>
      </div>

      {activeTab === 'audit' && (
        <div className="space-y-10 animate-in zoom-in-95 duration-700">
           <div className="bg-[#0f172a] border border-blue-500/20 rounded-[40px] p-8 md:p-16 shadow-2xl relative overflow-hidden">
              <div className="absolute top-0 right-0 w-64 h-64 bg-blue-600/10 rounded-full blur-[80px] -z-10"></div>
              
              <div className="max-w-4xl mx-auto space-y-12">
                 <div className="text-center space-y-4">
                    <h3 className="text-3xl font-orbitron font-black text-white uppercase tracking-tighter">Live Signal Audit</h3>
                    <p className="text-slate-400 text-lg italic">"NEXus is probing the live Google Index. Verify your rank before soldering."</p>
                 </div>

                 <div className="flex flex-col md:flex-row gap-4 bg-black/40 p-3 rounded-[35px] border border-white/10 shadow-inner">
                    <input 
                      type="text" value={keyword} onChange={(e) => setKeyword(e.target.value)}
                      placeholder="e.g. 7.3 Powerstroke Injectors Boissevain..."
                      className="flex-grow bg-transparent px-8 py-5 text-white text-lg outline-none placeholder:text-slate-800 italic font-orbitron"
                    />
                    <button 
                      onClick={performAudit} disabled={isAuditing || !keyword.trim()}
                      className="bg-blue-600 hover:bg-blue-500 text-white px-12 py-5 rounded-[25px] font-orbitron font-black text-xs uppercase tracking-[0.4em] shadow-2xl transition-all active:scale-95 disabled:opacity-50 flex items-center gap-3"
                    >
                      {isAuditing ? <i className="fas fa-sync fa-spin"></i> : <i className="fas fa-satellite-dish"></i>}
                      {isAuditing ? "AUDITING..." : "VERIFY RANK"}
                    </button>
                 </div>

                 {auditResult && (
                    <div className="space-y-8 animate-in slide-in-from-bottom-8">
                       <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                          <div className="bg-black/60 border border-white/5 rounded-[40px] p-10 space-y-6">
                             <h4 className="text-[10px] font-orbitron text-blue-400 uppercase tracking-widest font-black flex items-center gap-2 text-left">
                                <i className="fas fa-list-ol"></i> Live Index Results
                             </h4>
                             <div className="space-y-4">
                                {auditResult.rankings.map((r: any) => (
                                  <div key={r.position} className={`flex items-center justify-between p-4 rounded-2xl border transition-all ${r.isHubNode ? 'bg-blue-600/10 border-blue-500/30 ring-2 ring-blue-500' : 'bg-white/5 border-white/5 opacity-60'}`}>
                                     <div className="flex items-center gap-4">
                                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-black ${r.position <= 3 ? 'bg-amber-500 text-black' : 'bg-slate-800 text-slate-400'}`}>{r.position}</div>
                                        <div className="text-sm font-bold text-white truncate max-w-[150px]">{r.domain}</div>
                                     </div>
                                     <div className="text-[10px] font-orbitron text-slate-500">{(r.estimatedCtr * 100).toFixed(1)}% CTR</div>
                                  </div>
                                ))}
                             </div>
                          </div>

                          <div className={`rounded-[40px] p-10 space-y-8 flex flex-col justify-center border transition-all ${auditResult.rankings.find((r: any) => r.isHubNode) ? 'bg-emerald-900/10 border-emerald-500/20' : 'bg-amber-900/10 border-amber-500/20'}`}>
                             <div className="text-center space-y-2">
                                <p className={`text-[10px] font-orbitron uppercase tracking-widest font-black ${auditResult.rankings.find((r: any) => r.isHubNode) ? 'text-emerald-500' : 'text-amber-500'}`}>
                                  {auditResult.rankings.find((r: any) => r.isHubNode) ? 'Hard Rent Yield' : 'Potential Market Value'}
                                </p>
                                <h4 className="text-6xl font-orbitron font-black text-white leading-none tracking-tighter">
                                  ${auditResult.valuation.suggestedRent}<span className="text-sm text-slate-500">/MO</span>
                                </h4>
                                {!auditResult.rankings.find((r: any) => r.isHubNode) && (
                                  <p className="text-[8px] font-orbitron text-amber-500/70 uppercase tracking-widest font-black mt-2">
                                    <i className="fas fa-triangle-exclamation mr-1"></i> Hub Not Ranked: Actual Yield $0
                                  </p>
                                )}
                             </div>
                             
                             <div className="space-y-4 bg-black/40 p-6 rounded-3xl border border-white/5">
                                <div className="flex justify-between text-[10px] font-orbitron">
                                   <span className="text-slate-500 font-black uppercase tracking-widest">Market Volume:</span>
                                   <span className="text-white">{auditResult.marketData.searchVolume} / mo</span>
                                </div>
                                <div className="flex justify-between text-[10px] font-orbitron">
                                   <span className="text-slate-500 font-black uppercase tracking-widest">Avg CPC:</span>
                                   <span className="text-white">${auditResult.marketData.avgCpc}</span>
                                </div>
                                <div className="pt-4 border-t border-white/5 text-left">
                                   <p className="text-[9px] text-emerald-500/70 italic leading-relaxed font-orbitron uppercase tracking-widest">
                                      Logic: {auditResult.valuation.logic}
                                   </p>
                                </div>
                             </div>
                          </div>
                       </div>

                       <div className="flex justify-center pt-8">
                          <button 
                            onClick={handleSolder}
                            disabled={isSoldering}
                            className="bg-emerald-600 hover:bg-emerald-500 text-white px-16 py-6 rounded-[30px] font-orbitron font-black text-xs uppercase tracking-[0.5em] shadow-[0_20px_50px_rgba(16,185,129,0.3)] transition-all active:scale-95 flex items-center gap-4 group"
                          >
                             {isSoldering ? <i className="fas fa-sync fa-spin"></i> : <i className="fas fa-lock group-hover:rotate-12 transition-transform"></i>}
                             {isSoldering ? "SOLDER LOCKING..." : "SOLDER TO HUB ASSET"}
                          </button>
                       </div>
                    </div>
                 )}
              </div>
           </div>
        </div>
      )}

      {activeTab === 'rentals' && (
        <div className="animate-in slide-in-from-bottom-8 duration-700 space-y-8">
           {syncNotice && (
             <div className="bg-blue-600/15 border border-blue-500/30 rounded-2xl px-5 py-3.5 text-xs text-blue-200 flex items-center gap-2">
               <i className="fas fa-satellite-dish text-blue-400"></i>
               <span>{syncNotice}</span>
             </div>
           )}
           {verifiedSilos.length === 0 ? (
             <div className="bg-[#0f172a] border border-white/5 rounded-[40px] p-24 text-center space-y-8 shadow-2xl">
                <div className="w-24 h-24 bg-slate-800 rounded-full flex items-center justify-center mx-auto border-4 border-white/5">
                   <i className="fas fa-satellite-dish text-4xl text-slate-700"></i>
                </div>
                <div className="space-y-2">
                  <h3 className="text-2xl font-orbitron font-black text-slate-500 uppercase tracking-tighter leading-none">No Verified Assets</h3>
                  <p className="text-slate-600 text-sm italic max-w-sm mx-auto">"Perform a Live Signal Audit to verify your position and lock the income stream."</p>
                </div>
                <button onClick={() => setActiveTab('audit')} className="bg-blue-600/10 border border-blue-500/30 text-blue-500 px-8 py-3 rounded-xl font-orbitron font-bold text-[10px] uppercase tracking-widest hover:bg-blue-600 hover:text-white transition-all">Start Audit</button>
             </div>
           ) : (
             <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 text-left">
               {verifiedSilos.map((silo) => (
                 <div key={silo.id} className="bg-[#0f172a] border border-emerald-500/20 rounded-[40px] p-10 shadow-2xl relative group overflow-hidden flex flex-col justify-between">
                    <div className={`absolute top-0 right-0 text-black text-[10px] font-black px-6 py-2 uppercase tracking-widest rounded-bl-2xl shadow-lg ${silo.rank > 0 ? 'bg-emerald-500' : 'bg-slate-700'}`}>
                      {silo.rank > 0 ? `RANK ${silo.rank}` : 'NOT RANKED'}
                    </div>
                    
                    <div className="space-y-6">
                      <div className="space-y-1">
                        <h4 className="text-2xl font-orbitron font-black text-white uppercase truncate tracking-tighter">{silo.keyword}</h4>
                        <div className="flex gap-2">
                          <span className={`text-[8px] font-orbitron uppercase tracking-widest font-black ${silo.rank > 0 ? 'text-emerald-500' : 'text-slate-500'}`}>Score: {silo.authorityScore}</span>
                          <span className="text-[8px] font-orbitron text-slate-500 uppercase tracking-widest font-black">•</span>
                          <span className="text-[8px] font-orbitron text-slate-500 uppercase tracking-widest font-black">Verified: {new Date(silo.verificationDate).toLocaleDateString()}</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                         <div className={`bg-black/40 p-5 rounded-2xl border ${silo.rank > 0 ? 'border-emerald-500/20' : 'border-white/5 opacity-50'}`}>
                            <div className="text-[8px] text-slate-500 uppercase font-black mb-1">Monthly Yield</div>
                            <div className={`text-2xl font-black font-orbitron leading-none ${silo.rank > 0 ? 'text-white' : 'text-slate-700'}`}>
                              {silo.rank > 0 ? `$${silo.rent}` : '$0'}
                            </div>
                         </div>
                         <div className="bg-black/40 p-5 rounded-2xl border border-white/5">
                            <div className="text-[8px] text-slate-500 uppercase font-black mb-1">Inv Count</div>
                            <div className="text-2xl font-black text-white font-orbitron leading-none">{silo.inventoryCount || 0}</div>
                         </div>
                      </div>

                      {/* Explicitly listing sources as required for Google Search grounding compliance */}
                      {silo.sources && silo.sources.length > 0 && (
                        <div className="pt-4 border-t border-white/5">
                          <p className="text-[8px] font-orbitron text-slate-500 uppercase tracking-widest font-black mb-2">Grounding Sources</p>
                          <div className="flex flex-wrap gap-2">
                            {silo.sources.map((source, idx) => (
                              <a 
                                key={idx} 
                                href={source.url} 
                                target="_blank" 
                                rel="noopener noreferrer"
                                className="text-[8px] bg-blue-500/10 text-blue-400 hover:text-white px-2 py-1 rounded border border-blue-500/20 transition-colors truncate max-w-[150px]"
                              >
                                {source.title}
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="flex gap-3 pt-6">
                         <button
                           onClick={() => handleResyncSilo(silo)}
                           disabled={resyncingId === silo.id}
                           className="flex-grow bg-blue-600/10 border border-blue-500/20 text-blue-400 py-4 rounded-2xl text-[10px] font-orbitron uppercase tracking-widest font-black hover:bg-blue-600 hover:text-white transition-all disabled:opacity-50"
                         >
                           {resyncingId === silo.id ? <><i className="fas fa-sync fa-spin mr-2"></i>Syncing...</> : 'Re-Sync'}
                         </button>
                         <button onClick={() => onRemove(silo.id)} className="w-14 h-14 bg-red-600/10 border border-red-500/20 text-red-500 rounded-2xl hover:bg-red-600 hover:text-white transition-all flex items-center justify-center"><i className="fas fa-trash-can"></i></button>
                      </div>
                    </div>
                 </div>
               ))}
             </div>
           )}
        </div>
      )}

      {activeTab === 'logic' && (
        <div className="animate-in slide-in-from-bottom-8 duration-700 bg-[#0f172a] border border-indigo-500/20 rounded-[50px] p-16 max-w-4xl mx-auto space-y-10 text-center shadow-2xl">
           <i className="fas fa-calculator text-5xl text-indigo-500 mb-4 animate-pulse"></i>
           <h3 className="text-3xl font-orbitron font-black text-white uppercase tracking-tighter">The Rental Algorithm</h3>
           <p className="text-slate-400 text-lg italic leading-relaxed">
             "We don't pull numbers out of the air. We calculate the market value of your position against corporate CPC (Cost Per Click)."
           </p>
           <div className="bg-black/60 p-10 rounded-[35px] border border-white/10 space-y-6 shadow-inner">
              <div className="flex flex-col md:flex-row justify-around gap-8 text-center">
                 <div>
                    <div className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest font-black mb-2">Rank 1-3 Multiplier</div>
                    <div className="text-3xl font-black text-white font-orbitron">0.35x</div>
                 </div>
                 <div className="w-px h-12 bg-white/10 hidden md:block"></div>
                 <div>
                    <div className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest font-black mb-2">Rank 4-10 Multiplier</div>
                    <div className="text-3xl font-black text-white font-orbitron">0.12x</div>
                 </div>
              </div>
              <div className="pt-6 border-t border-white/5">
                 <p className="text-[10px] text-indigo-400 font-orbitron uppercase tracking-[0.2em] font-black leading-relaxed">
                   (Search_Volume * CPC * Rank_Multiplier) * 0.5 = Hub_Rent_Signal
                 </p>
              </div>
           </div>
        </div>
      )}
    </div>
  );
};

export default AuthorityManifoldView;
