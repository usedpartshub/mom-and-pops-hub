import React, { useState } from 'react';

interface LandingViewProps {
  onInitialize?: () => void;
  onJoin?: () => void;
  onLogin?: () => void;
  onAdminHandshake?: (key: string) => void;
  onBrowsePublic?: (view: 'marketplace' | 'iso' | 'forum' | 'blog' | 'radar') => void;
  onNavigate?: (view: any) => void;
  onLoginClick?: () => void;
  onExploreMarketplace?: () => void;
}

const LandingView: React.FC<LandingViewProps> = ({ 
  onInitialize, 
  onJoin, 
  onLogin, 
  onAdminHandshake, 
  onBrowsePublic,
  onNavigate,
  onLoginClick,
  onExploreMarketplace
}) => {
  const [isConnecting, setIsConnecting] = useState(false);
  const [nodeId] = useState(() => {
    try {
      return `HUB-NODE: ${btoa(navigator.userAgent).substring(0, 6).toUpperCase()}`;
    } catch (e) {
      return `HUB-NODE: ${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    }
  });

  const handleHandshake = () => {
    if (isConnecting) return;
    setIsConnecting(true);
    setTimeout(() => {
      if (typeof onInitialize === 'function') {
        onInitialize();
      } else if (typeof onExploreMarketplace === 'function') {
        onExploreMarketplace();
      } else if (typeof onNavigate === 'function') {
        onNavigate('marketplace');
      }
    }, 1000);
  };

  const handleJoin = () => {
    if (typeof onJoin === 'function') {
      onJoin();
    } else if (typeof onNavigate === 'function') {
      onNavigate('onboarding');
    }
  };

  const handleLogin = () => {
    if (typeof onLogin === 'function') {
      onLogin();
    } else if (typeof onLoginClick === 'function') {
      onLoginClick();
    } else if (typeof onNavigate === 'function') {
      onNavigate('login');
    }
  };

  return (
    <div 
      className="min-h-screen w-full flex flex-col items-center justify-center px-4 relative overflow-hidden bg-transparent select-none cursor-pointer"
      onClick={handleHandshake}
    >
      <div className="absolute top-4 left-4 text-white text-xs opacity-50">LandingView Active</div>
      {/* Background Ambience */}
      <div className="absolute inset-0 opacity-10 pointer-events-none">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[160%] h-[160%] border border-blue-900/40 rounded-full animate-spin-slow opacity-20"></div>
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[120%] h-[120%] border border-blue-900/20 rounded-full"></div>
      </div>

      {/* Primary Hero Section */}
      <div className="max-w-7xl w-full text-center space-y-16 relative z-10 pointer-events-none">
        <div className="space-y-6">
          <div className="inline-block bg-blue-900/20 border border-blue-500/30 px-10 py-3 rounded-full mb-8">
            <span className="text-[10px] md:text-xs font-orbitron font-black text-blue-400 uppercase tracking-[1em]">{nodeId}</span>
          </div>
          
          <h1 className="text-5xl md:text-[10rem] font-orbitron font-black tracking-tighter text-white leading-none uppercase">
            MOM & <span className="text-blue-600">POP'S</span> HUB
          </h1>
          <p className="text-xs md:text-3xl text-slate-500 italic font-medium tracking-[0.3em] md:tracking-[0.6em] uppercase max-w-5xl mx-auto px-6 leading-relaxed">
            "Claim Your Subdomain. Launch Your Hub. Local SEO Takeover."
          </p>
        </div>

        {/* Transition Visuals */}
        <div className="pt-8 flex flex-col items-center">
          <div className={`relative px-12 md:px-40 py-20 md:py-32 bg-[#0a0a0c] border border-blue-500/30 rounded-[50px] md:rounded-[80px] transition-all duration-700 flex flex-col items-center justify-center space-y-12 shadow-[0_30px_100px_rgba(0,0,0,0.8)] ${isConnecting ? 'bg-blue-900/10 border-blue-400 scale-95 shadow-[0_0_80px_rgba(37,99,235,0.3)]' : 'hover:border-blue-400/60'}`}>
            
            <div className="flex flex-col items-center gap-8">
               {isConnecting ? (
                 <i className="fas fa-satellite-dish text-6xl md:text-9xl text-blue-400 animate-spin-slow"></i>
               ) : (
                 <div className="w-24 h-24 md:w-32 md:h-32 rounded-full border-4 border-blue-600/20 flex items-center justify-center transition-all bg-blue-950/20 shadow-inner">
                    <i className="fas fa-search text-4xl md:text-6xl text-blue-600"></i>
                 </div>
               )}
            </div>

            <div className="text-center">
              <h2 className={`text-4xl md:text-9xl font-orbitron font-black uppercase tracking-[0.1em] md:tracking-[0.2em] transition-all duration-700 ${isConnecting ? 'text-blue-400' : 'text-white'}`}>
                {isConnecting ? "SYNCHRONIZING" : "SEARCH MERCHANTS"}
              </h2>
            </div>
            
            <div className="pt-4 flex flex-col items-center">
               <div className={`flex items-center gap-8 transition-opacity ${isConnecting ? 'opacity-100' : 'opacity-40'}`}>
                  <div className="h-px w-12 md:w-32 bg-blue-600/50"></div>
                  <span className="text-[10px] md:text-sm font-orbitron font-black text-blue-400 uppercase tracking-[0.8em]">
                    {isConnecting ? 'ESTABLISHING HANDSHAKE' : 'Connect Regional Directory'}
                  </span>
                  <div className="h-px w-12 md:w-32 bg-blue-600/50"></div>
               </div>
            </div>
          </div>

          <div className="pt-12 flex flex-wrap justify-center gap-6 pointer-events-auto">
            <button 
              onClick={(e) => { e.stopPropagation(); handleJoin(); }}
              className="px-12 py-6 rounded-2xl bg-blue-600 border border-blue-500 hover:bg-blue-500 text-white font-orbitron font-black uppercase tracking-[0.3em] transition-all shadow-lg shadow-blue-900/40 group"
            >
              <i className="fas fa-plus-circle mr-4 text-white group-hover:scale-125 transition-transform"></i>
              Join the Hub
            </button>
            <button 
              onClick={(e) => { e.stopPropagation(); handleLogin(); }}
              className="px-12 py-6 rounded-2xl bg-white/5 border border-white/10 hover:border-blue-500 text-white font-orbitron font-black uppercase tracking-[0.3em] transition-all hover:bg-blue-600/10 group"
            >
              <i className="fas fa-sign-in-alt mr-4 text-blue-500 group-hover:scale-125 transition-transform"></i>
              Access Node
            </button>
          </div>

          {(onBrowsePublic || onNavigate) && (
            <div className="pt-8 flex flex-wrap justify-center gap-3 pointer-events-auto">
              {[
                { view: 'marketplace' as const, label: 'Browse Vault', icon: 'fa-store' },
                { view: 'iso' as const, label: 'Open Needs (ISO)', icon: 'fa-clipboard-list' },
                { view: 'forum' as const, label: 'Shop Talk Forum', icon: 'fa-comments' },
                { view: 'blog' as const, label: 'Solution Journal', icon: 'fa-book-open' },
                { view: 'radar' as const, label: 'Trade Radar', icon: 'fa-radar' },
              ].map((item) => (
                <button
                  key={item.view}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (typeof onBrowsePublic === 'function') {
                      onBrowsePublic(item.view);
                    } else if (typeof onNavigate === 'function') {
                      onNavigate(item.view);
                    }
                  }}
                  className="px-5 py-2.5 rounded-xl bg-black/50 hover:bg-blue-600/20 border border-white/10 hover:border-blue-500/40 text-slate-300 hover:text-white font-orbitron text-[10px] font-bold uppercase tracking-widest transition-all flex items-center gap-2"
                >
                  <i className={`fas ${item.icon} text-blue-400`}></i>
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      
      <div className="absolute bottom-12 text-[10px] font-orbitron text-slate-800 uppercase tracking-[1em] font-black text-center w-full pointer-events-none">
        Architectural Integrity Protocol • 2026
      </div>
    </div>
  );
};

export default LandingView;