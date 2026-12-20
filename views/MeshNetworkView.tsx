import React, { useState, useEffect } from 'react';
import { MeshSignal, MeshNode, NicheType, User, NICHES } from '../types';
import { motion } from 'motion/react';
import CommunityMeshView from './CommunityMeshView';

const SIGNALS_STORAGE_KEY = 'nexus_mesh_signals';
const TRANSMISSIONS_STORAGE_KEY = 'nexus_mesh_transmissions';
const MESH_OUTBOX_KEY = 'nexus_mesh_outbox';

const MOCK_SIGNALS: MeshSignal[] = [
  { type: 'wifi', strength: 85, active: true, frequency: '2.4 GHz Local Mesh' },
  { type: 'bluetooth', strength: 40, active: true, frequency: 'BLE Beacon Ch-37' },
  { type: 'radio', strength: 65, active: true, frequency: '146.520 MHz' },
  { type: 'morse', strength: 100, active: true, frequency: '7.030 MHz CW' },
  { type: 'satellite', strength: 20, active: false, frequency: 'L-Band Emergency' }
];

const MORSE_TABLE: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.',
  G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..',
  M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.',
  S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-',
  Y: '-.--', Z: '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-',
  '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.'
};

function encodeMorse(text: string): string {
  return text
    .toUpperCase()
    .split('')
    .map(ch => (ch === ' ' ? '/' : MORSE_TABLE[ch] || ''))
    .filter(Boolean)
    .join(' ');
}

interface TransmissionLog {
  id: string;
  text: string;
  morse: string;
  timestamp: string;
}

interface OutboxPacket {
  id: string;
  macroName: string;
  text: string;
  morse: string;
  createdAt: string;
}

interface MeshNetworkViewProps {
  user: User | null;
  onNavigate?: (view: any) => void;
  meshNodes?: MeshNode[];
  onNodesUpdated?: (nodes: MeshNode[]) => void;
  onDiscoverMesh?: (region: string) => Promise<void>;
  niche?: NicheType;
}

