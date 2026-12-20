import React, { useEffect, useMemo, useState } from 'react';
import {
  ISOOffer,
  ISORequest,
  MemberInquiry,
  NavigationIntent,
  TradeVouch,
  User,
} from '../types';
import {
  INQUIRIES_STORAGE_KEY,
  ISO_OFFERS_STORAGE_KEY,
  ISO_STORAGE_KEY,
  TRADE_VOUCHES_STORAGE_KEY,
  getCommunityShopPool,
  safeReadCollection,
  safeWriteCollection,
} from '../utils/communityMatch';
import {
  isUserBlockedByMe,
  unblockUser,
  reportScamUser,
  heuristicScamScan,
  getBlockedUserIds,
} from '../utils/trustSecurity';

interface InboxViewProps {
  user: User | null;
  allUsers: User[];
  intent?: NavigationIntent;
  onNavigate: (view: any, intent?: NavigationIntent) => void;
  onSelectMember?: (member: User, offerContext?: string) => void;
  onGrantReputation?: (userId: string, delta: number) => void;
}

const DEFAULT_VOUCHES: TradeVouch[] = [
  {
    id: 'vouch-seed-1',
    title: '7.3 Diesel Cold-Start Injector Check',
    fromUserId: 'u3',
    fromUserName: 'Local Farmer',
    toUserId: 's1',
    toUserName: 'Godin Diesel & Ag',
    tradeType: 'barter',
    note: 'Diagnosed FICM + injector harness in one afternoon for half a hog. Kept the tractor hauling.',
    createdAt: '2 days ago',
  },
];

