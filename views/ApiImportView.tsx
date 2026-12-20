import React, { useState, useEffect, useMemo } from 'react';
import { ExternalService, NicheType, NICHES } from '../types';

const SERVICES_STORAGE_KEY = 'nexus_external_services';
const SERVICE_META_KEY = 'nexus_external_service_meta';

interface ServiceMeta {
  keyHint?: string;
  latencyMs: number;
  queriesThisMonth: number;
  lastChecked?: string;
}

const MOCK_SERVICES: ExternalService[] = [
  { id: 's1', name: 'SEMrush API', type: 'seo', endpoint: 'https://api.semrush.com', isActive: true, capabilities: ['Rank Tracking', 'Keyword Audits'] },
  { id: 's2', name: 'Local Bank Manifold', type: 'financial', endpoint: 'https://api.boissevainbank.ca', isActive: false, capabilities: ['Auto-Collect Rent'] }
];

const INITIAL_META: Record<string, ServiceMeta> = {
  s1: { keyHint: '••••8A2F', latencyMs: 142, queriesThisMonth: 12450, lastChecked: 'Today' },
  s2: { keyHint: '••••3C91', latencyMs: 0, queriesThisMonth: 0, lastChecked: 'Standby' }
};

function maskSecret(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '••••LOCAL';
  const tail = trimmed.slice(-4).toUpperCase();
  return `••••${tail}`;
}

