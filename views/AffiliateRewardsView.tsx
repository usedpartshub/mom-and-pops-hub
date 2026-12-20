import React, { useEffect, useMemo, useState } from 'react';
import {
  AffiliateCommissionRates,
  AffiliateLedgerEntry,
  AffiliateRecurringSubscription,
  AffiliateRedemptionRequest,
  AffiliateRedemptionType,
  AffiliateSpendCategory,
  NavigationIntent,
  User,
  UserRole,
} from '../types';
import {
  getAffiliateLedger,
  getAffiliateRedemptions,
  getAffiliateSubscriptions,
  getCommissionRates,
  getMemberPointsSummary,
  getOrAssignUserReferralCode,
  POINTS_PER_DOLLAR,
  processDueRecurringCommissions,
  recordAffiliateSpendEvent,
  registerRecurringAffiliateDeal,
  requestPointRedemption,
  resolveReferrerByCode,
  saveCommissionRates,
  updateRedemptionStatus,
  verifyLedgerChain,
} from '../utils/affiliateEngine';

interface AffiliateRewardsViewProps {
  user: User | null;
  allUsers: User[];
  onNavigate: (view: any, intent?: NavigationIntent) => void;
}

const REDEMPTION_LABELS: Record<AffiliateRedemptionType, { label: string; isCash: boolean; icon: string }> = {
  cash_etransfer: { label: 'Cash · Interac e-Transfer', isCash: true, icon: 'fa-money-bill-transfer' },
  cash_paypal: { label: 'Cash · PayPal', isCash: true, icon: 'fa-wallet' },
  cash_bank: { label: 'Cash · Direct Bank Transfer', isCash: true, icon: 'fa-building-columns' },
  cash_local: { label: 'Cash · Local Pickup / Cheque', isCash: true, icon: 'fa-hand-holding-dollar' },
  ad_credit: { label: 'Services · Hub Ad Space Credit', isCash: false, icon: 'fa-rectangle-ad' },
  service_credit: { label: 'Services · Local Trade / Dispatch Credit', isCash: false, icon: 'fa-wrench' },
  membership_credit: { label: 'Services · Membership Renewal Credit', isCash: false, icon: 'fa-id-badge' },
};

