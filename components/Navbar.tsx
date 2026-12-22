import React, { useEffect, useState } from 'react';
import { User, UserRole, NicheType } from '../types';
import { countUnreadInboxForUser } from '../utils/communityMatch';
import { isFeatureEnabled } from '../config/features';

interface NavbarProps {
  user: User | null;
  isDemo?: boolean;
  currentView: string;
  setView?: (view: any) => void;
  onNavigate?: (view: any, intent?: any) => void;
  onLogout: () => void;
  tvMode?: boolean;
  onToggleTv?: () => void;
  integrity?: boolean;
  hasApiKey?: boolean;
  onOpenKeyDialog?: () => void;
  niche?: NicheType;
}

const Navbar: React.FC<NavbarProps> = ({ user, currentView, setView: setViewProp, onNavigate, onLogout, tvMode, onToggleTv, hasApiKey, onOpenKeyDialog }) => {
  const setView = (view: any) => {
    if (typeof setViewProp === 'function') {
      setViewProp(view);
    } else if (typeof onNavigate === 'function') {
      onNavigate(view);
    }
  };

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
      <nav className="backdrop-blur-md border-b border-white/5 px-6 py-3.5 flex items-center justify-between bg-[#0a0a0c]/90">
        <div className="flex items-center gap-4 cursor-pointer group" onClick={() => handleMobileNav('dashboard')}>
          <div className="w-10 h-10 rounded-2xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-900/40 border border-white/10 group-hover:scale-105 transition-transform shrink-0">
            <i className="fas fa-shield-halved text-white text-base"></i>
          </div>
          <div className="text-left">
            <h1 className="font-orbitron font-black tracking-tighter text-white text-sm md:text-base leading-none whitespace-nowrap">
              {user.businessName || user.name}
            </h1>
            <span className="text-[8px] font-orbitron text-blue-400 uppercase tracking-widest font-black">
              {user.role} · {getBreadcrumb()}
            </span>
          </div>
        </div>

        <div className="hidden lg:flex items-center gap-2 font-orbitron uppercase tracking-[0.15em] font-black text-[9px]">
          {navItems.map(item => {
            if (item.adminOnly && !isAdmin) return null;
            const isInbox = item.view === 'inbox';
            return (
              <button
                key={item.view}
                onClick={() => setView(item.view)}
                className={`transition-all px-3 py-2 rounded-xl border whitespace-nowrap relative flex items-center gap-1.5 ${
                  currentView === item.view ? item.activeClass : 'bg-white/5 border-white/5 text-slate-400 hover:text-white hover:border-white/20'
                }`}
              >
                {item.label}
                {isInbox && unreadCount > 0 && (
                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setView('profile')}
            className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-orbitron text-[9px] font-black uppercase tracking-widest"
          >
            <i className="fas fa-user-gear text-blue-400"></i> Profile
          </button>
          <button
            onClick={onLogout}
            className="px-3.5 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/30 text-rose-300 font-orbitron text-[9px] font-black uppercase tracking-widest"
          >
            Sign Out
          </button>
          <button
            onClick={() => setMobileMenuOpen(prev => !prev)}
            aria-label="Toggle navigation menu"
            className="lg:hidden flex items-center justify-center px-3 min-h-[40px] rounded-xl bg-white/5 border border-white/10 text-slate-300"
          >
            <i className={`fas ${mobileMenuOpen ? 'fa-times' : 'fa-bars'}`}></i>
          </button>
        </div>
      </nav>

      {mobileMenuOpen && (
        <div className="lg:hidden bg-[#0a0a0c]/95 backdrop-blur-xl border-b border-white/10 px-6 py-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {navItems.map(item => {
              if (item.adminOnly && !isAdmin) return null;
              const isInbox = item.view === 'inbox';
              return (
                <button
                  key={item.view}
                  onClick={() => handleMobileNav(item.view)}
                  className={`min-h-[42px] px-3 py-2 rounded-xl border font-orbitron text-[10px] font-black uppercase tracking-widest flex items-center justify-between ${
                    currentView === item.view ? item.activeClass : 'bg-white/5 border-white/10 text-slate-300'
                  }`}
                >
                  <span>{item.label}</span>
                  {isInbox && unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[9px]">
                      {unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
            <button
              onClick={() => handleMobileNav('profile')}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white font-orbitron text-[10px] font-black uppercase tracking-widest"
            >
              Profile
            </button>
          </div>
        </div>
      )}
    </header>
  );
};

export default Navbar;