const MeshNetworkView: React.FC<MeshNetworkViewProps> = ({
  user,
  onNavigate,
  meshNodes = [],
  onNodesUpdated = () => {},
  onDiscoverMesh = async () => {},
  niche = NicheType.MECHANICAL,
}) => {
  const [activeTab, setActiveTab] = useState<'signals' | 'p2p'>('signals');

  const [signals, setSignals] = useState<MeshSignal[]>(() => {
    try {
      const saved = localStorage.getItem(SIGNALS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return MOCK_SIGNALS;
  });

  const [transmissions, setTransmissions] = useState<TransmissionLog[]>(() => {
    try {
      const saved = localStorage.getItem(TRANSMISSIONS_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [outboxPackets, setOutboxPackets] = useState<OutboxPacket[]>(() => {
    try {
      const saved = localStorage.getItem(MESH_OUTBOX_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [isScanning, setIsScanning] = useState(false);
  const [scanSummary, setScanSummary] = useState('');
  const [morseInput, setMorseInput] = useState('');
  const [morseOutput, setMorseOutput] = useState<{ text: string; morse: string } | null>(null);
  const [isPlayingTone, setIsPlayingTone] = useState(false);

  // Configure Node Modal
  const [configuringSignal, setConfiguringSignal] = useState<MeshSignal | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SIGNALS_STORAGE_KEY, JSON.stringify(signals));
    } catch {
      // ignore storage errors
    }
  }, [signals]);

  useEffect(() => {
    try {
      localStorage.setItem(TRANSMISSIONS_STORAGE_KEY, JSON.stringify(transmissions));
    } catch {
      // ignore storage errors
    }
  }, [transmissions]);

  const handleScan = async () => {
    setIsScanning(true);
    setScanSummary('');
    await new Promise(resolve => setTimeout(resolve, 900));

    let nextSignals: MeshSignal[] = [];
    setSignals(prev => {
      nextSignals = prev.map(sig => {
        if (!sig.active) return sig;
        const delta = Math.floor(Math.random() * 11) - 5;
        return {
          ...sig,
          strength: Math.max(25, Math.min(100, sig.strength + delta))
        };
      });
      return nextSignals;
    });

    const activeCount = nextSignals.filter(s => s.active).length;
    setScanSummary(
      `Regional sweep complete: ${activeCount}/${nextSignals.length} local bands active, ${meshNodes.length} P2P neighbor nodes synced.`
    );
    setIsScanning(false);
  };

  const broadcastText = (rawText: string) => {
    const clean = rawText.trim();
    if (!clean) return;
    const morse = encodeMorse(clean);
    const entry: TransmissionLog = {
      id: `tx-${Date.now()}`,
      text: clean.toUpperCase(),
      morse,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setMorseOutput({ text: entry.text, morse: entry.morse });
    setTransmissions(prev => [entry, ...prev].slice(0, 12));
  };

  const transmitMorse = () => {
    if (!morseInput.trim()) return;
    broadcastText(morseInput);
    setMorseInput('');
  };

  const handleBroadcastOutboxPacket = (packet: OutboxPacket) => {
    broadcastText(packet.text);
    const remaining = outboxPackets.filter(p => p.id !== packet.id);
    setOutboxPackets(remaining);
    try {
      localStorage.setItem(MESH_OUTBOX_KEY, JSON.stringify(remaining));
    } catch {
      // ignore storage errors
    }
  };

  const playMorseAudio = (morse: string) => {
    if (!morse || isPlayingTone) return;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;

    setIsPlayingTone(true);
    const ctx = new AudioCtx();
    let t = ctx.currentTime + 0.05;
    const unit = 0.065;

    for (const ch of morse.slice(0, 80)) {
      if (ch === '.' || ch === '-') {
        const dur = ch === '.' ? unit : unit * 3;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = 680;
        gain.gain.setValueAtTime(0.08, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + dur);
        t += dur + unit;
      } else if (ch === ' ') {
        t += unit * 2;
      } else if (ch === '/') {
        t += unit * 4;
      }
    }

    const totalMs = Math.max(300, Math.round((t - ctx.currentTime) * 1000) + 100);
    setTimeout(() => {
      setIsPlayingTone(false);
      ctx.close().catch(() => {});
    }, totalMs);
  };

  const handleSaveSignalConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!configuringSignal) return;
    setSignals(prev =>
      prev.map(s => (s.type === configuringSignal.type ? configuringSignal : s))
    );
    setConfiguringSignal(null);
  };

  return (
    <div className="p-6 space-y-10 max-w-7xl mx-auto pb-24">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <h2 className="text-4xl font-orbitron font-black text-white uppercase tracking-tighter">
            MESH <span className="text-emerald-500">SURVIVAL</span> NETWORK
          </h2>
          <p className="text-slate-500 font-orbitron text-[10px] uppercase tracking-widest mt-2">
            Regional connectivity beyond the corporate grid. Bluetooth, WiFi, and Morse propagation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex bg-slate-900/80 border border-white/10 p-1 rounded-2xl">
            <button
              onClick={() => setActiveTab('signals')}
              className={`px-5 py-3 rounded-xl font-orbitron text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap shrink-0 ${
                activeTab === 'signals' ? 'bg-emerald-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'
              }`}
            >
              Signal & Morse
            </button>
            <button
              onClick={() => setActiveTab('p2p')}
              className={`px-5 py-3 rounded-xl font-orbitron text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap shrink-0 ${
                activeTab === 'p2p' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'
              }`}
            >
              P2P Discovery ({meshNodes.length})
            </button>
          </div>
          {activeTab === 'signals' && (
            <button
              onClick={handleScan}
              disabled={isScanning}
              className={`bg-emerald-600 hover:bg-emerald-500 text-white px-8 py-4 rounded-2xl font-orbitron font-black text-xs uppercase tracking-widest transition-all flex items-center gap-3 whitespace-nowrap shrink-0 ${
                isScanning ? 'opacity-50' : ''
              }`}
            >
              {isScanning ? <i className="fas fa-sync fa-spin"></i> : <i className="fas fa-radar"></i>}
              {isScanning ? 'SCANNING MESH...' : 'INITIATE REGIONAL SCAN'}
            </button>
          )}
        </div>
      </div>

      {scanSummary && activeTab === 'signals' && (
        <div className="bg-emerald-600/15 border border-emerald-500/30 rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-200">
          <div className="flex items-center gap-2.5">
            <i className="fas fa-satellite-dish text-emerald-400"></i>
            <span>{scanSummary}</span>
          </div>
          <button
            onClick={() => setActiveTab('p2p')}
            className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-orbitron uppercase tracking-widest"
          >
            View P2P Nodes
          </button>
        </div>
      )}

      {activeTab === 'p2p' ? (
        <CommunityMeshView
          initialNodes={meshNodes}
          onNodesUpdated={onNodesUpdated}
          onDiscover={onDiscoverMesh}
          niche={niche}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Signal Status Cards */}
            <div className="lg:col-span-2 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {signals.map(signal => (
                  <div
                    key={signal.type}
                    className="bg-[#0a0a0c] border border-white/5 rounded-[32px] p-8 space-y-6 relative overflow-hidden group hover:border-emerald-500/30 transition-all"
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex items-center gap-4">
                        <div
                          className={`w-12 h-12 rounded-2xl flex items-center justify-center text-xl transition-all ${
                            signal.active
                              ? 'bg-emerald-600/20 text-emerald-500 border border-emerald-500/30'
                              : 'bg-white/5 text-slate-600 border border-white/10'
                          }`}
                        >
                          <i
                            className={`fas ${
                              signal.type === 'wifi'
                                ? 'fa-wifi'
                                : signal.type === 'bluetooth'
                                  ? 'fa-bluetooth'
                                  : signal.type === 'radio'
                                    ? 'fa-radio'
                                    : signal.type === 'morse'
                                      ? 'fa-code'
                                      : 'fa-satellite'
                            }`}
                          ></i>
                        </div>
                        <div>
                          <div className="text-[10px] font-orbitron font-black text-slate-500 uppercase tracking-widest">
                            {signal.type}
                          </div>
                          <div className="text-lg font-orbitron font-black text-white uppercase">
                            {signal.active ? 'Active' : 'Latent'}
                          </div>
                        </div>
                      </div>
                      {signal.active && (
                        <div className="flex gap-1">
                          {[1, 2, 3, 4, 5].map(i => (
                            <div
                              key={i}
                              className={`w-1 h-4 rounded-full ${
                                i <= signal.strength / 20 ? 'bg-emerald-500' : 'bg-white/10'
                              }`}
                            ></div>
                          ))}
                        </div>
                      )}
                    </div>

                    {signal.frequency && (
                      <div className="bg-black/40 p-4 rounded-2xl border border-white/5">
                        <div className="text-[8px] font-orbitron text-slate-500 uppercase tracking-widest mb-1">
                          Channel / Frequency
                        </div>
                        <div className="text-sm font-mono text-emerald-400">{signal.frequency}</div>
                      </div>
                    )}

                    <div className="flex justify-between items-center pt-4 border-t border-white/5">
                      <div className="text-[9px] font-orbitron text-slate-500 uppercase">
                        Integrity: {signal.strength}%
                      </div>
                      <button
                        onClick={() => setConfiguringSignal(signal)}
                        className="text-[10px] font-orbitron font-black text-blue-400 uppercase tracking-widest hover:text-blue-300 transition-colors"
                      >
                        Configure Node
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Queued Macro Lab Outbox Packets */}
              {outboxPackets.length > 0 && (
                <div className="bg-[#0a0a0c] border border-amber-500/20 rounded-[32px] p-8 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-orbitron font-black text-amber-400 uppercase tracking-widest">
                      Queued from Macro Lab ({outboxPackets.length})
                    </h3>
                  </div>
                  <div className="space-y-3">
                    {outboxPackets.map(pkt => (
                      <div
                        key={pkt.id}
                        className="bg-black/50 border border-white/10 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="text-[10px] font-orbitron text-slate-400 uppercase">
                            {pkt.macroName} · {pkt.createdAt}
                          </div>
                          <div className="text-xs text-white truncate">{pkt.text}</div>
                        </div>
                        <button
                          onClick={() => handleBroadcastOutboxPacket(pkt)}
                          className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-[10px] font-orbitron font-bold uppercase tracking-widest shrink-0"
                        >
                          Broadcast Now
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Morse / Emergency Transceiver */}
            <div className="bg-[#0a0a0c] border border-white/5 rounded-[40px] p-8 md:p-10 space-y-6 flex flex-col">
              <div className="space-y-2">
                <h3 className="text-xl font-orbitron font-black text-white uppercase tracking-tight">
                  Emergency <span className="text-red-500">Transceiver</span>
                </h3>
                <p className="text-slate-500 text-[10px] font-orbitron uppercase tracking-widest">
                  Real International Morse & Low-Band Propagation
                </p>
              </div>

              <div className="flex-grow space-y-5">
                <div className="bg-black/60 border border-white/5 rounded-3xl p-6 min-h-[160px] max-h-56 font-mono text-emerald-400 text-xs overflow-y-auto custom-scrollbar space-y-3">
                  {morseOutput ? (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-2">
                      <div className="text-white font-bold">TX: {morseOutput.text}</div>
                      <div className="text-emerald-400 break-all leading-relaxed">{morseOutput.morse}</div>
                      <button
                        type="button"
                        onClick={() => playMorseAudio(morseOutput.morse)}
                        disabled={isPlayingTone}
                        className="mt-2 px-3 py-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/30 text-emerald-300 text-[10px] font-orbitron uppercase tracking-widest disabled:opacity-50"
                      >
                        <i className="fas fa-volume-high mr-1.5"></i>
                        {isPlayingTone ? 'Beeping...' : 'Play Tone'}
                      </button>
                    </motion.div>
                  ) : (
                    <div className="opacity-30 italic">Waiting for signal...</div>
                  )}
                </div>

                <div className="space-y-3">
                  <input
                    type="text"
                    value={morseInput}
                    onChange={(e) => setMorseInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && transmitMorse()}
                    placeholder="Enter message to encode & transmit..."
                    className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 text-sm font-orbitron text-white outline-none focus:border-emerald-500 transition-all"
                  />
                  <button
                    onClick={transmitMorse}
                    disabled={!morseInput.trim()}
                    className="w-full bg-red-600 hover:bg-red-500 text-white py-4 rounded-2xl font-orbitron font-black text-xs uppercase tracking-[0.25em] transition-all shadow-xl shadow-red-900/20 disabled:opacity-50"
                  >
                    Broadcast Signal
                  </button>
                </div>

                {transmissions.length > 0 && (
                  <div className="pt-4 border-t border-white/10 space-y-2 max-h-40 overflow-y-auto custom-scrollbar">
                    <div className="flex justify-between items-center text-[9px] font-orbitron uppercase text-slate-500">
                      <span>Recent Broadcasts ({transmissions.length})</span>
                      <button onClick={() => setTransmissions([])} className="hover:text-white">
                        Clear
                      </button>
                    </div>
                    {transmissions.map(tx => (
                      <div key={tx.id} className="bg-white/5 rounded-xl p-2.5 text-[10px] space-y-1">
                        <div className="flex justify-between text-slate-400">
                          <span className="text-white font-bold truncate pr-2">{tx.text}</span>
                          <span className="shrink-0">{tx.timestamp}</span>
                        </div>
                        <div className="font-mono text-emerald-400/80 truncate">{tx.morse}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-white/5">
                <div className="flex items-center gap-3 text-slate-500">
                  <i className="fas fa-circle text-[8px] text-red-500 animate-pulse"></i>
                  <span className="text-[10px] font-orbitron uppercase tracking-widest">Sovereign Mode: Active</span>
                </div>
              </div>
            </div>
          </div>

          {/* Regional Node Mapping */}
          <div className="bg-white/5 border border-white/10 rounded-[40px] p-12 md:p-16 text-center space-y-8">
            <div className="w-24 h-24 bg-blue-600/10 rounded-full flex items-center justify-center mx-auto text-blue-400 border border-blue-500/20">
              <i className="fas fa-map-location-dot text-4xl"></i>
            </div>
            <div className="max-w-2xl mx-auto space-y-4">
              <h3 className="text-3xl font-orbitron font-black text-white uppercase tracking-tighter">
                Regional Node <span className="text-blue-500">Mapping</span>
              </h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                "Scanning for latent service providers in {user?.region || 'the neighborhood'}.
                Discover local {user?.niche ? NICHES[user.niche].label : 'skilled'} operators or plot live GPS pins on the Mesh Map."
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-4">
              <button
                onClick={() => onNavigate?.('map')}
                className="bg-blue-600 hover:bg-blue-500 text-white px-10 py-4 rounded-2xl font-orbitron font-black text-xs uppercase tracking-widest transition-all"
              >
                Open Mesh Map
              </button>
              <button
                onClick={() => setActiveTab('p2p')}
                className="bg-white/5 hover:bg-white/10 border border-white/10 text-white px-10 py-4 rounded-2xl font-orbitron font-black text-xs uppercase tracking-widest transition-all"
              >
                Open P2P Discovery
              </button>
            </div>
          </div>
        </>
      )}

      {/* Configure Node Modal */}
      {configuringSignal && (
        <div className="fixed inset-0 z-[1000] bg-black/90 backdrop-blur-xl flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSignalConfig}
            className="bg-[#0a0a0c] border border-emerald-500/30 rounded-[36px] w-full max-w-md p-8 space-y-6 shadow-2xl animate-in zoom-in-95"
          >
            <div className="flex justify-between items-center">
              <h3 className="text-xl font-orbitron font-black text-white uppercase">
                Configure {configuringSignal.type} Node
              </h3>
              <button
                type="button"
                onClick={() => setConfiguringSignal(null)}
                className="text-slate-400 hover:text-white text-xl"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            <div className="space-y-5">
              <div className="flex items-center justify-between bg-white/5 p-4 rounded-2xl border border-white/10">
                <span className="text-xs font-orbitron uppercase text-slate-300">Channel Active</span>
                <button
                  type="button"
                  onClick={() =>
                    setConfiguringSignal({ ...configuringSignal, active: !configuringSignal.active })
                  }
                  className={`px-4 py-2 rounded-xl text-[10px] font-orbitron font-bold uppercase ${
                    configuringSignal.active
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {configuringSignal.active ? 'Active' : 'Latent'}
                </button>
              </div>

              <div>
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 block mb-2">
                  Signal Strength ({configuringSignal.strength}%)
                </label>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={configuringSignal.strength}
                  onChange={(e) =>
                    setConfiguringSignal({ ...configuringSignal, strength: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-500"
                />
              </div>

              <div>
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 block mb-2">
                  Frequency / Channel Tag
                </label>
                <input
                  type="text"
                  value={configuringSignal.frequency || ''}
                  onChange={(e) =>
                    setConfiguringSignal({ ...configuringSignal, frequency: e.target.value })
                  }
                  placeholder="e.g. 146.520 MHz"
                  className="w-full bg-black border border-white/10 rounded-2xl px-4 py-3 text-sm text-emerald-400 font-mono outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setConfiguringSignal(null)}
                  className="flex-1 bg-white/5 hover:bg-white/10 text-slate-300 py-3.5 rounded-2xl font-orbitron text-xs uppercase font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white py-3.5 rounded-2xl font-orbitron text-xs uppercase font-black"
                >
                  Save Node
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default MeshNetworkView;