const InboxView: React.FC<InboxViewProps> = ({
  user,
  allUsers,
  intent,
  onNavigate,
  onSelectMember,
  onGrantReputation,
}) => {
  const [activeTab, setActiveTab] = useState<'inquiries' | 'offers' | 'ledger'>(
    intent?.inboxTab || 'inquiries'
  );
  const [inquiryFilter, setInquiryFilter] = useState<'all' | 'incoming' | 'sent' | 'quarantined'>('all');
  const [blockedUserIds, setBlockedUserIds] = useState<string[]>(() =>
    user ? getBlockedUserIds(user.id) : []
  );
  const [reportingInquiry, setReportingInquiry] = useState<MemberInquiry | null>(null);
  const [reportReasonCategory, setReportReasonCategory] = useState<string>('unsolicited_spam');
  const [reportCustomReason, setReportCustomReason] = useState<string>('');

  const [inquiries, setInquiries] = useState<MemberInquiry[]>(() =>
    safeReadCollection<MemberInquiry>(INQUIRIES_STORAGE_KEY)
  );
  const [offers, setOffers] = useState<ISOOffer[]>(() =>
    safeReadCollection<ISOOffer>(ISO_OFFERS_STORAGE_KEY)
  );
  const [isoRequests, setIsoRequests] = useState<ISORequest[]>(() =>
    safeReadCollection<ISORequest>(ISO_STORAGE_KEY)
  );
  const [vouches, setVouches] = useState<TradeVouch[]>(() => {
    const saved = safeReadCollection<TradeVouch>(TRADE_VOUCHES_STORAGE_KEY);
    return saved.length > 0 ? saved : DEFAULT_VOUCHES;
  });

  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [vouchingOfferId, setVouchingOfferId] = useState<string | null>(null);
  const [vouchType, setVouchType] = useState<'barter' | 'cash' | 'mutual_credit'>('barter');
  const [vouchNote, setVouchNote] = useState('');

  // Manual trade vouch form inside Ledger tab
  const [directPartnerId, setDirectPartnerId] = useState('');
  const [directTitle, setDirectTitle] = useState('');
  const [directType, setDirectType] = useState<'barter' | 'cash' | 'mutual_credit'>('barter');
  const [directNote, setDirectNote] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (intent?.inboxTab) {
      setActiveTab(intent.inboxTab);
    }
  }, [intent?.nonce, intent?.inboxTab]);

  useEffect(() => {
    const handleRefresh = () => {
      setInquiries(safeReadCollection<MemberInquiry>(INQUIRIES_STORAGE_KEY));
      setOffers(safeReadCollection<ISOOffer>(ISO_OFFERS_STORAGE_KEY));
      setIsoRequests(safeReadCollection<ISORequest>(ISO_STORAGE_KEY));
      const savedVouches = safeReadCollection<TradeVouch>(TRADE_VOUCHES_STORAGE_KEY);
      if (savedVouches.length > 0) setVouches(savedVouches);
    };
    window.addEventListener('nexus:sync-hydrated', handleRefresh);
    return () => window.removeEventListener('nexus:sync-hydrated', handleRefresh);
  }, []);

  useEffect(() => {
    const handleTrustRefresh = () => {
      if (user) {
        setBlockedUserIds(getBlockedUserIds(user.id));
      }
    };
    window.addEventListener('nexus:trust-updated', handleTrustRefresh);
    return () => window.removeEventListener('nexus:trust-updated', handleTrustRefresh);
  }, [user?.id]);

  const notifyUpdate = (text: string) => {
    setNotice(text);
    window.dispatchEvent(new Event('nexus:inbox-updated'));
    setTimeout(() => setNotice(null), 3500);
  };

  const shopPool = useMemo(() => {
    return getCommunityShopPool(allUsers).filter((m) => m.id !== user?.id);
  }, [allUsers, user?.id]);

  const quarantinedCount = useMemo(() => {
    if (!user) return 0;
    return inquiries.filter(
      (inq) => inq.recipientId === user.id && isUserBlockedByMe(user.id, inq.senderId)
    ).length;
  }, [inquiries, user, blockedUserIds]);

  const myInquiries = useMemo(() => {
    if (!user) return inquiries;
    return inquiries.filter((inq) => {
      const isBlocked = isUserBlockedByMe(user.id, inq.senderId);
      if (inquiryFilter === 'quarantined') {
        return isBlocked && inq.recipientId === user.id;
      }
      if (isBlocked && inq.recipientId === user.id) {
        return false;
      }
      const isIncoming = inq.recipientId === user.id;
      const isSent =
        inq.senderId === user.id ||
        (Boolean(user.email) && inq.senderEmail.toLowerCase() === user.email.toLowerCase());
      if (inquiryFilter === 'incoming') return isIncoming;
      if (inquiryFilter === 'sent') return isSent;
      return isIncoming || isSent;
    });
  }, [inquiries, user, inquiryFilter, blockedUserIds]);

  const myOffers = useMemo(() => {
    if (!user) return offers;
    return offers.filter(
      (offer) => offer.requesterId === user.id || offer.providerId === user.id
    );
  }, [offers, user]);

  const unreadInquiriesCount = useMemo(() => {
    if (!user) return 0;
    return inquiries.filter(
      (inq) =>
        inq.recipientId === user.id &&
        (!inq.status || inq.status === 'unread') &&
        !isUserBlockedByMe(user.id, inq.senderId)
    ).length;
  }, [inquiries, user, blockedUserIds]);

  const pendingOffersCount = useMemo(() => {
    if (!user) return 0;
    return offers.filter(
      (offer) => offer.requesterId === user.id && offer.status === 'pending'
    ).length;
  }, [offers, user]);

  const handleConfirmReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !reportingInquiry) return;

    const reasons: Record<string, string> = {
      unsolicited_spam: 'Unsolicited spam / unauthorized cold sales',
      wire_fraud: 'Wire fraud / gift card / cryptocurrency request',
      fake_check: 'Cashier check / overpayment scheme',
      phishing: 'Off-platform link / credential phishing',
      other: reportCustomReason.trim() || 'Suspicious or abusive messaging',
    };

    const finalReason = reasons[reportReasonCategory] || reasons.unsolicited_spam;

    reportScamUser({
      reportedUserId: reportingInquiry.senderId,
      reportedUserName: reportingInquiry.senderName,
      reporterId: user.id,
      reporterName: user.businessName || user.name,
      context: `Subject: "${reportingInquiry.subject}" | Message: "${reportingInquiry.message.slice(0, 140)}"`,
      reason: finalReason,
    });

    const updated = inquiries.map((inq) =>
      inq.id === reportingInquiry.id ? { ...inq, isFlagged: true } : inq
    );
    setInquiries(updated);
    safeWriteCollection(INQUIRIES_STORAGE_KEY, updated);
    setBlockedUserIds(getBlockedUserIds(user.id));
    setReportingInquiry(null);
    setReportCustomReason('');
    notifyUpdate(`Blocked ${reportingInquiry.senderName} and quarantined messages.`);
  };

  const handleUnblockSender = (senderId: string, senderName: string) => {
    if (!user) return;
    unblockUser(user.id, senderId);
    setBlockedUserIds(getBlockedUserIds(user.id));
    notifyUpdate(`Unblocked ${senderName}. Messages restored to your shop inbox.`);
  };

  const handleSendReply = (inquiryId: string) => {
    const replyText = (replyDrafts[inquiryId] || '').trim();
    if (!replyText) return;

    const updated = inquiries.map((inq) =>
      inq.id === inquiryId
        ? {
            ...inq,
            status: 'replied' as const,
            replyMessage: replyText,
            repliedAt: new Date().toLocaleString(),
          }
        : inq
    );
    setInquiries(updated);
    safeWriteCollection(INQUIRIES_STORAGE_KEY, updated);
    setReplyDrafts((prev) => ({ ...prev, [inquiryId]: '' }));
    notifyUpdate('Reply saved and delivered to neighbor log.');
  };

  const handleResolveInquiry = (inquiryId: string) => {
    const updated = inquiries.map((inq) =>
      inq.id === inquiryId ? { ...inq, status: 'resolved' as const } : inq
    );
    setInquiries(updated);
    safeWriteCollection(INQUIRIES_STORAGE_KEY, updated);
    notifyUpdate('Inquiry marked resolved.');
  };

  const handleOfferDecision = (offer: ISOOffer, decision: 'accepted' | 'declined') => {
    const updatedOffers = offers.map((item) => {
      if (item.id === offer.id) {
        return { ...item, status: decision };
      }
      if (decision === 'accepted' && item.isoId === offer.isoId && item.status === 'pending') {
        return { ...item, status: 'declined' as const };
      }
      return item;
    });
    setOffers(updatedOffers);
    safeWriteCollection(ISO_OFFERS_STORAGE_KEY, updatedOffers);

    if (decision === 'accepted') {
      const updatedIsos = isoRequests.map((req) =>
        req.id === offer.isoId
          ? {
              ...req,
              status: 'assigned' as const,
              acceptedOfferId: offer.id,
              assignedProviderId: offer.providerId,
              assignedProviderName: offer.providerBusiness || offer.providerName,
            }
          : req
      );
      setIsoRequests(updatedIsos);
      safeWriteCollection(ISO_STORAGE_KEY, updatedIsos);
      notifyUpdate(`Accepted offer from ${offer.providerBusiness || offer.providerName}. Job is now assigned.`);
    } else {
      notifyUpdate('Offer declined.');
    }
  };

  const handleCompleteAndVouch = (offer: ISOOffer) => {
    if (!user) return;
    const isRequester = offer.requesterId === user.id;
    const partnerId = isRequester ? offer.providerId : offer.requesterId;
    const partnerName = isRequester
      ? offer.providerBusiness || offer.providerName
      : offer.requesterName;

    const newVouch: TradeVouch = {
      id: `vouch-${Date.now()}`,
      isoId: offer.isoId,
      title: offer.isoTitle,
      fromUserId: user.id,
      fromUserName: user.businessName || user.name,
      toUserId: partnerId,
      toUserName: partnerName,
      tradeType: vouchType,
      note:
        vouchNote.trim() ||
        `Completed "${offer.isoTitle}" cleanly via ${vouchType.replace('_', ' ')}.`,
      createdAt: new Date().toLocaleString(),
    };

    const updatedVouches = [newVouch, ...vouches];
    setVouches(updatedVouches);
    safeWriteCollection(TRADE_VOUCHES_STORAGE_KEY, updatedVouches);

    const updatedOffers = offers.map((item) =>
      item.id === offer.id ? { ...item, status: 'completed' as const } : item
    );
    setOffers(updatedOffers);
    safeWriteCollection(ISO_OFFERS_STORAGE_KEY, updatedOffers);

    const updatedIsos = isoRequests.map((req) =>
      req.id === offer.isoId
        ? {
            ...req,
            status: 'completed' as const,
            completedAt: new Date().toLocaleDateString(),
          }
        : req
    );
    setIsoRequests(updatedIsos);
    safeWriteCollection(ISO_STORAGE_KEY, updatedIsos);

    onGrantReputation?.(partnerId, 25);
    setVouchingOfferId(null);
    setVouchNote('');
    notifyUpdate(`Trade completed & verified vouch recorded for ${partnerName} (+25 reputation).`);
  };

  const handleCreateDirectVouch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !directPartnerId || !directTitle.trim()) return;
    const partner = shopPool.find((m) => m.id === directPartnerId);
    if (!partner) return;

    const partnerLabel = partner.businessName || partner.name;
    const newVouch: TradeVouch = {
      id: `vouch-${Date.now()}`,
      title: directTitle.trim(),
      fromUserId: user.id,
      fromUserName: user.businessName || user.name,
      toUserId: partner.id,
      toUserName: partnerLabel,
      tradeType: directType,
      note: directNote.trim() || `Verified neighbor ${directType.replace('_', ' ')} exchange.`,
      createdAt: new Date().toLocaleString(),
    };

    const updated = [newVouch, ...vouches];
    setVouches(updated);
    safeWriteCollection(TRADE_VOUCHES_STORAGE_KEY, updated);
    onGrantReputation?.(partner.id, 20);
    setDirectTitle('');
    setDirectNote('');
    setDirectPartnerId('');
    notifyUpdate(`Logged community vouch for ${partnerLabel} (+20 reputation).`);
  };

  const openMemberCard = (memberId: string, fallbackName: string, context?: string) => {
    if (!onSelectMember) return;
    const found =
      shopPool.find((m) => m.id === memberId) ||
      allUsers.find((m) => m.id === memberId);
    if (found) {
      onSelectMember(found, context);
      return;
    }
    onSelectMember(
      {
        id: memberId,
        name: fallbackName,
        email: `${fallbackName.toLowerCase().replace(/[^a-z0-9]/g, '')}@momandpopshub.com`,
        role: user?.role || ('hobbyist' as any),
        reputation: 150,
        tier: user?.tier || ('Grease Monkey' as any),
        businessName: fallbackName,
      },
      context
    );
  };

  const barterCount = vouches.filter((v) => v.tradeType !== 'cash').length;

  return (
    <div className="p-6 md:p-10 max-w-7xl mx-auto space-y-8 pb-24 text-left animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
        <div>
          <h2 className="text-4xl font-orbitron font-black text-white uppercase tracking-tighter">
            SHOP <span className="text-blue-500">INBOX</span> & LEDGER
          </h2>
          <p className="text-slate-400 text-xs mt-2">
            Direct neighbor inquiries, live ISO job offers, and cashless barter vouches.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 bg-slate-900/80 border border-white/10 p-1.5 rounded-2xl">
          <button
            type="button"
            onClick={() => setActiveTab('inquiries')}
            className={`px-5 py-2.5 rounded-xl font-orbitron text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 ${
              activeTab === 'inquiries' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'
            }`}
          >
            Inquiries
            {unreadInquiriesCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[9px]">
                {unreadInquiriesCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('offers')}
            className={`px-5 py-2.5 rounded-xl font-orbitron text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 ${
              activeTab === 'offers' ? 'bg-emerald-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'
            }`}
          >
            ISO Offers
            {pendingOffersCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500 text-black text-[9px]">
                {pendingOffersCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ledger')}
            className={`px-5 py-2.5 rounded-xl font-orbitron text-[10px] font-black uppercase tracking-widest transition-all ${
              activeTab === 'ledger' ? 'bg-amber-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'
            }`}
          >
            Barter & Vouch Ledger ({vouches.length})
          </button>
        </div>
      </div>

      {notice && (
        <div className="bg-emerald-600/15 border border-emerald-500/40 text-emerald-300 px-5 py-3.5 rounded-2xl text-xs font-medium flex items-center justify-between gap-4">
          <span><i className="fas fa-check-circle mr-2"></i>{notice}</span>
          <button onClick={() => setNotice(null)} className="text-emerald-400 hover:text-white">
            <i className="fas fa-times"></i>
          </button>
        </div>
      )}

      {/* TAB 1: TWO-WAY INQUIRIES */}
      {activeTab === 'inquiries' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap gap-2">
              {([
                { key: 'all', label: 'All Messages', isDanger: false },
                { key: 'incoming', label: 'Incoming to My Shop', isDanger: false },
                { key: 'sent', label: 'Sent by Me', isDanger: false },
                {
                  key: 'quarantined',
                  label: `Quarantined (${quarantinedCount})`,
                  isDanger: quarantinedCount > 0,
                },
              ] as const).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setInquiryFilter(tab.key as any)}
                  className={`px-4 py-2 rounded-xl font-orbitron text-[10px] uppercase tracking-widest border transition-all ${
                    inquiryFilter === tab.key
                      ? tab.isDanger
                        ? 'bg-rose-600 border-rose-500 text-white'
                        : 'bg-blue-600/20 border-blue-500 text-blue-300'
                      : tab.isDanger
                      ? 'bg-rose-950/20 border-rose-500/30 text-rose-400 hover:bg-rose-900/30'
                      : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-orbitron uppercase tracking-widest text-cyan-300"
            >
              <i className="fas fa-map-location-dot mr-2"></i>Browse Local Shops
            </button>
          </div>

          {myInquiries.length === 0 ? (
            <div className="bg-[#0a0a0c] border border-white/10 rounded-[32px] p-12 text-center space-y-4">
              <i className={`fas ${inquiryFilter === 'quarantined' ? 'fa-shield-halved text-emerald-600' : 'fa-inbox text-slate-700'} text-4xl`}></i>
              <h3 className="text-lg font-orbitron font-bold text-white uppercase">
                {inquiryFilter === 'quarantined' ? 'No Quarantined Messages' : 'No Inquiries Yet'}
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {inquiryFilter === 'quarantined'
                  ? 'Your shop inbox is healthy. Senders flagged or blocked for scams will be isolated here.'
                  : 'Messages from neighbors asking about parts, services, or ISO requests appear here so you can reply directly.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {myInquiries.map((inq) => {
                const isIncoming = user ? inq.recipientId === user.id : true;
                const isSenderBlocked = user ? isUserBlockedByMe(user.id, inq.senderId) : false;
                const scanResult = inq.safetyScan || heuristicScamScan(inq.message, inq.subject);
                const statusLabel = inq.status || 'unread';

                return (
                  <div
                    key={inq.id}
                    className={`border rounded-[28px] p-6 md:p-7 space-y-4 transition-all ${
                      isSenderBlocked
                        ? 'bg-rose-950/10 border-rose-500/25'
                        : 'bg-[#0a0a0c] border-white/10'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-[9px] font-orbitron font-black uppercase tracking-widest px-2.5 py-1 rounded-full border ${
                              isIncoming
                                ? 'bg-blue-500/10 border-blue-500/30 text-blue-400'
                                : 'bg-slate-800 border-white/10 text-slate-300'
                            }`}
                          >
                            {isIncoming ? `From: ${inq.senderName}` : `To: ${inq.recipientName}`}
                          </span>
                          <span
                            className={`text-[9px] font-orbitron font-black uppercase tracking-widest px-2.5 py-1 rounded-full border ${
                              statusLabel === 'resolved'
                                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                                : statusLabel === 'replied'
                                ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-300'
                                : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                            }`}
                          >
                            {statusLabel}
                          </span>
                          {isSenderBlocked && (
                            <span className="text-[9px] font-orbitron font-black uppercase tracking-widest px-2.5 py-1 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300">
                              Quarantined
                            </span>
                          )}
                        </div>
                        <h4 className="text-lg font-bold text-white">{inq.subject}</h4>
                        <p className="text-xs text-slate-400">
                          {inq.senderEmail} • {inq.createdAt}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {inq.isoId && (
                          <button
                            type="button"
                            onClick={() => onNavigate('iso', { isoFocusId: inq.isoId })}
                            className="px-3.5 py-2 rounded-xl bg-blue-600/15 border border-blue-500/30 text-blue-300 text-[10px] font-orbitron uppercase tracking-widest hover:bg-blue-600 hover:text-white transition-all"
                          >
                            Open ISO Need
                          </button>
                        )}
                        {isIncoming && statusLabel !== 'resolved' && !isSenderBlocked && (
                          <button
                            type="button"
                            onClick={() => handleResolveInquiry(inq.id)}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-orbitron uppercase tracking-widest hover:bg-emerald-600 hover:text-white transition-all"
                          >
                            Mark Resolved
                          </button>
                        )}
                        {isIncoming && !isSenderBlocked && (
                          <button
                            type="button"
                            onClick={() => setReportingInquiry(inq)}
                            className="px-3.5 py-2 rounded-xl bg-rose-600/10 hover:bg-rose-600/25 border border-rose-500/30 text-rose-300 text-[10px] font-orbitron uppercase tracking-widest transition-all"
                            title="Block sender and file safety quarantine report"
                          >
                            <i className="fas fa-ban mr-1.5"></i>Report / Block
                          </button>
                        )}
                        {isIncoming && isSenderBlocked && (
                          <button
                            type="button"
                            onClick={() => handleUnblockSender(inq.senderId, inq.senderName)}
                            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-[10px] font-orbitron uppercase tracking-widest transition-all"
                          >
                            <i className="fas fa-unlock mr-1.5"></i>Unblock Sender
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Gemini Flash / Sentinel Safety Scan Status */}
                    {scanResult.riskLevel === 'scam' ? (
                      <div className="p-3.5 rounded-2xl bg-rose-950/40 border border-rose-500/50 text-xs text-rose-200 space-y-1.5">
                        <div className="flex items-center gap-2 font-orbitron font-black uppercase text-[10px] text-rose-400">
                          <i className="fas fa-triangle-exclamation text-rose-400"></i>
                          Gemini Flash Sentinel: Scam Warning Detected
                        </div>
                        <p className="text-[11px] leading-relaxed">{scanResult.advisory}</p>
                        {scanResult.flags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {scanResult.flags.map((flag, idx) => (
                              <span key={idx} className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-200 text-[9px] font-mono">
                                {flag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : scanResult.riskLevel === 'suspicious' ? (
                      <div className="p-3 rounded-2xl bg-amber-950/30 border border-amber-500/40 text-xs text-amber-200 space-y-1">
                        <div className="flex items-center gap-2 font-orbitron font-bold uppercase text-[10px] text-amber-400">
                          <i className="fas fa-bolt text-yellow-400"></i>
                          Sentinel Advisory: Suspicious Indicators
                        </div>
                        <p className="text-[11px] leading-relaxed">{scanResult.advisory}</p>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-[9px] font-orbitron uppercase tracking-widest text-emerald-400/80">
                        <i className="fas fa-shield-check text-emerald-400"></i>
                        <span>Sentinel Verified Clean</span>
                      </div>
                    )}

                    <div className="p-4 rounded-2xl bg-black/50 border border-white/5 text-sm text-slate-200 leading-relaxed">
                      {inq.message}
                    </div>

                    {inq.replyMessage && (
                      <div className="p-4 rounded-2xl bg-cyan-950/30 border border-cyan-500/30 space-y-1">
                        <div className="text-[10px] font-orbitron uppercase tracking-widest text-cyan-400 font-bold">
                          Shop Reply {inq.repliedAt ? `• ${inq.repliedAt}` : ''}
                        </div>
                        <p className="text-sm text-white">{inq.replyMessage}</p>
                      </div>
                    )}

                    {isSenderBlocked ? (
                      <div className="p-3.5 rounded-2xl bg-rose-950/20 border border-rose-500/20 text-xs text-rose-300/80 flex items-center justify-between gap-4">
                        <span>
                          <i className="fas fa-lock mr-2"></i>Sender quarantined & blocked. New messages from this sender are blocked from your live inbox.
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUnblockSender(inq.senderId, inq.senderName)}
                          className="text-[10px] underline font-orbitron uppercase tracking-wider text-white hover:text-rose-300"
                        >
                          Restore
                        </button>
                      </div>
                    ) : (
                      isIncoming && statusLabel !== 'resolved' && (
                        <div className="flex flex-col sm:flex-row gap-3 pt-1">
                          <input
                            type="text"
                            value={replyDrafts[inq.id] || ''}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({ ...prev, [inq.id]: e.target.value }))
                            }
                            placeholder="Write your reply (pricing, availability, barter terms)..."
                            className="flex-grow bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-blue-500"
                          />
                          <button
                            type="button"
                            onClick={() => handleSendReply(inq.id)}
                            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest transition-all shrink-0"
                          >
                            Send Reply
                          </button>
                        </div>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ISO JOB OFFERS & FULFILLMENT */}
      {activeTab === 'offers' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-slate-400">
              Accept incoming shop offers on your ISO needs, or finalize completed trades with a neighborhood vouch.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('iso')}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-orbitron font-black uppercase tracking-widest"
            >
              Browse ISO Board
            </button>
          </div>

          {myOffers.length === 0 ? (
            <div className="bg-[#0a0a0c] border border-white/10 rounded-[32px] p-12 text-center space-y-4">
              <i className="fas fa-handshake text-4xl text-slate-700"></i>
              <h3 className="text-lg font-orbitron font-bold text-white uppercase">No ISO Offers Yet</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Open any neighborhood need on the ISO board to submit an offer or match local shops.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {myOffers.map((offer) => {
                const isRequester = user ? offer.requesterId === user.id : false;
                const partnerName = isRequester
                  ? offer.providerBusiness || offer.providerName
                  : offer.requesterName;
                const partnerId = isRequester ? offer.providerId : offer.requesterId;

                return (
                  <div
                    key={offer.id}
                    className="bg-[#0a0a0c] border border-white/10 rounded-[28px] p-6 space-y-4 flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`text-[9px] font-orbitron font-black uppercase tracking-widest px-2.5 py-1 rounded-full border ${
                            offer.status === 'completed'
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                              : offer.status === 'accepted'
                              ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                              : offer.status === 'declined'
                              ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                              : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                          }`}
                        >
                          {offer.status}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500">{offer.createdAt}</span>
                      </div>

                      <h4 className="text-lg font-orbitron font-bold text-white leading-tight">
                        {offer.isoTitle}
                      </h4>

                      <div className="text-xs text-slate-400">
                        {isRequester ? 'Offer from: ' : 'Posted by: '}
                        <button
                          type="button"
                          onClick={() => openMemberCard(partnerId, partnerName, offer.isoTitle)}
                          className="text-blue-400 hover:underline font-semibold"
                        >
                          {partnerName}
                        </button>
                        {' • '}ETA: <span className="text-white">{offer.eta}</span>
                        {offer.isBarter && (
                          <span className="ml-2 text-emerald-400 font-bold">• Barter</span>
                        )}
                      </div>

                      <div className="p-4 rounded-2xl bg-black/50 border border-white/5 text-sm text-slate-200">
                        {offer.offerTerms}
                      </div>
                    </div>

                    <div className="space-y-3 pt-2 border-t border-white/5">
                      {isRequester && offer.status === 'pending' && (
                        <div className="flex gap-3">
                          <button
                            type="button"
                            onClick={() => handleOfferDecision(offer, 'accepted')}
                            className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest transition-all"
                          >
                            Accept Offer
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOfferDecision(offer, 'declined')}
                            className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-rose-600/20 border border-white/10 text-slate-300 hover:text-rose-300 font-orbitron text-[10px] uppercase tracking-widest transition-all"
                          >
                            Decline
                          </button>
                        </div>
                      )}

                      {offer.status === 'accepted' && (
                        <>
                          {vouchingOfferId === offer.id ? (
                            <div className="p-4 rounded-2xl bg-emerald-950/30 border border-emerald-500/30 space-y-3">
                              <div className="text-[10px] font-orbitron font-black uppercase tracking-widest text-emerald-400">
                                Complete Trade & Vouch for {partnerName}
                              </div>
                              <div className="flex gap-2">
                                {(['barter', 'mutual_credit', 'cash'] as const).map((t) => (
                                  <button
                                    key={t}
                                    type="button"
                                    onClick={() => setVouchType(t)}
                                    className={`px-3 py-1.5 rounded-lg text-[10px] font-orbitron uppercase border ${
                                      vouchType === t
                                        ? 'bg-emerald-600 border-emerald-400 text-white'
                                        : 'bg-black/40 border-white/10 text-slate-400'
                                    }`}
                                  >
                                    {t.replace('_', ' ')}
                                  </button>
                                ))}
                              </div>
                              <input
                                type="text"
                                value={vouchNote}
                                onChange={(e) => setVouchNote(e.target.value)}
                                placeholder="Short vouch note (e.g. Fast fix, fair swap)..."
                                className="w-full bg-black/50 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none focus:border-emerald-500"
                              />
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleCompleteAndVouch(offer)}
                                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest"
                                >
                                  Confirm Complete (+25 Rep)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setVouchingOfferId(null)}
                                  className="px-4 py-2.5 rounded-xl bg-white/5 text-slate-400 text-[10px] font-orbitron uppercase"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setVouchingOfferId(offer.id);
                                setVouchType(offer.isBarter ? 'barter' : 'cash');
                              }}
                              className="w-full py-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600 border border-emerald-500/40 text-emerald-300 hover:text-white font-orbitron text-[10px] font-black uppercase tracking-widest transition-all"
                            >
                              Mark Completed & Vouch
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: COMMUNITY BARTER & VOUCH LEDGER */}
      {activeTab === 'ledger' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-5">
            <div className="grid grid-cols-3 gap-4 tabular-nums">
              <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-4">
                <div className="text-[9px] font-orbitron uppercase tracking-widest text-slate-400">Verified Trades</div>
                <div className="text-2xl font-black text-white mt-1">{vouches.length}</div>
              </div>
              <div className="bg-emerald-950/30 border border-emerald-500/25 rounded-2xl p-4">
                <div className="text-[9px] font-orbitron uppercase tracking-widest text-emerald-400">Cashless / Barter</div>
                <div className="text-2xl font-black text-emerald-300 mt-1">{barterCount}</div>
              </div>
              <div className="bg-blue-950/30 border border-blue-500/25 rounded-2xl p-4">
                <div className="text-[9px] font-orbitron uppercase tracking-widest text-blue-400">Your Trust Score</div>
                <div className="text-2xl font-black text-white mt-1">{user?.reputation ?? 150}</div>
              </div>
            </div>

            <div className="space-y-3">
              {vouches.map((vouch) => (
                <div
                  key={vouch.id}
                  className="bg-[#0a0a0c] border border-white/10 rounded-[24px] p-5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[9px] font-orbitron font-black uppercase tracking-widest px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                      {vouch.tradeType.replace('_', ' ')}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">{vouch.createdAt}</span>
                  </div>
                  <h4 className="text-base font-bold text-white">{vouch.title}</h4>
                  <p className="text-xs text-slate-300 leading-relaxed">"{vouch.note}"</p>
                  <div className="text-[11px] text-slate-400 pt-1">
                    Vouched by <span className="text-white font-semibold">{vouch.fromUserName}</span> for{' '}
                    <button
                      type="button"
                      onClick={() => openMemberCard(vouch.toUserId, vouch.toUserName, vouch.title)}
                      className="text-cyan-400 hover:underline font-semibold"
                    >
                      {vouch.toUserName}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-slate-900/60 border border-white/10 rounded-[32px] p-6 space-y-4 h-fit">
            <h3 className="text-base font-orbitron font-bold text-white uppercase tracking-tight flex items-center gap-2">
              <i className="fas fa-award text-amber-400"></i> Log Neighbor Swap / Vouch
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Finished a local repair, borrow, or barter trade offline? Record it here to build community trust before a crisis hits.
            </p>
            <form onSubmit={handleCreateDirectVouch} className="space-y-3">
              <div className="space-y-1">
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400">Neighbor / Shop</label>
                <select
                  required
                  value={directPartnerId}
                  onChange={(e) => setDirectPartnerId(e.target.value)}
                  className="w-full bg-black/60 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500"
                >
                  <option value="">Select a shop or neighbor...</option>
                  {shopPool.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.businessName || m.name} ({m.region || 'Local'})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400">Work or Swap Title</label>
                <input
                  type="text"
                  required
                  value={directTitle}
                  onChange={(e) => setDirectTitle(e.target.value)}
                  placeholder="e.g. Welded trailer hitch for firewood"
                  className="w-full bg-black/50 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400">Trade Method</label>
                <select
                  value={directType}
                  onChange={(e) => setDirectType(e.target.value as any)}
                  className="w-full bg-black/60 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500"
                >
                  <option value="barter">Direct Barter</option>
                  <option value="mutual_credit">Favor / Mutual Credit</option>
                  <option value="cash">Local Cash / Invoice</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400">Vouch Note</label>
                <textarea
                  rows={3}
                  value={directNote}
                  onChange={(e) => setDirectNote(e.target.value)}
                  placeholder="Share reliability, speed, or barter fairness..."
                  className="w-full bg-black/50 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500 resize-none"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest transition-all"
              >
                Record Vouch (+20 Rep)
              </button>
            </form>
          </div>
        </div>
      )}

      {/* REPORT & QUARANTINE MODAL */}
      {reportingInquiry && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-[#0e0e12] border border-rose-500/40 rounded-[32px] p-8 max-w-lg w-full space-y-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <span className="text-[10px] font-orbitron font-black uppercase tracking-widest px-3 py-1 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300">
                  Safety Quarantine Action
                </span>
                <h3 className="text-xl font-orbitron font-black text-white uppercase tracking-tight pt-1">
                  Report & Block Sender
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReportingInquiry(null)}
                className="text-slate-400 hover:text-white p-2"
              >
                <i className="fas fa-times text-lg"></i>
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-black/60 border border-white/10 space-y-2 text-xs">
              <div className="text-slate-400">
                Sender: <span className="text-white font-bold">{reportingInquiry.senderName}</span>
              </div>
              <div className="text-slate-400">
                Subject: <span className="text-white">{reportingInquiry.subject}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 text-slate-300 italic line-clamp-3">
                "{reportingInquiry.message}"
              </div>
            </div>

            <form onSubmit={handleConfirmReport} className="space-y-4">
              <div className="space-y-2">
                <label className="text-[10px] font-orbitron text-slate-400 uppercase tracking-widest font-black">
                  Select Violation Category
                </label>
                <div className="space-y-2">
                  {[
                    { id: 'unsolicited_spam', label: 'Unsolicited spam / cold commercial solicitations' },
                    { id: 'wire_fraud', label: 'Wire fraud / gift card / cryptocurrency demand' },
                    { id: 'fake_check', label: 'Cashier check / overpayment / movers pickup scheme' },
                    { id: 'phishing', label: 'Phishing link / malicious redirect / credential harvest' },
                    { id: 'other', label: 'Other abusive or suspicious conduct' },
                  ].map((cat) => (
                    <label
                      key={cat.id}
                      className={`flex items-center gap-3 p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                        reportReasonCategory === cat.id
                          ? 'bg-rose-950/30 border-rose-500 text-white'
                          : 'bg-black/30 border-white/5 text-slate-400 hover:text-white'
                      }`}
                    >
                      <input
                        type="radio"
                        name="reportCategory"
                        value={cat.id}
                        checked={reportReasonCategory === cat.id}
                        onChange={() => setReportReasonCategory(cat.id)}
                        className="accent-rose-500"
                      />
                      <span>{cat.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {reportReasonCategory === 'other' && (
                <div className="space-y-1">
                  <label className="text-[10px] font-orbitron text-slate-400 uppercase tracking-widest font-black">
                    Specific Details (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={reportCustomReason}
                    onChange={(e) => setReportCustomReason(e.target.value)}
                    placeholder="Describe what occurred..."
                    className="w-full bg-black/60 border border-white/10 rounded-xl p-3 text-xs text-white outline-none focus:border-rose-500 resize-none"
                  />
                </div>
              )}

              <p className="text-[11px] text-slate-400 leading-relaxed">
                Blocking will quarantine this sender immediately. They will no longer be able to message your shop. A safety log will be archived locally.
              </p>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setReportingInquiry(null)}
                  className="flex-1 py-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-orbitron text-[10px] uppercase tracking-widest"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-orbitron font-black text-[10px] uppercase tracking-widest shadow-lg shadow-rose-950/50 transition-all"
                >
                  Confirm Block & Quarantine
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default InboxView;