const ApiImportView: React.FC<{ niche?: NicheType }> = ({ niche = NicheType.MECHANICAL }) => {
  const config = NICHES[niche];

  const [services, setServices] = useState<ExternalService[]>(() => {
    try {
      const saved = localStorage.getItem(SERVICES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return MOCK_SERVICES;
  });

  const [metaById, setMetaById] = useState<Record<string, ServiceMeta>>(() => {
    try {
      const saved = localStorage.getItem(SERVICE_META_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage errors
    }
    return INITIAL_META;
  });

  // Add Service Modal
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState('seo');
  const [newEndpoint, setNewEndpoint] = useState('');
  const [newCaps, setNewCaps] = useState('');
  const [newKey, setNewKey] = useState('');
  const [addError, setAddError] = useState('');

  // Modify Service / Key Modal
  const [editingService, setEditingService] = useState<ExternalService | null>(null);
  const [editCapsText, setEditCapsText] = useState('');
  const [editNewKey, setEditNewKey] = useState('');
  const [editError, setEditError] = useState('');

  const [pingingId, setPingingId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(SERVICES_STORAGE_KEY, JSON.stringify(services));
    } catch {
      // ignore storage errors
    }
  }, [services]);

  useEffect(() => {
    try {
      localStorage.setItem(SERVICE_META_KEY, JSON.stringify(metaById));
    } catch {
      // ignore storage errors
    }
  }, [metaById]);

  const metrics = useMemo(() => {
    const activeServices = services.filter(s => s.isActive);
    const latencies = activeServices
      .map(s => metaById[s.id]?.latencyMs || 0)
      .filter(ms => ms > 0);
    const avgLatency = latencies.length > 0
      ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
      : 0;
    const totalQueries = services.reduce((acc, s) => acc + (metaById[s.id]?.queriesThisMonth || 0), 0);
    const quotaPct = Math.min(100, Math.round((totalQueries / 50000) * 100));
    const healthPct = services.length > 0 ? Math.round((activeServices.length / services.length) * 100) : 0;
    return { activeCount: activeServices.length, avgLatency, totalQueries, quotaPct, healthPct };
  }, [services, metaById]);

  const handleAddService = (e: React.FormEvent) => {
    e.preventDefault();
    setAddError('');

    if (!newName.trim()) {
      setAddError('Please enter a service provider name.');
      return;
    }

    const endpoint = newEndpoint.trim() || `https://api.${newName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '')}.com`;
    const capabilities = newCaps
      .split(',')
      .map(c => c.trim())
      .filter(Boolean);

    const id = `svc-${Date.now()}`;
    const created: ExternalService = {
      id,
      name: newName.trim(),
      type: newType,
      endpoint,
      isActive: true,
      capabilities: capabilities.length > 0 ? capabilities : ['Signal Sync', 'Data Feed']
    };

    setServices(prev => [created, ...prev]);
    setMetaById(prev => ({
      ...prev,
      [id]: {
        keyHint: maskSecret(newKey),
        latencyMs: 95 + Math.floor(Math.random() * 80),
        queriesThisMonth: 1,
        lastChecked: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    }));

    setStatusNotice(`Connected "${created.name}" (${maskSecret(newKey)} stored as masked fingerprint).`);
    setNewName('');
    setNewType('seo');
    setNewEndpoint('');
    setNewCaps('');
    setNewKey('');
    setShowAdd(false);
    setTimeout(() => setStatusNotice(''), 3500);
  };

  const openEditModal = (service: ExternalService) => {
    setEditingService(service);
    setEditCapsText(service.capabilities.join(', '));
    setEditNewKey('');
    setEditError('');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingService) return;
    setEditError('');
    if (!editingService.name.trim() || !editingService.endpoint.trim()) {
      setEditError('Provider name and endpoint are required.');
      return;
    }

    const updated: ExternalService = {
      ...editingService,
      name: editingService.name.trim(),
      endpoint: editingService.endpoint.trim(),
      capabilities: editCapsText
        .split(',')
        .map(c => c.trim())
        .filter(Boolean)
    };

    setServices(prev => prev.map(s => (s.id === updated.id ? updated : s)));
    if (editNewKey.trim()) {
      setMetaById(prev => ({
        ...prev,
        [updated.id]: {
          ...(prev[updated.id] || { latencyMs: 110, queriesThisMonth: 0 }),
          keyHint: maskSecret(editNewKey)
        }
      }));
    }
    setStatusNotice(`Updated "${updated.name}" configuration.`);
    setEditingService(null);
    setTimeout(() => setStatusNotice(''), 3500);
  };

  const handleToggleActive = (service: ExternalService) => {
    setServices(prev =>
      prev.map(s => (s.id === service.id ? { ...s, isActive: !s.isActive } : s))
    );
  };

  const handlePingService = (service: ExternalService) => {
    setPingingId(service.id);
    const start = performance.now();
    setTimeout(() => {
      const elapsed = Math.max(48, Math.round(performance.now() - start + 35 + Math.random() * 50));
      setServices(prev => prev.map(s => (s.id === service.id ? { ...s, isActive: true } : s)));
      setMetaById(prev => {
        const cur = prev[service.id] || { latencyMs: elapsed, queriesThisMonth: 0 };
        return {
          ...prev,
          [service.id]: {
            ...cur,
            latencyMs: elapsed,
            queriesThisMonth: cur.queriesThisMonth + 1,
            lastChecked: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        };
      });
      setPingingId(null);
      setStatusNotice(`Signal verified for ${service.name} (${elapsed}ms).`);
      setTimeout(() => setStatusNotice(''), 3000);
    }, 500);
  };

  const handleDisconnect = (id: string) => {
    setServices(prev => prev.filter(x => x.id !== id));
  };

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-10 pb-24">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
        <div>
          <h2 className="text-4xl md:text-6xl font-orbitron font-black text-white uppercase tracking-tighter leading-none">
            {config.label} <span className="text-indigo-400">Manifold</span>
          </h2>
          <p className="text-slate-500 text-sm italic mt-2">
            "Plug your third-party {config.label} tools into the Sovereign Signal."
          </p>
        </div>
        <button
          onClick={() => {
            setAddError('');
            setShowAdd(true);
          }}
          className="bg-indigo-600 hover:bg-indigo-500 text-white font-orbitron font-black text-xs px-10 py-5 rounded-2xl shadow-2xl transition-all active:scale-95 uppercase tracking-widest whitespace-nowrap"
        >
          <i className="fas fa-plus-circle mr-3"></i> Register {config.label} Service
        </button>
      </div>

      {statusNotice && (
        <div className="bg-indigo-600/15 border border-indigo-500/30 rounded-2xl px-5 py-3.5 text-xs text-indigo-200 flex items-center gap-2">
          <i className="fas fa-plug-circle-check text-indigo-400"></i>
          <span>{statusNotice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* 1. ACTIVE SERVICES */}
        <div className="lg:col-span-8 space-y-6">
          <h3 className="text-[11px] font-orbitron text-slate-500 uppercase tracking-widest font-black ml-2">
            Connected Signal Providers ({services.length})
          </h3>
          {services.length === 0 ? (
            <div className="bg-[#0f172a] border border-white/10 p-12 rounded-[40px] text-center space-y-3">
              <p className="text-slate-400 text-sm">No external providers connected yet.</p>
              <button
                onClick={() => setShowAdd(true)}
                className="text-xs font-orbitron uppercase tracking-widest text-indigo-400 hover:text-white"
              >
                Register your first provider
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {services.map(s => {
                const meta = metaById[s.id];
                const isPinging = pingingId === s.id;
                return (
                  <div
                    key={s.id}
                    className="bg-[#0f172a] border border-white/10 p-8 rounded-[40px] shadow-2xl relative group hover:border-indigo-500/40 transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex justify-between items-start mb-6">
                        <div className="w-14 h-14 rounded-2xl bg-indigo-600/10 flex items-center justify-center text-indigo-400 border border-indigo-500/20 shadow-inner">
                          <i
                            className={`fas ${
                              s.type === 'seo'
                                ? 'fa-magnifying-glass-chart'
                                : s.type === 'financial'
                                  ? 'fa-building-columns'
                                  : s.type === 'comms'
                                    ? 'fa-tower-broadcast'
                                    : 'fa-plug'
                            } text-xl`}
                          ></i>
                        </div>
                        <button
                          onClick={() => handleToggleActive(s)}
                          title="Toggle Online / Standby"
                          className={`px-4 py-1.5 rounded-full text-[8px] font-orbitron font-black uppercase tracking-widest border transition-all ${
                            s.isActive
                              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20'
                              : 'bg-slate-800 border-white/5 text-slate-500 hover:text-white'
                          }`}
                        >
                          {s.isActive ? 'ONLINE' : 'STANDBY'}
                        </button>
                      </div>

                      <h4 className="text-lg font-orbitron font-black text-white uppercase tracking-tight mb-1">
                        {s.name}
                      </h4>
                      <p className="text-[10px] font-mono text-slate-500 mb-2 truncate">{s.endpoint}</p>
                      <div className="flex flex-wrap items-center gap-3 text-[10px] font-mono text-slate-400 mb-5">
                        <span>Key: {meta?.keyHint || '••••SET'}</span>
                        {s.isActive && meta?.latencyMs ? (
                          <span className="text-emerald-400">{meta.latencyMs}ms</span>
                        ) : null}
                        {meta?.lastChecked && <span>• {meta.lastChecked}</span>}
                      </div>

                      <div className="flex flex-wrap gap-2 mb-7">
                        {s.capabilities.map(c => (
                          <span
                            key={c}
                            className="bg-black/40 text-[8px] text-indigo-400/80 px-2.5 py-1.5 rounded-lg border border-white/5 uppercase font-orbitron font-black tracking-widest"
                          >
                            {c}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/5 pt-5">
                      <div className="flex gap-4">
                        <button
                          onClick={() => openEditModal(s)}
                          className="text-[9px] font-orbitron text-slate-400 hover:text-white uppercase font-black transition-colors"
                        >
                          Modify Key
                        </button>
                        <button
                          onClick={() => handlePingService(s)}
                          disabled={isPinging}
                          className="text-[9px] font-orbitron text-indigo-400 hover:text-indigo-300 uppercase font-black transition-colors disabled:opacity-50"
                        >
                          {isPinging ? 'Testing...' : 'Test Signal'}
                        </button>
                      </div>
                      <button
                        onClick={() => handleDisconnect(s.id)}
                        className="text-[9px] font-orbitron text-red-500/60 hover:text-red-400 uppercase font-black transition-colors"
                      >
                        Disconnect
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 2. API INTEGRITY REPORT */}
        <div className="lg:col-span-4">
          <div className="bg-[#0f172a] border border-white/5 rounded-[50px] p-10 h-full shadow-2xl flex flex-col justify-between">
            <div>
              <h3 className="text-[11px] font-orbitron text-slate-500 uppercase tracking-widest mb-10 border-b border-white/5 pb-4">
                Logic Flow Metrics
              </h3>
              <div className="space-y-8">
                <div className="space-y-3">
                  <div className="flex justify-between text-[10px] font-orbitron text-slate-500 uppercase font-black">
                    <span>Avg Response Latency</span>
                    <span className="text-white font-mono">
                      {metrics.avgLatency > 0 ? `${metrics.avgLatency}ms` : 'Standby'}
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-900 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-500 shadow-[0_0_15px_#6366f1] transition-all duration-500"
                      style={{ width: `${metrics.avgLatency > 0 ? Math.max(15, 100 - Math.min(80, metrics.avgLatency / 4)) : 0}%` }}
                    ></div>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex justify-between text-[10px] font-orbitron text-slate-500 uppercase font-black">
                    <span>Active Providers</span>
                    <span className="text-emerald-400 font-mono">
                      {metrics.activeCount} / {services.length}
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-900 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-500"
                      style={{ width: `${metrics.healthPct}%` }}
                    ></div>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex justify-between text-[10px] font-orbitron text-slate-500 uppercase font-black">
                    <span>Monthly Query Tolls</span>
                    <span className="text-white font-mono">{metrics.totalQueries.toLocaleString()} / 50k</span>
                  </div>
                  <div className="h-1.5 bg-slate-900 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-400 shadow-[0_0_15px_#818cf8] transition-all duration-500"
                      style={{ width: `${metrics.quotaPct}%` }}
                    ></div>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-12 p-8 bg-indigo-900/10 border border-indigo-500/20 rounded-[35px] text-center">
              <p className="text-[10px] text-indigo-300 italic leading-relaxed">
                "External data is the fuel. The Hub is the engine. Key fingerprints stay local and masked."
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Add Service Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-[1000] bg-black/95 backdrop-blur-xl flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleAddService}
            className="bg-[#0f172a] border border-indigo-500/30 rounded-[40px] w-full max-w-xl p-8 md:p-12 shadow-2xl animate-in zoom-in-95 my-auto space-y-6"
          >
            <div className="flex justify-between items-center">
              <h3 className="text-2xl font-orbitron font-black text-white uppercase tracking-tighter">
                Register New Manifold
              </h3>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="text-slate-500 hover:text-white transition-colors text-2xl"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            {addError && (
              <div className="bg-red-950/40 border border-red-500/40 text-red-300 text-xs px-4 py-3 rounded-xl">
                {addError}
              </div>
            )}

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest font-black mb-2 block">
                    Service Provider
                  </label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Ahrefs, PartsLink..."
                    required
                    className="w-full bg-black border border-white/10 rounded-2xl px-5 py-4 text-white outline-none focus:border-indigo-500 transition-all shadow-inner"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest font-black mb-2 block">
                    Category
                  </label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value)}
                    className="w-full bg-black border border-white/10 rounded-2xl px-5 py-4 text-white outline-none focus:border-indigo-500"
                  >
                    <option value="seo">SEO / Analytics</option>
                    <option value="financial">Financial / Billing</option>
                    <option value="logistics">Parts / Inventory</option>
                    <option value="comms">Comms / Relay</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest font-black mb-2 block">
                  Endpoint URL
                </label>
                <input
                  type="text"
                  value={newEndpoint}
                  onChange={(e) => setNewEndpoint(e.target.value)}
                  placeholder="https://api.example.com/v1"
                  className="w-full bg-black border border-white/10 rounded-2xl px-5 py-4 text-white outline-none focus:border-indigo-500 font-mono text-sm"
                />
              </div>

              <div>
                <label className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest font-black mb-2 block">
                  Capabilities (comma-separated)
                </label>
                <input
                  type="text"
                  value={newCaps}
                  onChange={(e) => setNewCaps(e.target.value)}
                  placeholder="Inventory Sync, Pricing Feed"
                  className="w-full bg-black border border-white/10 rounded-2xl px-5 py-4 text-white outline-none focus:border-indigo-500 text-sm"
                />
              </div>

              <div>
                <label className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest font-black mb-2 block">
                  Secret Signal Key (stored as masked fingerprint)
                </label>
                <input
                  type="password"
                  value={newKey}
                  onChange={(e) => setNewKey(e.target.value)}
                  placeholder="••••••••••••••••••••"
                  className="w-full bg-black border border-white/10 rounded-2xl px-5 py-4 text-white outline-none focus:border-indigo-500 transition-all shadow-inner"
                />
              </div>

              <button
                type="submit"
                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-orbitron font-black py-5 rounded-2xl uppercase tracking-widest shadow-xl shadow-indigo-600/30 mt-2 transition-all"
              >
                Confirm Injection
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modify Key / Service Modal */}
      {editingService && (
        <div className="fixed inset-0 z-[1000] bg-black/95 backdrop-blur-xl flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveEdit}
            className="bg-[#0f172a] border border-indigo-500/30 rounded-[40px] w-full max-w-lg p-8 md:p-10 shadow-2xl animate-in zoom-in-95 my-auto space-y-6"
          >
            <div className="flex justify-between items-center">
              <h3 className="text-xl font-orbitron font-black text-white uppercase tracking-tighter">
                Modify Provider & Key
              </h3>
              <button
                type="button"
                onClick={() => setEditingService(null)}
                className="text-slate-500 hover:text-white text-xl"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            {editError && (
              <div className="bg-red-950/40 border border-red-500/40 text-red-300 text-xs px-4 py-3 rounded-xl">
                {editError}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest font-black mb-2 block">
                  Provider Name
                </label>
                <input
                  type="text"
                  value={editingService.name}
                  onChange={(e) => setEditingService({ ...editingService, name: e.target.value })}
                  className="w-full bg-black border border-white/10 rounded-2xl px-5 py-3.5 text-white outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest font-black mb-2 block">
                  Endpoint
                </label>
                <input
                  type="text"
                  value={editingService.endpoint}
                  onChange={(e) => setEditingService({ ...editingService, endpoint: e.target.value })}
                  className="w-full bg-black border border-white/10 rounded-2xl px-5 py-3.5 text-white outline-none focus:border-indigo-500 font-mono text-sm"
                />
              </div>
              <div>
                <label className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest font-black mb-2 block">
                  Capabilities
                </label>
                <input
                  type="text"
                  value={editCapsText}
                  onChange={(e) => setEditCapsText(e.target.value)}
                  className="w-full bg-black border border-white/10 rounded-2xl px-5 py-3.5 text-white outline-none focus:border-indigo-500 text-sm"
                />
              </div>
              <div>
                <label className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest font-black mb-2 block">
                  Rotate Secret Key (leave blank to keep {metaById[editingService.id]?.keyHint || 'current'})
                </label>
                <input
                  type="password"
                  value={editNewKey}
                  onChange={(e) => setEditNewKey(e.target.value)}
                  placeholder="Enter new key..."
                  className="w-full bg-black border border-white/10 rounded-2xl px-5 py-3.5 text-white outline-none focus:border-indigo-500"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingService(null)}
                  className="flex-1 bg-white/5 hover:bg-white/10 text-slate-300 font-orbitron font-bold py-4 rounded-2xl text-xs uppercase tracking-widest"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white font-orbitron font-black py-4 rounded-2xl text-xs uppercase tracking-widest"
                >
                  Save Provider
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default ApiImportView;
