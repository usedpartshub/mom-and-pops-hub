import React, { useEffect, useState } from 'react';
import { User, UserRole, NicheType } from '../types';
import { countUnreadInboxForUser } from '../utils/communityMatch';
import { isFeatureEnabled } from '../config/features';

interface NavbarProps {
  user: User | null;
  isDemo: boolean;
  currentView: string;
  setView: (view: any) => void;
  onLogout: () => void;
  tvMode?: boolean;
  onToggleTv?: () => void;
  integrity?: boolean;
  hasApiKey?: boolean;
  onOpenKeyDialog?: () => void;
  niche?: NicheType;
}

const Navbar: React.FC<NavbarProps> = ({ user, currentView, setView, onLogout, tvMode, onToggleTv, hasApiKey, onOpenKeyDialog }) => {
  const isAdmin = user?.role === UserRole.SUPERADMIN;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number>(() => countUnreadInboxForUser(user));

  useEffect(() => {
    const refresh = () => setUnreadCount(countUnreadInboxForUser(user));
    refresh();
    window.addEventListener('nexus:inbox-updated', refresh);
    window.addEventListener('nexus:sync-hydrated', refresh);
    return () => {
      window.removeEventListener('nexus:inbox-updated', refresh);
      window.removeEventListener('nexus:sync-hydrated', refresh);
    };
  }, [user, currentView]);

  const getBreadcrumb = () => {
    switch (currentView) {
      case 'authority': return 'RENTALS';
      case 'dashboard': return 'COMMAND';
      case 'inbox': return 'SHOP INBOX';
      case 'radar': return 'TRADE RADAR';
      case 'team': return 'SHOP OFFICE';
      case 'api': return 'API HUB';
      case 'strategy': return 'STRATEGY';
      case 'partners': return 'URL OVERLAY';
      case 'marketing': return 'SIGNAL HUB';
      case 'mastermind': return 'ARCHITECT';
      case 'lab': return 'NEXUS LAB';
      case 'map': return 'MEMBER MAP';
      case 'member-profile': return 'MEMBER PROFILE';
      case 'affiliates': return 'AFFILIATE REWARDS';
      default: return currentView.toUpperCase();
    }
  };

  const visitorNavItems: { view: string; label: string; activeClass: string }[] = [
    { view: 'marketplace', label: 'VAULT', activeClass: 'text-blue-400 border-blue-500/40 bg-blue-600/15' },
    { view: 'iso', label: 'NEEDS', activeClass: 'text-emerald-400 border-emerald-500/40 bg-emerald-600/15' },
    { view: 'forum', label: 'FORUM', activeClass: 'text-cyan-400 border-cyan-500/40 bg-cyan-600/15' },
    { view: 'blog', label: 'JOURNAL', activeClass: 'text-indigo-400 border-indigo-500/40 bg-indigo-600/15' },
    { view: 'radar', label: 'RADAR', activeClass: 'text-cyan-300 border-cyan-500/40 bg-cyan-600/15' },
    { view: 'comparison', label: 'PLANS', activeClass: 'text-amber-400 border-amber-500/40 bg-amber-600/15' },
  ].filter(item => isFeatureEnabled(item.view));

  const navItems: { view: string; label: string; activeClass: string; adminOnly?: boolean }[] = [
    { view: 'dashboard', label: 'DASH', activeClass: 'text-blue-400 border-blue-500/40 bg-blue-600/15' },
    { view: 'map', label: 'MAP', activeClass: 'text-cyan-300 border-cyan-500/40 bg-cyan-600/15' },
    { view: 'radar', label: 'RADAR', activeClass: 'text-cyan-400 border-cyan-500/40 bg-cyan-600/15' },
    { view: 'inbox', label: 'INBOX', activeClass: 'text-emerald-300 border-emerald-500/40 bg-emerald-600/15' },
    { view: 'authority', label: 'RENTALS', activeClass: 'text-emerald-400 border-emerald-500/40 bg-emerald-600/15' },
    { view: 'affiliates', label: 'REWARDS', activeClass: 'text-emerald-300 border-emerald-500/40 bg-emerald-600/15' },
    { view: 'partners', label: 'OVERLAY', activeClass: 'text-blue-400 border-blue-500/40 bg-blue-600/15' },
    { view: 'team', label: 'SHOP', activeClass: 'text-pink-400 border-pink-500/40 bg-pink-600/15' },
    { view: 'api', label: 'API', activeClass: 'text-indigo-400 border-indigo-500/40 bg-indigo-600/15' },
    { view: 'mastermind', label: 'MASTERMIND', activeClass: 'text-amber-400 border-amber-500/40 bg-amber-600/15', adminOnly: true },
    { view: 'lab', label: 'LAB', activeClass: 'text-emerald-400 border-emerald-500/40 bg-emerald-600/15', adminOnly: true },
  ].filter(item => isFeatureEnabled(item.view));

  const handleMobileNav = (view: string) => {
    setView(view);
    setMobileMenuOpen(false);
  };

  if (!user) {
    return (
      <header className="sticky top-0 z-[100]">
        <nav className="backdrop-blur-md border-b border-white/5 px-6 py-4 flex items-center justify-between bg-[#0a0a0c]/90">
          <div className="flex items-center gap-4 cursor-pointer group" onClick={() => handleMobileNav('landing')}>
            <div className="w-11 h-11 rounded-2xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-900/40 border border-white/10 group-hover:scale-105 transition-transform shrink-0">
              <i className="fas fa-satellite-dish text-white text-lg"></i>
            </div>
            <div className="text-left">
              <h1 className="font-orbitron font-black tracking-tighter text-white text-base md:text-lg leading-none whitespace-nowrap">
                MOM & <span className="text-blue-600">POP'S</span> HUB
              </h1>
              <span className="text-[8px] font-orbitron text-slate-400 uppercase tracking-widest font-black">
                PUBLIC DIRECTORY · {getBreadcrumb()}
              </span>
            </div>
          </div>

          <div className="hidden lg:flex items-center gap-6 font-orbitron uppercase tracking-[0.2em] font-black text-[9px]">
            <button onClick={() => setView('landing')} className="hover:text-white transition-all px-2 py-1 text-slate-400 whitespace-nowrap">HOME</button>
            {visitorNavItems.map(item => (
              <button
                key={item.view}
                onClick={() => setView(item.view)}
                className={`hover:text-blue-400 transition-all px-2 py-1 whitespace-nowrap ${
                  currentView === item.view ? 'text-blue-400 border-b-2 border-blue-500' : 'text-slate-400'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => handleMobileNav('login')}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-orbitron text-[9px] font-black uppercase tracking-widest whitespace-nowrap"
            >
              Sign In
            </button>
            <button
              onClick={() => handleMobileNav('onboarding')}
              className="hidden sm:inline-flex px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[9px] font-black uppercase tracking-widest whitespace-nowrap shadow-lg"
            >
              Join Hub
            </button>
            <button
              onClick={() => setMobileMenuOpen(prev => !prev)}
              aria-label="Toggle public menu"
              className="lg:hidden flex items-center justify-center px-3 min-h-[40px] rounded-xl bg-white/5 border border-white/10 text-slate-300"
            >
              <i className={`fas ${mobileMenuOpen ? 'fa-times' : 'fa-bars'}`}></i>
            </button>
          </div>
        </nav>

        {mobileMenuOpen && (
          <div className="lg:hidden bg-[#0a0a0c]/95 backdrop-blur-xl border-b border-white/10 px-6 py-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {visitorNavItems.map(item => (
                <button
                  key={item.view}
                  onClick={() => handleMobileNav(item.view)}
                  className={`min-h-[42px] px-3 py-2 rounded-xl border font-orbitron text-[10px] font-black uppercase tracking-widest ${
                    currentView === item.view ? item.activeClass : 'bg-white/5 border-white/10 text-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              ))}
              <button
                onClick={() => handleMobileNav('onboarding')}
                className="sm:hidden min-h-[42px] px-3 py-2 rounded-xl bg-blue-600 text-white font-orbitron text-[10px] font-black uppercase tracking-widest col-span-2"
              >
                Join Hub
              </button>
            </div>
          </div>
        )}
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-[100]">
      <nav className={`backdrop-blur-md border-b border-white/5 px-6 py-4 flex items-center justify-between transition-all ${tvMode ? 'bg-black border-white/10 py-8' : 'bg-[#0a0a0c]/90'}`}>
        <div className="flex items-center gap-6 cursor-pointer group" onClick={() => handleMobileNav('dashboard')}>
          <div className="w-12 h-12 rounded-2xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-900/40 border border-white/10 group-hover:scale-105 transition-transform shrink-0">
            <i className="fas fa-satellite-dish text-white text-xl"></i>
          </div>
          <div className="text-left">
            <h1 className="font-orbitron font-black tracking-tighter text-white text-lg leading-none whitespace-nowrap">
              MOM & <span className="text-blue-600">POP'S</span> HUB
            </h1>
            <div className="flex items-center gap-2 mt-1">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
              <span className="text-[8px] font-orbitron text-slate-500 uppercase tracking-widest font-black whitespace-nowrap">{getBreadcrumb()}</span>
            </div>
          </div>
        </div>

        <div className="hidden xl:flex items-center gap-6 font-orbitron uppercase tracking-[0.2em] font-black text-[9px]">
          <button onClick={() => setView('dashboard')} className={`hover:text-blue-500 transition-all px-2 py-1 whitespace-nowrap shrink-0 ${currentView === 'dashboard' ? 'text-blue-500 border-b-2 border-blue-500' : 'text-slate-500'}`}>DASH</button>
          <button onClick={() => setView('map')} className={`hover:text-cyan-400 transition-all px-2 py-1 whitespace-nowrap shrink-0 ${currentView === 'map' ? 'text-cyan-400 border-b-2 border-cyan-400' : 'text-slate-500'}`}>MAP</button>
          <button onClick={() => setView('radar')} className={`hover:text-cyan-400 transition-all px-2 py-1 whitespace-nowrap shrink-0 ${currentView === 'radar' ? 'text-cyan-400 border-b-2 border-cyan-400' : 'text-slate-500'}`}>RADAR</button>
          <button onClick={() => setView('inbox')} className={`hover:text-emerald-400 transition-all px-2 py-1 whitespace-nowrap shrink-0 flex items-center gap-1.5 ${currentView === 'inbox' ? 'text-emerald-400 border-b-2 border-emerald-400' : 'text-slate-500'}`}>
            INBOX
            {unreadCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[8px] leading-none">
                {unreadCount}
              </span>
            )}
          </button>
          <button onClick={() => setView('authority')} className={`hover:text-emerald-500 transition-all px-2 py-1 whitespace-nowrap shrink-0 ${currentView === 'authority' ? 'text-emerald-500 border-b-2 border-emerald-500' : 'text-slate-500'}`}>RENTALS</button>
          <button onClick={() => setView('affiliates')} className={`hover:text-emerald-400 transition-all px-2 py-1 whitespace-nowrap shrink-0 ${currentView === 'affiliates' ? 'text-emerald-400 border-b-2 border-emerald-400' : 'text-slate-500'}`}>REWARDS</button>
          <button onClick={() => setView('partners')} className={`hover:text-blue-400 transition-all px-2 py-1 whitespace-nowrap shrink-0 ${currentView === 'partners' ? 'text-blue-400 border-b-2 border-blue-400' : 'text-slate-500'}`}>OVERLAY</button>
          <button onClick={() => setView('team')} className={`hover:text-pink-500 transition-all px-2 py-1 whitespace-nowrap shrink-0 ${currentView === 'team' ? 'text-pink-500 border-b-2 border-pink-500' : 'text-slate-500'}`}>SHOP</button>
          <button onClick={() => setView('api')} className={`hover:text-indigo-400 transition-all px-2 py-1 whitespace-nowrap shrink-0 ${currentView === 'api' ? 'text-indigo-400 border-b-2 border-indigo-400' : 'text-slate-500'}`}>API</button>

          {isAdmin && (
            <>
              <div className="h-4 w-px bg-white/10 mx-2"></div>
              <button onClick={() => setView('mastermind')} className={`hover:text-amber-500 transition-all px-2 py-1 whitespace-nowrap shrink-0 ${currentView === 'mastermind' ? 'text-amber-500 border-b-2 border-amber-500' : 'text-slate-500'}`}>MASTERMIND</button>
              <button onClick={() => setView('lab')} className={`hover:text-emerald-400 transition-all px-2 py-1 whitespace-nowrap shrink-0 ${currentView === 'lab' ? 'text-emerald-400 border-b-2 border-emerald-400' : 'text-slate-500'}`}>LAB</button>
            </>
          )}
        </div>

        <div className="flex items-center gap-3 md:gap-5">
          <button
            onClick={() => handleMobileNav('map')}
            className={`xl:hidden flex items-center gap-2 px-3 min-h-[44px] rounded-xl border font-orbitron text-[9px] font-black tracking-widest transition-all whitespace-nowrap shrink-0 ${currentView === 'map' ? 'bg-cyan-600/20 border-cyan-500/40 text-cyan-300' : 'bg-white/5 border-white/10 text-slate-300 hover:border-cyan-500/40'}`}
            title="Member Business Map"
          >
            <i className="fas fa-map-location-dot"></i>
            MAP
          </button>
          <button
            onClick={() => setMobileMenuOpen(prev => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle navigation menu"
            className={`xl:hidden flex items-center justify-center gap-2 px-3 min-h-[44px] rounded-xl border font-orbitron text-[9px] font-black tracking-widest transition-all whitespace-nowrap shrink-0 ${mobileMenuOpen ? 'bg-blue-600/20 border-blue-500/40 text-blue-300' : 'bg-white/5 border-white/10 text-slate-300 hover:border-blue-500/40'}`}
          >
            <i className={`fas ${mobileMenuOpen ? 'fa-times' : 'fa-bars'}`}></i>
            <span className="hidden sm:inline">MENU</span>
          </button>
          <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-600/10 border border-emerald-500/20 text-emerald-500 font-orbitron text-[7px] font-black tracking-widest whitespace-nowrap shrink-0">
            <i className="fas fa-network-wired text-[6px] animate-pulse"></i>
            NEIGHBOR_NODE_ACTIVE (PUTER.JS)
          </div>
          <button 
            onClick={onOpenKeyDialog}
            className={`hidden sm:flex items-center gap-2 px-4 py-2 rounded-xl border font-orbitron text-[8px] font-black tracking-widest transition-all whitespace-nowrap shrink-0 ${hasApiKey ? 'bg-blue-600/10 border-blue-500/30 text-blue-500' : 'bg-slate-800/50 border-white/5 text-slate-500 hover:text-white'}`}
          >
            <i className={`fas ${hasApiKey ? 'fa-key' : 'fa-unlock'}`}></i>
            {hasApiKey ? 'SOVEREIGN_KEY_ACTIVE' : 'ACTIVATE_PAID_SIGNALS'}
          </button>
          <button onClick={onToggleTv} className="hidden sm:inline-flex text-slate-500 hover:text-blue-500 transition-colors" title="Toggle TV Mode"><i className="fas fa-tv"></i></button>
          <div className="hidden md:flex flex-col items-end">
            <span className="text-[10px] font-black uppercase text-white tracking-[0.2em]">{user?.name || 'Guest'}</span>
            <span className="text-[7px] text-blue-500 font-orbitron uppercase tracking-widest font-black">{isAdmin ? 'ARCHITECT' : 'NODE MEMBER'}</span>
          </div>
          <div className="w-11 h-11 md:w-12 md:h-12 rounded-2xl border-2 border-blue-600/20 bg-slate-900 cursor-pointer overflow-hidden flex items-center justify-center hover:border-blue-600 transition-all shadow-lg shrink-0" onClick={() => handleMobileNav('profile')} title="Profile">
            {user?.avatar ? <img src={user.avatar} className="w-full h-full object-cover" alt="User" /> : <i className="fas fa-user-gear text-slate-700"></i>}
          </div>
          <button 
            onClick={onLogout}
            className="w-11 h-11 rounded-xl bg-red-600/10 border border-red-500/20 text-red-500 hover:bg-red-600 hover:text-white transition-all flex items-center justify-center group shrink-0"
            title="Logout"
          >
            <i className="fas fa-power-off group-hover:scale-110 transition-transform"></i>
          </button>
        </div>
      </nav>

      {mobileMenuOpen && (
        <div className="xl:hidden bg-[#0a0a0c]/95 backdrop-blur-xl border-b border-white/10 px-6 py-5 animate-in slide-in-from-top-2 duration-200 shadow-2xl">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-4xl mx-auto">
            {navItems
              .filter(item => !item.adminOnly || isAdmin)
              .map(item => (
                <button
                  key={item.view}
                  onClick={() => handleMobileNav(item.view)}
                  className={`min-h-[44px] px-4 py-2.5 rounded-xl border font-orbitron text-[10px] font-black uppercase tracking-widest transition-all text-center whitespace-nowrap flex items-center justify-center gap-2 ${
                    currentView === item.view
                      ? item.activeClass
                      : 'bg-white/5 border-white/10 text-slate-300 hover:text-white hover:border-white/20'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.view === 'inbox' && unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[8px] leading-none">
                      {unreadCount}
                    </span>
                  )}
                </button>
              ))}
          </div>
          <div className="sm:hidden flex items-center justify-between gap-3 pt-4 mt-4 border-t border-white/10">
            <button
              onClick={() => {
                onOpenKeyDialog?.();
                setMobileMenuOpen(false);
              }}
              className={`flex-grow min-h-[44px] px-4 py-2 rounded-xl border font-orbitron text-[9px] font-black tracking-widest transition-all whitespace-nowrap ${hasApiKey ? 'bg-blue-600/10 border-blue-500/30 text-blue-400' : 'bg-white/5 border-white/10 text-slate-300'}`}
            >
              <i className={`fas ${hasApiKey ? 'fa-key' : 'fa-unlock'} mr-2`}></i>
              {hasApiKey ? 'SOVEREIGN_KEY_ACTIVE' : 'ACTIVATE_PAID_SIGNALS'}
            </button>
            <button
              onClick={() => {
                onToggleTv?.();
                setMobileMenuOpen(false);
              }}
              className="min-h-[44px] px-4 rounded-xl bg-white/5 border border-white/10 text-slate-300 hover:text-blue-400"
              title="Toggle TV Mode"
            >
              <i className="fas fa-tv"></i>
            </button>
          </div>
        </div>
      )}
    </header>
  );
};

export default Navbar;
