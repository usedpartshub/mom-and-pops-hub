import React, { useEffect, useState } from 'react';
import { MemberInquiry, NICHES, NicheType, ScamAnalysisResult, TradeVouch, User } from '../types';
import {
  INQUIRIES_STORAGE_KEY,
  TRADE_VOUCHES_STORAGE_KEY,
  safeReadCollection,
} from '../utils/communityMatch';
import {
  blockUser,
  checkColdRateLimit,
  claimSponsorVouchCode,
  getContactPermission,
  hasExistingConversation,
  isUserBlockedByMe,
  recordColdContactAttempt,
  reportScamUser,
  scanMessageWithGeminiFlash,
} from '../utils/trustSecurity';

interface MemberProfileViewProps {
  member: User;
  currentUser: User | null;
  offerContext?: string;
  onBack: () => void;
  onNavigate: (view: any, intent?: any) => void;
}

const MemberProfileView: React.FC<MemberProfileViewProps> = ({
  member,
  currentUser,
  offerContext,
  onBack,
  onNavigate,
}) => {
  const nicheConfig = member.niche ? NICHES[member.niche] : NICHES[NicheType.MECHANICAL];

  const [subject, setSubject] = useState(
    offerContext ? `Inquiry about: ${offerContext}` : `Question about ${member.businessName || member.name}`
  );
  const [senderName, setSenderName] = useState(currentUser?.businessName || currentUser?.name || '');
  const [senderEmail, setSenderEmail] = useState(currentUser?.email || '');
  const [message, setMessage] = useState('');
  const [sentNotice, setSentNotice] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'email' | 'subdomain' | null>(null);

  // Anti-Scam & Trust state
  const [scamScan, setScamScan] = useState<ScamAnalysisResult | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [showSponsorModal, setShowSponsorModal] = useState(false);
  const [sponsorInputCode, setSponsorInputCode] = useState('');
  const [sponsorError, setSponsorError] = useState<string | null>(null);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [isBlocked, setIsBlocked] = useState<boolean>(() =>
    currentUser ? isUserBlockedByMe(currentUser.id, member.id) : false
  );

  const [inquiries, setInquiries] = useState<MemberInquiry[]>(() => {
    try {
      const saved = localStorage.getItem(INQUIRIES_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const memberInquiries = inquiries.filter((inq) => inq.recipientId === member.id);
  const memberVouches = safeReadCollection<TradeVouch>(TRADE_VOUCHES_STORAGE_KEY).filter(
    (v) => v.toUserId === member.id || v.toUserName === (member.businessName || member.name)
  );

  const permission = getContactPermission(currentUser);
  const hasPriorThread = hasExistingConversation(currentUser, member.id, inquiries);
  const canDirectMessage = permission.allowed || hasPriorThread;

  // Run in-flight Flash scam analysis when message changes (debounced)
  useEffect(() => {
    if (!message.trim() || message.trim().length < 8) {
      setScamScan(null);
      setIsScanning(false);
      return;
    }

    setIsScanning(true);
    const timer = setTimeout(async () => {
      const result = await scanMessageWithGeminiFlash(message, subject);
      setScamScan(result);
      setIsScanning(false);
    }, 450);

    return () => clearTimeout(timer);
  }, [message, subject]);

  const handleCopy = (value: string, field: 'email' | 'subdomain') => {
    navigator.clipboard.writeText(value);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleSendInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;

    if (!canDirectMessage) {
      setSentNotice('Direct contact is reserved for Verified Shops and Sponsored Neighbors.');
      return;
    }

    if (currentUser && !hasPriorThread) {
      const rateCheck = checkColdRateLimit(currentUser.id);
      if (!rateCheck.allowed) {
        setSentNotice(`Daily cold outreach limit reached (${rateCheck.maxPerDay}/day). You can still reply to ongoing threads.`);
        return;
      }
    }

    // Block if Gemini Flash detects high risk scam
    if (scamScan && scamScan.riskLevel === 'scam') {
      setSentNotice('Message blocked: Contains high-risk payment or scam keywords (gift cards, wire transfers, or fake checks).');
      return;
    }

    const newInquiry: MemberInquiry = {
      id: `inq-${Date.now()}`,
      recipientId: member.id,
      recipientName: member.businessName || member.name,
      senderId: currentUser?.id,
      senderName: senderName.trim() || 'Neighbor Member',
      senderEmail: senderEmail.trim() || 'member@momandpopshub.com',
      subject: subject.trim() || 'Service Inquiry',
      message: message.trim(),
      offerContext,
      status: 'unread',
      safetyScan: scamScan || undefined,
      isFlagged: scamScan ? scamScan.riskLevel === 'suspicious' : false,
      createdAt: new Date().toLocaleString(),
    };

    const updated = [newInquiry, ...inquiries];
    setInquiries(updated);
    localStorage.setItem(INQUIRIES_STORAGE_KEY, JSON.stringify(updated));

    if (currentUser && !hasPriorThread) {
      recordColdContactAttempt(currentUser.id);
    }

    window.dispatchEvent(new Event('nexus:inbox-updated'));
    setMessage('');
    setSentNotice('Message sent securely through verified Hub relay!');
    setTimeout(() => setSentNotice(null), 4500);
  };

  const handleClaimSponsor = () => {
    if (!currentUser) return;
    setSponsorError(null);
    const result = claimSponsorVouchCode(sponsorInputCode, currentUser, []);
    if (!result.success) {
      setSponsorError(result.error || 'Failed to claim code.');
      return;
    }
    setShowSponsorModal(false);
    setSponsorInputCode('');
    setSentNotice(`Unlocked! Vouched by ${result.issuerName || 'Local Shop'}. Cold messaging is now active.`);
    setTimeout(() => setSentNotice(null), 5000);
  };

  const handleBlockUser = () => {
    if (!currentUser) return;
    blockUser(currentUser.id, member.id);
    setIsBlocked(true);
    setSentNotice(`Blocked ${member.businessName || member.name}. Their inquiries will be muted.`);
    setTimeout(() => setSentNotice(null), 4000);
  };

  const handleReportUser = () => {
    if (!currentUser || !reportReason.trim()) return;
    reportScamUser({
      reportedUserId: member.id,
      reportedUserName: member.businessName || member.name,
      reporterId: currentUser.id,
      reporterName: currentUser.businessName || currentUser.name,
      context: `Profile inquiry on ${member.businessName || member.name}`,
      reason: reportReason.trim(),
    });
    setShowReportModal(false);
    setIsBlocked(true);
    setReportReason('');
    setSentNotice('Report submitted. User has been quarantined and blocked from your inbox.');
    setTimeout(() => setSentNotice(null), 5000);
  };

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-8 pb-24 animate-in fade-in slide-in-from-bottom-4 duration-500 text-left">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          onClick={onBack}
          className="px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white font-orbitron text-[10px] uppercase tracking-widest transition-all flex items-center gap-2"
        >
          <i className="fas fa-arrow-left"></i>
          Back
        </button>

        <div className="flex flex-wrap items-center gap-3">
          {offerContext && (
            <div className="px-4 py-2 rounded-xl bg-blue-600/15 border border-blue-500/30 text-blue-300 text-xs flex items-center gap-2">
              <i className="fas fa-tag text-blue-400"></i>
              <span>Offer Context: <strong>{offerContext}</strong></span>
            </div>
          )}

          {currentUser && currentUser.id !== member.id && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleBlockUser}
                className={`px-3.5 py-2 rounded-xl text-[10px] font-orbitron uppercase tracking-widest border transition-all ${
                  isBlocked
                    ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                    : 'bg-white/5 border-white/10 text-slate-400 hover:text-rose-400'
                }`}
              >
                <i className="fas fa-ban mr-1.5"></i>
                {isBlocked ? 'Blocked' : 'Block Sender'}
              </button>
              <button
                type="button"
                onClick={() => setShowReportModal(true)}
                className="px-3.5 py-2 rounded-xl bg-rose-600/10 hover:bg-rose-600/25 border border-rose-500/30 text-rose-300 text-[10px] font-orbitron uppercase tracking-widest transition-all"
              >
                <i className="fas fa-shield-halved mr-1.5"></i>
                Report Scam
              </button>
            </div>
          )}
        </div>
      </div>

      {sentNotice && (
        <div className="p-4 rounded-2xl bg-cyan-950/40 border border-cyan-500/30 text-cyan-200 text-xs flex items-center justify-between gap-4">
          <span><i className="fas fa-info-circle mr-2 text-cyan-400"></i>{sentNotice}</span>
          <button onClick={() => setSentNotice(null)} className="text-cyan-400 hover:text-white">
            <i className="fas fa-times"></i>
          </button>
        </div>
      )}

      {/* Member Header Card with Anti-Scam Trust Badges */}
      <div className="bg-slate-900/80 border border-blue-500/20 rounded-[36px] p-8 md:p-10 relative overflow-hidden shadow-2xl">
        <div className="flex flex-col md:flex-row gap-8 items-center md:items-start">
          <div className="w-28 h-28 md:w-36 md:h-36 rounded-3xl border-2 border-blue-500/40 bg-slate-950 flex items-center justify-center overflow-hidden shrink-0 shadow-xl">
            {member.avatar ? (
              <img src={member.avatar} alt={member.name} className="w-full h-full object-cover" />
            ) : (
              <i className={`${nicheConfig.icon} text-4xl md:text-5xl text-blue-400`}></i>
            )}
          </div>

          <div className="flex-grow text-center md:text-left space-y-4">
            <div className="space-y-1">
              <div className="flex flex-wrap gap-2 justify-center md:justify-start mb-2">
                <span className="text-[10px] font-orbitron font-bold text-blue-400 bg-blue-500/10 px-3 py-1 rounded-full border border-blue-500/20 uppercase tracking-widest">
                  {nicheConfig.label}
                </span>

                {/* Trust Badges */}
                <span className="text-[10px] font-orbitron font-bold text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20 uppercase tracking-widest">
                  <i className="fas fa-check-circle mr-1"></i>
                  {member.role === 'business' || member.role === 'enterprise'
                    ? 'Verified Business'
                    : member.role === 'professional'
                    ? 'Verified Pro'
                    : member.tier}
                </span>

                {member.isSponsored && (
                  <span className="text-[10px] font-orbitron font-bold text-amber-300 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/20 uppercase tracking-widest">
                    <i className="fas fa-handshake-angle mr-1 text-amber-400"></i>
                    Vouched by {member.sponsoredByShopName || 'Local Shop'}
                  </span>
                )}

                {member.showOnMap && (
                  <span className="text-[10px] font-orbitron font-bold text-cyan-300 bg-cyan-500/10 px-3 py-1 rounded-full border border-cyan-500/20 uppercase tracking-widest">
                    <i className="fas fa-map-pin mr-1"></i> Listed on Map
                  </span>
                )}
              </div>

              <h2 className="text-3xl md:text-4xl font-orbitron font-black uppercase tracking-tighter text-white">
                {member.businessName || member.name}
              </h2>
              <p className="text-sm text-slate-400">
                Contact: <span className="text-white font-semibold">{member.name}</span>
                {member.region && (
                  <>
                    {' '}•{' '}
                    <span className="text-emerald-400">
                      <i className="fas fa-location-dot mr-1"></i>
                      {member.location?.label || member.region}
                    </span>
                  </>
                )}
              </p>
            </div>

            {member.serviceOffering && (
              <div className="p-4 rounded-2xl bg-emerald-600/10 border border-emerald-500/25">
                <div className="text-[9px] font-orbitron text-emerald-400 uppercase tracking-widest font-black mb-1">
                  Services & Business Offer
                </div>
                <p className="text-sm md:text-base text-white font-medium">{member.serviceOffering}</p>
              </div>
            )}

            {member.bio && (
              <p className="text-sm text-slate-300 italic leading-relaxed">"{member.bio}"</p>
            )}
          </div>

          <div className="bg-black/40 border border-white/10 rounded-3xl p-6 text-center shrink-0 min-w-[150px]">
            <div className="text-3xl font-black text-white font-orbitron">{member.reputation ?? 100}</div>
            <div className="text-[9px] font-orbitron text-emerald-400 uppercase tracking-widest font-black mt-1">
              Reputation
            </div>
            <div className="text-[10px] text-slate-500 mt-1 capitalize">{member.role}</div>
          </div>
        </div>
      </div>

      {/* Contact & Direct Message Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Direct Contact Channels with Anti-Scam Privacy Masking */}
        <div className="space-y-6">
          <div className="bg-slate-900/60 border border-white/10 rounded-[32px] p-7 space-y-5">
            <h3 className="text-base font-orbitron font-bold text-white uppercase tracking-tight flex items-center gap-3">
              <i className="fas fa-address-book text-blue-400"></i> Direct Channel
            </h3>

            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-black/40 border border-white/5 space-y-2">
                <div className="flex items-center justify-between text-[9px] font-orbitron uppercase tracking-widest text-slate-500">
                  <span>Contact Route</span>
                  <span className="text-emerald-400"><i className="fas fa-shield mr-1"></i>Relay Protected</span>
                </div>

                {canDirectMessage ? (
                  <>
                    <div className="text-sm text-white font-mono break-all">{member.email}</div>
                    <div className="flex gap-2 pt-1">
                      <a
                        href={`mailto:${member.email}?subject=${encodeURIComponent(subject)}`}
                        className="flex-1 text-center py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-orbitron font-bold uppercase tracking-wider transition-all"
                      >
                        <i className="fas fa-envelope mr-1.5"></i> Email Member
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopy(member.email, 'email')}
                        className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-orbitron text-slate-300"
                      >
                        {copiedField === 'email' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="space-y-2">
                    <div className="text-xs text-slate-400 italic">
                      Direct email string is protected against web harvesters & unverified cold solicitations.
                    </div>
                    <div className="text-[10px] font-orbitron text-amber-400 bg-amber-500/10 border border-amber-500/20 px-3 py-1.5 rounded-xl">
                      Requires Verified Shop or Neighbor Sponsor
                    </div>
                  </div>
                )}
              </div>

              {member.subdomain && (
                <div className="p-4 rounded-2xl bg-black/40 border border-white/5 space-y-2">
                  <div className="text-[9px] font-orbitron text-slate-500 uppercase tracking-widest">Hub Node Address</div>
                  <div className="text-xs text-blue-300 font-mono break-all">{member.subdomain}</div>
                  <button
                    type="button"
                    onClick={() => handleCopy(member.subdomain!, 'subdomain')}
                    className="w-full py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-orbitron text-slate-300 uppercase tracking-wider transition-all"
                  >
                    <i className="fas fa-link mr-1.5 text-blue-400"></i>
                    {copiedField === 'subdomain' ? 'Copied Node Address!' : 'Copy Hub Address'}
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => onNavigate('map')}
                className="w-full py-3 rounded-2xl bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/30 text-emerald-300 text-[10px] font-orbitron font-bold uppercase tracking-widest transition-all"
              >
                <i className="fas fa-map-location-dot mr-2"></i> View on Member Map
              </button>
            </div>
          </div>

          {/* Verified Trade Vouches */}
          <div className="bg-slate-900/60 border border-emerald-500/20 rounded-[32px] p-7 space-y-4">
            <h3 className="text-sm font-orbitron font-bold text-white uppercase tracking-tight flex items-center gap-2">
              <i className="fas fa-award text-emerald-400"></i> Verified Trade Vouches ({memberVouches.length})
            </h3>
            {memberVouches.length === 0 ? (
              <p className="text-xs text-slate-400 leading-relaxed">
                No completed trade vouches logged yet. Complete an ISO job or barter swap in the Inbox to add one.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                {memberVouches.map((v) => (
                  <div key={v.id} className="p-3.5 rounded-2xl bg-black/40 border border-white/5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="font-bold text-emerald-300 uppercase font-orbitron">{v.tradeType.replace('_', ' ')}</span>
                      <span className="text-slate-500">{v.createdAt}</span>
                    </div>
                    <div className="text-xs font-bold text-white">{v.title}</div>
                    <p className="text-xs text-slate-300 italic">"{v.note}"</p>
                    <div className="text-[10px] text-slate-500">From: {v.fromUserName}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Message Form OR Anti-Scam Shield Gate */}
        <div className="lg:col-span-2 bg-slate-900/60 border border-white/10 rounded-[32px] p-7 md:p-8 space-y-6">
          {canDirectMessage ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-orbitron font-bold text-white uppercase tracking-tight flex items-center gap-3">
                    <i className="fas fa-paper-plane text-emerald-400"></i> Message {member.businessName || member.name}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Reach out directly about their service, barter options, or availability.
                  </p>
                </div>
                <span className="text-[9px] font-orbitron font-bold uppercase tracking-widest px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
                  <i className="fas fa-shield mr-1"></i>{permission.badge}
                </span>
              </div>

              <form onSubmit={handleSendInquiry} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-orbitron text-slate-400 uppercase tracking-widest">Your Name</label>
                    <input
                      type="text"
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="Your name or business"
                      className="w-full bg-black/40 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-orbitron text-slate-400 uppercase tracking-widest">Your Contact Email</label>
                    <input
                      type="email"
                      value={senderEmail}
                      onChange={(e) => setSenderEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full bg-black/40 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-orbitron text-slate-400 uppercase tracking-widest">Subject</label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between items-center text-[10px] font-orbitron text-slate-400 uppercase tracking-widest">
                    <span>Message</span>
                    <span className="text-cyan-400 flex items-center gap-1">
                      <i className={`fas ${isScanning ? 'fa-spinner fa-spin' : 'fa-bolt'} text-[9px]`}></i>
                      Gemini Flash Sentinel Active
                    </span>
                  </div>
                  <textarea
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={`Hi ${member.name}, I saw your listing on Mom & Pop's Hub and wanted to ask about...`}
                    className="w-full bg-black/40 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500 resize-none"
                  />
                </div>

                {/* Live In-Flight Gemini Flash Scam Sentinel Banner */}
                {scamScan && (
                  <div
                    className={`p-3.5 rounded-2xl border text-xs space-y-1 transition-all ${
                      scamScan.riskLevel === 'scam'
                        ? 'bg-rose-950/40 border-rose-500/50 text-rose-200'
                        : scamScan.riskLevel === 'suspicious'
                        ? 'bg-amber-950/40 border-amber-500/50 text-amber-200'
                        : 'bg-emerald-950/30 border-emerald-500/30 text-emerald-200'
                    }`}
                  >
                    <div className="flex items-center justify-between font-orbitron text-[10px] uppercase font-bold tracking-widest">
                      <span>
                        <i
                          className={`fas ${
                            scamScan.riskLevel === 'scam'
                              ? 'fa-triangle-exclamation text-rose-400'
                              : scamScan.riskLevel === 'suspicious'
                              ? 'fa-circle-exclamation text-amber-400'
                              : 'fa-shield-check text-emerald-400'
                          } mr-1.5`}
                        ></i>
                        Flash Sentinel: {scamScan.riskLevel.toUpperCase()}
                      </span>
                      <span className="text-[9px] font-mono opacity-60">Real-Time</span>
                    </div>
                    <p className="leading-relaxed">{scamScan.advisory}</p>
                    {scamScan.flags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {scamScan.flags.map((f) => (
                          <span
                            key={f}
                            className="px-2 py-0.5 rounded-md bg-black/40 text-[9px] font-mono border border-white/10"
                          >
                            {f}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                  <button
                    type="submit"
                    disabled={isBlocked || (scamScan?.riskLevel === 'scam')}
                    className="px-8 py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-orbitron font-black text-xs uppercase tracking-widest transition-all shadow-lg flex items-center gap-2"
                  >
                    <i className="fas fa-paper-plane"></i>
                    Send Message
                  </button>

                  <span className="text-[11px] text-slate-400">
                    <i className="fas fa-lock mr-1 text-emerald-400"></i> Local Mesh Privacy Shielded
                  </span>
                </div>
              </form>
            </>
          ) : (
            /* ANTI-SCAM CONTACT SHIELD */
            <div className="py-6 px-4 md:px-8 text-center space-y-6">
              <div className="w-16 h-16 rounded-3xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center mx-auto text-blue-400 text-2xl shadow-xl">
                <i className="fas fa-shield-halved"></i>
              </div>

              <div className="space-y-2 max-w-lg mx-auto">
                <h3 className="text-xl md:text-2xl font-orbitron font-black text-white uppercase tracking-tight">
                  ANTI-SCAM <span className="text-blue-500">PROTECTED</span> RELAY
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  To protect neighborhood shops from automated bots, scraped emails, and out-of-province scams, direct cold outreach requires either a <strong>Verified Business node</strong> or a <strong>Neighbor Sponsor Code</strong> from a local shop you know in person.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-xl mx-auto pt-2">
                <button
                  type="button"
                  onClick={() => setShowSponsorModal(true)}
                  className="p-4 rounded-2xl bg-amber-600/15 hover:bg-amber-600/25 border border-amber-500/40 text-left space-y-1 transition-all group"
                >
                  <div className="text-xs font-orbitron font-bold text-amber-300 uppercase flex items-center justify-between">
                    <span>Sponsor Code</span>
                    <i className="fas fa-key text-[10px] group-hover:scale-110 transition-transform"></i>
                  </div>
                  <p className="text-[10px] text-slate-400">
                    Free unlock with a code from any local shop.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('comparison')}
                  className="p-4 rounded-2xl bg-blue-600/15 hover:bg-blue-600/25 border border-blue-500/40 text-left space-y-1 transition-all group"
                >
                  <div className="text-xs font-orbitron font-bold text-blue-300 uppercase flex items-center justify-between">
                    <span>Upgrade Shop</span>
                    <i className="fas fa-arrow-up-right-from-square text-[10px] group-hover:scale-110 transition-transform"></i>
                  </div>
                  <p className="text-[10px] text-slate-400">
                    Join as a Verified Pro / Business node.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('iso')}
                  className="p-4 rounded-2xl bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/40 text-left space-y-1 transition-all group"
                >
                  <div className="text-xs font-orbitron font-bold text-emerald-300 uppercase flex items-center justify-between">
                    <span>Post Public ISO</span>
                    <i className="fas fa-magnifying-glass text-[10px] group-hover:scale-110 transition-transform"></i>
                  </div>
                  <p className="text-[10px] text-slate-400">
                    Always 100% free. Verified shops can reply to you.
                  </p>
                </button>
              </div>

              <p className="text-[10px] font-mono text-slate-500">
                Are you a local customer or friend of {member.name}? Ask them for their 4-digit Hub Sponsor Code.
              </p>
            </div>
          )}

          {/* Member Inquiries History */}
          {memberInquiries.length > 0 && (
            <div className="pt-6 border-t border-white/10 space-y-3">
              <div className="text-[10px] font-orbitron text-slate-400 uppercase tracking-widest font-bold">
                Sent Inquiries ({memberInquiries.length})
              </div>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {memberInquiries.map((inq) => (
                  <div key={inq.id} className="p-3.5 rounded-2xl bg-black/40 border border-white/5 space-y-1.5">
                    <div className="flex justify-between items-center text-[10px] text-slate-400">
                      <span className="font-bold text-white">{inq.subject}</span>
                      <span>{inq.createdAt}</span>
                    </div>
                    <p className="text-xs text-slate-300">{inq.message}</p>
                    {inq.replyMessage && (
                      <div className="p-2.5 rounded-xl bg-cyan-950/30 border border-cyan-500/25 text-xs text-cyan-200">
                        <strong>Reply:</strong> {inq.replyMessage}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Redeem Sponsor Code Modal */}
      {showSponsorModal && (
        <div className="fixed inset-0 z-[2000] bg-black/90 backdrop-blur-xl flex items-center justify-center p-4">
          <div className="bg-[#0a0a0c] border border-amber-500/40 rounded-[32px] w-full max-w-md p-8 space-y-5 animate-in zoom-in-95 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-orbitron font-black text-white uppercase">
                  Redeem Neighbor <span className="text-amber-400">Sponsor</span> Code
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Enter the code given to you by a local shop to unlock direct messaging for free.
                </p>
              </div>
              <button
                onClick={() => setShowSponsorModal(false)}
                className="w-9 h-9 rounded-full bg-white/5 text-slate-400 hover:text-white flex items-center justify-center"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            {sponsorError && (
              <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-300 text-xs">
                {sponsorError}
              </div>
            )}

            <input
              type="text"
              value={sponsorInputCode}
              onChange={(e) => setSponsorInputCode(e.target.value.toUpperCase())}
              placeholder="e.g. VOUCH-4291"
              className="w-full bg-black/60 border border-white/10 rounded-2xl p-4 text-center text-lg font-orbitron text-amber-300 tracking-widest outline-none focus:border-amber-500"
            />

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowSponsorModal(false)}
                className="flex-1 py-3 rounded-xl bg-white/5 border border-white/10 text-slate-300 font-orbitron text-[10px] uppercase tracking-widest"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleClaimSponsor}
                className="flex-1 py-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest transition-all"
              >
                Unlock Messaging
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Scam Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-[2000] bg-black/90 backdrop-blur-xl flex items-center justify-center p-4">
          <div className="bg-[#0a0a0c] border border-rose-500/40 rounded-[32px] w-full max-w-md p-8 space-y-5 animate-in zoom-in-95 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-orbitron font-black text-white uppercase">
                  Report <span className="text-rose-400">Suspicious User</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Help keep Mom & Pop's Hub scam-free. Flagged accounts are quarantined from community inboxes.
                </p>
              </div>
              <button
                onClick={() => setShowReportModal(false)}
                className="w-9 h-9 rounded-full bg-white/5 text-slate-400 hover:text-white flex items-center justify-center"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400">
                Reason for Report
              </label>
              <textarea
                rows={3}
                required
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="e.g. Asking for gift cards, fake check, impersonating shop..."
                className="w-full bg-black/50 border border-white/10 rounded-xl p-3 text-xs text-white outline-none focus:border-rose-500 resize-none"
              />
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="flex-1 py-3 rounded-xl bg-white/5 border border-white/10 text-slate-300 font-orbitron text-[10px] uppercase tracking-widest"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReportUser}
                className="flex-1 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest transition-all"
              >
                Submit & Block
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MemberProfileView;
