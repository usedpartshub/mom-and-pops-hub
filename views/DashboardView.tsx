import React, { useMemo, useState } from 'react';
import { User, VerifiedSilo, FloodedSilo, MeshNode, NicheType, NICHES, UserRole, NavigationIntent, ISORequest, TradeVouch } from '../types';
import {
  ISO_STORAGE_KEY,
  TRADE_VOUCHES_STORAGE_KEY,
  countUnreadInboxForUser,
  safeReadCollection,
} from '../utils/communityMatch';

interface DashboardViewProps {
  user: User | null;
  isDemo: boolean;
  setView: (view: any, intent?: NavigationIntent) => void;
  verifiedSilos?: VerifiedSilo[];
  floodedSilos?: FloodedSilo[];
  meshNodes?: MeshNode[];
  niche?: NicheType;
}

type TileColor = 'cyan' | 'blue' | 'emerald' | 'amber' | 'indigo' | 'red';

interface ModuleItem {
  id: string;
  label: string;
  icon: string;
  desc: string;
  color: TileColor;
  onClick: () => void;
}

interface ModuleGroup {
  id: string;
  title: string;
  icon: string;
  accent: TileColor;
  items: ModuleItem[];
}

const COLOR_STYLES: Record<TileColor, {
  borderHover: string;
  iconWrap: string;
  groupBorder: string;
  groupText: string;
  tabActive: string;
}> = {
  cyan: {
    borderHover: 'hover:border-cyan-500/50',
    iconWrap: 'border-cyan-500/25 text-cyan-400 bg-cyan-500/10',
    groupBorder: 'border-cyan-500/20',
    groupText: 'text-cyan-400',
    tabActive: 'bg-cyan-600/20 border-cyan-500/50 text-cyan-200',
  },
  blue: {
    borderHover: 'hover:border-blue-500/50',
    iconWrap: 'border-blue-500/25 text-blue-400 bg-blue-500/10',
    groupBorder: 'border-blue-500/20',
    groupText: 'text-blue-400',
    tabActive: 'bg-blue-600/20 border-blue-500/50 text-blue-200',
  },
  emerald: {
    borderHover: 'hover:border-emerald-500/50',
    iconWrap: 'border-emerald-500/25 text-emerald-400 bg-emerald-500/10',
    groupBorder: 'border-emerald-500/20',
    groupText: 'text-emerald-400',
    tabActive: 'bg-emerald-600/20 border-emerald-500/50 text-emerald-200',
  },
  amber: {
    borderHover: 'hover:border-amber-500/50',
    iconWrap: 'border-amber-500/25 text-amber-400 bg-amber-500/10',
    groupBorder: 'border-amber-500/20',
    groupText: 'text-amber-400',
    tabActive: 'bg-amber-600/20 border-amber-500/50 text-amber-200',
  },
  indigo: {
    borderHover: 'hover:border-indigo-500/50',
    iconWrap: 'border-indigo-500/25 text-indigo-400 bg-indigo-500/10',
    groupBorder: 'border-indigo-500/20',
    groupText: 'text-indigo-400',
    tabActive: 'bg-indigo-600/20 border-indigo-500/50 text-indigo-200',
  },
  red: {
    borderHover: 'hover:border-red-500/50',
    iconWrap: 'border-red-500/25 text-red-400 bg-red-500/10',
    groupBorder: 'border-red-500/20',
    groupText: 'text-red-400',
    tabActive: 'bg-red-600/20 border-red-500/50 text-red-200',
  },
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  setView,
  verifiedSilos = [],
  meshNodes = [],
  niche = NicheType.MECHANICAL,
}) => {
  const config = NICHES[niche];

  const [activeGroup, setActiveGroup] = useState<string>(() => {
    try {
      return localStorage.getItem('nexus_command_group') || 'all';
    } catch {
      return 'all';
    }
  });
  const [showLiveNeeds, setShowLiveNeeds] = useState(false);

  const selectGroup = (groupId: string) => {
    setActiveGroup(groupId);
    try {
      localStorage.setItem('nexus_command_group', groupId);
    } catch {
      // Ignore storage failures in restricted contexts
    }
  };

  const totalValue = useMemo(() => {
    return verifiedSilos.reduce((acc, silo) => acc + (silo.inventoryValue || silo.valuation || 0), 0);
  }, [verifiedSilos]);

  const networkIntegrity = useMemo(() => {
    if (meshNodes.length === 0) return 100;
    const activeNodes = meshNodes.filter(n => n.status === 'active').length;
    return (activeNodes / meshNodes.length) * 100;
  }, [meshNodes]);

  const liveCommunityPulse = useMemo(() => {
    const isos = safeReadCollection<ISORequest>(ISO_STORAGE_KEY);
    const openNeeds = isos.filter(r => r.status === 'open');
    const barterNeeds = openNeeds.filter(r => r.isSurvival || r.budget.toLowerCase().includes('barter'));
    const vouches = safeReadCollection<TradeVouch>(TRADE_VOUCHES_STORAGE_KEY);
    const unreadInbox = countUnreadInboxForUser(user);
    return {
      openNeeds,
      barterCount: barterNeeds.length,
      vouchCount: Math.max(vouches.length, 1),
      unreadInbox,
    };
  }, [user]);

  const isAdmin = user?.role === UserRole.SUPERADMIN || user?.role === UserRole.VIP_FAMILY;
  const isBusiness = isAdmin || user?.role === UserRole.BUSINESS || user?.role === UserRole.ENTERPRISE;
  const isPro = isBusiness || user?.role === UserRole.PROFESSIONAL;

  const groups: ModuleGroup[] = useMemo(() => {
    const list: ModuleGroup[] = [
      {
        id: 'operations',
        title: 'Operations',
        icon: 'fa-compass',
        accent: 'cyan',
        items: [
          { id: 'map', label: 'Member Map', icon: 'fa-map-location-dot', desc: 'Nearby shops & local services.', color: 'cyan', onClick: () => setView('map') },
          { id: 'iso', label: 'In Search Of', icon: 'fa-magnifying-glass-location', desc: 'Match needs & submit offers.', color: 'blue', onClick: () => setView('iso') },
          { id: 'inbox', label: 'Shop Inbox & Ledger', icon: 'fa-inbox', desc: 'Reply, accept offers & log vouches.', color: 'emerald', onClick: () => setView('inbox') },
          { id: 'marketplace', label: config.labels.marketplace, icon: 'fa-shop', desc: `Vault for ${config.label.toLowerCase()}.`, color: 'emerald', onClick: () => setView('marketplace') },
          { id: 'barter', label: 'Barter Exchange', icon: 'fa-handshake', desc: 'Non-monetary neighborhood trade.', color: 'amber', onClick: () => setView('iso', { isoBarterOnly: true }) },
          { id: 'affiliates', label: 'Affiliate Rewards', icon: 'fa-hand-holding-dollar', desc: 'Recurring points · Cash or services.', color: 'emerald', onClick: () => setView('affiliates') },
          ...(isBusiness
            ? [{ id: 'authority', label: 'Rental Ledger', icon: 'fa-vault', desc: 'Authority assets & rent yield.', color: 'indigo' as TileColor, onClick: () => setView('authority') }]
            : []),
        ],
      },
    ];

    if (isBusiness) {
      list.push({
        id: 'growth',
        title: 'Growth Signal',
        icon: 'fa-chart-line',
        accent: 'blue',
        items: [
          { id: 'marketing', label: 'Signal Hub', icon: 'fa-water', desc: 'Long-tail SEO engine & press.', color: 'cyan', onClick: () => setView('marketing') },
          { id: 'startup', label: 'Startup Detect', icon: 'fa-lightbulb', desc: 'Unfulfilled local market gaps.', color: 'amber', onClick: () => setView('iso', { isoFocusStartup: true }) },
          { id: 'adstudio', label: 'Ad Studio', icon: 'fa-rectangle-ad', desc: 'Creative for Facebook & Google.', color: 'blue', onClick: () => setView('adstudio') },
          { id: 'partners', label: 'URL Overlay', icon: 'fa-layer-group', desc: 'Bridge external sites to Hub.', color: 'indigo', onClick: () => setView('partners') },
          { id: 'mompop', label: 'Mom & Pop', icon: 'fa-house-chimney-window', desc: 'Neighborhood pins & sparks.', color: 'amber', onClick: () => setView('mompop') },
        ],
      });
    }

    if (isPro) {
      list.push({
        id: 'intelligence',
        title: 'Intelligence',
        icon: 'fa-brain',
        accent: 'amber',
        items: [
          ...(isAdmin
            ? [{ id: 'strategy', label: 'STAR Strategy', icon: 'fa-star', desc: 'S.T.A.R tactical reasoning.', color: 'amber' as TileColor, onClick: () => setView('strategy') }]
            : []),
          { id: 'forum', label: config.labels.forum, icon: 'fa-comments', desc: 'Shop talk forum & media.', color: 'blue', onClick: () => setView('forum') },
          { id: 'blog', label: config.labels.blog, icon: 'fa-book-open', desc: 'Technical journal & SEO posts.', color: 'emerald', onClick: () => setView('blog') },
          { id: 'faq', label: 'Voice Signals', icon: 'fa-microphone-lines', desc: 'Voice-search FAQ manifold.', color: 'blue', onClick: () => setView('faq') },
        ],
      });
    }

    list.push({
      id: 'sovereignty',
      title: 'Sovereignty',
      icon: 'fa-shield-halved',
      accent: 'emerald',
      items: [
        { id: 'mesh', label: 'Mesh Survival', icon: 'fa-tower-broadcast', desc: 'Regional P2P node discovery.', color: 'emerald', onClick: () => setView('mesh') },
        { id: 'safety', label: 'Safety Hub', icon: 'fa-kit-medical', desc: 'Emergency & grid-down docs.', color: 'red', onClick: () => setView('safety') },
        { id: 'wisdom', label: 'Wisdom Vault', icon: 'fa-vault', desc: 'Archived manuals & schematics.', color: 'indigo', onClick: () => setView('marketplace', { marketplaceOpenVault: true }) },
        ...(isAdmin
          ? [{ id: 'shield', label: 'Vault Shield', icon: 'fa-shield-virus', desc: 'Anti-scraper defense traps.', color: 'red' as TileColor, onClick: () => setView('marketplace', { marketplaceArmShield: true, marketplaceOpenVault: true }) }]
          : []),
      ],
    });

    list.push({
      id: 'system',
      title: 'System Core',
      icon: 'fa-microchip',
      accent: 'indigo',
      items: [
        ...(isBusiness
          ? [{ id: 'macrolab', label: 'Macro Lab', icon: 'fa-microchip', desc: 'Offline-first task templates.', color: 'blue' as TileColor, onClick: () => setView('macrolab') }]
          : []),
        ...(isAdmin
          ? [{ id: 'lab', label: 'NEXus Lab', icon: 'fa-flask', desc: 'Effects & self-repair deck.', color: 'emerald' as TileColor, onClick: () => setView('lab') }]
          : []),
        { id: 'profile', label: 'Profile', icon: 'fa-user-gear', desc: 'Shop details & display modes.', color: 'blue', onClick: () => setView('profile') },
        { id: 'handshake', label: 'Handshake', icon: 'fa-key', desc: 'Plans, limits & key status.', color: 'indigo', onClick: () => setView('comparison') },
      ],
    });

    return list;
  }, [config, isAdmin, isBusiness, isPro, setView]);

  const effectiveActiveGroup = groups.some(g => g.id === activeGroup) ? activeGroup : 'all';
  const visibleGroups = effectiveActiveGroup === 'all' ? groups : groups.filter(g => g.id === effectiveActiveGroup);

  return (
    <div className="p-4 md:p-8 bg-black text-cyan-400 min-h-screen font-mono animate-in fade-in duration-500 space-y-6 max-w-[1600px] mx-auto">
      {/* COMPACT HUD HEADER */}
      <header className="border-b border-cyan-900/70 pb-4 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl md:text-4xl font-orbitron font-black uppercase tracking-tighter text-white leading-none">
              {config.labels.dashboard.split(' ')[0]}
              <span className="text-blue-600">{config.labels.dashboard.split(' ')[1] || ''}</span>
            </h2>
            {user?.subdomain && (
              <span className="text-[10px] text-blue-400 font-orbitron font-black uppercase tracking-widest bg-blue-600/10 border border-blue-500/20 px-2.5 py-1 rounded-md">
                <i className="fas fa-globe mr-1.5"></i>
                {user.subdomain}
              </span>
            )}
            <span className="text-[10px] text-emerald-400 font-orbitron font-black uppercase tracking-widest bg-emerald-600/10 border border-emerald-500/20 px-2.5 py-1 rounded-md">
              {user?.role || 'GUEST_NODE'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-[10px] text-cyan-700 uppercase tracking-[0.35em] font-black">
              INTEGRITY: {networkIntegrity.toFixed(1)}% // {isAdmin ? 'ARCHITECT BYPASS' : 'NODE SECURED'}
            </p>
            <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-md">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></span>
              <span className="text-[8px] font-orbitron font-bold text-emerald-400 uppercase tracking-widest">
                Neighbor Node: Puter.js
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="px-4 py-2 rounded-xl bg-slate-900/70 border border-white/10 text-right">
            <div className="text-[8px] text-slate-500 font-black uppercase tracking-widest">Sovereign Wealth</div>
            <div className="text-lg font-black text-white leading-tight">${totalValue.toLocaleString()}</div>
          </div>
          <button
            type="button"
            onClick={() => setView('radar')}
            className="px-3.5 py-2.5 rounded-xl bg-cyan-600/20 hover:bg-cyan-600 border border-cyan-500/40 text-cyan-200 hover:text-white font-orbitron text-[10px] font-black uppercase tracking-widest transition-all"
          >
            Trade Radar
          </button>
          <button
            type="button"
            onClick={() => setView('inbox')}
            className="px-3.5 py-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600 border border-emerald-500/40 text-emerald-200 hover:text-white font-orbitron text-[10px] font-black uppercase tracking-widest transition-all"
          >
            Inbox {liveCommunityPulse.unreadInbox > 0 ? `(${liveCommunityPulse.unreadInbox})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setView('iso')}
            className="px-3.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest transition-all"
          >
            Post Need
          </button>
        </div>
      </header>

      {/* COMPACT LIVE PULSE + GROUP TABS BAR */}
      <section className="bg-slate-900/50 border border-cyan-500/20 rounded-2xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 flex-grow max-w-2xl tabular-nums">
            <button
              type="button"
              onClick={() => setShowLiveNeeds(prev => !prev)}
              className="px-3 py-2 rounded-xl bg-black/50 border border-white/10 hover:border-blue-500/40 text-left transition-all"
            >
              <div className="text-[8px] font-orbitron uppercase tracking-widest text-slate-400 flex items-center justify-between">
                <span>Open Needs</span>
                <i className={`fas fa-chevron-${showLiveNeeds ? 'up' : 'down'} text-[8px] text-blue-400`}></i>
              </div>
              <div className="text-lg font-black text-white">{liveCommunityPulse.openNeeds.length}</div>
            </button>
            <button
              type="button"
              onClick={() => setView('iso', { isoBarterOnly: true })}
              className="px-3 py-2 rounded-xl bg-black/50 border border-emerald-500/20 hover:border-emerald-500/50 text-left transition-all"
            >
              <div className="text-[8px] font-orbitron uppercase tracking-widest text-emerald-400">Barter</div>
              <div className="text-lg font-black text-emerald-300">{liveCommunityPulse.barterCount}</div>
            </button>
            <button
              type="button"
              onClick={() => setView('inbox')}
              className="px-3 py-2 rounded-xl bg-black/50 border border-amber-500/20 hover:border-amber-500/50 text-left transition-all"
            >
              <div className="text-[8px] font-orbitron uppercase tracking-widest text-amber-400">Verified Swaps</div>
              <div className="text-lg font-black text-amber-300">{liveCommunityPulse.vouchCount}</div>
            </button>
            <button
              type="button"
              onClick={() => setView('inbox')}
              className="px-3 py-2 rounded-xl bg-black/50 border border-cyan-500/20 hover:border-cyan-500/50 text-left transition-all"
            >
              <div className="text-[8px] font-orbitron uppercase tracking-widest text-cyan-400">Unread Inbox</div>
              <div className="text-lg font-black text-cyan-300">{liveCommunityPulse.unreadInbox}</div>
            </button>
          </div>

          {/* GROUP SELECTOR TABS */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => selectGroup('all')}
              className={`px-3 py-2 rounded-xl border font-orbitron text-[9px] font-black uppercase tracking-widest transition-all ${
                effectiveActiveGroup === 'all'
                  ? 'bg-blue-600/25 border-blue-500/60 text-white'
                  : 'bg-black/40 border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              All Groups ({groups.reduce((sum, g) => sum + g.items.length, 0)})
            </button>
            {groups.map(group => {
              const style = COLOR_STYLES[group.accent];
              const isSelected = effectiveActiveGroup === group.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => selectGroup(isSelected ? 'all' : group.id)}
                  className={`px-3 py-2 rounded-xl border font-orbitron text-[9px] font-black uppercase tracking-widest transition-all flex items-center gap-1.5 ${
                    isSelected
                      ? style.tabActive
                      : 'bg-black/40 border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  <i className={`fas ${group.icon} text-[9px]`}></i>
                  <span>{group.title}</span>
                  <span className="opacity-60">({group.items.length})</span>
                </button>
              );
            })}
          </div>
        </div>

        {showLiveNeeds && liveCommunityPulse.openNeeds.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-white/10">
            {liveCommunityPulse.openNeeds.slice(0, 3).map((req) => (
              <button
                key={req.id}
                type="button"
                onClick={() => setView('iso', { isoFocusId: req.id })}
                className="text-left p-3.5 rounded-xl bg-black/60 border border-white/10 hover:border-blue-500/40 transition-all space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[8px] font-orbitron uppercase tracking-widest text-blue-400">
                    {NICHES[req.niche].label}
                  </span>
                  <span className="text-[10px] font-bold text-emerald-400">{req.budget}</span>
                </div>
                <div className="text-xs font-bold text-white line-clamp-1">{req.title}</div>
                <div className="text-[10px] text-slate-400">
                  {req.userName} • {req.region} • {req.deadline}
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* GROUPED TILE BOARD */}
      {effectiveActiveGroup === 'all' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
          {visibleGroups.map(group => {
            const groupStyle = COLOR_STYLES[group.accent];
            return (
              <section
                key={group.id}
                className={`bg-slate-900/45 border ${groupStyle.groupBorder} rounded-2xl p-4 space-y-3 shadow-lg`}
              >
                <div className="flex items-center justify-between border-b border-white/5 pb-2.5">
                  <button
                    type="button"
                    onClick={() => selectGroup(group.id)}
                    className="flex items-center gap-2.5 text-left group"
                  >
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center border ${groupStyle.iconWrap}`}>
                      <i className={`fas ${group.icon} text-xs`}></i>
                    </div>
                    <div>
                      <h3 className={`text-xs font-orbitron font-black uppercase tracking-[0.2em] ${groupStyle.groupText} group-hover:text-white transition-colors`}>
                        {group.title}
                      </h3>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => selectGroup(group.id)}
                    className="text-[9px] font-orbitron uppercase tracking-widest text-slate-500 hover:text-white transition-colors"
                  >
                    {group.items.length} tiles <i className="fas fa-expand-alt ml-1"></i>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {group.items.map(item => (
                    <CompactModuleTile key={item.id} item={item} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          {visibleGroups.map(group => {
            const groupStyle = COLOR_STYLES[group.accent];
            return (
              <section key={group.id} className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center border ${groupStyle.iconWrap}`}>
                      <i className={`fas ${group.icon} text-sm`}></i>
                    </div>
                    <h3 className={`text-sm font-orbitron font-black uppercase tracking-[0.3em] ${groupStyle.groupText}`}>
                      {group.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => selectGroup('all')}
                    className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-[9px] font-orbitron uppercase tracking-widest text-slate-300 hover:text-white transition-all"
                  >
                    <i className="fas fa-table-cells-large mr-1.5"></i> Show All Groups
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {group.items.map(item => (
                    <ExpandedModuleCard key={item.id} item={item} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};

const CompactModuleTile: React.FC<{ item: ModuleItem }> = ({ item }) => {
  const style = COLOR_STYLES[item.color];
  return (
    <button
      type="button"
      onClick={item.onClick}
      className={`p-3 rounded-xl border border-white/5 bg-black/55 text-left flex flex-col justify-between min-h-[86px] transition-all duration-200 hover:bg-slate-900/90 ${style.borderHover} group`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className={`w-7 h-7 rounded-lg flex items-center justify-center border shrink-0 ${style.iconWrap} group-hover:scale-105 transition-transform`}>
          <i className={`fas ${item.icon} text-xs`}></i>
        </div>
        <i className="fas fa-arrow-right text-[9px] text-slate-700 group-hover:text-cyan-400 group-hover:translate-x-0.5 transition-all mt-1"></i>
      </div>
      <div className="mt-2">
        <div className="text-[11px] font-bold text-white uppercase tracking-tight leading-tight line-clamp-1">
          {item.label}
        </div>
        <div className="text-[9px] text-slate-400 leading-tight line-clamp-1 mt-0.5">
          {item.desc}
        </div>
      </div>
    </button>
  );
};

const ExpandedModuleCard: React.FC<{ item: ModuleItem }> = ({ item }) => {
  const style = COLOR_STYLES[item.color];
  return (
    <button
      type="button"
      onClick={item.onClick}
      className={`p-5 rounded-2xl border border-white/10 bg-slate-900/50 text-left flex flex-col justify-between h-40 transition-all duration-200 hover:bg-slate-900 ${style.borderHover} group shadow-lg`}
    >
      <div>
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center border mb-3 group-hover:scale-110 transition-transform ${style.iconWrap}`}>
          <i className={`fas ${item.icon} text-sm`}></i>
        </div>
        <h4 className="text-sm font-bold text-white uppercase tracking-tight mb-1">{item.label}</h4>
        <p className="text-[10px] text-slate-400 italic leading-snug line-clamp-2">"{item.desc}"</p>
      </div>
      <div className="flex justify-between items-center pt-2 border-t border-white/5">
        <span className="text-[8px] uppercase font-black text-slate-600 tracking-widest group-hover:text-cyan-400 transition-colors">
          ACCESS_NODE
        </span>
        <i className="fas fa-arrow-right text-[10px] text-slate-700 group-hover:text-cyan-400 group-hover:translate-x-1 transition-all"></i>
      </div>
    </button>
  );
};

export default DashboardView;