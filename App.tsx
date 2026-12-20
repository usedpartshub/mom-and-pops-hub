import React, { useState } from 'react';
import { User, UserRole, ForumTier, NEXusEffectMode, NEXusCampaign, VerifiedSilo, FloodedSilo, MeshNode } from './types';
import LandingView from './views/LandingView';
import DashboardView from './views/DashboardView';
import MarketplaceView from './views/MarketplaceView';
import ForumView from './views/ForumView';
import MarketingHub from './views/MarketingHub';
import SafetyHubView from './views/SafetyHubView';
import MomPopHubView from './views/MomPopHubView';
import BlogView from './views/BlogView';
import ComparisonView from './views/ComparisonView';
import MastermindView from './views/MastermindView';
import ProfileView from './views/ProfileView';
import StrategicManifoldView from './views/StrategicManifoldView';
import AuthorityManifoldView from './views/AuthorityManifoldView';
import RentalsHubView from './views/RentalsHubView';
import NexusLabView from './views/NexusLabView';
import PartnerPortalView from './views/PartnerPortalView';
import TeamManagementView from './views/TeamManagementView';
import ApiImportView from './views/ApiImportView';
import FaqView from './views/FaqView';
import OnboardingView from './views/OnboardingView';
import LoginView from './views/LoginView';
import ISOView from './views/ISOView';
import MeshNetworkView from './views/MeshNetworkView';
import MemberMapView from './views/MemberMapView';
import MemberProfileView from './views/MemberProfileView';
import MacroLabView from './views/MacroLabView';
import InboxView from './views/InboxView';
import TradeLoopRadarView from './views/TradeLoopRadarView';
import AdStudio from './components/AdStudio';
import AICompanion from './components/AICompanion';
import NEXusOverlay from './components/NEXusOverlay';
import Navbar from './components/Navbar';
import { gemini } from './geminiService';
import { NicheType, NICHES, NavigationIntent } from './types';
import { hydrateHubFromServer } from './utils/hubSync';
import { autoJoinInvitedUser } from './utils/shopWorkspace';
import AffiliateRewardsView from './views/AffiliateRewardsView';
import { captureReferralCodeFromUrl, getOrAssignUserReferralCode } from './utils/affiliateEngine';

type HubView = 'landing' | 'onboarding' | 'login' | 'dashboard' | 'marketplace' | 'iso' | 'inbox' | 'radar' | 'mesh' | 'map' | 'member-profile' | 'macrolab' | 'adstudio' | 'forum' | 'marketing' | 'safety' | 'mompop' | 'blog' | 'comparison' | 'partners' | 'mastermind' | 'faq' | 'profile' | 'strategy' | 'authority' | 'lab' | 'team' | 'api' | 'affiliates';

