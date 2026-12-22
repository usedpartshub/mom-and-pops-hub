import React, { useState, useEffect, useCallback } from 'react';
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
import AffiliateRewardsView from './views/AffiliateRewardsView';
import AdStudio from './components/AdStudio';
import AICompanion from './components/AICompanion';
import NEXusOverlay from './components/NEXusOverlay';
import Navbar from './components/Navbar';
import { gemini } from './geminiService';
import { NicheType, NICHES, NavigationIntent } from './types';
import { apiGetMe, apiLogout } from './utils/api';
import { captureReferralCodeFromUrl } from './utils/affiliateEngine';
import { isFeatureEnabled } from './config/features';

type HubView = 'landing' | 'onboarding' | 'login' | 'dashboard' | 'marketplace' | 'iso' | 'inbox' | 'radar' | 'mesh' | 'map' | 'member-profile' | 'macrolab' | 'adstudio' | 'forum' | 'marketing' | 'safety' | 'mompop' | 'blog' | 'comparison' | 'partners' | 'mastermind' | 'faq' | 'profile' | 'strategy' | 'authority' | 'lab' | 'team' | 'api' | 'affiliates';

const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [currentView, setCurrentView] = useState<HubView>('landing');
  const [navIntent, setNavIntent] = useState<NavigationIntent | undefined>(undefined);
  const [aiCompanionOpenTrigger, setAiCompanionOpenTrigger] = useState(0);
  const [viewedMember, setViewedMember] = useState<{ member: User; offerContext?: string; returnView: any } | null>(null);
  const [tvMode, setTvMode] = useState(false);
  const [selectedNiche, setSelectedNiche] = useState<NicheType>(NicheType.MECHANICAL);
  const [pendingTier, setPendingTier] = useState<string | undefined>(undefined);
  const [pendingNiche, setPendingNiche] = useState<NicheType | undefined>(undefined);

  const isAdminRole = (u: User | null) => {
    const roleStr = String(u?.role || '');
    return roleStr === 'admin' || roleStr === 'superadmin' || u?.role === UserRole.SUPERADMIN;
  };

  const navigateTo = (view: HubView, intent?: NavigationIntent) => {
    if (!isFeatureEnabled(view)) {
      setCurrentView('landing');
      return;
    }
    if (view === 'strategy' && !isAdminRole(currentUser)) {
      setNavIntent(undefined);
      setCurrentView(currentUser ? 'dashboard' : 'landing');
      return;
    }
    setNavIntent(intent ? { ...intent, nonce: Date.now() } : undefined);
    setCurrentView(view);
  };

  const handleLogout = async () => {
    try {
      await apiLogout();
    } catch {
      // ignore
    }
    setCurrentUser(null);
    setCurrentView('landing');
  };
  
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

  const handleCloseNexus = useCallback(() => {
    setNexusMode(NEXusEffectMode.IDLE);
    setActiveCampaign(undefined);
  }, []);

  useEffect(() => {
    captureReferralCodeFromUrl();
    apiGetMe()
      .then((res) => {
        if (res.ok && res.user) {
          setCurrentUser(res.user);
        }
      })
      .catch(() => {
        setCurrentUser(null);
      });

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

  useEffect(() => {
    setNexusMode(NEXusEffectMode.IDLE);
    setActiveCampaign(undefined);
  }, [currentView]);

  useEffect(() => {
    document.documentElement.classList.toggle('tactile-overdrive', !!currentUser?.settings?.tactileMode);
  }, [currentUser?.settings?.tactileMode]);

  useEffect(() => {
    localStorage.setItem('nexus_verified_silos', JSON.stringify(verifiedSilos));
    localStorage.setItem('nexus_flooded_silos', JSON.stringify(floodedSilos));
    localStorage.setItem('nexus_mesh_nodes', JSON.stringify(meshNodes));
    localStorage.setItem('nexus_all_users', JSON.stringify(allUsers));
  }, [verifiedSilos, floodedSilos, meshNodes, allUsers]);

  useEffect(() => {
    if (!isFeatureEnabled(currentView)) {
      setCurrentView('landing');
    }
  }, [currentView]);

  const renderCurrentView = () => {
    switch (currentView) {
      case 'landing':
        return (
          <LandingView
            niche={selectedNiche}
            onSelectNiche={setSelectedNiche}
            onNavigate={navigateTo}
            onLoginClick={() => navigateTo('login')}
            onExploreMarketplace={() => navigateTo('marketplace')}
          />
        );
      case 'onboarding':
        return (
          <OnboardingView
            initialTier={pendingTier}
            initialNiche={pendingNiche}
            onComplete={(updatedUser) => {
              setCurrentUser(updatedUser);
              navigateTo('dashboard');
            }}
            onBack={() => navigateTo('landing')}
          />
        );
      case 'login':
        return (
          <LoginView
            onLogin={(user) => {
              setCurrentUser(user);
              navigateTo('dashboard');
            }}
            onBack={() => navigateTo('landing')}
          />
        );
      case 'dashboard':
        return (
          <DashboardView
            user={currentUser}
            isDemo={false}
            niche={selectedNiche}
            allUsers={allUsers}
            setView={navigateTo}
            onNavigate={navigateTo}
            onSelectMember={(member, offerContext) => {
              setViewedMember({ member, offerContext, returnView: 'dashboard' });
              navigateTo('member-profile');
            }}
            onToggleTvMode={() => setTvMode(!tvMode)}
          />
        );
      case 'marketplace':
        return (
          <MarketplaceView
            niche={selectedNiche}
            user={currentUser}
            allUsers={allUsers}
            intent={navIntent}
            setView={navigateTo}
            onNavigate={navigateTo}
            onSelectMember={(member, offerContext) => {
              setViewedMember({ member, offerContext, returnView: 'marketplace' });
              navigateTo('member-profile');
            }}
          />
        );
      case 'iso':
        return (
          <ISOView
            user={currentUser}
            allUsers={allUsers}
            intent={navIntent}
            setView={navigateTo}
            onNavigate={navigateTo}
            onSelectMember={(member, offerContext) => {
              setViewedMember({ member, offerContext, returnView: 'iso' });
              navigateTo('member-profile');
            }}
          />
        );
      case 'inbox':
        return (
          <InboxView
            user={currentUser}
            allUsers={allUsers}
            intent={navIntent}
            setView={navigateTo}
            onNavigate={navigateTo}
            onSelectMember={(member, offerContext) => {
              setViewedMember({ member, offerContext, returnView: 'inbox' });
              navigateTo('member-profile');
            }}
          />
        );
      case 'radar':
        return (
          <TradeLoopRadarView
            user={currentUser}
            allUsers={allUsers}
            onNavigate={navigateTo}
          />
        );
      case 'mesh':
        return (
          <MeshNetworkView
            nodes={meshNodes}
            onUpdateNodes={setMeshNodes}
            onNavigate={navigateTo}
          />
        );
      case 'map':
        return (
          <MemberMapView
            allUsers={allUsers}
            currentUser={currentUser}
            onSelectMember={(member) => {
              setViewedMember({ member, returnView: 'map' });
              navigateTo('member-profile');
            }}
          />
        );
      case 'member-profile':
        return viewedMember ? (
          <MemberProfileView
            member={viewedMember.member}
            currentUser={currentUser}
            offerContext={viewedMember.offerContext}
            onBack={() => navigateTo(viewedMember.returnView || 'map')}
            onNavigate={navigateTo}
          />
        ) : (
          <DashboardView user={currentUser} niche={selectedNiche} allUsers={allUsers} onNavigate={navigateTo} />
        );
      case 'macrolab':
        return <MacroLabView user={currentUser} onNavigate={navigateTo} />;
      case 'adstudio':
        return <AdStudio user={currentUser} onNavigate={navigateTo} />;
      case 'forum':
        return <ForumView user={currentUser} onNavigate={navigateTo} />;
      case 'marketing':
        return <MarketingHub user={currentUser} onNavigate={navigateTo} />;
      case 'safety':
        return <SafetyHubView user={currentUser} onNavigate={navigateTo} />;
      case 'mompop':
        return <MomPopHubView user={currentUser} onNavigate={navigateTo} />;
      case 'blog':
        return <BlogView user={currentUser} onNavigate={navigateTo} />;
      case 'comparison':
        return <ComparisonView user={currentUser} onNavigate={navigateTo} />;
      case 'partners':
        return <PartnerPortalView user={currentUser} onNavigate={navigateTo} />;
      case 'mastermind':
        return isAdminRole(currentUser) ? (
          <MastermindView user={currentUser} onNavigate={navigateTo} />
        ) : (
          <DashboardView user={currentUser} niche={selectedNiche} allUsers={allUsers} onNavigate={navigateTo} />
        );
      case 'faq':
        return <FaqView onNavigate={navigateTo} />;
      case 'profile':
        return (
          <ProfileView
            user={currentUser}
            onUpdateUser={setCurrentUser}
            onLogout={handleLogout}
            onNavigate={navigateTo}
          />
        );
      case 'strategy':
        return isAdminRole(currentUser) ? (
          <StrategicManifoldView user={currentUser} onNavigate={navigateTo} />
        ) : (
          <DashboardView user={currentUser} niche={selectedNiche} allUsers={allUsers} onNavigate={navigateTo} />
        );
      case 'authority':
        return isAdminRole(currentUser) ? (
          <AuthorityManifoldView user={currentUser} onNavigate={navigateTo} />
        ) : (
          <DashboardView user={currentUser} niche={selectedNiche} allUsers={allUsers} onNavigate={navigateTo} />
        );
      case 'lab':
        return isAdminRole(currentUser) ? (
          <NexusLabView user={currentUser} onNavigate={navigateTo} />
        ) : (
          <DashboardView user={currentUser} niche={selectedNiche} allUsers={allUsers} onNavigate={navigateTo} />
        );
      case 'team':
        return <TeamManagementView user={currentUser} onNavigate={navigateTo} />;
      case 'api':
        return <ApiImportView user={currentUser} onNavigate={navigateTo} />;
      case 'affiliates':
        return <AffiliateRewardsView user={currentUser} onNavigate={navigateTo} />;
      default:
        return (
          <LandingView
            niche={selectedNiche}
            onSelectNiche={setSelectedNiche}
            onNavigate={navigateTo}
            onLoginClick={() => navigateTo('login')}
            onExploreMarketplace={() => navigateTo('marketplace')}
          />
        );
    }
  };

  return (
    <div className={`min-h-screen bg-[#050505] text-white flex flex-col font-sans selection:bg-blue-600 selection:text-white ${tvMode ? 'tv-mode-active' : ''}`}>
      <Navbar
        user={currentUser}
        currentUser={currentUser}
        currentView={currentView}
        setView={navigateTo}
        onNavigate={navigateTo}
        onLogout={handleLogout}
        hasApiKey={hasApiKey}
        onOpenKeyDialog={handleOpenKeyDialog}
        niche={selectedNiche}
        selectedNiche={selectedNiche}
      />

      <main className="flex-grow">
        {renderCurrentView()}
      </main>

      {currentView !== 'login' && currentView !== 'onboarding' && (
        <AICompanion
          user={currentUser}
          niche={selectedNiche}
          openTrigger={aiCompanionOpenTrigger}
          onNavigate={navigateTo}
        />
      )}

      {nexusMode !== NEXusEffectMode.IDLE && currentView !== 'login' && currentView !== 'onboarding' && currentView !== 'landing' && (
        <NEXusOverlay mode={nexusMode} campaign={activeCampaign} onClose={handleCloseNexus} />
      )}
    </div>
  );
};

export default App;