
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { ForumTier, ISOOffer, ISORequest, MemberInquiry, NicheType, NICHES, User, UserRole, NavigationIntent } from '../types';
import { motion } from 'motion/react';
import { SAMPLE_MAP_MEMBERS } from '../utils/locationUtils';
import { gemini } from '../geminiService';
import {
  INQUIRIES_STORAGE_KEY,
  ISO_OFFERS_STORAGE_KEY,
  ISO_STORAGE_KEY,
  findMatchingShopsForRequest,
  safeReadCollection,
  safeWriteCollection,
} from '../utils/communityMatch';
import { getContactPermission, scanMessageWithGeminiFlash } from '../utils/trustSecurity';
import { canUserManageShopItem, getPlanAllowance, getUserShop } from '../utils/shopWorkspace';

const MOCK_ISO: ISORequest[] = [
  {
    id: 'iso-1',
    userId: 'u1',
    userName: 'Sarah M.',
    title: 'Need help weeding my garden',
    description: 'Looking for a teenager or student to help clear out the back garden before the spring planting. About 3 hours of work.',
    budget: 'Barter: Fresh Bread or $40',
    deadline: 'Next Weekend',
    niche: NicheType.LABOR,
    region: 'Boissevain',
    status: 'open',
    bids: 3,
    isSurvival: true
  },
  {
    id: 'iso-2',
    userId: 'u2',
    userName: 'Robert K.',
    title: 'Build a custom garden shed',
    description: 'Need a 10x12 shed built on a concrete pad. I have the materials, just need the labor and expertise.',
    budget: '$1,200',
    deadline: 'Next Month',
    niche: NicheType.RENOVATION,
    region: 'Boissevain',
    status: 'open',
    bids: 1,
    isSurvival: false
  },
  {
    id: 'iso-3',
    userId: 'u3',
    userName: 'Local Farmer',
    title: 'ISO: 7.3 Diesel Diagnostic',
    description: 'Truck is running rough, suspect injector issues. Need someone with a scanner who knows these engines.',
    budget: 'Barter: Half a Hog',
    deadline: 'ASAP',
    niche: NicheType.MECHANICAL,
    region: 'Brandon',
    status: 'open',
    bids: 5,
    isSurvival: true
  }
];

interface ISOMacroTemplate {
  id: string;
  label: string;
  niche: NicheType;
  title: string;
  budget: string;
  deadline: string;
  isSurvival: boolean;
  description: string;
}

const ISO_TEMPLATES: ISOMacroTemplate[] = [
  {
    id: 'tpl-diag',
    label: 'Diagnostic & Repair Request',
    niche: NicheType.MECHANICAL,
    title: 'ISO: Equipment / Vehicle Diagnostic',
    budget: '$120 or Barter',
    deadline: 'This Week',
    isSurvival: true,
    description: 'Need an experienced local tech to inspect and troubleshoot equipment/vehicle issue on site or at your shop.'
  },
  {
    id: 'tpl-barter',
    label: 'Barter & Homestead Trade',
    niche: NicheType.LABOR,
    title: 'Barter Swap: Seasonal Hands Needed',
    budget: 'Barter: Farm Goods / Firewood',
    deadline: 'Next Weekend',
    isSurvival: true,
    description: 'Looking for a reliable neighbor for half a day of outdoor setup or cleanup in exchange for local goods or trade.'
  },
  {
    id: 'tpl-reno',
    label: 'Shop & Home Carpentry',
    niche: NicheType.RENOVATION,
    title: 'ISO: Custom Build / Framing Help',
    budget: '$500',
    deadline: 'Within 2 Weeks',
    isSurvival: false,
    description: 'Materials are already staged on site. Seeking a local tradesperson to handle framing, trim, or finish assembly.'
  },
  {
    id: 'tpl-service',
    label: 'Local Yard & Pool Upkeep',
    niche: NicheType.LIFESTYLE,
    title: 'ISO: Seasonal Opening / Maintenance',
    budget: '$150',
    deadline: 'Flexible',
    isSurvival: false,
    description: 'Looking for ongoing seasonal maintenance, inspection, and water/equipment startup assistance in the neighborhood.'
  }
];

