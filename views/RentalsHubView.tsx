import React, { useState } from 'react';
import { User, NicheType, NavigationIntent } from '../types';
import RankAndRentView from './RankAndRentView';
import PartnerPortalView from './PartnerPortalView';
import SiloSchedulerPanel from '../components/SiloSchedulerPanel';

interface RentalsHubViewProps {
  user: User | null;
  setView: (view: any, intent?: NavigationIntent) => void;
  niche?: NicheType;
  verifiedSilos?: any[];
  onSolderComplete?: (silo: any) => void;
  onUpdateSilo?: (silo: any) => void;
  onRemove?: (id: string) => void;
}

export const RentalsHubView: React.FC<RentalsHubViewProps> = ({
  user,
  setView,
  niche = NicheType.MECHANICAL,
}) => {
  const [subTab, setSubTab] = useState<'rank_and_rent' | 'silo_scheduler' | 'overlay_bridge'>('rank_and_rent');

  return (
    <div className="p-6 md:p-12 bg-black text-slate-100 min-h-screen font-mono space-y-8 animate-in fade-in duration-500 max-w-[1600px] mx-auto">
      {/* Top Banner / Tab Switcher between Rank & Rent, Silo Scheduler, and URL Overlay */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-white/10 pb-6">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <span className="px-3 py-1 rounded-full bg-blue-600/20 border border-blue-500/30 text-blue-400 font-orbitron text-[10px] uppercase font-black">
              Traffic Monetization &amp; Client Routing
            </span>
            <span className="px-3 py-1 rounded-full bg-emerald-600/20 border border-emerald-500/30 text-emerald-400 font-orbitron text-[10px] uppercase font-black">
              Active Manifold
            </span>
          </div>
          <h2 className="text-3xl md:text-5xl font-orbitron font-black uppercase tracking-tighter text-white">
            Rentals &amp; <span className="text-blue-500">Overlay Hub</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl">
            Manage your rented traffic slugs, reverse-silo city schedules, dynamic contact swap landing pages, client redirects, and external domain iframe overlays from one unified console.
          </p>
        </div>

        <div className="flex flex-wrap bg-slate-900/80 border border-white/10 p-1.5 rounded-2xl shadow-xl gap-1">
          <button
            type="button"
            onClick={() => setSubTab('rank_and_rent')}
            className={`px-5 py-3 rounded-xl font-orbitron text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2 ${
              subTab === 'rank_and_rent'
                ? 'bg-blue-600 text-white shadow-lg'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <i className="fas fa-route"></i> Rank &amp; Rent Slots
          </button>
          <button
            type="button"
            onClick={() => setSubTab('silo_scheduler')}
            className={`px-5 py-3 rounded-xl font-orbitron text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2 ${
              subTab === 'silo_scheduler'
                ? 'bg-amber-600 text-white shadow-lg'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <i className="fas fa-sitemap"></i> Silo Scheduler
          </button>
          <button
            type="button"
            onClick={() => setSubTab('overlay_bridge')}
            className={`px-5 py-3 rounded-xl font-orbitron text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2 ${
              subTab === 'overlay_bridge'
                ? 'bg-emerald-600 text-white shadow-lg'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <i className="fas fa-layer-group"></i> URL Overlay Bridge
          </button>
        </div>
      </div>

      {subTab === 'rank_and_rent' && (
        <RankAndRentView user={user} setView={setView} niche={niche} />
      )}
      {subTab === 'silo_scheduler' && (
        <SiloSchedulerPanel
          user={user}
          niche={niche}
          onNavigate={(targetView) => {
            if (targetView === 'authority') {
              setSubTab('rank_and_rent');
            } else {
              setView(targetView);
            }
          }}
        />
      )}
      {subTab === 'overlay_bridge' && (
        <PartnerPortalView niche={niche} />
      )}
    </div>
  );
};

export default RentalsHubView;
