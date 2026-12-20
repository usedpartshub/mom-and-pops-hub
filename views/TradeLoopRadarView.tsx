import React, { useEffect, useMemo, useState } from 'react';
import { ISORequest, NICHES, NicheType, TradeRingLoop, TradeRingParticipant, User } from '../types';
import { ISO_STORAGE_KEY, safeReadCollection } from '../utils/communityMatch';
import {
  LoopCandidateInput,
  acceptTradeRingParticipant,
  fetchDiscoveredTradeLoops,
  fulfillTradeRingMilestone,
  getSavedTradeLoops,
  saveAllTradeLoops,
  saveTradeLoop,
  verifyAndCompleteTradeRing,
} from '../utils/tradeLoopEngine';

interface TradeLoopRadarViewProps {
  user: User | null;
  allUsers: User[];
  onNavigate: (view: any, intent?: any) => void;
  onSelectMember?: (member: User, context?: string) => void;
  onGrantReputation?: (userId: string, delta: number) => void;
}

const NICHE_FILTER_OPTIONS: Array<{ key: string; label: string; icon: string }> = [
  { key: 'all', label: 'All Sectors', icon: 'fa-globe' },
  { key: 'bakery', label: 'Food & Bakery', icon: 'fa-wheat-awn' },
  { key: 'labor', label: 'Homestead & Timber', icon: 'fa-tree' },
  { key: 'mechanical', label: 'Repairs & Electric', icon: 'fa-wrench' },
  { key: 'health', label: 'Health & Wellness', icon: 'fa-heart-pulse' },
  { key: 'professional', label: 'Professional & Bookkeeping', icon: 'fa-briefcase' },
];