export const AffiliateRewardsView: React.FC<AffiliateRewardsViewProps> = ({
  user,
  allUsers,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<'wallet' | 'recurring' | 'ledger' | 'admin'>('wallet');
  const [ledger, setLedger] = useState<AffiliateLedgerEntry[]>(() => getAffiliateLedger());
  const [subs, setSubs] = useState<AffiliateRecurringSubscription[]>(() => getAffiliateSubscriptions());
  const [redemptions, setRedemptions] = useState<AffiliateRedemptionRequest[]>(() => getAffiliateRedemptions());
  const [rates, setRates] = useState<AffiliateCommissionRates>(() => getCommissionRates());

  const [copiedKey, setCopiedKey] = useState<'code' | 'link' | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Redemption form state
  const [redeemPoints, setRedeemPoints] = useState('500');
  const [redeemType, setRedeemType] = useState<AffiliateRedemptionType>('cash_etransfer');
  const [redeemDestination, setRedeemDestination] = useState(user?.email || '');

  // Log Business Ad Space / Service Referral form (Admin or authorized referral logging)
  const [showLogDealModal, setShowLogDealModal] = useState(false);
  const [dealReferrerCode, setDealReferrerCode] = useState('');
  const [dealBusinessName, setDealBusinessName] = useState('');
  const [dealCategory, setDealCategory] = useState<AffiliateSpendCategory>('ad_space');
  const [dealAmountUsd, setDealAmountUsd] = useState('150');
  const [dealDescription, setDealDescription] = useState('Featured Local Ad Space Campaign');
  const [dealIsRecurring, setDealIsRecurring] = useState(true);

  // Admin payout note tracking
  const [payoutNoteById, setPayoutNoteById] = useState<Record<string, string>>({});

  const refreshAll = () => {
    setLedger(getAffiliateLedger());
    setSubs(getAffiliateSubscriptions());
    setRedemptions(getAffiliateRedemptions());
    setRates(getCommissionRates());
  };

  useEffect(() => {
    refreshAll();
    window.addEventListener('nexus:affiliate-updated', refreshAll);
    window.addEventListener('nexus:sync-hydrated', refreshAll);
    return () => {
      window.removeEventListener('nexus:affiliate-updated', refreshAll);
      window.removeEventListener('nexus:sync-hydrated', refreshAll);
    };
  }, [user?.id]);

  const isAdmin = user?.role === UserRole.SUPERADMIN || user?.role === UserRole.VIP_FAMILY;
  const myReferralCode = useMemo(() => (user ? getOrAssignUserReferralCode(user) : ''), [user]);
  const myInviteUrl = useMemo(() => {
    if (!myReferralCode || typeof window === 'undefined') return '';
    return `${window.location.origin}/?ref=${encodeURIComponent(myReferralCode)}`;
  }, [myReferralCode]);

  const summary = useMemo(
    () => (user ? getMemberPointsSummary(user.id) : null),
    [user, ledger, subs, redemptions]
  );

  const chainAudit = useMemo(() => verifyLedgerChain(ledger), [ledger]);

  const myLedger = useMemo(
    () => (user ? ledger.filter(e => e.referrerUserId === user.id) : []),
    [user, ledger]
  );
  const mySubs = useMemo(
    () => (user ? subs.filter(s => s.referrerUserId === user.id) : []),
    [user, subs]
  );
  const myRedemptions = useMemo(
    () => (user ? redemptions.filter(r => r.userId === user.id) : []),
    [user, redemptions]
  );
  const referredMembers = useMemo(
    () => (user ? allUsers.filter(u => u.referredByUserId === user.id) : []),
    [user, allUsers]
  );

  const handleCopy = (val: string, kind: 'code' | 'link') => {
    navigator.clipboard.writeText(val).then(() => {
      setCopiedKey(kind);
      setTimeout(() => setCopiedKey(null), 2000);
    });
  };

  const handleRedeem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const res = requestPointRedemption({
      user,
      points: Number(redeemPoints),
      redemptionType: redeemType,
      destination: redeemDestination,
    });
    if (!res.ok) {
      setNotice({ type: 'err', text: res.error || 'Could not process redemption.' });
      return;
    }
    const isCash = REDEMPTION_LABELS[redeemType].isCash;
    setNotice({
      type: 'ok',
      text: isCash
        ? `Cashout request queued for $${res.request!.usdValue.toFixed(2)} (${res.request!.pointsRedeemed.toLocaleString()} pts) via ${REDEMPTION_LABELS[redeemType].label}.`
        : `Converted ${res.request!.pointsRedeemed.toLocaleString()} pts ($${res.request!.usdValue.toFixed(2)}) into Hub service credit.`,
    });
    refreshAll();
  };

  const handleLogDealSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetCode = dealReferrerCode.trim() || myReferralCode;
    const referrer = resolveReferrerByCode(targetCode, allUsers);
    if (!referrer) {
      setNotice({ type: 'err', text: `No member found matching referral code "${targetCode}".` });
      return;
    }

    const amount = Number(dealAmountUsd);
    if (!Number.isFinite(amount) || amount <= 0 || !dealBusinessName.trim()) {
      setNotice({ type: 'err', text: 'Enter a valid business name and spend amount.' });
      return;
    }

    if (dealIsRecurring) {
      const res = registerRecurringAffiliateDeal({
        referrerUserId: referrer.userId,
        referrerName: referrer.name,
        referrerCode: referrer.referralCode,
        referredBusinessName: dealBusinessName.trim(),
        category: dealCategory,
        title: dealDescription.trim() || 'Recurring Ad Space',
        monthlyUsd: amount,
        sourceType: dealCategory === 'membership' ? 'membership' : dealCategory === 'ad_space' ? 'ad_space' : 'service',
      });
      if (res?.entry) {
        setNotice({
          type: 'ok',
          text: `Recurring ${dealCategory.replace('_', ' ')} deal registered for ${referrer.name}: +${res.entry.pointsAwarded.toLocaleString()} pts/mo ($${(res.entry.pointsAwarded / POINTS_PER_DOLLAR).toFixed(2)}/mo).`,
        });
      }
    } else {
      const evt = recordAffiliateSpendEvent({
        referrerUserId: referrer.userId,
        referrerName: referrer.name,
        referrerCode: referrer.referralCode,
        referredBusinessName: dealBusinessName.trim(),
        category: dealCategory,
        description: dealDescription.trim() || 'Platform Spend',
        grossUsd: amount,
        isRecurring: false,
      });
      if (evt) {
        setNotice({
          type: 'ok',
          text: `Credited +${evt.pointsAwarded.toLocaleString()} pts ($${(evt.pointsAwarded / POINTS_PER_DOLLAR).toFixed(2)}) to ${referrer.name}.`,
        });
      }
    }

    setShowLogDealModal(false);
    setDealBusinessName('');
    refreshAll();
  };

  if (!user || !summary) {
    return (
      <div className="p-10 max-w-3xl mx-auto text-center space-y-6">
        <h2 className="text-3xl font-orbitron font-black text-white uppercase">Affiliate &amp; Cash Rewards</h2>
        <p className="text-sm text-slate-400">
          Sign in or join Mom &amp; Pop's Hub to get your referral code, bring in local businesses, and earn tamper-proof points redeemable for real cash or services.
        </p>
        <div className="flex justify-center gap-4">
          <button
            type="button"
            onClick={() => onNavigate('login')}
            className="px-6 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-orbitron text-xs font-black uppercase"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => onNavigate('onboarding')}
            className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-xs font-black uppercase"
          >
            Join Hub
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-10 max-w-[1500px] mx-auto space-y-8 pb-24 animate-in fade-in duration-500 font-mono">
      {/* HEADER + SHARE BAR */}
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-6 border-b border-white/10 pb-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="px-3 py-1 rounded-full bg-emerald-600/20 border border-emerald-500/35 text-emerald-300 font-orbitron text-[10px] font-black uppercase">
              <i className="fas fa-shield-check mr-1.5"></i>
              {chainAudit.valid ? 'Tamper-Proof Point Chain Verified' : `Chain Warning (${chainAudit.tamperedCount})`}
            </span>
            <span className="px-3 py-1 rounded-full bg-blue-600/20 border border-blue-500/35 text-blue-300 font-orbitron text-[10px] font-black uppercase">
              100 Pts = $1.00 Cash or Services
            </span>
          </div>
          <h2 className="text-3xl md:text-5xl font-orbitron font-black uppercase tracking-tighter text-white">
            Affiliate <span className="text-emerald-400">Rewards</span>
          </h2>
          <p className="text-xs text-slate-400 max-w-2xl">
            Bring in new members or local businesses buying memberships, ad space, or services. Earn recurring monthly points that cash out 1:1 in real dollars or Hub services—zero lock-in.
          </p>
        </div>

        <div className="bg-[#0a0a0c] border border-white/10 rounded-3xl p-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-4 w-full xl:w-auto shadow-xl">
          <div className="space-y-1">
            <div className="text-[9px] font-orbitron uppercase tracking-widest text-slate-400">Your Referral Code</div>
            <div className="text-lg font-black text-cyan-300 tracking-wider">{myReferralCode}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleCopy(myReferralCode, 'code')}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-orbitron font-bold uppercase text-white"
            >
              <i className={`fas ${copiedKey === 'code' ? 'fa-check text-emerald-400' : 'fa-copy'} mr-1.5`}></i>
              {copiedKey === 'code' ? 'Copied Code' : 'Copy Code'}
            </button>
            <button
              type="button"
              onClick={() => handleCopy(myInviteUrl, 'link')}
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-orbitron font-bold uppercase text-white shadow-lg"
            >
              <i className={`fas ${copiedKey === 'link' ? 'fa-check' : 'fa-link'} mr-1.5`}></i>
              {copiedKey === 'link' ? 'Copied Link' : 'Copy Invite Link'}
            </button>
          </div>
        </div>
      </div>

      {notice && (
        <div
          className={`px-5 py-3.5 rounded-2xl border text-xs flex items-center justify-between gap-4 ${
            notice.type === 'ok'
              ? 'bg-emerald-600/15 border-emerald-500/35 text-emerald-200'
              : 'bg-rose-600/15 border-rose-500/35 text-rose-200'
          }`}
        >
          <span>
            <i className={`fas ${notice.type === 'ok' ? 'fa-circle-check' : 'fa-triangle-exclamation'} mr-2`}></i>
            {notice.text}
          </span>
          <button type="button" onClick={() => setNotice(null)} className="text-slate-400 hover:text-white">
            <i className="fas fa-times"></i>
          </button>
        </div>
      )}

      {/* TOP SUMMARY CARDS + COMMISSION RATES */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0a0a0c] border border-emerald-500/25 rounded-3xl p-6 space-y-1.5">
          <div className="text-[10px] font-orbitron uppercase tracking-widest text-emerald-400 font-black">
            Available Balance
          </div>
          <div className="text-3xl font-black text-white tabular-nums">
            {summary.availablePoints.toLocaleString()} <span className="text-xs text-slate-400">pts</span>
          </div>
          <div className="text-xs text-emerald-300 font-bold">
            = ${summary.availableUsd.toFixed(2)} USD Cash / Credit Value
          </div>
        </div>

        <div className="bg-[#0a0a0c] border border-blue-500/25 rounded-3xl p-6 space-y-1.5">
          <div className="text-[10px] font-orbitron uppercase tracking-widest text-blue-400 font-black">
            Recurring Monthly Yield
          </div>
          <div className="text-3xl font-black text-white tabular-nums">
            +{summary.recurringMonthlyPoints.toLocaleString()} <span className="text-xs text-slate-400">pts/mo</span>
          </div>
          <div className="text-xs text-blue-300 font-bold">
            ${summary.recurringMonthlyUsd.toFixed(2)}/mo across {summary.activeRecurringCount} active deal(s)
          </div>
        </div>

        <div className="bg-[#0a0a0c] border border-amber-500/25 rounded-3xl p-6 space-y-1.5">
          <div className="text-[10px] font-orbitron uppercase tracking-widest text-amber-400 font-black">
            Cashed Out / Pending
          </div>
          <div className="text-3xl font-black text-white tabular-nums">
            ${(summary.paidOutUsd + summary.pendingUsd).toFixed(2)}
          </div>
          <div className="text-xs text-slate-400">
            Paid: ${summary.paidOutUsd.toFixed(2)} • Pending: ${summary.pendingUsd.toFixed(2)}
          </div>
        </div>

        <div className="bg-[#0a0a0c] border border-white/10 rounded-3xl p-6 space-y-2">
          <div className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-black">
            Active Commission Splits
          </div>
          <div className="grid grid-cols-3 gap-2 text-center pt-1">
            <div className="bg-black/50 p-2 rounded-xl border border-white/5">
              <div className="text-sm font-black text-cyan-300">{rates.membershipPct}%</div>
              <div className="text-[8px] uppercase text-slate-500">Memberships</div>
            </div>
            <div className="bg-black/50 p-2 rounded-xl border border-white/5">
              <div className="text-sm font-black text-emerald-300">{rates.adSpacePct}%</div>
              <div className="text-[8px] uppercase text-slate-500">Ad Space</div>
            </div>
            <div className="bg-black/50 p-2 rounded-xl border border-white/5">
              <div className="text-sm font-black text-amber-300">{rates.servicesPct}%</div>
              <div className="text-[8px] uppercase text-slate-500">Services</div>
            </div>
          </div>
        </div>
      </div>

      {/* TABS + RECORD DEAL CTA */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'wallet', label: 'Cashout & Service Redeem', icon: 'fa-hand-holding-dollar' },
            { id: 'recurring', label: `Referrals & Ad Deals (${mySubs.length})`, icon: 'fa-arrows-rotate' },
            { id: 'ledger', label: `Verified Point Ledger (${myLedger.length})`, icon: 'fa-link' },
            ...(isAdmin ? [{ id: 'admin', label: `Admin Payouts & Rates (${redemptions.filter(r => r.status === 'pending').length})`, icon: 'fa-sliders' }] : []),
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-5 py-3.5 font-orbitron text-[10px] font-black uppercase tracking-widest border-b-2 transition-all flex items-center gap-2 ${
                activeTab === tab.id
                  ? 'border-emerald-400 text-emerald-300 bg-emerald-500/10'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              <i className={`fas ${tab.icon}`}></i> {tab.label}
            </button>
          ))}
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => {
              setDealReferrerCode(myReferralCode);
              setShowLogDealModal(true);
            }}
            className="mb-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest flex items-center gap-2"
          >
            <i className="fas fa-plus"></i> Attribute Business Ad / Service Spend
          </button>
        )}
      </div>

      {/* TAB 1: WALLET & REDEEM (CASH OR SERVICES) */}
      {activeTab === 'wallet' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form
            onSubmit={handleRedeem}
            className="lg:col-span-6 bg-[#0a0a0c] border border-white/10 rounded-3xl p-6 md:p-8 space-y-5"
          >
            <div className="space-y-1">
              <div className="text-[10px] font-orbitron uppercase tracking-widest text-emerald-400 font-black">
                Zero Lock-In Guarantee
              </div>
              <h3 className="text-xl font-orbitron font-black text-white uppercase">
                Convert Points to Cash or Services
              </h3>
              <p className="text-xs text-slate-400">
                Take real cash anytime with zero platform penalty, or apply points toward ad space, services, or membership renewals—your choice.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block text-[9px] font-orbitron uppercase text-slate-400 mb-1.5">
                  Points to Redeem (Min {rates.minCashoutPoints})
                </label>
                <input
                  type="number"
                  min={rates.minCashoutPoints}
                  step={100}
                  value={redeemPoints}
                  onChange={(e) => setRedeemPoints(e.target.value)}
                  className="w-full bg-black border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-emerald-500"
                />
                <div className="text-[10px] text-emerald-400 mt-1 font-bold">
                  Payout Value: ${(Math.max(0, Number(redeemPoints) || 0) / POINTS_PER_DOLLAR).toFixed(2)} USD
                </div>
              </div>

              <div>
                <label className="block text-[9px] font-orbitron uppercase text-slate-400 mb-1.5">
                  Payout / Service Option
                </label>
                <select
                  value={redeemType}
                  onChange={(e) => setRedeemType(e.target.value as AffiliateRedemptionType)}
                  className="w-full bg-black border border-white/10 rounded-xl px-3.5 py-3 text-white outline-none focus:border-emerald-500"
                >
                  {(Object.keys(REDEMPTION_LABELS) as AffiliateRedemptionType[]).map(k => (
                    <option key={k} value={k}>
                      {REDEMPTION_LABELS[k].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="text-xs">
              <label className="block text-[9px] font-orbitron uppercase text-slate-400 mb-1.5">
                {REDEMPTION_LABELS[redeemType].isCash
                  ? 'Cash Payout Destination (e-Transfer Email, PayPal, or Pickup Note)'
                  : 'Service / Ad Account Note'}
              </label>
              <input
                type="text"
                required
                value={redeemDestination}
                onChange={(e) => setRedeemDestination(e.target.value)}
                placeholder={
                  REDEMPTION_LABELS[redeemType].isCash
                    ? 'you@example.com or Boissevain pickup'
                    : 'Apply to Ad Studio / Membership / Rent'
                }
                className="w-full bg-black border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-emerald-500"
              />
            </div>

            <button
              type="submit"
              disabled={summary.availablePoints < rates.minCashoutPoints}
              className="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-orbitron text-xs font-black uppercase tracking-widest shadow-lg transition-all"
            >
              {REDEMPTION_LABELS[redeemType].isCash ? 'Request Cash Payout' : 'Redeem for Hub Service Credit'}
            </button>
          </form>

          <div className="lg:col-span-6 bg-[#0a0a0c] border border-white/10 rounded-3xl p-6 md:p-8 space-y-5">
            <h3 className="text-lg font-orbitron font-black text-white uppercase">
              Your Cashout &amp; Service History
            </h3>
            {myRedemptions.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500 space-y-2">
                <i className="fas fa-receipt text-2xl opacity-40"></i>
                <p>No redemptions yet. Share your code ({myReferralCode}) to start earning points.</p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
                {myRedemptions.map(r => (
                  <div key={r.id} className="p-4 rounded-2xl bg-black/50 border border-white/5 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="font-bold text-white flex items-center gap-2">
                        <i className={`fas ${REDEMPTION_LABELS[r.redemptionType]?.icon || 'fa-dollar-sign'} text-emerald-400`}></i>
                        {REDEMPTION_LABELS[r.redemptionType]?.label || r.redemptionType}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {r.destination} • {new Date(r.createdAt).toLocaleDateString()}
                      </div>
                      {r.payoutNote && <div className="text-[10px] text-cyan-300 mt-0.5">{r.payoutNote}</div>}
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-black text-emerald-300">${r.usdValue.toFixed(2)}</div>
                      <div className="text-[9px] text-slate-500">{r.pointsRedeemed.toLocaleString()} pts</div>
                      <span
                        className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[8px] font-orbitron uppercase ${
                          r.status === 'paid'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : r.status === 'pending'
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {r.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: REFERRALS & RECURRING DEALS */}
      {activeTab === 'recurring' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[#0a0a0c] border border-white/10 rounded-3xl p-6 space-y-4">
              <h3 className="text-base font-orbitron font-black text-white uppercase">
                Active Recurring Monthly Income Streams ({mySubs.length})
              </h3>
              {mySubs.length === 0 ? (
                <p className="text-xs text-slate-500 py-6">
                  When a member you referred upgrades to a paid membership or a business rents recurring ad space / traffic slots using your code, monthly commissions appear here.
                </p>
              ) : (
                <div className="space-y-3">
                  {mySubs.map(sub => {
                    const monthlyPts = Math.round(sub.monthlyUsd * (sub.commissionPct / 100) * POINTS_PER_DOLLAR);
                    return (
                      <div key={sub.id} className="p-4 rounded-2xl bg-black/50 border border-white/10 flex items-center justify-between gap-4 text-xs">
                        <div>
                          <div className="font-bold text-white">{sub.title}</div>
                          <div className="text-[10px] text-slate-400">
                            Client: <strong className="text-slate-200">{sub.referredBusinessName}</strong> • {sub.category.replace('_', ' ')} ({sub.commissionPct}% of ${sub.monthlyUsd}/mo)
                          </div>
                          {sub.lastCreditedMonth && (
                            <div className="text-[9px] text-emerald-400 mt-0.5">
                              Last credited cycle: {sub.lastCreditedMonth}
                            </div>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-black text-emerald-300">+{monthlyPts.toLocaleString()} pts/mo</div>
                          <div className="text-[10px] text-slate-400">${(monthlyPts / POINTS_PER_DOLLAR).toFixed(2)}/mo</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-[#0a0a0c] border border-white/10 rounded-3xl p-6 space-y-4">
              <h3 className="text-base font-orbitron font-black text-white uppercase">
                Members &amp; Businesses You Referred ({referredMembers.length})
              </h3>
              {referredMembers.length === 0 ? (
                <p className="text-xs text-slate-500 py-6">
                  No signed-up members attributed yet. Share your link (<span className="text-cyan-300">{myReferralCode}</span>) so anyone signing up locks in your commission forever.
                </p>
              ) : (
                <div className="space-y-3">
                  {referredMembers.map(m => (
                    <div key={m.id} className="p-4 rounded-2xl bg-black/50 border border-white/10 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-bold text-white">{m.businessName || m.name}</div>
                        <div className="text-[10px] text-slate-400">{m.region || 'Local Area'} • Tier: {m.tier}</div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-blue-500/15 border border-blue-500/30 text-[9px] font-orbitron uppercase text-blue-300">
                        {m.role}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: TAMPER-PROOF LEDGER */}
      {activeTab === 'ledger' && (
        <div className="bg-[#0a0a0c] border border-white/10 rounded-3xl p-6 md:p-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-orbitron font-black text-white uppercase">Chained Point Audit Ledger</h3>
              <p className="text-[11px] text-slate-400">
                Every commission entry is fingerprinted against the previous entry hash so point balances are derived from verifiable events rather than editable numbers.
              </p>
            </div>
            <span className="px-3 py-1.5 rounded-xl bg-emerald-600/15 border border-emerald-500/30 text-[10px] font-orbitron text-emerald-300 uppercase">
              {chainAudit.valid ? 'Integrity 100% Intact' : 'Tampering Detected'}
            </span>
          </div>

          {myLedger.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">No point transactions recorded yet.</div>
          ) : (
            <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
              {myLedger.map(evt => (
                <div key={evt.id} className="p-4 rounded-2xl bg-black/50 border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-white">{evt.referredBusinessName}</span>
                      <span className="px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 text-[9px] uppercase font-orbitron">
                        {evt.category.replace('_', ' ')}
                      </span>
                      {evt.isRecurring && (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[9px] uppercase font-orbitron">
                          Recurring · {evt.billingCycle}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-300">{evt.description}</div>
                    <div className="text-[9px] text-slate-500 font-mono">
                      Gross ${evt.grossUsd.toFixed(2)} × {evt.commissionPct}% • Hash #{evt.entryHash.slice(0, 10)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-base font-black text-emerald-300">+{evt.pointsAwarded.toLocaleString()} pts</div>
                    <div className="text-[10px] text-slate-400">(${(evt.pointsAwarded / POINTS_PER_DOLLAR).toFixed(2)})</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: ADMIN PAYOUTS & COMMISSION RULES */}
      {activeTab === 'admin' && isAdmin && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-[#0a0a0c] border border-white/10 rounded-3xl p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-orbitron font-black text-white uppercase">Commission % &amp; Monthly Cycle</h3>
                <button
                  type="button"
                  onClick={() => {
                    const res = processDueRecurringCommissions();
                    setNotice({
                      type: 'ok',
                      text:
                        res.creditedCount > 0
                          ? `Processed recurring cycle: credited +${res.totalPointsCredited.toLocaleString()} pts across ${res.creditedCount} active recurring deal(s).`
                          : 'All active recurring referrals are already credited for this month.',
                    });
                    refreshAll();
                  }}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-orbitron text-[9px] font-black uppercase"
                >
                  Run Monthly Cycle
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[9px] font-orbitron uppercase text-slate-400 mb-1">Membership Split (% · Min 20%)</label>
                  <input
                    type="number"
                    min={20}
                    max={50}
                    value={rates.membershipPct}
                    onChange={(e) => setRates({ ...rates, membershipPct: Number(e.target.value) })}
                    className="w-full bg-black border border-white/10 rounded-xl px-3 py-2 text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[9px] font-orbitron uppercase text-slate-400 mb-1">Ad Space Split (%)</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={rates.adSpacePct}
                    onChange={(e) => setRates({ ...rates, adSpacePct: Number(e.target.value) })}
                    className="w-full bg-black border border-white/10 rounded-xl px-3 py-2 text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[9px] font-orbitron uppercase text-slate-400 mb-1">Services Split (%)</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={rates.servicesPct}
                    onChange={(e) => setRates({ ...rates, servicesPct: Number(e.target.value) })}
                    className="w-full bg-black border border-white/10 rounded-xl px-3 py-2 text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[9px] font-orbitron uppercase text-slate-400 mb-1">Min Cashout (Pts)</label>
                  <input
                    type="number"
                    min={100}
                    step={100}
                    value={rates.minCashoutPoints}
                    onChange={(e) => setRates({ ...rates, minCashoutPoints: Number(e.target.value) })}
                    className="w-full bg-black border border-white/10 rounded-xl px-3 py-2 text-white outline-none"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const normalizedRates = {
                    ...rates,
                    membershipPct: Math.max(20, Number(rates.membershipPct) || 20),
                  };
                  setRates(normalizedRates);
                  saveCommissionRates(normalizedRates);
                  setNotice({ type: 'ok', text: 'Updated affiliate commission rates & cashout rules (membership minimum 20%).' });
                }}
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest"
              >
                Save Commission Rules
              </button>
            </div>

            <div className="lg:col-span-7 bg-[#0a0a0c] border border-white/10 rounded-3xl p-6 space-y-4">
              <h3 className="text-base font-orbitron font-black text-white uppercase">
                Member Cashout &amp; Redemption Queue ({redemptions.length})
              </h3>
              {redemptions.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">No cashout requests yet.</p>
              ) : (
                <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
                  {redemptions.map(r => (
                    <div key={r.id} className="p-4 rounded-2xl bg-black/50 border border-white/10 space-y-3 text-xs">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-bold text-white">{r.userName} • ${r.usdValue.toFixed(2)} ({r.pointsRedeemed.toLocaleString()} pts)</div>
                          <div className="text-[10px] text-slate-400">
                            {REDEMPTION_LABELS[r.redemptionType]?.label} → <strong className="text-cyan-300">{r.destination}</strong>
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[9px] font-orbitron uppercase ${
                            r.status === 'paid'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : r.status === 'pending'
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {r.status}
                        </span>
                      </div>

                      {r.status === 'pending' && (
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/5">
                          <input
                            type="text"
                            placeholder="Ref # / e-Transfer note (optional)"
                            value={payoutNoteById[r.id] || ''}
                            onChange={(e) => setPayoutNoteById({ ...payoutNoteById, [r.id]: e.target.value })}
                            className="flex-grow bg-black border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              updateRedemptionStatus(r.id, 'paid', payoutNoteById[r.id] || 'Cash payout sent');
                              refreshAll();
                            }}
                            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-orbitron text-[9px] font-black uppercase"
                          >
                            Mark Paid
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              updateRedemptionStatus(r.id, 'canceled', 'Canceled by admin');
                              refreshAll();
                            }}
                            className="px-3 py-1.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/40 text-rose-300 font-orbitron text-[9px] uppercase"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* RECORD AD SPACE / SERVICE SPEND MODAL */}
      {showLogDealModal && (
        <div className="fixed inset-0 z-[5000] bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleLogDealSubmit}
            className="bg-[#0a0a0c] border border-white/15 rounded-3xl max-w-lg w-full p-6 md:p-8 space-y-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-lg font-orbitron font-black text-white uppercase">
                Credit Referral Spend / Ad Deal
              </h3>
              <button type="button" onClick={() => setShowLogDealModal(false)} className="text-slate-400 hover:text-white">
                <i className="fas fa-times"></i>
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="block text-[9px] font-orbitron uppercase text-slate-400 mb-1">Bringing-In Member Code</label>
                <input
                  type="text"
                  required
                  value={dealReferrerCode}
                  onChange={(e) => setDealReferrerCode(e.target.value.toUpperCase())}
                  placeholder="AFF-..."
                  className="w-full bg-black border border-white/10 rounded-xl px-3.5 py-2.5 text-white outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-[9px] font-orbitron uppercase text-slate-400 mb-1">Spending Business / Member Name</label>
                <input
                  type="text"
                  required
                  value={dealBusinessName}
                  onChange={(e) => setDealBusinessName(e.target.value)}
                  placeholder="e.g. Boissevain Auto Glass"
                  className="w-full bg-black border border-white/10 rounded-xl px-3.5 py-2.5 text-white outline-none focus:border-blue-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[9px] font-orbitron uppercase text-slate-400 mb-1">Spend Category</label>
                  <select
                    value={dealCategory}
                    onChange={(e) => setDealCategory(e.target.value as AffiliateSpendCategory)}
                    className="w-full bg-black border border-white/10 rounded-xl px-3 py-2.5 text-white outline-none"
                  >
                    <option value="ad_space">Ad Space ({rates.adSpacePct}%)</option>
                    <option value="membership">Membership ({rates.membershipPct}%)</option>
                    <option value="services">Platform Services ({rates.servicesPct}%)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[9px] font-orbitron uppercase text-slate-400 mb-1">Gross Spend ($ USD)</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={dealAmountUsd}
                    onChange={(e) => setDealAmountUsd(e.target.value)}
                    className="w-full bg-black border border-white/10 rounded-xl px-3 py-2.5 text-white outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[9px] font-orbitron uppercase text-slate-400 mb-1">Description</label>
                <input
                  type="text"
                  value={dealDescription}
                  onChange={(e) => setDealDescription(e.target.value)}
                  className="w-full bg-black border border-white/10 rounded-xl px-3.5 py-2.5 text-white outline-none"
                />
              </div>
              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-black/50 border border-white/10 cursor-pointer">
                <input
                  type="checkbox"
                  checked={dealIsRecurring}
                  onChange={(e) => setDealIsRecurring(e.target.checked)}
                  className="accent-emerald-500"
                />
                <span className="text-slate-300">Recurring monthly commission (e.g. monthly ad space / membership)</span>
              </label>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowLogDealModal(false)}
                className="px-4 py-2.5 rounded-xl bg-white/5 text-slate-300 font-orbitron text-[10px] uppercase"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-orbitron text-[10px] font-black uppercase"
              >
                Credit Points
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default AffiliateRewardsView;