const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('nexus_current_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [currentView, setCurrentView] = useState<HubView>('landing');
  const [navIntent, setNavIntent] = useState<NavigationIntent | undefined>(undefined);
  const [aiCompanionOpenTrigger, setAiCompanionOpenTrigger] = useState(0);
  const [viewedMember, setViewedMember] = useState<{ member: User; offerContext?: string; returnView: any } | null>(null);
  const [tvMode, setTvMode] = useState(false);
  const [selectedNiche, setSelectedNiche] = useState<NicheType>(NicheType.MECHANICAL);
  const [pendingTier, setPendingTier] = useState<string | undefined>(undefined);
  const [pendingNiche, setPendingNiche] = useState<NicheType | undefined>(undefined);

  const isOwnerRole = (u: User | null) =>
    u?.role === UserRole.SUPERADMIN || u?.role === UserRole.VIP_FAMILY;

  const navigateTo = (view: HubView, intent?: NavigationIntent) => {
    if (view === 'strategy' && !isOwnerRole(currentUser)) {
      setNavIntent(undefined);
      setCurrentView(currentUser ? 'dashboard' : 'landing');
      return;
    }
    setNavIntent(intent ? { ...intent, nonce: Date.now() } : undefined);
    setCurrentView(view);
  };
  
  // PRIMARY ANCHOR: Local Storage only.
  const [verifiedSilos, setVerifiedSilos] = useState<VerifiedSilo[]>(() => {
    const saved = localStorage.getItem('nexus_verified_silos');
    return saved ? JSON.parse(saved) : [];
  });
  const [floodedSilos, setFloodedSilos] = useState<FloodedSilo[]>(() => {
    const saved = localStorage.getItem('nexus_flooded_silos');
    return saved ? JSON.parse(saved) : [];
  });
  const [meshNodes, setMeshNodes] = useState<MeshNode[]>(() => {
    const saved = localStorage.getItem('nexus_mesh_nodes');
    return saved ? JSON.parse(saved) : [];
  });
  const [allUsers, setAllUsers] = useState<User[]>(() => {
    const saved = localStorage.getItem('nexus_all_users');
    return saved ? JSON.parse(saved) : [];
  });
  
  const [nexusMode, setNexusMode] = useState<NEXusEffectMode>(NEXusEffectMode.IDLE);
  const [activeCampaign, setActiveCampaign] = useState<NEXusCampaign | undefined>(undefined);
  const [hasApiKey, setHasApiKey] = useState(false);

  // Check for API Key & capture any affiliate ?ref= code on startup
  React.useEffect(() => {
    captureReferralCodeFromUrl();
    const checkKey = async () => {
      if ((window as any).aistudio) {
        const selected = await (window as any).aistudio.hasSelectedApiKey();
        setHasApiKey(selected);
      }
    };
    checkKey();
  }, []);

  const handleOpenKeyDialog = async () => {
    if ((window as any).aistudio) {
      await (window as any).aistudio.openSelectKey();
      setHasApiKey(true);
    }
  };

  // Reset NEXus mode on view change
  React.useEffect(() => {
    setNexusMode(NEXusEffectMode.IDLE);
    setActiveCampaign(undefined);
  }, [currentView]);

  // Keep tactile overdrive CSS class synced with currentUser settings
  React.useEffect(() => {
    document.documentElement.classList.toggle('tactile-overdrive', !!currentUser?.settings?.tactileMode);
  }, [currentUser?.settings?.tactileMode]);

  // Passive persistence (synced to SQLite via hubSync bridge + localStorage fallback)
  React.useEffect(() => {
    localStorage.setItem('nexus_verified_silos', JSON.stringify(verifiedSilos));
    localStorage.setItem('nexus_flooded_silos', JSON.stringify(floodedSilos));
    localStorage.setItem('nexus_mesh_nodes', JSON.stringify(meshNodes));
    localStorage.setItem('nexus_all_users', JSON.stringify(allUsers));
    if (currentUser) {
      localStorage.setItem('nexus_current_user', JSON.stringify(currentUser));
    }
  }, [verifiedSilos, floodedSilos, meshNodes, allUsers, currentUser]);

  // Refresh top-level collections when server hydration or backup restore completes
  React.useEffect(() => {
    const safeReadArray = <T,>(key: string): T[] => {
      try {
        const raw = localStorage.getItem(key);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    };

    const handleHydrated = () => {
      setVerifiedSilos(safeReadArray<VerifiedSilo>('nexus_verified_silos'));
      setFloodedSilos(safeReadArray<FloodedSilo>('nexus_flooded_silos'));
      setMeshNodes(safeReadArray<MeshNode>('nexus_mesh_nodes'));
      setAllUsers(safeReadArray<User>('nexus_all_users'));
    };

    let lastFocusSync = Date.now();
    const handleFocus = () => {
      const now = Date.now();
      if (now - lastFocusSync > 15000) {
        lastFocusSync = now;
        void hydrateHubFromServer({ forceRefresh: true });
      }
    };

    window.addEventListener('nexus:sync-hydrated', handleHydrated);
    window.addEventListener('focus', handleFocus);
    return () => {
      window.removeEventListener('nexus:sync-hydrated', handleHydrated);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  const handleSolderComplete = (silo: VerifiedSilo) => {
    setVerifiedSilos(prev => [silo, ...prev.filter(s => s.keyword !== silo.keyword)]);
  };

  const ingestFlood = (newFloods: FloodedSilo[]) => {
    setFloodedSilos(prev => [...newFloods, ...prev].slice(0, 500));
  };

  const removeSilo = (id: string) => {
    setVerifiedSilos(prev => prev.filter(s => s.id !== id));
  };

  const handleAdminHandshake = (key: string) => {
    const k = key.trim().toUpperCase();
    const ROSTER: Record<string, any> = {
      'PIERRE-ARCHITECT-2026': { name: 'Pierre Godin', role: UserRole.SUPERADMIN, tier: ForumTier.HUB_ARCHITECT, effect: NEXusEffectMode.RED_CARPET, msg: 'WELCOME HOME, ARCHITECT.' },
      'TARA-SOVEREIGN-2026': { name: 'Tara Godin', role: UserRole.SUPERADMIN, tier: ForumTier.SOVEREIGN_LEGACY, effect: NEXusEffectMode.RED_CARPET, msg: 'TARA, THE HEART OF THE HUB.' },
      'DANIEL-SUCCESSOR-2026': { name: 'Daniel Godin', role: UserRole.SUPERADMIN, tier: ForumTier.HUB_ARCHITECT, effect: NEXusEffectMode.RED_CARPET, msg: 'DANIEL, MASTER TECH.' },
      'CARL-FRIEND-2026': { name: 'Carl Edward Fleury', role: UserRole.BUSINESS, tier: ForumTier.HUB_MAGNATE, effect: NEXusEffectMode.LOGIC_SYNC, msg: 'CARL FLEURY VERIFIED.' },
      'CODY-FRIEND-2026': { name: 'Cody Burnett', role: UserRole.BUSINESS, tier: ForumTier.HUB_MAGNATE, effect: NEXusEffectMode.LOGIC_SYNC, msg: 'CODY BURNETT VERIFIED.' }
    };

    if (ROSTER[k]) {
      const details = ROSTER[k];
      const rosterId = k.split('-')[0].toLowerCase();
      const existing = allUsers.find(u => u.id === rosterId || u.handshakeKey === k);
      const baseUser: User = { 
        ...(existing || {}),
        id: rosterId, 
        name: existing?.name || details.name, 
        email: existing?.email || `${details.name.replace(/\s/g, '').toLowerCase()}@usedpartshub.ca`, 
        role: details.role, 
        reputation: existing?.reputation ?? 9999, 
        tier: details.tier, 
        handshakeKey: k,
        settings: {
          silentMode: false,
          persistentOverlay: true,
          showScanEffect: true,
          safetySwitchActive: true,
          tactileMode: false,
          tvMode: false,
          freedomAmbiance: true,
          ...(existing?.settings || {}),
        }
      };
      const user = autoJoinInvitedUser(baseUser);
      setCurrentUser(user);
      if (user.shopId) {
        setAllUsers(prev => prev.map(u => (u.id === user.id ? user : u)));
      }
      setNexusMode(details.effect);
      setActiveCampaign({ id: 'handshake', message: details.msg });
      setCurrentView('dashboard');
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem('nexus_current_user');
    setCurrentView('landing');
    setNexusMode(NEXusEffectMode.IDLE);
    setActiveCampaign(undefined);
  };

  const handleOpenMemberProfile = (member: User, offerContext?: string) => {
    setViewedMember({
      member,
      offerContext,
      returnView: currentView === 'member-profile' ? (viewedMember?.returnView || 'map') : currentView,
    });
    setCurrentView('member-profile');
  };

  const handleGrantReputation = (targetUserId: string, delta: number) => {
    setAllUsers(prev =>
      prev.map(u =>
        u.id === targetUserId ? { ...u, reputation: (u.reputation ?? 100) + delta } : u
      )
    );
    setCurrentUser(prev =>
      prev && prev.id === targetUserId
        ? { ...prev, reputation: (prev.reputation ?? 100) + delta }
        : prev
    );
  };

  const handleLogin = (credential: string) => {
    const normalizedCred = credential.trim();
    const upperCred = normalizedCred.toUpperCase();
    const lowerCred = normalizedCred.toLowerCase();

    // 1. Check Admin Roster first
    const ROSTER: Record<string, any> = {
      'PIERRE-ARCHITECT-2026': { name: 'Pierre Godin', role: UserRole.SUPERADMIN, tier: ForumTier.HUB_ARCHITECT, effect: NEXusEffectMode.RED_CARPET, msg: 'WELCOME HOME, ARCHITECT.' },
      'TARA-SOVEREIGN-2026': { name: 'Tara Godin', role: UserRole.SUPERADMIN, tier: ForumTier.SOVEREIGN_LEGACY, effect: NEXusEffectMode.RED_CARPET, msg: 'TARA, THE HEART OF THE HUB.' },
      'DANIEL-SUCCESSOR-2026': { name: 'Daniel Godin', role: UserRole.SUPERADMIN, tier: ForumTier.HUB_ARCHITECT, effect: NEXusEffectMode.RED_CARPET, msg: 'DANIEL, MASTER TECH.' }
    };

    if (ROSTER[upperCred]) {
      handleAdminHandshake(upperCred);
      return;
    }

    // 2. Check allUsers list (Handshake Key, Subdomain, or Email)
    const foundUser = allUsers.find(u => 
      (u.handshakeKey && u.handshakeKey.toUpperCase() === upperCred) || 
      (u.subdomain && u.subdomain.toLowerCase() === lowerCred) ||
      (u.email && u.email.toLowerCase() === lowerCred)
    );

    if (foundUser) {
      const joinedUser = autoJoinInvitedUser(foundUser);
      setCurrentUser(joinedUser);
      if (joinedUser.shopId !== foundUser.shopId) {
        setAllUsers(prev => prev.map(u => (u.id === joinedUser.id ? joinedUser : u)));
      }
      setCurrentView('dashboard');
      return;
    }

    // 3. Fallback: If it looks like a subdomain or invited email, create/auto-join session
    if (lowerCred.includes('.momandpopshub.com') || lowerCred.includes('@')) {
      const isEmail = lowerCred.includes('@');
      const nameFromSub = (isEmail ? lowerCred.split('@')[0] : lowerCred.split('-')[0]).toUpperCase();
      const baseUser: User = {
        id: `user-${Date.now()}`,
        name: nameFromSub,
        email: isEmail ? lowerCred : `node@${lowerCred}`,
        role: UserRole.HOBBYIST,
        reputation: 100,
        tier: ForumTier.GREASE_MONKEY,
        subdomain: isEmail ? `${lowerCred.split('@')[0].replace(/[^a-z0-9]/g, '')}.momandpopshub.com` : lowerCred,
        settings: { silentMode: false, persistentOverlay: true, showScanEffect: true, safetySwitchActive: true, tactileMode: false, tvMode: false }
      };
      const joinedUser = autoJoinInvitedUser(baseUser);
      setCurrentUser(joinedUser);
      setAllUsers(prev => [...prev, joinedUser]);
      setCurrentView('dashboard');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-transparent text-white selection:bg-blue-600 overflow-x-hidden">
      {nexusMode !== NEXusEffectMode.IDLE && (
        <NEXusOverlay mode={nexusMode} campaign={activeCampaign} onClose={() => setNexusMode(NEXusEffectMode.IDLE)} />
      )}
        {currentView !== 'landing' && (
          <Navbar 
            user={currentUser} 
            isDemo={false} 
            currentView={currentView} 
            setView={navigateTo} 
            onLogout={handleLogout} 
            tvMode={tvMode} 
            onToggleTv={() => setTvMode(!tvMode)} 
            integrity={true} 
            hasApiKey={hasApiKey}
            onOpenKeyDialog={handleOpenKeyDialog}
            niche={selectedNiche}
          />
        )}
        
        <main className="flex-grow">
          {currentView === 'landing' && (
            <LandingView 
              onInitialize={() => navigateTo('comparison')} 
              onJoin={() => navigateTo('onboarding')}
              onLogin={() => navigateTo('login')}
              onAdminHandshake={handleAdminHandshake}
              onBrowsePublic={(v) => navigateTo(v)}
            />
          )}
          {currentView === 'onboarding' && (
            <OnboardingView 
              initialNiche={pendingNiche}
              initialTier={pendingTier}
              allUsers={allUsers}
              onComplete={(user) => {
                const joinedUser = autoJoinInvitedUser({
                  ...user,
                  referralCode: getOrAssignUserReferralCode(user),
                });
                setCurrentUser(joinedUser);
                setAllUsers(prev => {
                  const filtered = prev.filter(u => {
                    const isSameSubdomain = joinedUser.subdomain && u.subdomain === joinedUser.subdomain;
                    const isSameHandshake = joinedUser.handshakeKey && u.handshakeKey === joinedUser.handshakeKey;
                    return !isSameSubdomain && !isSameHandshake;
                  });
                  return [...filtered, joinedUser];
                });
                setSelectedNiche(joinedUser.niche || NicheType.MECHANICAL);
                setPendingNiche(undefined);
                setPendingTier(undefined);
                navigateTo('dashboard');
              }} 
            />
          )}
          {currentView === 'login' && (
            <LoginView 
              onLogin={handleLogin}
              onBack={() => navigateTo('landing')}
            />
          )}
          {currentView === 'comparison' && (
            <ComparisonView 
              onSelectTier={(tier, niche) => {
                setPendingTier(tier);
                setPendingNiche(niche);
                navigateTo('onboarding');
              }} 
              onAdminHandshake={handleAdminHandshake} 
            />
          )}
          {currentView === 'dashboard' && (
            <DashboardView user={currentUser} setView={navigateTo} verifiedSilos={verifiedSilos} floodedSilos={floodedSilos} meshNodes={meshNodes} isDemo={false} niche={selectedNiche} />
          )}
          {currentView === 'marketplace' && (
            <MarketplaceView
              niche={selectedNiche}
              user={currentUser}
              allUsers={allUsers}
              onSelectMember={handleOpenMemberProfile}
              onNavigate={navigateTo}
              intent={navIntent}
            />
          )}
          {currentView === 'iso' && (
            <ISOView
              user={currentUser}
              allUsers={allUsers}
              onSelectMember={handleOpenMemberProfile}
              onNavigate={navigateTo}
              intent={navIntent}
            />
          )}
          {currentView === 'inbox' && (
            <InboxView
              user={currentUser}
              allUsers={allUsers}
              intent={navIntent}
              onNavigate={navigateTo}
              onSelectMember={handleOpenMemberProfile}
              onGrantReputation={handleGrantReputation}
            />
          )}
          {currentView === 'radar' && (
            <TradeLoopRadarView
              user={currentUser}
              allUsers={allUsers}
              onNavigate={navigateTo}
              onSelectMember={handleOpenMemberProfile}
              onGrantReputation={handleGrantReputation}
            />
          )}
          {currentView === 'macrolab' && <MacroLabView user={currentUser} niche={selectedNiche} onNavigate={navigateTo} />}
          {currentView === 'adstudio' && <AdStudio niche={selectedNiche} intent={navIntent} />}
          {currentView === 'forum' && (
            <ForumView
              user={currentUser}
              niche={selectedNiche}
              allUsers={allUsers}
              onSelectMember={handleOpenMemberProfile}
              onNavigate={navigateTo}
            />
          )}
          {currentView === 'marketing' && <MarketingHub user={currentUser} onMassIngest={ingestFlood} niche={selectedNiche} onNavigate={navigateTo} />}
          {currentView === 'safety' && <SafetyHubView onRespawn={() => setNexusMode(NEXusEffectMode.LOGIC_SYNC)} niche={selectedNiche} />}
          {currentView === 'mompop' && (
            <MomPopHubView
              onNavigate={(v, context) => {
                if (v === 'adstudio' && context) {
                  navigateTo('adstudio', { adPrefill: context });
                } else if (v === 'marketplace' && context) {
                  navigateTo('marketplace', { marketplaceSearch: context });
                } else {
                  navigateTo(v);
                }
              }}
              niche={selectedNiche}
            />
          )}
          {currentView === 'blog' && <BlogView niche={selectedNiche} user={currentUser} onNavigate={navigateTo} />}
          {currentView === 'partners' && <PartnerPortalView niche={selectedNiche} />}
          {currentView === 'mastermind' && (
            <MastermindView
              setView={navigateTo}
              user={currentUser}
              allUsers={allUsers}
              niche={selectedNiche}
              onOpenCompanion={() => setAiCompanionOpenTrigger(prev => prev + 1)}
            />
          )}
          {currentView === 'faq' && (
            <FaqView
              niche={selectedNiche}
              onOpenCompanion={() => setAiCompanionOpenTrigger(prev => prev + 1)}
            />
          )}
          {currentView === 'profile' && (
            <ProfileView 
              user={currentUser} 
              onUpdateUser={(updatedUser) => {
                setCurrentUser(updatedUser);
                setAllUsers(prev => {
                  const exists = prev.some(u => u.id === updatedUser.id);
                  return exists
                    ? prev.map(u => (u.id === updatedUser.id ? updatedUser : u))
                    : [...prev, updatedUser];
                });
              }} 
              isDemo={false} 
              niche={selectedNiche}
              onNavigate={navigateTo}
            />
          )}
          {currentView === 'affiliates' && (
            <AffiliateRewardsView
              user={currentUser}
              allUsers={allUsers}
              onNavigate={navigateTo}
            />
          )}
          {currentView === 'mesh' && (
            <MeshNetworkView
              user={currentUser}
              onNavigate={navigateTo}
              meshNodes={meshNodes}
              onNodesUpdated={setMeshNodes}
              onDiscoverMesh={async (region) => {
                const res = await gemini.scanNeighborMesh(4, region, selectedNiche);
                if (res?.nodes?.length) {
                  setMeshNodes(prev => {
                    const existingIds = new Set(prev.map(n => n.id));
                    const fresh = res.nodes.filter(n => !existingIds.has(n.id));
                    return [...fresh, ...prev];
                  });
                }
              }}
              niche={selectedNiche}
            />
          )}
          {currentView === 'map' && (
            <MemberMapView
              currentUser={currentUser}
              allUsers={allUsers}
              onUpdateUser={(updatedUser) => {
                setCurrentUser(updatedUser);
                setAllUsers(prev => {
                  const exists = prev.some(u => u.id === updatedUser.id);
                  return exists
                    ? prev.map(u => (u.id === updatedUser.id ? updatedUser : u))
                    : [...prev, updatedUser];
                });
              }}
              onNavigate={navigateTo}
              onSelectMember={handleOpenMemberProfile}
            />
          )}
          {currentView === 'member-profile' && viewedMember && (
            <MemberProfileView
              member={viewedMember.member}
              currentUser={currentUser}
              offerContext={viewedMember.offerContext}
              onBack={() => navigateTo(viewedMember.returnView || 'map')}
              onNavigate={navigateTo}
            />
          )}
          {currentView === 'strategy' && currentUser && (
            isOwnerRole(currentUser) ? (
              <StrategicManifoldView user={currentUser} onReturn={() => navigateTo('dashboard')} niche={selectedNiche} />
            ) : (
              <DashboardView user={currentUser} setView={navigateTo} verifiedSilos={verifiedSilos} floodedSilos={floodedSilos} meshNodes={meshNodes} isDemo={false} niche={selectedNiche} />
            )
          )}
          {currentView === 'authority' && (
            <RentalsHubView
              user={currentUser}
              setView={navigateTo}
              niche={selectedNiche}
              verifiedSilos={verifiedSilos}
              onSolderComplete={handleSolderComplete}
              onUpdateSilo={(updated) => setVerifiedSilos(prev => prev.map(s => (s.id === updated.id ? updated : s)))}
              onRemove={removeSilo}
            />
          )}
          {currentView === 'lab' && <NexusLabView setNexusMode={setNexusMode} setActiveCampaign={setActiveCampaign} niche={selectedNiche} />}
          {currentView === 'team' && (
            <TeamManagementView
              user={currentUser}
              niche={selectedNiche}
              onUpdateUser={(updatedUser) => {
                setCurrentUser(updatedUser);
                setAllUsers(prev => {
                  const exists = prev.some(u => u.id === updatedUser.id);
                  return exists
                    ? prev.map(u => (u.id === updatedUser.id ? updatedUser : u))
                    : [...prev, updatedUser];
                });
              }}
              onNavigate={navigateTo}
            />
          )}
          {currentView === 'api' && <ApiImportView niche={selectedNiche} />}
        </main>
  
        {currentUser && <AICompanion user={currentUser} isDemo={false} viewContext={currentView} niche={selectedNiche} openTrigger={aiCompanionOpenTrigger} />}
    </div>
  );
};

export default App;