const TradeLoopRadarView: React.FC<TradeLoopRadarViewProps> = ({
  user,
  allUsers,
  onNavigate,
  onSelectMember,
  onGrantReputation,
}) => {
  const [loops, setLoops] = useState<TradeRingLoop[]>(() => getSavedTradeLoops());
  const [selectedNiche, setSelectedNiche] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<'all' | 'my-rings' | 'completed'>('all');
  const [selectedLoop, setSelectedLoop] = useState<TradeRingLoop | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanEngine, setScanEngine] = useState<string>('gemini-flash');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [deliveryNote, setDeliveryNote] = useState('');

  const buildLiveCandidates = (): LoopCandidateInput[] | undefined => {
    const openIsos = safeReadCollection<ISORequest>(ISO_STORAGE_KEY).filter((r) => r.status === 'open');
    const candidates: LoopCandidateInput[] = [];
    const seen = new Set<string>();

    for (const u of allUsers) {
      const userIso = openIsos.find((r) => r.userId === u.id);
      const offers = u.serviceOffering || u.bio || '';
      const needs = userIso ? `${userIso.title} (${userIso.budget})` : '';
      if (offers && needs && !seen.has(u.id)) {
        seen.add(u.id);
        candidates.push({
          id: u.id,
          name: u.name,
          businessName: u.businessName,
          niche: u.niche || 'mechanical',
          region: u.region || 'Local Area',
          offers,
          needs,
          reputation: u.reputation,
        });
      }
    }

    return candidates.length >= 3 ? candidates : undefined;
  };

  // Initial fetch if no loops saved
  useEffect(() => {
    const loadInitialLoops = async () => {
      const stored = getSavedTradeLoops();
      if (stored.length === 0) {
        setIsScanning(true);
        const res = await fetchDiscoveredTradeLoops('all', buildLiveCandidates());
        setScanEngine(res.engine);
        if (res.loops.length > 0) {
          saveAllTradeLoops(res.loops);
          setLoops(res.loops);
        }
        setIsScanning(false);
      }
    };
    loadInitialLoops();
  }, []);

  // Listen for local loop updates
  useEffect(() => {
    const handleRefresh = () => {
      setLoops(getSavedTradeLoops());
    };
    window.addEventListener('nexus:trade-loops-updated', handleRefresh);
    window.addEventListener('nexus:sync-hydrated', handleRefresh);
    return () => {
      window.removeEventListener('nexus:trade-loops-updated', handleRefresh);
      window.removeEventListener('nexus:sync-hydrated', handleRefresh);
    };
  }, []);

  const handleManualScan = async () => {
    setIsScanning(true);
    setNotice(null);
    try {
      const res = await fetchDiscoveredTradeLoops(selectedNiche, buildLiveCandidates());
      setScanEngine(res.engine);
      if (res.loops.length > 0) {
        // Merge without duplicate IDs
        const existing = getSavedTradeLoops();
        const mergedMap = new Map<string, TradeRingLoop>();
        for (const l of res.loops) mergedMap.set(l.id, l);
        for (const l of existing) mergedMap.set(l.id, l); // preserve active pacts
        const merged = Array.from(mergedMap.values());
        saveAllTradeLoops(merged);
        setLoops(merged);
        setNotice({
          type: 'ok',
          text: `Radar matched ${res.loops.length} circular loops across local sectors (${res.engine}).`,
        });
      } else {
        setNotice({ type: 'ok', text: 'No new circular loops found for this filter.' });
      }
    } catch {
      setNotice({ type: 'err', text: 'Scan request failed. Local rings loaded.' });
    } finally {
      setIsScanning(false);
    }
  };

  const myRingsCount = useMemo(() => {
    if (!user) return 0;
    return loops.filter(
      (l) =>
        l.participants.some((p) => p.userId === user.id) &&
        l.status !== 'completed' &&
        l.status !== 'canceled'
    ).length;
  }, [loops, user]);

  const completedRingsCount = useMemo(() => {
    return loops.filter((l) => l.status === 'completed').length;
  }, [loops]);

  const filteredLoops = useMemo(() => {
    return loops.filter((l) => {
      // Tab filter
      if (activeTab === 'my-rings') {
        if (!user) return false;
        const inMyRing = l.participants.some((p) => p.userId === user.id);
        if (!inMyRing || l.status === 'completed') return false;
      } else if (activeTab === 'completed') {
        if (l.status !== 'completed') return false;
      }

      // Niche filter
      if (selectedNiche !== 'all') {
        const hasNiche = l.participants.some(
          (p) => p.niche === selectedNiche || l.description.toLowerCase().includes(selectedNiche)
        );
        if (!hasNiche) return false;
      }

      return true;
    });
  }, [loops, activeTab, selectedNiche, user]);

  const handleAcceptLeg = (loop: TradeRingLoop) => {
    if (!user) {
      setNotice({ type: 'err', text: 'Please sign in to accept a trade ring leg.' });
      return;
    }
    const updated = acceptTradeRingParticipant(loop.id, user.id);
    if (updated) {
      setNotice({ type: 'ok', text: `You accepted your leg of the "${loop.title}" ring.` });
      setSelectedLoop(updated);
    }
  };

  const handleFulfillLeg = (loop: TradeRingLoop) => {
    if (!user) return;
    const updated = fulfillTradeRingMilestone(loop.id, user.id, deliveryNote);
    if (updated) {
      setNotice({
        type: 'ok',
        text: `Logged fulfillment for your leg! Waiting for neighbor verification.`,
      });
      setDeliveryNote('');
      setSelectedLoop(updated);
    }
  };

  const handleVerifyRing = (loop: TradeRingLoop) => {
    if (!user) return;
    const res = verifyAndCompleteTradeRing(loop.id, user.id);
    if (res.loop) {
      setSelectedLoop(res.loop);
      if (res.allCompleted) {
        setNotice({
          type: 'ok',
          text: `Circular Trade Ring completed! Community reputation (+30) and verified vouches recorded in the Ledger.`,
        });
        for (const p of res.loop.participants) {
          onGrantReputation?.(p.userId, 30);
        }
      } else {
        setNotice({
          type: 'ok',
          text: 'Verified neighbor delivery. Ring will complete when all legs are verified.',
        });
      }
    }
  };

  const openMemberDetail = (participant: TradeRingParticipant) => {
    if (!onSelectMember) return;
    const found = allUsers.find((u) => u.id === participant.userId);
    if (found) {
      onSelectMember(found, `Circular Ring: ${participant.givingItem}`);
    } else {
      onSelectMember(
        {
          id: participant.userId,
          name: participant.userName,
          businessName: participant.businessName || participant.userName,
          email: `${participant.userId}@momandpopshub.com`,
          role: 'business' as any,
          reputation: participant.reputation,
          tier: 'Grease Monkey' as any,
          region: participant.region,
          niche: participant.niche,
        },
        `Circular Ring: ${participant.givingItem}`
      );
    }
  };

  return (
    <div className="p-6 md:p-10 max-w-7xl mx-auto space-y-8 pb-24 text-left animate-in fade-in duration-500">
      {/* HEADER & RADAR SCAN ACTION */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6 border-b border-white/10 pb-8">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-orbitron font-bold uppercase tracking-widest px-3 py-1 rounded-full border bg-cyan-500/10 border-cyan-500/30 text-cyan-400">
              <i className="fas fa-radar text-cyan-400 mr-1.5 animate-pulse"></i>
              Circular Barter Engine
            </span>
            <span className="text-[10px] font-orbitron font-bold uppercase tracking-widest px-3 py-1 rounded-full border bg-white/5 border-white/10 text-slate-400">
              {scanEngine === 'gemini-flash' ? 'Gemini Flash AI' : 'Local Heuristic'}
            </span>
          </div>
          <h1 className="text-4xl md:text-5xl font-orbitron font-black text-white uppercase tracking-tighter">
            TRADE <span className="text-cyan-400">LOOP</span> RADAR
          </h1>
          <p className="text-slate-400 text-xs max-w-2xl leading-relaxed">
            Unlocks circular 3-way trade rings (A ➔ B ➔ C ➔ A) across all community sectors when two-way barter is stuck. 100% cashless, neighbor-backed, and verified by community vouches.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleManualScan}
            disabled={isScanning}
            className="px-6 py-3.5 rounded-2xl bg-cyan-600 hover:bg-cyan-500 text-white font-orbitron font-black text-xs uppercase tracking-widest shadow-xl shadow-cyan-950/40 transition-all flex items-center gap-2.5 disabled:opacity-50"
          >
            <i className={`fas ${isScanning ? 'fa-spinner fa-spin' : 'fa-arrows-rotate'}`}></i>
            {isScanning ? 'Synthesizing Rings...' : 'Scan New Loops'}
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`p-4 rounded-2xl border text-xs font-medium flex items-center justify-between gap-4 ${
            notice.type === 'ok'
              ? 'bg-emerald-600/15 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-600/15 border-rose-500/40 text-rose-300'
          }`}
        >
          <span>
            <i className={`fas ${notice.type === 'ok' ? 'fa-check-circle' : 'fa-triangle-exclamation'} mr-2`}></i>
            {notice.text}
          </span>
          <button onClick={() => setNotice(null)} className="hover:text-white">
            <i className="fas fa-times"></i>
          </button>
        </div>
      )}

      {/* FILTER TABS & SECTORS */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2 bg-slate-900/80 border border-white/10 p-1.5 rounded-2xl">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`px-5 py-2.5 rounded-xl font-orbitron text-[10px] font-black uppercase tracking-widest transition-all ${
                activeTab === 'all' ? 'bg-cyan-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'
              }`}
            >
              All Matched Rings ({loops.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('my-rings')}
              className={`px-5 py-2.5 rounded-xl font-orbitron text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 ${
                activeTab === 'my-rings' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'
              }`}
            >
              My Active Rings
              {myRingsCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-cyan-400 text-black text-[9px] font-bold">
                  {myRingsCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('completed')}
              className={`px-5 py-2.5 rounded-xl font-orbitron text-[10px] font-black uppercase tracking-widest transition-all ${
                activeTab === 'completed' ? 'bg-emerald-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'
              }`}
            >
              Completed ({completedRingsCount})
            </button>
          </div>

          <div className="text-xs text-slate-400 flex items-center gap-2">
            <span>Universal Sectors:</span>
            <span className="text-white font-mono font-bold">14 Niches Supported</span>
          </div>
        </div>

        {/* Niche Pills */}
        <div className="flex flex-wrap gap-2">
          {NICHE_FILTER_OPTIONS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setSelectedNiche(item.key)}
              className={`px-4 py-2 rounded-xl text-[10px] font-orbitron uppercase tracking-widest border transition-all flex items-center gap-2 ${
                selectedNiche === item.key
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              <i className={`fas ${item.icon}`}></i>
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* RINGS GRID */}
      {filteredLoops.length === 0 ? (
        <div className="bg-[#0a0a0c] border border-white/10 rounded-[32px] p-16 text-center space-y-4">
          <i className="fas fa-circle-nodes text-5xl text-slate-700"></i>
          <h3 className="text-xl font-orbitron font-bold text-white uppercase">No Rings In This View</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Click "Scan New Loops" above to allow Gemini Flash to analyze community offerings and construct multi-niche barter loops.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filteredLoops.map((ring) => {
            const isParticipant = Boolean(
              user && ring.participants.some((p) => p.userId === user.id)
            );
            const myLeg = user ? ring.participants.find((p) => p.userId === user.id) : undefined;

            return (
              <div
                key={ring.id}
                className="bg-[#0a0a0c] border border-white/10 rounded-[32px] p-7 space-y-6 flex flex-col justify-between hover:border-cyan-500/30 transition-all shadow-xl"
              >
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span
                      className={`text-[9px] font-orbitron font-black uppercase tracking-widest px-3 py-1 rounded-full border ${
                        ring.status === 'completed'
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                          : ring.status === 'active'
                          ? 'bg-blue-500/15 border-blue-500/40 text-blue-300'
                          : ring.status === 'forming'
                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                          : 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                      }`}
                    >
                      {ring.status === 'completed'
                        ? 'Ring Completed'
                        : ring.status === 'active'
                        ? 'Active Pact'
                        : ring.status === 'forming'
                        ? 'Forming'
                        : 'Suggested Ring'}
                    </span>
                    <div className="flex items-center gap-2 text-xs font-mono">
                      <span className="text-slate-500">Parity:</span>
                      <span className="text-emerald-400 font-bold">{ring.parityScore}%</span>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xl font-orbitron font-bold text-white tracking-tight">
                      {ring.title}
                    </h3>
                    <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                      {ring.description}
                    </p>
                  </div>

                  {/* AI Rationale Box */}
                  {ring.aiRationale && (
                    <div className="p-3.5 rounded-2xl bg-cyan-950/20 border border-cyan-500/20 text-xs text-cyan-200/90 leading-relaxed flex items-start gap-2.5">
                      <i className="fas fa-brain text-cyan-400 mt-0.5 shrink-0"></i>
                      <span>{ring.aiRationale}</span>
                    </div>
                  )}

                  {/* SVG 3-NODE CIRCULAR TOPOLOGY DIAGRAM */}
                  <div className="bg-black/60 border border-white/5 rounded-2xl p-4 flex items-center justify-center">
                    <svg viewBox="0 0 340 180" className="w-full max-w-sm h-auto select-none">
                      <defs>
                        <marker
                          id={`arrow-${ring.id}`}
                          viewBox="0 0 10 10"
                          refX="6"
                          refY="5"
                          markerWidth="6"
                          markerHeight="6"
                          orient="auto-start-reverse"
                        >
                          <path d="M 0 1 L 8 5 L 0 9 z" fill="#06b6d4" />
                        </marker>
                      </defs>

                      {/* Triangular Flow Paths */}
                      {/* Node 0 (Top: 170, 30) -> Node 1 (Right: 270, 140) */}
                      <path
                        d="M 180 35 L 260 130"
                        stroke="#06b6d4"
                        strokeWidth="2"
                        strokeDasharray="4 3"
                        markerEnd={`url(#arrow-${ring.id})`}
                        fill="none"
                      />
                      {/* Node 1 (Right: 270, 140) -> Node 2 (Left: 70, 140) */}
                      <path
                        d="M 250 145 L 90 145"
                        stroke="#06b6d4"
                        strokeWidth="2"
                        strokeDasharray="4 3"
                        markerEnd={`url(#arrow-${ring.id})`}
                        fill="none"
                      />
                      {/* Node 2 (Left: 70, 140) -> Node 0 (Top: 170, 30) */}
                      <path
                        d="M 80 130 L 160 35"
                        stroke="#06b6d4"
                        strokeWidth="2"
                        strokeDasharray="4 3"
                        markerEnd={`url(#arrow-${ring.id})`}
                        fill="none"
                      />

                      {/* Node 0 Top */}
                      <circle cx="170" cy="30" r="22" fill="#0f172a" stroke="#06b6d4" strokeWidth="2.5" />
                      <text x="170" y="34" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="bold">
                        1
                      </text>

                      {/* Node 1 Bottom-Right */}
                      <circle cx="270" cy="140" r="22" fill="#0f172a" stroke="#10b981" strokeWidth="2.5" />
                      <text x="270" y="144" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="bold">
                        2
                      </text>

                      {/* Node 2 Bottom-Left */}
                      <circle cx="70" cy="140" r="22" fill="#0f172a" stroke="#f59e0b" strokeWidth="2.5" />
                      <text x="70" y="144" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="bold">
                        3
                      </text>
                    </svg>
                  </div>

                  {/* 3 LEGS BREAKDOWN */}
                  <div className="space-y-2.5 pt-1">
                    {ring.participants.map((p, idx) => {
                      const nextParticipant = ring.participants[(idx + 1) % ring.participants.length];
                      const isMe = user?.id === p.userId;
                      return (
                        <div
                          key={p.userId || idx}
                          className={`p-3.5 rounded-2xl border transition-all text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                            isMe
                              ? 'bg-cyan-950/30 border-cyan-500/40 text-white'
                              : 'bg-black/40 border-white/5 text-slate-300'
                          }`}
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-white">
                                {p.businessName || p.userName}
                              </span>
                              {isMe && (
                                <span className="text-[8px] font-orbitron uppercase tracking-widest px-1.5 py-0.5 rounded bg-cyan-500 text-black font-black">
                                  You
                                </span>
                              )}
                              <span className="text-[10px] text-slate-400">({p.region})</span>
                            </div>
                            <div className="text-[11px] text-cyan-300 flex items-center gap-1.5">
                              <span>Provides:</span>
                              <span className="font-medium text-white">"{p.givingItem}"</span>
                              <span>➔ to {nextParticipant.businessName || nextParticipant.userName}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`text-[8px] font-orbitron uppercase tracking-widest px-2 py-0.5 rounded-full border ${
                                p.milestoneStatus === 'verified'
                                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
                                  : p.milestoneStatus === 'fulfilled'
                                  ? 'bg-blue-500/20 border-blue-500/40 text-blue-400'
                                  : p.milestoneStatus === 'accepted'
                                  ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300'
                                  : 'bg-white/5 border-white/10 text-slate-400'
                              }`}
                            >
                              {p.milestoneStatus}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* ACTION BAR */}
                <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedLoop(ring)}
                    className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-orbitron uppercase tracking-widest text-slate-200 transition-all"
                  >
                    <i className="fas fa-circle-info mr-1.5"></i>Inspect Ring
                  </button>

                  <div className="flex items-center gap-2">
                    {/* If user is part of the ring, contextual actions */}
                    {isParticipant && myLeg && (
                      <>
                        {myLeg.milestoneStatus === 'pending' && (
                          <button
                            type="button"
                            onClick={() => handleAcceptLeg(ring)}
                            className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest transition-all"
                          >
                            Accept My Leg
                          </button>
                        )}
                        {myLeg.milestoneStatus === 'accepted' && (
                          <button
                            type="button"
                            onClick={() => setSelectedLoop(ring)}
                            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest transition-all"
                          >
                            Mark Delivery
                          </button>
                        )}
                        {myLeg.milestoneStatus === 'fulfilled' && (
                          <button
                            type="button"
                            onClick={() => handleVerifyRing(ring)}
                            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest transition-all"
                          >
                            Confirm Receipt (+30 Rep)
                          </button>
                        )}
                      </>
                    )}

                    {!isParticipant && ring.status === 'suggested' && (
                      <button
                        type="button"
                        onClick={() => setSelectedLoop(ring)}
                        className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest transition-all shadow-md"
                      >
                        Join Ring
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* DETAIL & SETTLEMENT MODAL */}
      {selectedLoop && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-[#0e0e12] border border-cyan-500/40 rounded-[32px] p-8 max-w-2xl w-full max-h-[90vh] overflow-y-auto space-y-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <span className="text-[10px] font-orbitron font-black uppercase tracking-widest px-3 py-1 rounded-full bg-cyan-500/20 border border-cyan-500/40 text-cyan-300">
                  Circular Barter Agreement
                </span>
                <h3 className="text-2xl font-orbitron font-black text-white uppercase tracking-tight pt-1">
                  {selectedLoop.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLoop(null)}
                className="text-slate-400 hover:text-white p-2"
              >
                <i className="fas fa-times text-lg"></i>
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-black/60 border border-white/10 space-y-2 text-xs">
              <div className="text-slate-300 leading-relaxed">{selectedLoop.description}</div>
              {selectedLoop.aiRationale && (
                <div className="text-cyan-300 text-[11px] pt-1">
                  <span className="font-bold">Economic Parity:</span> {selectedLoop.aiRationale}
                </div>
              )}
            </div>

            {/* MILESTONE CHECKLIST */}
            <div className="space-y-3">
              <h4 className="text-xs font-orbitron font-bold text-white uppercase tracking-wider">
                Ring Milestone Check-ins
              </h4>
              <div className="space-y-2">
                {selectedLoop.participants.map((p, idx) => {
                  const nextP = selectedLoop.participants[(idx + 1) % selectedLoop.participants.length];
                  const isUserLeg = user?.id === p.userId;
                  return (
                    <div
                      key={p.userId || idx}
                      className="p-4 rounded-2xl bg-white/5 border border-white/5 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => openMemberDetail(p)}
                          className="font-bold text-white hover:text-cyan-400 text-sm flex items-center gap-1.5"
                        >
                          {p.businessName || p.userName}
                          <i className="fas fa-arrow-up-right-from-square text-[10px] text-slate-500"></i>
                        </button>
                        <span className="text-[9px] font-orbitron uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300">
                          {p.milestoneStatus}
                        </span>
                      </div>
                      <div className="text-slate-300">
                        Delivers <span className="text-white font-medium">"{p.givingItem}"</span> to{' '}
                        <span className="text-cyan-300">{nextP.businessName || nextP.userName}</span>
                      </div>
                      {p.fulfillmentNote && (
                        <p className="text-[11px] text-slate-400 italic">"{p.fulfillmentNote}"</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* USER ACTIONS INSIDE MODAL */}
            {user && (
              <div className="space-y-3 pt-2 border-t border-white/10">
                <div className="text-xs font-orbitron font-bold text-white uppercase tracking-wider">
                  Your Ring Status
                </div>
                {selectedLoop.participants.some((p) => p.userId === user.id) ? (
                  <div className="space-y-3">
                    <input
                      type="text"
                      value={deliveryNote}
                      onChange={(e) => setDeliveryNote(e.target.value)}
                      placeholder="Optional delivery note or pickup details..."
                      className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white outline-none focus:border-cyan-500"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleAcceptLeg(selectedLoop)}
                        className="flex-1 py-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-orbitron font-bold text-[10px] uppercase tracking-widest"
                      >
                        Accept Terms
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFulfillLeg(selectedLoop)}
                        className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron font-bold text-[10px] uppercase tracking-widest"
                      >
                        Confirm Delivery
                      </button>
                      <button
                        type="button"
                        onClick={() => handleVerifyRing(selectedLoop)}
                        className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-orbitron font-bold text-[10px] uppercase tracking-widest"
                      >
                        Verify & Complete (+30 Rep)
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        // Join first participant slot as demo or active user
                        const updated = {
                          ...selectedLoop,
                          status: 'forming' as const,
                          participants: selectedLoop.participants.map((p, idx) =>
                            idx === 0
                              ? {
                                  ...p,
                                  userId: user.id,
                                  userName: user.name,
                                  businessName: user.businessName,
                                  region: user.region || p.region,
                                  milestoneStatus: 'accepted' as const,
                                }
                              : p
                          ),
                        };
                        saveTradeLoop(updated);
                        setSelectedLoop(updated);
                        setNotice({
                          type: 'ok',
                          text: `You joined leg 1 of the "${selectedLoop.title}" ring!`,
                        });
                      }}
                      className="w-full py-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-orbitron font-bold text-xs uppercase tracking-widest"
                    >
                      Step in as First Participant
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setSelectedLoop(null)}
                className="px-6 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-orbitron text-[10px] uppercase tracking-widest"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TradeLoopRadarView;