const ISOView: React.FC<{
  user: User | null;
  allUsers?: User[];
  onSelectMember?: (member: User, offerContext?: string) => void;
  onNavigate?: (view: any, intent?: NavigationIntent) => void;
  intent?: NavigationIntent;
}> = ({ user, allUsers = [], onSelectMember, onNavigate, intent }) => {
  const userShop = useMemo(() => getUserShop(user), [user?.id, user?.shopId]);
  const allowance = useMemo(() => getPlanAllowance(userShop?.ownerRole || user?.role), [userShop?.ownerRole, user?.role]);
  const [authPrompt, setAuthPrompt] = useState<string | null>(null);
  const [limitNotice, setLimitNotice] = useState<string | null>(null);

  const [requests, setRequests] = useState<ISORequest[]>(() => {
    try {
      const saved = localStorage.getItem(ISO_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return MOCK_ISO;
  });

  const [offers, setOffers] = useState<ISOOffer[]>(() =>
    safeReadCollection<ISOOffer>(ISO_OFFERS_STORAGE_KEY)
  );
  const [inquiries, setInquiries] = useState<MemberInquiry[]>(() =>
    safeReadCollection<MemberInquiry>(INQUIRIES_STORAGE_KEY)
  );

  const [filter, setFilter] = useState<NicheType | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'assigned' | 'completed'>('all');
  const [barterOnly, setBarterOnly] = useState<boolean>(Boolean(intent?.isoBarterOnly));
  const [showPostModal, setShowPostModal] = useState(false);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(intent?.isoFocusId ?? null);
  const [recentMatchAlert, setRecentMatchAlert] = useState<{ requestId: string; title: string; matchCount: number } | null>(null);
  const [postError, setPostError] = useState('');

  // Offer submission draft inside ISO Detail modal
  const [offerTerms, setOfferTerms] = useState('');
  const [offerEta, setOfferEta] = useState('This Week');
  const [offerIsBarter, setOfferIsBarter] = useState(false);
  const [offerNotice, setOfferNotice] = useState<string | null>(null);
  const [pingedShopIds, setPingedShopIds] = useState<Record<string, boolean>>({});

  const [draftTitle, setDraftTitle] = useState('');
  const [draftNiche, setDraftNiche] = useState<NicheType>(user?.niche || NicheType.MECHANICAL);
  const [draftRegion, setDraftRegion] = useState(user?.region || 'Boissevain');
  const [draftBudget, setDraftBudget] = useState('');
  const [draftDeadline, setDraftDeadline] = useState('This Weekend');
  const [draftDescription, setDraftDescription] = useState('');
  const [draftSurvival, setDraftSurvival] = useState(false);

  const [isAnalyzingGaps, setIsAnalyzingGaps] = useState(false);
  const [marketGapsReport, setMarketGapsReport] = useState<string | null>(null);
  const [competitionReport, setCompetitionReport] = useState<{
    region: string;
    nicheLabel: string;
    openRequests: number;
    barterRequests: number;
    nearbyProviders: number;
    matchingProviders: number;
    topProviders: string[];
  } | null>(null);

  const startupSectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(ISO_STORAGE_KEY, JSON.stringify(requests));
    } catch {
      // ignore quota errors
    }
  }, [requests]);

  useEffect(() => {
    safeWriteCollection(ISO_OFFERS_STORAGE_KEY, offers);
  }, [offers]);

  useEffect(() => {
    setBarterOnly(Boolean(intent?.isoBarterOnly));
    if (intent?.isoFocusId) {
      setSelectedRequestId(intent.isoFocusId);
    }
    if (intent?.isoFocusStartup) {
      setTimeout(() => {
        startupSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
    }
  }, [intent?.nonce, intent?.isoFocusId]);

  const resetDraft = () => {
    setDraftTitle('');
    setDraftNiche(user?.niche || NicheType.MECHANICAL);
    setDraftRegion(user?.region || 'Boissevain');
    setDraftBudget('');
    setDraftDeadline('This Weekend');
    setDraftDescription('');
    setDraftSurvival(false);
    setPostError('');
  };

  const openPostModalGuarded = () => {
    if (!user) {
      setAuthPrompt('Sign in or create a Hub account to post a neighborhood job or barter request.');
      return;
    }
    const openOwned = requests.filter(r => {
      if (r.status === 'completed') return false;
      if (userShop) return r.shopId === userShop.id || r.userId === user.id;
      return r.userId === user.id;
    }).length;
    if (openOwned >= allowance.maxOpenRequests) {
      setLimitNotice(
        `Open request limit reached (${openOwned}/${allowance.maxOpenRequests} on ${allowance.planLabel} plan). Close a completed need or upgrade.`
      );
      return;
    }
    resetDraft();
    setShowPostModal(true);
  };

  const applyTemplate = (tpl: ISOMacroTemplate) => {
    if (!user) {
      setShowTemplateModal(false);
      setAuthPrompt('Sign in to publish requests from templates.');
      return;
    }
    setDraftTitle(tpl.title);
    setDraftNiche(tpl.niche);
    setDraftRegion(user?.region || 'Boissevain');
    setDraftBudget(tpl.budget);
    setDraftDeadline(tpl.deadline);
    setDraftDescription(tpl.description);
    setDraftSurvival(tpl.isSurvival);
    setPostError('');
    setShowTemplateModal(false);
    setShowPostModal(true);
  };

  const handlePublishISO = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setShowPostModal(false);
      setAuthPrompt('Sign in to publish a request.');
      return;
    }
    if (!draftTitle.trim() || !draftDescription.trim()) {
      setPostError('Please provide both a request title and description.');
      return;
    }
    const cleanBudget = draftBudget.trim() || (draftSurvival ? 'Barter / Open Offer' : 'Negotiable');
    const newRequest: ISORequest = {
      id: `iso-${Date.now()}`,
      userId: user.id,
      userName: userShop?.name || user.businessName || user.name,
      shopId: userShop?.id || user.shopId,
      shopName: userShop?.name || user.shopName || user.businessName,
      title: draftTitle.trim(),
      description: draftDescription.trim(),
      budget: cleanBudget,
      deadline: draftDeadline.trim() || 'Flexible',
      niche: draftNiche,
      region: draftRegion.trim() || 'Boissevain',
      status: 'open',
      bids: 0,
      isSurvival: draftSurvival || cleanBudget.toLowerCase().includes('barter')
    };

    setRequests(prev => [newRequest, ...prev]);
    const autoMatches = findMatchingShopsForRequest(newRequest, allUsers, 4);
    setRecentMatchAlert({
      requestId: newRequest.id,
      title: newRequest.title,
      matchCount: autoMatches.length,
    });
    setShowPostModal(false);
    resetDraft();
  };

  const handleRemoveRequest = (id: string) => {
    setRequests(prev => prev.filter(r => r.id !== id));
    if (selectedRequestId === id) setSelectedRequestId(null);
  };

  const handleUpdateRequestStatus = (id: string, nextStatus: 'open' | 'completed') => {
    setRequests(prev =>
      prev.map(r =>
        r.id === id
          ? {
              ...r,
              status: nextStatus,
              completedAt: nextStatus === 'completed' ? new Date().toLocaleDateString() : undefined,
            }
          : r
      )
    );
  };

  const handleSubmitOffer = async (e: React.FormEvent, request: ISORequest) => {
    e.preventDefault();
    if (!user) {
      setAuthPrompt('Sign in to send an offer or quote on this neighbor request.');
      return;
    }
    if (!offerTerms.trim()) return;

    const permission = getContactPermission(user);
    if (!permission.allowed) {
      setOfferNotice(
        'Submitting offers or bidding on neighbor jobs requires a Verified Business tier or a Neighbor Sponsor Code to prevent bot spam.'
      );
      return;
    }

    const scan = await scanMessageWithGeminiFlash(offerTerms.trim(), request.title);
    if (scan.riskLevel === 'scam') {
      setOfferNotice('Offer blocked: High-risk payment terms or scam indicators detected by Sentinel.');
      return;
    }

    const newOffer: ISOOffer = {
      id: `offer-${Date.now()}`,
      isoId: request.id,
      isoTitle: request.title,
      requesterId: request.userId,
      requesterName: request.userName,
      providerId: user?.id || `guest-${Date.now()}`,
      providerName: user?.name || 'Local Member',
      providerBusiness: user?.businessName,
      offerTerms: offerTerms.trim(),
      eta: offerEta.trim() || 'Flexible',
      isBarter: offerIsBarter || Boolean(request.isSurvival),
      status: 'pending',
      createdAt: new Date().toLocaleString(),
    };

    const nextOffers = [newOffer, ...offers];
    setOffers(nextOffers);
    safeWriteCollection(ISO_OFFERS_STORAGE_KEY, nextOffers);

    setRequests(prev =>
      prev.map(r => (r.id === request.id ? { ...r, bids: (r.bids || 0) + 1 } : r))
    );
    window.dispatchEvent(new Event('nexus:inbox-updated'));
    setOfferTerms('');
    setOfferNotice('Offer submitted! Scanned by Gemini Flash Sentinel and delivered to the neighbor.');
    setTimeout(() => setOfferNotice(null), 4000);
  };

  const handleAcceptOfferInModal = (offer: ISOOffer) => {
    const nextOffers = offers.map(item => {
      if (item.id === offer.id) return { ...item, status: 'accepted' as const };
      if (item.isoId === offer.isoId && item.status === 'pending') {
        return { ...item, status: 'declined' as const };
      }
      return item;
    });
    setOffers(nextOffers);
    safeWriteCollection(ISO_OFFERS_STORAGE_KEY, nextOffers);

    setRequests(prev =>
      prev.map(r =>
        r.id === offer.isoId
          ? {
              ...r,
              status: 'assigned',
              acceptedOfferId: offer.id,
              assignedProviderId: offer.providerId,
              assignedProviderName: offer.providerBusiness || offer.providerName,
            }
          : r
      )
    );
    window.dispatchEvent(new Event('nexus:inbox-updated'));
    setOfferNotice(`Assigned to ${offer.providerBusiness || offer.providerName}! Finalize & vouch in Shop Inbox when complete.`);
  };

  const handlePingMatchedShop = (shop: User, request: ISORequest) => {
    if (!user) {
      setAuthPrompt('Sign in to ping matched local shops.');
      return;
    }
    const permission = getContactPermission(user);
    if (!permission.allowed) {
      setOfferNotice(
        'Cold-pinging local shops is reserved for Verified Businesses and Sponsored Neighbors to keep community shops spam-free.'
      );
      return;
    }

    const shopKey = `${request.id}:${shop.id}`;
    if (pingedShopIds[shopKey]) return;

    const newInquiry: MemberInquiry = {
      id: `inq-${Date.now()}-${shop.id}`,
      recipientId: shop.id,
      recipientName: shop.businessName || shop.name,
      senderId: user?.id,
      senderName: user?.businessName || user?.name || 'Neighbor Member',
      senderEmail: user?.email || 'member@momandpopshub.com',
      subject: `Local Need Match: ${request.title}`,
      message: `Hi ${shop.name}, "${request.title}" (${request.budget} • ${request.region}) was matched to your shop profile. Details: ${request.description}`,
      offerContext: request.title,
      isoId: request.id,
      status: 'unread',
      createdAt: new Date().toLocaleString(),
    };

    const updated = [newInquiry, ...inquiries];
    setInquiries(updated);
    safeWriteCollection(INQUIRIES_STORAGE_KEY, updated);
    setPingedShopIds(prev => ({ ...prev, [shopKey]: true }));
    window.dispatchEvent(new Event('nexus:inbox-updated'));
    setOfferNotice(`Pinged ${shop.businessName || shop.name} in their Shop Inbox.`);
  };

  const handleViewMarketGaps = async () => {
    setIsAnalyzingGaps(true);
    setCompetitionReport(null);
    const targetRegion = user?.region || 'Boissevain';
    const targetNiche = filter === 'all' ? (user?.niche || NicheType.LABOR) : filter;
    try {
      const report = await gemini.detectMarketGaps(targetRegion, targetNiche);
      setMarketGapsReport(report);
    } catch {
      setMarketGapsReport('Unable to run gap scan right now. Check local connectivity and try again.');
    } finally {
      setIsAnalyzingGaps(false);
    }
  };

  const handleAnalyzeCompetition = () => {
    setMarketGapsReport(null);
    const targetRegion = user?.region || 'Boissevain';
    const targetNiche = filter === 'all' ? (user?.niche || NicheType.MECHANICAL) : filter;
    const pool = [...allUsers, ...SAMPLE_MAP_MEMBERS];
    const uniqueProviders = Array.from(new Map(pool.map(m => [m.id, m])).values());
    const visibleProviders = uniqueProviders.filter(m => m.showOnMap || m.serviceOffering || m.businessName);
    const matching = visibleProviders.filter(m => m.niche === targetNiche);
    const openReqs = requests.filter(r => r.status === 'open');
    const barterReqs = openReqs.filter(r => r.isSurvival || r.budget.toLowerCase().includes('barter'));

    setCompetitionReport({
      region: targetRegion,
      nicheLabel: NICHES[targetNiche].label,
      openRequests: openReqs.length,
      barterRequests: barterReqs.length,
      nearbyProviders: visibleProviders.length,
      matchingProviders: matching.length,
      topProviders: matching.slice(0, 4).map(m => m.businessName || m.name)
    });
  };

  const filteredRequests = requests.filter(r => {
    const matchesNiche = filter === 'all' || r.niche === filter;
    const isBarterItem = Boolean(r.isSurvival) || r.budget.toLowerCase().includes('barter');
    const matchesBarter = !barterOnly || isBarterItem;
    const matchesStatus = statusFilter === 'all' || r.status === statusFilter;
    return matchesNiche && matchesBarter && matchesStatus;
  });

  const activeRequest = selectedRequestId
    ? requests.find(r => r.id === selectedRequestId) || null
    : null;
  const activeRequestMatches = activeRequest
    ? findMatchingShopsForRequest(activeRequest, allUsers, 4)
    : [];
  const activeRequestOffers = activeRequest
    ? offers.filter(o => o.isoId === activeRequest.id)
    : [];

  const openMemberForRequest = (request: ISORequest) => {
    if (!onSelectMember) return;
    const pool = [...allUsers, ...SAMPLE_MAP_MEMBERS];
    const matched =
      pool.find((u) => u.id === request.userId || u.name.toLowerCase() === request.userName.toLowerCase()) ||
      ({
        id: request.userId,
        name: request.userName,
        email: `${request.userName.toLowerCase().replace(/[^a-z0-9]/g, '')}@momandpopshub.com`,
        role: UserRole.HOBBYIST,
        reputation: 150,
        tier: ForumTier.GREASE_MONKEY,
        niche: request.niche,
        region: request.region,
        businessName: `${request.userName} (${request.region})`,
        serviceOffering: request.title,
        bio: request.description,
        showOnMap: false,
      } as User);

    onSelectMember(matched, request.title);
  };

  const openCount = requests.filter(r => r.status === 'open').length;

  return (
    <div className="p-6 space-y-8 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <h2 className="text-4xl font-orbitron font-black text-white uppercase tracking-tighter">
            IN SEARCH <span className="text-blue-600">OF</span>
          </h2>
          <p className="text-slate-500 font-orbitron text-[10px] uppercase tracking-widest mt-2">
            The neighborhood job board. Barter, build, and survive together.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button 
            onClick={openPostModalGuarded}
            className="bg-blue-600 hover:bg-blue-500 text-white px-8 py-4 rounded-2xl font-orbitron font-black text-xs uppercase tracking-widest transition-all shadow-lg shadow-blue-900/20 whitespace-nowrap"
          >
            Post Job Offer
          </button>
          <button 
            onClick={() => {
              if (!user) {
                setAuthPrompt('Sign in to launch a job request from a macro template.');
                return;
              }
              setShowTemplateModal(true);
            }}
            className="bg-white/5 hover:bg-white/10 text-white px-8 py-4 rounded-2xl font-orbitron font-black text-xs uppercase tracking-widest transition-all border border-white/10 whitespace-nowrap"
          >
            Use Macro Template
          </button>
        </div>
      </div>

      {limitNotice && (
        <div className="bg-amber-600/15 border border-amber-500/40 rounded-2xl px-5 py-3.5 text-xs text-amber-200 flex items-center justify-between gap-3">
          <span><i className="fas fa-circle-info mr-2"></i>{limitNotice}</span>
          <button type="button" onClick={() => setLimitNotice(null)} className="hover:text-white">
            <i className="fas fa-times"></i>
          </button>
        </div>
      )}

      {recentMatchAlert && (
        <div className="bg-emerald-600/15 border border-emerald-500/40 rounded-3xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[10px] font-orbitron font-black uppercase tracking-widest text-emerald-400">
              Need Published • Auto-Match Ready
            </div>
            <p className="text-xs text-slate-200">
              <strong>{recentMatchAlert.title}</strong> matched <strong>{recentMatchAlert.matchCount}</strong> nearby shop{recentMatchAlert.matchCount === 1 ? '' : 's'} by trade & region.
            </p>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSelectedRequestId(recentMatchAlert.requestId);
                setOfferNotice(null);
              }}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest"
            >
              View Matches & Ping
            </button>
            <button
              type="button"
              onClick={() => setRecentMatchAlert(null)}
              className="px-3 py-2 rounded-xl bg-white/5 text-slate-400 hover:text-white text-xs"
            >
              <i className="fas fa-times"></i>
            </button>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'open', 'assigned', 'completed'] as const).map(st => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-4 py-1.5 rounded-xl text-[10px] font-orbitron uppercase tracking-widest border transition-all ${
                statusFilter === st
                  ? 'bg-cyan-600/20 border-cyan-400 text-cyan-200'
                  : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              {st === 'all' ? 'All Statuses' : st === 'assigned' ? 'In Progress' : st}
            </button>
          ))}
        </div>

        <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide">
          <button 
            onClick={() => {
              setFilter('all');
              setBarterOnly(false);
            }}
            className={`px-6 py-2 rounded-full text-[10px] font-orbitron uppercase tracking-widest border transition-all whitespace-nowrap ${filter === 'all' && !barterOnly ? 'bg-blue-600 border-blue-500 text-white' : 'bg-white/5 border-white/10 text-slate-500 hover:text-white'}`}
          >
            All Signals
          </button>
          <button 
            onClick={() => setBarterOnly(prev => !prev)}
            className={`px-6 py-2 rounded-full text-[10px] font-orbitron uppercase tracking-widest border transition-all whitespace-nowrap ${barterOnly ? 'bg-emerald-600 border-emerald-400 text-white shadow-lg shadow-emerald-900/30' : 'border-emerald-500/30 bg-emerald-600/10 text-emerald-400 hover:bg-emerald-600/20'}`}
          >
            Barter Only
          </button>
          {Object.values(NICHES).map(niche => (
            <button 
              key={niche.id}
              onClick={() => setFilter(niche.id)}
              className={`px-6 py-2 rounded-full text-[10px] font-orbitron uppercase tracking-widest border transition-all whitespace-nowrap ${filter === niche.id ? 'bg-blue-600 border-blue-500 text-white' : 'bg-white/5 border-white/10 text-slate-500 hover:text-white'}`}
            >
              {niche.label}
            </button>
          ))}
        </div>
      </div>

      {/* ISO Feed */}
      {filteredRequests.length === 0 ? (
        <div className="bg-[#0a0a0c] border border-white/10 rounded-[32px] p-12 text-center space-y-5">
          <i className="fas fa-magnifying-glass text-4xl text-slate-700"></i>
          <div className="space-y-2">
            <h3 className="text-xl font-orbitron font-black text-white uppercase">No Matching Requests</h3>
            <p className="text-slate-400 text-sm">Try switching categories or post a new request for neighbors to see.</p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              onClick={() => {
                setFilter('all');
                setBarterOnly(false);
              }}
              className="bg-white/5 hover:bg-white/10 border border-white/10 text-white px-6 py-3 rounded-xl font-orbitron text-[10px] font-black uppercase tracking-widest transition-all"
            >
              Show All Signals
            </button>
            <button
              onClick={openPostModalGuarded}
              className="bg-blue-600 hover:bg-blue-500 text-white px-6 py-3 rounded-xl font-orbitron text-[10px] font-black uppercase tracking-widest transition-all"
            >
              Post Job Offer
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredRequests.map(request => {
            const matchedCount = findMatchingShopsForRequest(request, allUsers, 4).length;
            const liveOffersCount = offers.filter(o => o.isoId === request.id).length;
            const displayBids = Math.max(request.bids, liveOffersCount);
            const canManage = canUserManageShopItem(user, request.userId, request.shopId);
            return (
              <motion.div 
                key={request.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                onClick={() => {
                  setSelectedRequestId(request.id);
                  setOfferNotice(null);
                  setOfferIsBarter(Boolean(request.isSurvival));
                }}
                className="bg-[#0a0a0c] border border-white/5 rounded-[32px] p-8 pt-12 space-y-6 hover:border-blue-500/40 transition-all group relative overflow-hidden cursor-pointer flex flex-col justify-between"
              >
                {request.isSurvival && (
                  <div className="absolute top-0 right-0 bg-emerald-600/20 text-emerald-500 text-[8px] font-orbitron font-black px-4 py-2 rounded-bl-2xl uppercase tracking-widest border-l border-b border-emerald-500/20">
                    Survival / Barter
                  </div>
                )}
                <div className={`absolute top-0 left-0 text-[8px] font-orbitron font-black px-4 py-2 rounded-br-2xl uppercase tracking-widest border-r border-b ${
                  request.status === 'completed'
                    ? 'bg-emerald-600/20 text-emerald-300 border-emerald-500/30'
                    : request.status === 'assigned'
                    ? 'bg-cyan-600/20 text-cyan-300 border-cyan-500/30'
                    : 'bg-blue-600/20 text-blue-400 border-blue-500/20'
                }`}>
                  {request.status === 'assigned'
                    ? `Assigned: ${request.assignedProviderName || 'Shop'}`
                    : request.status === 'completed'
                    ? 'Completed'
                    : `${matchedCount} Matched Shops`}
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-blue-600/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0">
                        <i className={NICHES[request.niche].icon}></i>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] font-orbitron font-black text-slate-500 uppercase tracking-widest truncate">
                          {NICHES[request.niche].label}
                          {request.shopName ? ` · ${request.shopName}` : ''}
                        </div>
                        <div className="text-xs font-bold text-white group-hover:text-blue-400 transition-colors truncate">{request.userName} • {request.region}</div>
                      </div>
                    </div>
                    {canManage && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleUpdateRequestStatus(request.id, request.status === 'completed' ? 'open' : 'completed');
                          }}
                          title={request.status === 'completed' ? 'Reopen request' : 'Mark request closed'}
                          className="w-9 h-9 rounded-xl bg-emerald-600/10 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-600 hover:text-white transition-all flex items-center justify-center"
                        >
                          <i className={`fas ${request.status === 'completed' ? 'fa-rotate-left' : 'fa-check'} text-xs`}></i>
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveRequest(request.id);
                          }}
                          title="Remove request"
                          className="w-9 h-9 rounded-xl bg-red-600/10 border border-red-500/20 text-red-400 hover:bg-red-600 hover:text-white transition-all flex items-center justify-center"
                        >
                          <i className="fas fa-trash text-xs"></i>
                        </button>
                      </div>
                    )}
                  </div>

                  <h3 className="text-xl font-orbitron font-black text-white uppercase leading-tight group-hover:text-blue-400 transition-colors">
                    {request.title}
                  </h3>
                  
                  <p className="text-slate-400 text-sm leading-relaxed line-clamp-3">
                    {request.description}
                  </p>
                </div>

                <div className="pt-6 border-t border-white/5 space-y-4">
                  <div className="flex justify-between items-center">
                    <div className="space-y-1">
                      <div className="text-[8px] font-orbitron text-slate-500 uppercase tracking-widest">Budget / Barter</div>
                      <div className="text-sm font-orbitron font-black text-emerald-400">{request.budget}</div>
                    </div>
                    <div className="text-right space-y-1">
                      <div className="text-[8px] font-orbitron text-slate-500 uppercase tracking-widest">Deadline</div>
                      <div className="text-sm font-orbitron font-black text-white">{request.deadline}</div>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedRequestId(request.id);
                        setOfferNotice(null);
                        setOfferIsBarter(Boolean(request.isSurvival));
                      }}
                      className="flex-grow bg-white/5 hover:bg-blue-600 text-white py-4 rounded-2xl text-[10px] font-orbitron font-black uppercase tracking-widest transition-all"
                    >
                      Offer / Match ({displayBids} Bids)
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openMemberForRequest(request);
                      }}
                      title="Open Member Profile"
                      className="w-14 bg-white/5 hover:bg-blue-600 text-slate-400 hover:text-white py-4 rounded-2xl transition-all"
                    >
                      <i className="fas fa-user"></i>
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Startup Opportunity Detection Widget */}
      <div
        ref={startupSectionRef}
        className={`bg-gradient-to-br from-blue-900/20 to-purple-900/20 border rounded-[40px] p-10 md:p-16 relative overflow-hidden transition-all duration-500 ${
          intent?.isoFocusStartup ? 'border-emerald-400/60 shadow-[0_0_40px_rgba(16,185,129,0.15)]' : 'border-blue-500/30'
        }`}
      >
        <div className="absolute top-0 right-0 w-96 h-96 bg-blue-600/10 rounded-full blur-[100px] -z-10"></div>
        <div className="max-w-4xl space-y-8">
          <div className="space-y-4">
            <h3 className="text-3xl md:text-5xl font-orbitron font-black text-white uppercase tracking-tighter">
              Startup <span className="text-emerald-400">Opportunity</span> Detection
            </h3>
            <p className="text-slate-400 text-lg italic leading-relaxed">
              "Tracking {openCount} active neighbor requests in {user?.region || 'your region'} across {user?.niche ? NICHES[user.niche].label : 'all trades'}. Use live gap detection or inspect local supply below."
            </p>
          </div>
          <div className="flex flex-wrap gap-4">
            <button
              onClick={handleViewMarketGaps}
              disabled={isAnalyzingGaps}
              className="bg-emerald-600 hover:bg-emerald-500 text-white px-10 py-5 rounded-2xl font-orbitron font-black text-xs uppercase tracking-widest transition-all shadow-xl shadow-emerald-900/20 flex items-center gap-3 disabled:opacity-60"
            >
              {isAnalyzingGaps ? <i className="fas fa-sync fa-spin"></i> : <i className="fas fa-radar"></i>}
              {isAnalyzingGaps ? 'Scanning Gaps...' : 'View Market Gaps'}
            </button>
            <button
              onClick={handleAnalyzeCompetition}
              className="bg-white/5 hover:bg-white/10 text-white px-10 py-5 rounded-2xl font-orbitron font-black text-xs uppercase tracking-widest transition-all border border-white/10"
            >
              Analyze Competition
            </button>
          </div>

          {marketGapsReport && (
            <div className="bg-black/60 border border-emerald-500/30 rounded-3xl p-8 space-y-4 animate-in fade-in">
              <div className="flex items-center justify-between gap-4">
                <span className="text-[10px] font-orbitron font-black uppercase tracking-widest text-emerald-400">
                  Local Service Gap Report
                </span>
                <button
                  onClick={() => setMarketGapsReport(null)}
                  className="text-slate-500 hover:text-white text-xs"
                >
                  Close
                </button>
              </div>
              <div className="text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
                {marketGapsReport}
              </div>
            </div>
          )}

          {competitionReport && (
            <div className="bg-black/60 border border-blue-500/30 rounded-3xl p-8 space-y-6 animate-in fade-in">
              <div className="flex items-center justify-between gap-4">
                <span className="text-[10px] font-orbitron font-black uppercase tracking-widest text-blue-400">
                  Competition Snapshot • {competitionReport.region} ({competitionReport.nicheLabel})
                </span>
                <button
                  onClick={() => setCompetitionReport(null)}
                  className="text-slate-500 hover:text-white text-xs"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 tabular-nums">
                <div className="bg-white/5 rounded-2xl p-4 border border-white/5">
                  <div className="text-[9px] font-orbitron uppercase tracking-widest text-slate-500">Open Demand</div>
                  <div className="text-2xl font-black text-white mt-1">{competitionReport.openRequests}</div>
                </div>
                <div className="bg-white/5 rounded-2xl p-4 border border-white/5">
                  <div className="text-[9px] font-orbitron uppercase tracking-widest text-slate-500">Barter Offers</div>
                  <div className="text-2xl font-black text-emerald-400 mt-1">{competitionReport.barterRequests}</div>
                </div>
                <div className="bg-white/5 rounded-2xl p-4 border border-white/5">
                  <div className="text-[9px] font-orbitron uppercase tracking-widest text-slate-500">Map Providers</div>
                  <div className="text-2xl font-black text-cyan-400 mt-1">{competitionReport.nearbyProviders}</div>
                </div>
                <div className="bg-white/5 rounded-2xl p-4 border border-white/5">
                  <div className="text-[9px] font-orbitron uppercase tracking-widest text-slate-500">Same Category</div>
                  <div className="text-2xl font-black text-amber-400 mt-1">{competitionReport.matchingProviders}</div>
                </div>
              </div>
              <div className="text-xs text-slate-300 leading-relaxed">
                {competitionReport.topProviders.length > 0 ? (
                  <span>Active providers listed in this category: <strong>{competitionReport.topProviders.join(', ')}</strong>.</span>
                ) : (
                  <span>No direct competitors listed in {competitionReport.nicheLabel} yet—high opening for a new neighborhood offer.</span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Post Job Offer Modal */}
      {showPostModal && (
        <div className="fixed inset-0 z-[2000] bg-black/90 backdrop-blur-xl flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#0a0a0c] border border-blue-500/30 rounded-[36px] w-full max-w-2xl p-8 md:p-10 space-y-6 my-auto shadow-2xl animate-in zoom-in-95">
            <div className="flex justify-between items-start gap-4">
              <div>
                <h3 className="text-2xl font-orbitron font-black text-white uppercase tracking-tight">
                  Post Job <span className="text-blue-500">Offer</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Publish a neighborhood request or barter offer so nearby members can reply.
                </p>
              </div>
              <button
                onClick={() => setShowPostModal(false)}
                className="w-11 h-11 rounded-full bg-white/5 border border-white/10 text-slate-400 hover:text-white flex items-center justify-center"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            {postError && (
              <div className="bg-red-950/40 border border-red-500/40 text-red-300 text-xs px-4 py-3 rounded-xl">
                {postError}
              </div>
            )}

            <form onSubmit={handlePublishISO} className="space-y-5">
              <div className="space-y-2">
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">
                  Request Title
                </label>
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="e.g. Need help troubleshooting tractor hydraulics"
                  className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-3.5 text-sm text-white outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">
                    Category
                  </label>
                  <select
                    value={draftNiche}
                    onChange={(e) => setDraftNiche(e.target.value as NicheType)}
                    className="w-full bg-slate-900 border border-white/10 rounded-2xl px-4 py-3.5 text-sm text-white outline-none focus:border-blue-500"
                  >
                    {Object.values(NICHES).map(n => (
                      <option key={n.id} value={n.id}>{n.label}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">
                    Region / Town
                  </label>
                  <input
                    type="text"
                    value={draftRegion}
                    onChange={(e) => setDraftRegion(e.target.value)}
                    placeholder="Boissevain"
                    className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-3.5 text-sm text-white outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">
                    Budget or Barter Offer
                  </label>
                  <input
                    type="text"
                    value={draftBudget}
                    onChange={(e) => setDraftBudget(e.target.value)}
                    placeholder="e.g. $150 or Barter: Fresh Eggs"
                    className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-3.5 text-sm text-white outline-none focus:border-blue-500"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">
                    Target Timing
                  </label>
                  <input
                    type="text"
                    value={draftDeadline}
                    onChange={(e) => setDraftDeadline(e.target.value)}
                    placeholder="e.g. ASAP or Next Weekend"
                    className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-3.5 text-sm text-white outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">
                  Details
                </label>
                <textarea
                  rows={4}
                  value={draftDescription}
                  onChange={(e) => setDraftDescription(e.target.value)}
                  placeholder="Describe the work, tools available, or trade items you are offering..."
                  className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-3.5 text-sm text-white outline-none focus:border-blue-500 resize-none"
                />
              </div>

              <label className="flex items-center gap-3 cursor-pointer select-none bg-emerald-600/10 border border-emerald-500/20 rounded-2xl px-5 py-3.5">
                <input
                  type="checkbox"
                  checked={draftSurvival}
                  onChange={(e) => setDraftSurvival(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500"
                />
                <span className="text-xs text-emerald-300 font-medium">
                  Mark as Barter / Survival Trade Friendly
                </span>
              </label>

              <div className="flex flex-wrap justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPostModal(false)}
                  className="px-6 py-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-orbitron text-[10px] font-black uppercase tracking-widest"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-8 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest shadow-lg shadow-blue-900/30"
                >
                  Publish Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Macro Template Picker Modal */}
      {showTemplateModal && (
        <div className="fixed inset-0 z-[2000] bg-black/90 backdrop-blur-xl flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#0a0a0c] border border-white/10 rounded-[36px] w-full max-w-3xl p-8 md:p-10 space-y-6 my-auto shadow-2xl animate-in zoom-in-95">
            <div className="flex justify-between items-start gap-4">
              <div>
                <h3 className="text-2xl font-orbitron font-black text-white uppercase tracking-tight">
                  Choose a Job <span className="text-blue-500">Template</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Pick a ready-made request template to prefill the Post Job Offer form.
                </p>
              </div>
              <button
                onClick={() => setShowTemplateModal(false)}
                className="w-11 h-11 rounded-full bg-white/5 border border-white/10 text-slate-400 hover:text-white flex items-center justify-center"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {ISO_TEMPLATES.map(tpl => (
                <button
                  key={tpl.id}
                  onClick={() => applyTemplate(tpl)}
                  className="text-left p-6 rounded-3xl bg-white/5 border border-white/10 hover:border-blue-500/50 hover:bg-blue-600/10 transition-all space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-orbitron font-black uppercase tracking-widest text-blue-400">
                      {NICHES[tpl.niche].label}
                    </span>
                    <span className="text-[10px] font-mono text-emerald-400">{tpl.budget}</span>
                  </div>
                  <div className="text-base font-bold text-white">{tpl.label}</div>
                  <p className="text-xs text-slate-400 leading-relaxed">{tpl.description}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {/* ISO Detail, Auto-Matched Shops & Live Offer Modal */}
      {activeRequest && (
        <div className="fixed inset-0 z-[2000] bg-black/90 backdrop-blur-xl flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#0a0a0c] border border-blue-500/30 rounded-[36px] w-full max-w-4xl p-7 md:p-10 space-y-7 my-auto shadow-2xl animate-in zoom-in-95">
            <div className="flex justify-between items-start gap-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-orbitron font-black uppercase tracking-widest px-3 py-1 rounded-full bg-blue-600/20 border border-blue-500/30 text-blue-300">
                    {NICHES[activeRequest.niche].label}
                  </span>
                  <span className={`text-[10px] font-orbitron font-black uppercase tracking-widest px-3 py-1 rounded-full border ${
                    activeRequest.status === 'completed'
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : activeRequest.status === 'assigned'
                      ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                      : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  }`}>
                    {activeRequest.status === 'assigned'
                      ? `Assigned: ${activeRequest.assignedProviderName || 'Shop'}`
                      : activeRequest.status}
                  </span>
                </div>
                <h3 className="text-2xl md:text-3xl font-orbitron font-black text-white uppercase tracking-tight">
                  {activeRequest.title}
                </h3>
                <p className="text-xs text-slate-400">
                  Posted by <strong className="text-white">{activeRequest.userName}</strong> • {activeRequest.region} • Offer: <strong className="text-emerald-400">{activeRequest.budget}</strong> • Target: {activeRequest.deadline}
                </p>
              </div>
              <button
                onClick={() => setSelectedRequestId(null)}
                className="w-11 h-11 rounded-full bg-white/5 border border-white/10 text-slate-400 hover:text-white flex items-center justify-center shrink-0"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            <div className="p-5 rounded-2xl bg-black/50 border border-white/10 text-sm text-slate-200 leading-relaxed">
              {activeRequest.description}
            </div>

            {offerNotice && (
              <div className="p-4 rounded-2xl bg-emerald-600/15 border border-emerald-500/40 text-emerald-300 text-xs flex flex-wrap items-center justify-between gap-3">
                <span><i className="fas fa-check-circle mr-2"></i>{offerNotice}</span>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRequestId(null);
                      onNavigate('inbox', { inboxTab: 'offers' });
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-orbitron text-[9px] font-black uppercase tracking-widest"
                  >
                    Open Shop Inbox
                  </button>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Auto-Matched Nearby Shops */}
              <div className="bg-slate-900/50 border border-white/10 rounded-3xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-orbitron font-black uppercase tracking-widest text-cyan-400">
                    <i className="fas fa-radar mr-2"></i>Matched Local Shops ({activeRequestMatches.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRequestId(null);
                      openMemberForRequest(activeRequest);
                    }}
                    className="text-[10px] font-orbitron text-slate-400 hover:text-white uppercase"
                  >
                    Requester Profile →
                  </button>
                </div>

                {activeRequestMatches.length === 0 ? (
                  <p className="text-xs text-slate-400 leading-relaxed">
                    No direct specialty matches in this town yet—any neighbor can still submit an offer on the right.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {activeRequestMatches.map(match => {
                      const alreadyPinged = Boolean(pingedShopIds[`${activeRequest.id}:${match.member.id}`]);
                      return (
                        <div key={match.member.id} className="p-4 rounded-2xl bg-black/50 border border-white/5 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-sm font-bold text-white">
                                {match.member.businessName || match.member.name}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {match.member.region || 'Local'} • Rep {match.member.reputation}
                              </div>
                            </div>
                            <span className="text-[9px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded-lg border border-emerald-500/20">
                              {match.score} match
                            </span>
                          </div>
                          {match.member.serviceOffering && (
                            <p className="text-xs text-slate-300 line-clamp-2">{match.member.serviceOffering}</p>
                          )}
                          <div className="flex flex-wrap gap-1.5">
                            {match.reasons.map(reason => (
                              <span key={reason} className="text-[9px] font-orbitron uppercase px-2 py-0.5 rounded bg-blue-500/10 text-blue-300 border border-blue-500/20">
                                {reason}
                              </span>
                            ))}
                          </div>
                          <div className="flex gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => handlePingMatchedShop(match.member, activeRequest)}
                              disabled={alreadyPinged}
                              className={`flex-1 py-2 rounded-xl font-orbitron text-[9px] font-black uppercase tracking-widest transition-all ${
                                alreadyPinged
                                  ? 'bg-emerald-600/20 border border-emerald-500/30 text-emerald-300'
                                  : 'bg-cyan-600 hover:bg-cyan-500 text-white'
                              }`}
                            >
                              {alreadyPinged ? 'Pinged in Inbox' : 'Ping Shop'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedRequestId(null);
                                onSelectMember?.(match.member, activeRequest.title);
                              }}
                              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[9px] font-orbitron text-slate-300 uppercase"
                            >
                              Profile
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Offers Submitted + Submit Offer Form */}
              <div className="space-y-4">
                <div className="bg-slate-900/50 border border-white/10 rounded-3xl p-5 space-y-4">
                  <h4 className="text-xs font-orbitron font-black uppercase tracking-widest text-emerald-400">
                    <i className="fas fa-handshake mr-2"></i>Submitted Offers ({activeRequestOffers.length})
                  </h4>

                  {activeRequestOffers.length === 0 ? (
                    <p className="text-xs text-slate-400">No offers yet. Be the first local shop or neighbor to pitch in.</p>
                  ) : (
                    <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                      {activeRequestOffers.map(offer => {
                        const isOwner = canUserManageShopItem(user, activeRequest.userId, activeRequest.shopId);
                        return (
                          <div key={offer.id} className="p-3.5 rounded-2xl bg-black/50 border border-white/5 space-y-2">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-white">{offer.providerBusiness || offer.providerName}</span>
                              <span className={`text-[9px] font-orbitron uppercase px-2 py-0.5 rounded-full border ${
                                offer.status === 'accepted'
                                  ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300'
                                  : offer.status === 'completed'
                                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                  : offer.status === 'declined'
                                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                                  : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                              }`}>
                                {offer.status}
                              </span>
                            </div>
                            <p className="text-xs text-slate-300">{offer.offerTerms}</p>
                            <div className="flex items-center justify-between text-[10px] text-slate-400">
                              <span>ETA: {offer.eta}{offer.isBarter ? ' • Barter OK' : ''}</span>
                              {isOwner && offer.status === 'pending' && (
                                <button
                                  type="button"
                                  onClick={() => handleAcceptOfferInModal(offer)}
                                  className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-orbitron text-[9px] font-black uppercase"
                                >
                                  Accept Offer
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {activeRequest.status === 'open' && (
                  <form onSubmit={(e) => handleSubmitOffer(e, activeRequest)} className="bg-slate-900/50 border border-blue-500/20 rounded-3xl p-5 space-y-3">
                    <h4 className="text-xs font-orbitron font-black uppercase tracking-widest text-blue-400">
                      Send Your Offer / Availability
                    </h4>
                    <textarea
                      rows={3}
                      required
                      value={offerTerms}
                      onChange={(e) => setOfferTerms(e.target.value)}
                      placeholder="What can you do, bring, or trade? Include price or barter terms..."
                      className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white outline-none focus:border-blue-500 resize-none"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={offerEta}
                        onChange={(e) => setOfferEta(e.target.value)}
                        placeholder="Availability (e.g. Tomorrow AM)"
                        className="bg-black/50 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none focus:border-blue-500"
                      />
                      <label className="flex items-center gap-2 text-xs text-emerald-300 bg-emerald-600/10 border border-emerald-500/20 rounded-xl px-3 py-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={offerIsBarter}
                          onChange={(e) => setOfferIsBarter(e.target.checked)}
                          className="accent-emerald-500"
                        />
                        Barter / Trade
                      </label>
                    </div>
                    <button
                      type="submit"
                      className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest shadow-lg"
                    >
                      {user ? 'Submit Offer to Neighbor' : 'Sign In to Submit Offer'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {authPrompt && (
        <div className="fixed inset-0 z-[2100] bg-black/90 backdrop-blur-xl flex items-center justify-center p-4">
          <div className="bg-[#0a0a0c] border border-blue-500/30 rounded-[32px] max-w-md w-full p-8 text-center space-y-5 shadow-2xl">
            <div className="w-14 h-14 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 text-2xl mx-auto">
              <i className="fas fa-lock"></i>
            </div>
            <h3 className="text-xl font-orbitron font-black text-white uppercase">Member Sign-In Required</h3>
            <p className="text-xs text-slate-400 leading-relaxed">{authPrompt}</p>
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setAuthPrompt(null);
                  onNavigate?.('login');
                }}
                className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthPrompt(null);
                  onNavigate?.('onboarding');
                }}
                className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-orbitron text-[10px] font-black uppercase tracking-widest"
              >
                Join Hub
              </button>
            </div>
            <button
              type="button"
              onClick={() => setAuthPrompt(null)}
              className="text-[10px] font-orbitron uppercase tracking-widest text-slate-500 hover:text-white"
            >
              Keep Browsing
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ISOView;
