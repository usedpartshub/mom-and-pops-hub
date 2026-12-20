import React, { useState, useEffect, useMemo } from 'react';
import { User, NicheType, NICHES, NavigationIntent } from '../types';
import { safeReadCollection, safeWriteCollection } from '../utils/communityMatch';
import { buildFaqSchemaJsonLd, getStoredSiloBlueprints } from '../utils/seoSiloEngine';
import { registerRecurringAffiliateDeal, resolveReferrerByCode } from '../utils/affiliateEngine';

export interface RentedSlot {
  id: string;
  slug: string; // e.g., /emergency-plumber-winnipeg or plumber-winnipeg
  title: string;
  niche: NicheType;
  region: string;
  isActive: boolean;
  expirationDate: string; // YYYY-MM-DD
  routingMode: 'dynamic_swap' | 'client_redirect' | 'iframe_overlay';
  clientTargetUrl: string; // Used for modes 2 & 3
  clientLead: {
    businessName: string;
    phone: string;
    email: string;
    webhookUrl: string;
  };
  houseDetails: {
    businessName: string;
    phone: string;
    email: string;
  };
  metrics: {
    pageviews: number;
    phoneClicks: number;
    formSubmissions: number;
    outboundRedirects: number;
  };
  monthlyRentUsd: number;
  targetCpc: number;
  referredByCode?: string;
  createdAt: string;
}

export const RENTED_SLOTS_STORAGE_KEY = 'nexus_rented_slots_v2';
export const RENTED_EVENTS_STORAGE_KEY = 'nexus_rented_events_v2';

export interface RentedEventLog {
  id: string;
  slotId: string;
  slug: string;
  eventType: 'pageview' | 'phone_click' | 'form_submission' | 'redirect';
  clientName: string;
  timestamp: string;
  details?: string;
}

export function getDefaultRentedSlots(): RentedSlot[] {
  const today = new Date();
  const nextMonth = new Date();
  nextMonth.setMonth(today.getMonth() + 1);
  const expStr = nextMonth.toISOString().split('T')[0];

  return [
    {
      id: 'slot-1',
      slug: 'emergency-plumber-winnipeg',
      title: 'Emergency 24/7 Plumber Winnipeg',
      niche: NicheType.LABOR,
      region: 'Winnipeg',
      isActive: true,
      expirationDate: expStr,
      routingMode: 'dynamic_swap',
      clientTargetUrl: 'https://winnipeg-plumb-pro.example.com',
      clientLead: {
        businessName: 'Apex Hydro & Drain Pros',
        phone: '(204) 555-0199',
        email: 'dispatch@apexhydropros.ca',
        webhookUrl: 'https://webhook.site/example-plumber',
      },
      houseDetails: {
        businessName: "Mom & Pop's Hub Neighborhood Dispatch",
        phone: '(204) 555-0100',
        email: 'dispatch@usedpartshub.ca',
      },
      metrics: { pageviews: 342, phoneClicks: 48, formSubmissions: 19, outboundRedirects: 12 },
      monthlyRentUsd: 350,
      targetCpc: 4.50,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'slot-2',
      slug: 'heavy-duty-diesel-repair',
      title: 'Heavy Duty Diesel Mobile Repair',
      niche: NicheType.MECHANICAL,
      region: 'Western Canada',
      isActive: true,
      expirationDate: expStr,
      routingMode: 'iframe_overlay',
      clientTargetUrl: 'https://example.com/diesel-fleet',
      clientLead: {
        businessName: 'Prairie Iron Diesel Services',
        phone: '(204) 555-0188',
        email: 'service@prairieirondiesel.ca',
        webhookUrl: '',
      },
      houseDetails: {
        businessName: "Mom & Pop's Hub Parts Desk",
        phone: '(204) 555-0100',
        email: 'parts@usedpartshub.ca',
      },
      metrics: { pageviews: 512, phoneClicks: 71, formSubmissions: 28, outboundRedirects: 45 },
      monthlyRentUsd: 500,
      targetCpc: 6.00,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'slot-3',
      slug: 'commercial-florist-events',
      title: 'Wedding & Event Floral Design',
      niche: NicheType.FLORIST,
      region: 'Brandon',
      isActive: false,
      expirationDate: '2025-01-01', // Expired -> triggers House fallback
      routingMode: 'client_redirect',
      clientTargetUrl: 'https://brandonfloral.example.com',
      clientLead: {
        businessName: 'Botanica Studio',
        phone: '(204) 555-0144',
        email: 'hello@botanicastudio.ca',
        webhookUrl: '',
      },
      houseDetails: {
        businessName: "Mom & Pop's Hub Floral Direct",
        phone: '(204) 555-0100',
        email: 'events@usedpartshub.ca',
      },
      metrics: { pageviews: 89, phoneClicks: 5, formSubmissions: 2, outboundRedirects: 31 },
      monthlyRentUsd: 200,
      targetCpc: 3.00,
      createdAt: new Date().toISOString(),
    }
  ];
}

export function getStoredRentedSlots(): RentedSlot[] {
  const stored = safeReadCollection<RentedSlot>(RENTED_SLOTS_STORAGE_KEY);
  if (!stored || stored.length === 0) {
    const defaults = getDefaultRentedSlots();
    safeWriteCollection(RENTED_SLOTS_STORAGE_KEY, defaults);
    return defaults;
  }
  return stored;
}

export function logRentedEvent(slotId: string, slug: string, eventType: RentedEventLog['eventType'], clientName: string, details?: string) {
  const events = safeReadCollection<RentedEventLog>(RENTED_EVENTS_STORAGE_KEY) || [];
  events.unshift({
    id: 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    slotId,
    slug,
    eventType,
    clientName,
    timestamp: new Date().toISOString(),
    details,
  });
  safeWriteCollection(RENTED_EVENTS_STORAGE_KEY, events.slice(0, 500));

  // Update slot metrics in storage
  const slots = getStoredRentedSlots();
  const slot = slots.find(s => s.id === slotId);
  if (slot) {
    if (eventType === 'pageview') slot.metrics.pageviews++;
    if (eventType === 'phone_click') slot.metrics.phoneClicks++;
    if (eventType === 'form_submission') slot.metrics.formSubmissions++;
    if (eventType === 'redirect') slot.metrics.outboundRedirects++;
    safeWriteCollection(RENTED_SLOTS_STORAGE_KEY, slots);
  }
}

export interface RankAndRentProps {
  user: User | null;
  setView: (view: any, intent?: NavigationIntent) => void;
  initialPreviewSlug?: string;
  niche?: NicheType;
}

export const RankAndRentView: React.FC<RankAndRentProps> = ({ user, setView, initialPreviewSlug }) => {
  const [slots, setSlots] = useState<RentedSlot[]>(() => getStoredRentedSlots());
  const [activeTab, setActiveTab] = useState<'slots' | 'analytics' | 'revenue'>('slots');
  const [editingSlot, setEditingSlot] = useState<RentedSlot | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [previewSlug, setPreviewSlug] = useState<string | null>(initialPreviewSlug || null);
  const [previewLeadFormSuccess, setPreviewLeadFormSuccess] = useState(false);
  const [previewFormName, setPreviewFormName] = useState('');
  const [previewFormPhone, setPreviewFormPhone] = useState('');
  const [previewFormMsg, setPreviewFormMsg] = useState('');
  const [redirectNotice, setRedirectNotice] = useState<{ url: string; clientName: string } | null>(null);
  const [events, setEvents] = useState<RentedEventLog[]>(() => safeReadCollection<RentedEventLog>(RENTED_EVENTS_STORAGE_KEY) || []);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [iframeWarning, setIframeWarning] = useState<string | null>(null);
  const [previewFormError, setPreviewFormError] = useState<string | null>(null);
  const [houseRentNotice, setHouseRentNotice] = useState<string | null>(null);
  const [showPlainGatewayView, setShowPlainGatewayView] = useState(false);
  const [copiedPreviewSchema, setCopiedPreviewSchema] = useState(false);

  const isSlotExpired = (expDate: string): boolean => {
    if (!expDate) return false;
    const today = new Date().toISOString().split('T')[0];
    return expDate < today;
  };

  const refreshSlotsAndEvents = () => {
    setSlots(getStoredRentedSlots());
    setEvents(safeReadCollection<RentedEventLog>(RENTED_EVENTS_STORAGE_KEY) || []);
  };

  useEffect(() => {
    refreshSlotsAndEvents();
    window.addEventListener('nexus:rented-slots-updated', refreshSlotsAndEvents);
    window.addEventListener('nexus:sync-hydrated', refreshSlotsAndEvents);
    return () => {
      window.removeEventListener('nexus:rented-slots-updated', refreshSlotsAndEvents);
      window.removeEventListener('nexus:sync-hydrated', refreshSlotsAndEvents);
    };
  }, []);

  // Top-level hook for logging live preview pageview safely
  useEffect(() => {
    if (!previewSlug) return;
    setIframeWarning(null);
    setPreviewFormError(null);
    setHouseRentNotice(null);
    setShowPlainGatewayView(false);
    setPreviewLeadFormSuccess(false);

    const currentSlots = getStoredRentedSlots();
    const matched = currentSlots.find(s => s.slug === previewSlug);
    if (!matched) return;
    const expired = isSlotExpired(matched.expirationDate);
    const active = matched.isActive && !expired;
    const business = active ? matched.clientLead.businessName : matched.houseDetails.businessName;
    logRentedEvent(matched.id, matched.slug, 'pageview', business);
    refreshSlotsAndEvents();
  }, [previewSlug]);

  const matchedSiloInfo = useMemo(() => {
    if (!previewSlug) return null;
    const blueprints = getStoredSiloBlueprints();
    for (const bp of blueprints) {
      const post = bp.posts.find(p => p.slug === previewSlug);
      if (post) {
        return { blueprint: bp, post };
      }
    }
    return null;
  }, [previewSlug]);

  const recordPreviewEvent = (
    slotId: string,
    slug: string,
    eventType: RentedEventLog['eventType'],
    clientName: string,
    details?: string
  ) => {
    logRentedEvent(slotId, slug, eventType, clientName, details);
    refreshSlotsAndEvents();
  };

  const saveSlot = (slot: RentedSlot) => {
    const exists = slots.some(s => s.id === slot.id);
    const updated = exists ? slots.map(s => s.id === slot.id ? slot : s) : [slot, ...slots];
    setSlots(updated);
    safeWriteCollection(RENTED_SLOTS_STORAGE_KEY, updated);

    if (slot.isActive && !isSlotExpired(slot.expirationDate) && slot.referredByCode?.trim() && slot.monthlyRentUsd > 0) {
      const knownUsers = safeReadCollection<User>('nexus_all_users');
      const referrer = resolveReferrerByCode(slot.referredByCode, knownUsers);
      if (referrer) {
        registerRecurringAffiliateDeal({
          referrerUserId: referrer.userId,
          referrerName: referrer.name,
          referrerCode: referrer.referralCode,
          referredBusinessName: slot.clientLead.businessName || slot.title,
          category: 'ad_space',
          title: `Rented Traffic / Ad Slot: /${slot.slug}`,
          monthlyUsd: slot.monthlyRentUsd,
          sourceType: 'rented_slot',
          sourceId: slot.id,
        });
      }
    }

    setEditingSlot(null);
    setIsCreating(false);
  };

  const deleteSlot = (id: string) => {
    const updated = slots.filter(s => s.id !== id);
    setSlots(updated);
    safeWriteCollection(RENTED_SLOTS_STORAGE_KEY, updated);
    setConfirmDeleteId(null);
  };

  const toggleActive = (id: string) => {
    const updated = slots.map(s => {
      if (s.id === id) {
        return { ...s, isActive: !s.isActive };
      }
      return s;
    });
    setSlots(updated);
    safeWriteCollection(RENTED_SLOTS_STORAGE_KEY, updated);
  };

  const handleExportCsv = () => {
    const headers = ['Slot ID', 'Slug', 'Title', 'Niche', 'Region', 'Status', 'Rent ($/mo)', 'Pageviews', 'Phone Clicks', 'Form Leads', 'Redirects', 'Est. CPC Value'];
    const rows = slots.map(s => {
      const totalActions = s.metrics.phoneClicks + s.metrics.formSubmissions + s.metrics.outboundRedirects;
      const estValue = (totalActions * s.targetCpc).toFixed(2);
      return [
        s.id,
        s.slug,
        `"${s.title.replace(/"/g, '""')}"`,
        s.niche,
        s.region,
        s.isActive ? 'Active' : 'Inactive/Expired',
        s.monthlyRentUsd,
        s.metrics.pageviews,
        s.metrics.phoneClicks,
        s.metrics.formSubmissions,
        s.metrics.outboundRedirects,
        `$${estValue}`
      ].join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `mom-and-pops-traffic-rental-report-${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // If previewSlug is set, render the live public router simulation view
  if (previewSlug) {
    const slot = slots.find(s => s.slug === previewSlug);
    if (!slot) {
      return (
        <div className="p-12 bg-black text-white min-h-screen font-mono flex flex-col items-center justify-center space-y-4">
          <h2 className="text-2xl font-orbitron text-red-500">Route Not Found</h2>
          <p className="text-sm text-slate-400">The route /{previewSlug} is not registered in the Rented Traffic manifold.</p>
          <button onClick={() => setPreviewSlug(null)} className="px-6 py-3 bg-blue-600 rounded-xl text-white font-orbitron text-xs">
            Back to Traffic Dashboard
          </button>
        </div>
      );
    }

    const expired = isSlotExpired(slot.expirationDate);
    const effectiveActive = slot.isActive && !expired;
    const activeDetails = effectiveActive ? slot.clientLead : slot.houseDetails;
    const displayBusiness = activeDetails.businessName;
    const displayPhone = activeDetails.phone;

    // Handle Client-Side Redirect Mode
    if (slot.routingMode === 'client_redirect' && effectiveActive) {
      return (
        <div className="p-12 bg-black text-white min-h-screen font-mono flex flex-col items-center justify-center space-y-6 text-center">
          <div className="w-16 h-16 rounded-2xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400 text-2xl animate-pulse">
            <i className="fas fa-external-link-alt"></i>
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-orbitron font-black uppercase">Routing Traffic to Client Target...</h2>
            <p className="text-xs text-slate-400 max-w-md">
              Forwarding visitor from <code className="text-cyan-400">/{slot.slug}</code> directly to <strong className="text-white">{slot.clientTargetUrl}</strong>
            </p>
          </div>
          <div className="flex gap-4">
            <a
              href={slot.clientTargetUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                recordPreviewEvent(slot.id, slot.slug, 'redirect', displayBusiness, slot.clientTargetUrl);
              }}
              className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-xs uppercase font-black inline-flex items-center gap-2"
            >
              Proceed Now <i className="fas fa-external-link-alt"></i>
            </a>
            <button
              onClick={() => setPreviewSlug(null)}
              className="px-6 py-3 rounded-xl bg-white/5 border border-white/10 text-slate-300 hover:text-white font-orbitron text-xs uppercase"
            >
              Close Simulator
            </button>
          </div>
        </div>
      );
    }

    // Handle Seamless Full-Viewport Frame (Overlay) Mode
    if (slot.routingMode === 'iframe_overlay' && effectiveActive) {
      return (
        <div className="flex flex-col h-screen bg-black text-white font-mono">
          <div className="bg-[#0a0a0c] border-b border-white/10 px-6 py-3 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
              <span className="text-[10px] font-orbitron font-black uppercase text-white">
                Rented Route: /{slot.slug} → {displayBusiness} (Framed Overlay)
              </span>
            </div>
            <div className="flex items-center gap-3">
              <a
                href={slot.clientTargetUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  recordPreviewEvent(slot.id, slot.slug, 'redirect', displayBusiness, slot.clientTargetUrl);
                }}
                className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-[9px] font-orbitron hover:text-white inline-flex items-center gap-1"
              >
                Open in New Tab <i className="fas fa-external-link-alt ml-1"></i>
              </a>
              <button
                onClick={() => setPreviewSlug(null)}
                className="px-3 py-1.5 rounded-lg bg-red-600/20 border border-red-500/30 text-[9px] font-orbitron text-red-400 hover:text-white"
              >
                Exit Simulator
              </button>
            </div>
          </div>
          {iframeWarning && (
            <div className="bg-amber-600/20 border-b border-amber-500/40 px-6 py-2 text-xs text-amber-200 flex items-center justify-between">
              <span>{iframeWarning}</span>
              <button type="button" onClick={() => setIframeWarning(null)} className="text-amber-300 hover:text-white">
                <i className="fas fa-times"></i>
              </button>
            </div>
          )}
          <div className="flex-grow relative bg-slate-900">
            <iframe
              src={slot.clientTargetUrl}
              title={slot.title}
              className="w-full h-full border-0"
              onError={() =>
                setIframeWarning(
                  "This client's website may block iframe embedding (X-Frame-Options). Switch this slot to 'Dynamic Contact Swap' or 'Client-Side Redirect' if needed."
                )
              }
            />
          </div>
        </div>
      );
    }

    const plainKeywordLabel =
      matchedSiloInfo?.blueprint.gatewayButtonLabel || slot.title;
    const voiceFaqQ =
      matchedSiloInfo?.post.voiceFaqQuestion ||
      `Who offers the best ${slot.title.toLowerCase()} in ${slot.region}?`;
    const voiceFaqA =
      matchedSiloInfo?.post.voiceFaqAnswer ||
      `${displayBusiness} serves ${slot.region} with direct neighborhood scheduling and transparent pricing for ${slot.title}. Call ${displayPhone} for immediate service.`;
    const previewFaqJsonLd = matchedSiloInfo
      ? buildFaqSchemaJsonLd([matchedSiloInfo.post])
      : JSON.stringify(
          {
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: [
              {
                '@type': 'Question',
                name: voiceFaqQ,
                acceptedAnswer: { '@type': 'Answer', text: voiceFaqA },
              },
            ],
          },
          null,
          2
        );

    if (showPlainGatewayView) {
      return (
        <div className="min-h-screen bg-white text-slate-900 font-sans flex flex-col">
          <div className="bg-slate-950 text-white px-6 py-3 flex items-center justify-between text-xs font-mono">
            <span>Plain Niche Doorway Preview • Target Keyword Button Rule</span>
            <button
              type="button"
              onClick={() => setPreviewSlug(null)}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-orbitron uppercase"
            >
              Exit Preview
            </button>
          </div>
          <div className="flex-grow flex flex-col items-center justify-center p-8 text-center space-y-6">
            <p className="text-xs uppercase tracking-[0.25em] text-slate-500 font-semibold">
              {NICHES[slot.niche]?.label || slot.niche} • {slot.region}
            </p>
            <p className="text-sm text-slate-600 max-w-md">
              Clean doorway page with one exact-keyword CTA funneling every visitor into the target page.
            </p>
            <button
              type="button"
              onClick={() => setShowPlainGatewayView(false)}
              className="px-8 py-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-lg shadow-lg transition-all"
            >
              {plainKeywordLabel}
            </button>
          </div>
        </div>
      );
    }

    // Mode 1: Dynamic Contact Swap (SEO-Safe Recommended)
    return (
      <div className="min-h-screen bg-black text-slate-100 font-sans selection:bg-blue-600 selection:text-white">
        {/* Simulator Top Bar */}
        <div className="bg-[#0a0a0c] border-b border-white/10 px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
          <div className="flex items-center gap-3">
            <span className={`w-2.5 h-2.5 rounded-full ${effectiveActive ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`}></span>
            <span className="text-[10px] font-orbitron font-black uppercase text-white">
              SEO Safe Route: /{slot.slug} {effectiveActive ? `• Rented to ${displayBusiness}` : '• [HOUSE DEFAULT - RENT AVAILABLE]'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPlainGatewayView(true)}
              className="px-3 py-1.5 rounded-lg bg-amber-600/20 border border-amber-500/40 hover:bg-amber-600 text-amber-200 hover:text-white font-orbitron text-[9px] uppercase font-black"
            >
              Plain "{plainKeywordLabel}" Doorway
            </button>
            <button
              onClick={() => setPreviewSlug(null)}
              className="px-4 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-orbitron text-[9px] uppercase font-black"
            >
              Exit Preview
            </button>
          </div>
        </div>

        {/* Local Landing Page Template */}
        <header className="bg-gradient-to-b from-blue-950/40 via-black to-black border-b border-white/10 py-16 px-6 text-center relative overflow-hidden">
          <div className="max-w-4xl mx-auto space-y-6 relative z-10">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-600/20 border border-blue-500/30 text-blue-400 font-orbitron text-[10px] uppercase font-black">
              <i className="fas fa-shield-check"></i> Verified Regional Dispatch • {slot.region}
            </div>
            <h1 className="text-3xl md:text-6xl font-orbitron font-black uppercase tracking-tight text-white">
              {slot.title}
            </h1>
            <p className="text-base md:text-xl text-slate-300 max-w-2xl mx-auto font-light">
              Fast, professional local response in {slot.region}. Directly connect with our verified neighborhood experts today.
            </p>
            <div className="pt-4 flex flex-wrap justify-center gap-4">
              <a
                href={`tel:${displayPhone.replace(/[^0-9+]/g, '')}`}
                onClick={() => recordPreviewEvent(slot.id, slot.slug, 'phone_click', displayBusiness, displayPhone)}
                className="px-8 py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-orbitron text-sm font-black uppercase tracking-widest shadow-2xl flex items-center gap-3 transition-all"
              >
                <i className="fas fa-phone-volume text-lg"></i>
                Call Direct: {displayPhone}
              </a>
              <a
                href="#quote-form"
                className="px-8 py-4 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-orbitron text-sm font-black uppercase tracking-widest border border-white/20 flex items-center gap-3 transition-all"
              >
                <i className="fas fa-paper-plane"></i>
                Request Callback
              </a>
            </div>
          </div>
        </header>

        {/* Main Content & Dynamic Lead Form */}
        <main className="max-w-6xl mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-7 space-y-8">
            <div className="space-y-4">
              <h2 className="text-2xl font-orbitron font-black text-white uppercase">Why Choose {displayBusiness}?</h2>
              <p className="text-slate-300 leading-relaxed">
                When you need reliable service in {slot.region}, waiting around for corporate dispatch is not an option. We provide direct, transparent communication, guaranteed workmanship, and rapid dispatch for all {slot.niche} requirements.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-6 rounded-2xl bg-slate-900/60 border border-white/10 space-y-2">
                <div className="w-10 h-10 rounded-xl bg-blue-600/20 text-blue-400 flex items-center justify-center font-bold">
                  <i className="fas fa-bolt"></i>
                </div>
                <h3 className="text-white font-bold font-orbitron text-sm uppercase">Rapid Dispatch</h3>
                <p className="text-xs text-slate-400">On-site response teams stationed right here in {slot.region}.</p>
              </div>
              <div className="p-6 rounded-2xl bg-slate-900/60 border border-white/10 space-y-2">
                <div className="w-10 h-10 rounded-xl bg-emerald-600/20 text-emerald-400 flex items-center justify-center font-bold">
                  <i className="fas fa-shield-halved"></i>
                </div>
                <h3 className="text-white font-bold font-orbitron text-sm uppercase">Verified Guarantee</h3>
                <p className="text-xs text-slate-400">Backed by neighborhood reputation and transparent pricing.</p>
              </div>
            </div>

            {/* Google Voice Search FAQ Section */}
            <div className="p-6 rounded-2xl bg-slate-900/60 border border-cyan-500/25 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="text-[10px] font-orbitron uppercase text-cyan-400 font-black">
                  <i className="fas fa-microphone mr-1.5"></i> Google Voice Search FAQ
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(previewFaqJsonLd).then(() => {
                      setCopiedPreviewSchema(true);
                      setTimeout(() => setCopiedPreviewSchema(false), 2000);
                    });
                  }}
                  className="px-3 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[9px] font-orbitron text-slate-200 uppercase"
                >
                  {copiedPreviewSchema ? 'Copied JSON-LD' : 'Copy FAQ Schema'}
                </button>
              </div>
              <h3 className="text-base font-bold text-white">{voiceFaqQ}</h3>
              <p className="text-xs text-slate-300 leading-relaxed">{voiceFaqA}</p>
            </div>

            <div className="p-6 rounded-2xl bg-blue-950/20 border border-blue-500/30 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-[10px] font-orbitron uppercase text-blue-400 font-black">Powered by</div>
                  <div className="text-white font-bold text-sm">Mom &amp; Pop's Hub Neighborhood Network</div>
                </div>
                {!effectiveActive && (
                  <button
                    type="button"
                    onClick={() => {
                      setHouseRentNotice(
                        `This slot is currently unrented (House Default). Contact admin at usedpartshub@gmail.com to lease /${slot.slug} for $${slot.monthlyRentUsd}/mo.`
                      );
                    }}
                    className="px-4 py-2 rounded-xl bg-amber-600 text-white font-orbitron text-xs font-black uppercase"
                  >
                    Rent This Slug (${slot.monthlyRentUsd}/mo)
                  </button>
                )}
              </div>
              {houseRentNotice && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                  {houseRentNotice}
                </div>
              )}
            </div>
          </div>

          {/* Lead Capture Form */}
          <div id="quote-form" className="lg:col-span-5">
            <div className="bg-[#0a0a0c] border border-white/10 rounded-3xl p-8 shadow-2xl relative">
              <div className="absolute -top-3 right-6 bg-blue-600 text-white px-3 py-1 rounded-full text-[9px] font-orbitron font-black uppercase tracking-widest">
                Direct Dispatch Form
              </div>
              <h3 className="text-xl font-orbitron font-black text-white uppercase mb-2">Request Service</h3>
              <p className="text-xs text-slate-400 mb-6">Sent instantly to <span className="text-blue-400">{displayBusiness}</span></p>

              {previewLeadFormSuccess ? (
                <div className="p-6 rounded-2xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-center space-y-3">
                  <i className="fas fa-check-circle text-3xl text-emerald-400"></i>
                  <div className="font-orbitron font-black text-sm uppercase">Dispatch Request Received!</div>
                  <p className="text-xs text-slate-300">
                    {displayBusiness} has received your details and will call you at <strong className="text-white">{previewFormPhone}</strong> within 15 minutes.
                  </p>
                  <button
                    onClick={() => {
                      setPreviewLeadFormSuccess(false);
                      setPreviewFormName('');
                      setPreviewFormPhone('');
                      setPreviewFormMsg('');
                    }}
                    className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-orbitron uppercase"
                  >
                    Submit Another Request
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!previewFormName.trim() || !previewFormPhone.trim()) {
                      setPreviewFormError('Please provide your name and phone number.');
                      return;
                    }
                    setPreviewFormError(null);
                    recordPreviewEvent(slot.id, slot.slug, 'form_submission', displayBusiness, `${previewFormName} (${previewFormPhone})`);
                    setPreviewLeadFormSuccess(true);
                  }}
                  className="space-y-4"
                >
                  {previewFormError && (
                    <div className="p-3 rounded-xl bg-red-600/15 border border-red-500/35 text-xs text-red-300">
                      {previewFormError}
                    </div>
                  )}
                  <div>
                    <label className="block text-[10px] font-orbitron uppercase text-slate-400 mb-1.5">Your Name</label>
                    <input
                      type="text"
                      required
                      value={previewFormName}
                      onChange={(e) => setPreviewFormName(e.target.value)}
                      placeholder="John Doe"
                      className="w-full bg-black border border-white/10 rounded-xl px-4 py-3 text-white text-sm outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-orbitron uppercase text-slate-400 mb-1.5">Phone Number (For Immediate Callback)</label>
                    <input
                      type="tel"
                      required
                      value={previewFormPhone}
                      onChange={(e) => setPreviewFormPhone(e.target.value)}
                      placeholder="(204) 555-0199"
                      className="w-full bg-black border border-white/10 rounded-xl px-4 py-3 text-white text-sm outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-orbitron uppercase text-slate-400 mb-1.5">Describe Your Need</label>
                    <textarea
                      rows={3}
                      value={previewFormMsg}
                      onChange={(e) => setPreviewFormMsg(e.target.value)}
                      placeholder="Emergency pipe leak in basement..."
                      className="w-full bg-black border border-white/10 rounded-xl px-4 py-3 text-white text-sm outline-none focus:border-blue-500 resize-none"
                    ></textarea>
                  </div>
                  <button
                    type="submit"
                    className="w-full py-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-xs font-black uppercase tracking-widest shadow-lg transition-all"
                  >
                    Dispatch {displayBusiness}
                  </button>
                  <div className="text-[9px] text-slate-500 text-center italic">
                    Protected by Mom & Pop's Hub verified lead router.
                  </div>
                </form>
              )}
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-12 bg-black text-slate-100 min-h-screen font-mono space-y-10 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 border-b border-white/10 pb-6">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <span className="px-3 py-1 rounded-full bg-blue-600/20 border border-blue-500/30 text-blue-400 font-orbitron text-[10px] uppercase font-black">
              Traffic Monetization & Lead Router
            </span>
            <span className="px-3 py-1 rounded-full bg-emerald-600/20 border border-emerald-500/30 text-emerald-400 font-orbitron text-[10px] uppercase font-black">
              {slots.length} Active Slots Managed
            </span>
          </div>
          <h2 className="text-3xl md:text-5xl font-orbitron font-black uppercase tracking-tighter text-white">
            Rank &amp; <span className="text-blue-500">Rent</span> Engine
          </h2>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl">
            Route unallocated SEO traffic to paying local business clients securely via Dynamic Contact Swap, Direct Redirects, or Framed Overlays, and bill them on predictable monthly rent or CPC traffic value.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={handleExportCsv}
            className="px-5 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-orbitron text-xs uppercase font-black flex items-center gap-2 transition-all"
          >
            <i className="fas fa-file-csv text-emerald-400"></i> Export Client CSV Report
          </button>
          <button
            onClick={() => {
              const today = new Date();
              const nextMonth = new Date();
              nextMonth.setMonth(today.getMonth() + 1);
              setEditingSlot({
                id: 'slot-' + Date.now(),
                slug: 'new-niche-winnipeg',
                title: 'New Service Landing Page',
                niche: NicheType.LABOR,
                region: 'Winnipeg',
                isActive: true,
                expirationDate: nextMonth.toISOString().split('T')[0],
                routingMode: 'dynamic_swap',
                clientTargetUrl: 'https://example.com',
                clientLead: { businessName: 'Paying Client LLC', phone: '(204) 555-0199', email: 'client@example.com', webhookUrl: '' },
                houseDetails: { businessName: "Mom & Pop's Hub House Dispatch", phone: '(204) 555-0100', email: 'dispatch@usedpartshub.ca' },
                metrics: { pageviews: 0, phoneClicks: 0, formSubmissions: 0, outboundRedirects: 0 },
                monthlyRentUsd: 300,
                targetCpc: 4.00,
                createdAt: new Date().toISOString(),
              });
              setIsCreating(true);
            }}
            className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-xs uppercase font-black flex items-center gap-2 shadow-lg transition-all"
          >
            <i className="fas fa-plus"></i> Add Rented Slot
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-white/10">
        {[
          { id: 'slots', label: 'Rented Traffic Slots', icon: 'fa-route' },
          { id: 'analytics', label: 'Lead & Traffic Analytics', icon: 'fa-chart-pie' },
          { id: 'revenue', label: 'Revenue & CPC Yield', icon: 'fa-dollar-sign' },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-6 py-4 font-orbitron text-xs font-black uppercase tracking-widest border-b-2 flex items-center gap-2 transition-all ${
              activeTab === tab.id
                ? 'border-blue-500 text-blue-400 bg-blue-600/10'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <i className={`fas ${tab.icon}`}></i> {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: RENTED SLOTS */}
      {activeTab === 'slots' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {slots.map(slot => {
              const expired = isSlotExpired(slot.expirationDate);
              const effectiveActive = slot.isActive && !expired;
              const totalActions = slot.metrics.phoneClicks + slot.metrics.formSubmissions + slot.metrics.outboundRedirects;
              const estValue = (totalActions * slot.targetCpc).toFixed(2);

              return (
                <div
                  key={slot.id}
                  className={`bg-[#0a0a0c] border rounded-3xl p-6 flex flex-col justify-between space-y-6 shadow-xl transition-all ${
                    effectiveActive ? 'border-white/10 hover:border-blue-500/40' : 'border-amber-500/30 bg-amber-950/5'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[9px] font-orbitron uppercase tracking-widest text-blue-400 block mb-1">
                          /{slot.slug}
                        </span>
                        <h3 className="text-lg font-orbitron font-black text-white uppercase leading-tight">
                          {slot.title}
                        </h3>
                      </div>
                      <button
                        onClick={() => toggleActive(slot.id)}
                        className={`px-3 py-1 rounded-full text-[9px] font-orbitron font-black uppercase tracking-widest border ${
                          effectiveActive
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                            : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                        }`}
                      >
                        {effectiveActive ? 'Active' : expired ? 'Expired (House)' : 'Paused'}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="bg-black/40 p-3 rounded-xl border border-white/5">
                        <div className="text-[8px] text-slate-500 uppercase font-black">Monthly Rent</div>
                        <div className="text-white font-bold">${slot.monthlyRentUsd}/mo</div>
                      </div>
                      <div className="bg-black/40 p-3 rounded-xl border border-white/5">
                        <div className="text-[8px] text-slate-500 uppercase font-black">Routing Mode</div>
                        <div className="text-cyan-400 font-bold text-[10px] truncate">
                          {slot.routingMode === 'dynamic_swap' ? 'Dynamic Swap' : slot.routingMode === 'client_redirect' ? 'Direct Redirect' : 'Framed Overlay'}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1 text-xs bg-white/5 p-3 rounded-xl border border-white/5">
                      <div className="text-[9px] font-orbitron text-slate-400 uppercase font-black">
                        {effectiveActive ? `Client: ${slot.clientLead.businessName}` : 'House Default (Unrented)'}
                      </div>
                      <div className="text-slate-300 text-[11px] truncate">
                        {effectiveActive ? slot.clientLead.phone : slot.houseDetails.phone} • {effectiveActive ? slot.clientLead.email : slot.houseDetails.email}
                      </div>
                      <div className="text-[9px] text-slate-500">Expires: {slot.expirationDate}</div>
                    </div>

                    <div className="grid grid-cols-4 gap-2 text-center text-xs">
                      <div className="bg-black/60 p-2 rounded-lg">
                        <div className="text-[8px] text-slate-500">Views</div>
                        <div className="font-bold text-white">{slot.metrics.pageviews}</div>
                      </div>
                      <div className="bg-black/60 p-2 rounded-lg">
                        <div className="text-[8px] text-slate-500">Calls</div>
                        <div className="font-bold text-emerald-400">{slot.metrics.phoneClicks}</div>
                      </div>
                      <div className="bg-black/60 p-2 rounded-lg">
                        <div className="text-[8px] text-slate-500">Leads</div>
                        <div className="font-bold text-blue-400">{slot.metrics.formSubmissions}</div>
                      </div>
                      <div className="bg-black/60 p-2 rounded-lg">
                        <div className="text-[8px] text-slate-500">Est. CPC</div>
                        <div className="font-bold text-amber-400">${estValue}</div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-4 border-t border-white/5">
                    <button
                      onClick={() => setPreviewSlug(slot.slug)}
                      className="flex-grow py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] uppercase font-black tracking-widest flex items-center justify-center gap-2"
                    >
                      <i className="fas fa-play"></i> Preview Live Route
                    </button>
                    <button
                      onClick={() => {
                        setEditingSlot({ ...slot });
                        setIsCreating(false);
                      }}
                      className="px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white"
                      title="Edit Slot"
                    >
                      <i className="fas fa-pen"></i>
                    </button>
                    {confirmDeleteId === slot.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => deleteSlot(slot.id)}
                          className="px-3 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-orbitron text-[9px] font-black uppercase"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-[9px] font-orbitron uppercase"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(slot.id)}
                        className="px-3 py-2.5 rounded-xl bg-red-600/10 hover:bg-red-600/20 border border-red-500/20 text-red-400"
                        title="Delete Slot"
                      >
                        <i className="fas fa-trash"></i>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: ANALYTICS & EVENT LOG */}
      {activeTab === 'analytics' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <div className="bg-[#0a0a0c] border border-white/10 p-6 rounded-3xl space-y-2">
              <div className="text-[10px] font-orbitron text-slate-400 uppercase font-black">Total Route Pageviews</div>
              <div className="text-3xl font-black text-white">{slots.reduce((acc, s) => acc + s.metrics.pageviews, 0)}</div>
            </div>
            <div className="bg-[#0a0a0c] border border-white/10 p-6 rounded-3xl space-y-2">
              <div className="text-[10px] font-orbitron text-emerald-400 uppercase font-black">Total Phone Clicks</div>
              <div className="text-3xl font-black text-emerald-300">{slots.reduce((acc, s) => acc + s.metrics.phoneClicks, 0)}</div>
            </div>
            <div className="bg-[#0a0a0c] border border-white/10 p-6 rounded-3xl space-y-2">
              <div className="text-[10px] font-orbitron text-blue-400 uppercase font-black">Form Submissions (Leads)</div>
              <div className="text-3xl font-black text-blue-300">{slots.reduce((acc, s) => acc + s.metrics.formSubmissions, 0)}</div>
            </div>
            <div className="bg-[#0a0a0c] border border-white/10 p-6 rounded-3xl space-y-2">
              <div className="text-[10px] font-orbitron text-amber-400 uppercase font-black">Outbound Redirects</div>
              <div className="text-3xl font-black text-amber-300">{slots.reduce((acc, s) => acc + s.metrics.outboundRedirects, 0)}</div>
            </div>
          </div>

          <div className="bg-[#0a0a0c] border border-white/10 rounded-3xl p-8 space-y-6">
            <h3 className="text-lg font-orbitron font-black text-white uppercase">Real-Time Traffic &amp; Conversion Event Log</h3>
            <div className="space-y-3 max-h-[500px] overflow-y-auto custom-scrollbar">
              {events.length === 0 ? (
                <div className="text-center py-12 text-slate-500 font-orbitron text-xs uppercase">No conversion events logged yet. Click "Preview Live Route" and test a call or form submission!</div>
              ) : (
                events.map(evt => (
                  <div key={evt.id} className="p-4 rounded-2xl bg-black/50 border border-white/5 flex items-center justify-between gap-4 text-xs">
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold ${
                        evt.eventType === 'phone_click' ? 'bg-emerald-600/20 text-emerald-400' :
                        evt.eventType === 'form_submission' ? 'bg-blue-600/20 text-blue-400' :
                        evt.eventType === 'redirect' ? 'bg-amber-600/20 text-amber-400' : 'bg-slate-800 text-slate-400'
                      }`}>
                        <i className={`fas ${
                          evt.eventType === 'phone_click' ? 'fa-phone' :
                          evt.eventType === 'form_submission' ? 'fa-paper-plane' :
                          evt.eventType === 'redirect' ? 'fa-external-link-alt' : 'fa-eye'
                        }`}></i>
                      </div>
                      <div>
                        <div className="text-white font-bold uppercase font-orbitron">/{evt.slug} • <span className="text-cyan-400">{evt.eventType}</span></div>
                        <div className="text-[10px] text-slate-400">Client: {evt.clientName} {evt.details ? `• ${evt.details}` : ''}</div>
                      </div>
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono">{new Date(evt.timestamp).toLocaleString()}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: REVENUE & CPC YIELD */}
      {activeTab === 'revenue' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-[#0a0a0c] border border-white/10 p-6 rounded-3xl space-y-2">
              <div className="text-[10px] font-orbitron text-emerald-400 uppercase font-black">Guaranteed Monthly Rent</div>
              <div className="text-4xl font-black text-white">
                ${slots.reduce((acc, s) => acc + (s.isActive && !isSlotExpired(s.expirationDate) ? s.monthlyRentUsd : 0), 0)}<span className="text-xs text-slate-500 font-normal"> /mo</span>
              </div>
              <p className="text-xs text-slate-400">Locked subscription billing across all active rented slots.</p>
            </div>
            <div className="bg-[#0a0a0c] border border-white/10 p-6 rounded-3xl space-y-2">
              <div className="text-[10px] font-orbitron text-blue-400 uppercase font-black">Estimated CPC Traffic Value</div>
              <div className="text-4xl font-black text-blue-300">
                ${slots.reduce((acc, s) => {
                  const totalActions = s.metrics.phoneClicks + s.metrics.formSubmissions + s.metrics.outboundRedirects;
                  return acc + (totalActions * s.targetCpc);
                }, 0).toFixed(2)}
              </div>
              <p className="text-xs text-slate-400">Calculated value of delivered leads based on target CPC.</p>
            </div>
            <div className="bg-[#0a0a0c] border border-white/10 p-6 rounded-3xl space-y-2">
              <div className="text-[10px] font-orbitron text-amber-400 uppercase font-black">Unallocated / House Yield</div>
              <div className="text-4xl font-black text-amber-300">
                {slots.filter(s => !s.isActive || isSlotExpired(s.expirationDate)).length} Slots
              </div>
              <p className="text-xs text-slate-400">Ready to rank, generate traffic, and rent out to local businesses.</p>
            </div>
          </div>

          <div className="bg-[#0a0a0c] border border-white/10 rounded-3xl p-8 space-y-6">
            <h3 className="text-lg font-orbitron font-black text-white uppercase">Client Billing &amp; Pricing Breakdown</h3>
            <div className="space-y-4">
              {slots.map(s => {
                const totalActions = s.metrics.phoneClicks + s.metrics.formSubmissions + s.metrics.outboundRedirects;
                const leadValue = totalActions * s.targetCpc;
                return (
                  <div key={s.id} className="p-5 rounded-2xl bg-black/50 border border-white/5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-bold text-white uppercase font-orbitron">{s.title}</span>
                        <span className="text-[9px] font-orbitron uppercase text-blue-400">/{s.slug}</span>
                      </div>
                      <div className="text-xs text-slate-400 mt-1">Client: <strong className="text-slate-200">{s.clientLead.businessName}</strong> • {s.region} ({s.niche})</div>
                    </div>
                    <div className="flex items-center gap-6 text-right">
                      <div>
                        <div className="text-[8px] text-slate-500 uppercase font-black">Rent</div>
                        <div className="text-white font-bold">${s.monthlyRentUsd}/mo</div>
                      </div>
                      <div>
                        <div className="text-[8px] text-slate-500 uppercase font-black">Leads Delivered</div>
                        <div className="text-emerald-400 font-bold">{totalActions} actions</div>
                      </div>
                      <div>
                        <div className="text-[8px] text-slate-500 uppercase font-black">Est. Value (@${s.targetCpc}/cpc)</div>
                        <div className="text-cyan-400 font-bold">${leadValue.toFixed(2)}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT SLOT MODAL */}
      {editingSlot && (
        <div className="fixed inset-0 z-[6000] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#0a0a0c] border border-white/10 rounded-[40px] p-8 md:p-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto custom-scrollbar space-y-6 shadow-2xl">
            <div className="flex justify-between items-center border-b border-white/10 pb-4">
              <h3 className="text-xl font-orbitron font-black text-white uppercase">
                {isCreating ? 'Create Rented Traffic Slot' : 'Edit Rented Traffic Slot'}
              </h3>
              <button onClick={() => setEditingSlot(null)} className="text-slate-400 hover:text-white">
                <i className="fas fa-times text-lg"></i>
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveSlot(editingSlot);
              }}
              className="space-y-5 text-xs"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-orbitron uppercase text-slate-400 mb-1.5">Slug / Route Path</label>
                  <div className="flex items-center bg-black border border-white/10 rounded-xl px-3 py-2.5">
                    <span className="text-slate-500 mr-1">/</span>
                    <input
                      type="text"
                      required
                      value={editingSlot.slug}
                      onChange={(e) => setEditingSlot({ ...editingSlot, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })}
                      placeholder="emergency-plumber-winnipeg"
                      className="w-full bg-transparent text-white text-xs outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-orbitron uppercase text-slate-400 mb-1.5">Landing Page Title</label>
                  <input
                    type="text"
                    required
                    value={editingSlot.title}
                    onChange={(e) => setEditingSlot({ ...editingSlot, title: e.target.value })}
                    className="w-full bg-black border border-white/10 rounded-xl px-4 py-2.5 text-white text-xs outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[10px] font-orbitron uppercase text-slate-400 mb-1.5">Niche</label>
                  <select
                    value={editingSlot.niche}
                    onChange={(e) => setEditingSlot({ ...editingSlot, niche: e.target.value as NicheType })}
                    className="w-full bg-black border border-white/10 rounded-xl px-3 py-2.5 text-white text-xs outline-none"
                  >
                    {Object.values(NicheType).map(n => (
                      <option key={n} value={n}>{NICHES[n]?.label || n}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-orbitron uppercase text-slate-400 mb-1.5">Region / City</label>
                  <input
                    type="text"
                    required
                    value={editingSlot.region}
                    onChange={(e) => setEditingSlot({ ...editingSlot, region: e.target.value })}
                    className="w-full bg-black border border-white/10 rounded-xl px-4 py-2.5 text-white text-xs outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-orbitron uppercase text-slate-400 mb-1.5">Expiration Date</label>
                  <input
                    type="date"
                    required
                    value={editingSlot.expirationDate}
                    onChange={(e) => setEditingSlot({ ...editingSlot, expirationDate: e.target.value })}
                    className="w-full bg-black border border-white/10 rounded-xl px-4 py-2.5 text-white text-xs outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-[10px] font-orbitron uppercase text-slate-400">Routing Mode</label>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {[
                    { id: 'dynamic_swap', label: '1. Dynamic Contact Swap', desc: 'Keeps SEO template; swaps phone/name.' },
                    { id: 'client_redirect', label: '2. Client Redirect', desc: 'Direct forwarding to client URL.' },
                    { id: 'iframe_overlay', label: '3. Full Viewport Frame', desc: 'Embeds client site in responsive iframe.' },
                  ].map(mode => (
                    <label
                      key={mode.id}
                      className={`p-4 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between ${
                        editingSlot.routingMode === mode.id
                          ? 'bg-blue-600/20 border-blue-500 text-white shadow-lg'
                          : 'bg-black border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <input
                          type="radio"
                          name="routingMode"
                          checked={editingSlot.routingMode === mode.id}
                          onChange={() => setEditingSlot({ ...editingSlot, routingMode: mode.id as any })}
                          className="accent-blue-500"
                        />
                        <span className="font-orbitron font-black text-[11px] uppercase">{mode.label}</span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-tight">{mode.desc}</p>
                    </label>
                  ))}
                </div>
              </div>

              {(editingSlot.routingMode === 'client_redirect' || editingSlot.routingMode === 'iframe_overlay') && (
                <div>
                  <label className="block text-[10px] font-orbitron uppercase text-slate-400 mb-1.5">Client Target URL</label>
                  <input
                    type="url"
                    required
                    value={editingSlot.clientTargetUrl}
                    onChange={(e) => setEditingSlot({ ...editingSlot, clientTargetUrl: e.target.value })}
                    placeholder="https://clientwebsite.com"
                    className="w-full bg-black border border-white/10 rounded-xl px-4 py-2.5 text-white text-xs outline-none"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-white/10">
                <div className="space-y-3">
                  <h4 className="text-white font-orbitron font-bold text-[11px] uppercase">Paying Client Lead Details</h4>
                  <div>
                    <label className="block text-[9px] font-orbitron uppercase text-slate-400 mb-1">Business Name</label>
                    <input
                      type="text"
                      value={editingSlot.clientLead.businessName}
                      onChange={(e) => setEditingSlot({ ...editingSlot, clientLead: { ...editingSlot.clientLead, businessName: e.target.value } })}
                      className="w-full bg-black border border-white/10 rounded-xl px-3 py-2 text-white text-xs outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] font-orbitron uppercase text-slate-400 mb-1">Phone Number</label>
                    <input
                      type="text"
                      value={editingSlot.clientLead.phone}
                      onChange={(e) => setEditingSlot({ ...editingSlot, clientLead: { ...editingSlot.clientLead, phone: e.target.value } })}
                      className="w-full bg-black border border-white/10 rounded-xl px-3 py-2 text-white text-xs outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] font-orbitron uppercase text-slate-400 mb-1">Email</label>
                    <input
                      type="email"
                      value={editingSlot.clientLead.email}
                      onChange={(e) => setEditingSlot({ ...editingSlot, clientLead: { ...editingSlot.clientLead, email: e.target.value } })}
                      className="w-full bg-black border border-white/10 rounded-xl px-3 py-2 text-white text-xs outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <h4 className="text-white font-orbitron font-bold text-[11px] uppercase">House Default (Fallback if Expired/Off)</h4>
                  <div>
                    <label className="block text-[9px] font-orbitron uppercase text-slate-400 mb-1">House Business Name</label>
                    <input
                      type="text"
                      value={editingSlot.houseDetails.businessName}
                      onChange={(e) => setEditingSlot({ ...editingSlot, houseDetails: { ...editingSlot.houseDetails, businessName: e.target.value } })}
                      className="w-full bg-black border border-white/10 rounded-xl px-3 py-2 text-white text-xs outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] font-orbitron uppercase text-slate-400 mb-1">House Phone</label>
                    <input
                      type="text"
                      value={editingSlot.houseDetails.phone}
                      onChange={(e) => setEditingSlot({ ...editingSlot, houseDetails: { ...editingSlot.houseDetails, phone: e.target.value } })}
                      className="w-full bg-black border border-white/10 rounded-xl px-3 py-2 text-white text-xs outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[9px] font-orbitron uppercase text-slate-400 mb-1">Rent ($/mo)</label>
                      <input
                        type="number"
                        value={editingSlot.monthlyRentUsd}
                        onChange={(e) => setEditingSlot({ ...editingSlot, monthlyRentUsd: Number(e.target.value) })}
                        className="w-full bg-black border border-white/10 rounded-xl px-3 py-2 text-white text-xs outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] font-orbitron uppercase text-slate-400 mb-1">Target CPC ($)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={editingSlot.targetCpc}
                        onChange={(e) => setEditingSlot({ ...editingSlot, targetCpc: Number(e.target.value) })}
                        className="w-full bg-black border border-white/10 rounded-xl px-3 py-2 text-white text-xs outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[9px] font-orbitron uppercase text-emerald-400 mb-1">
                      Brought In By Affiliate Code (Recurring Ad Split)
                    </label>
                    <input
                      type="text"
                      value={editingSlot.referredByCode || ''}
                      onChange={(e) => setEditingSlot({ ...editingSlot, referredByCode: e.target.value.toUpperCase() })}
                      placeholder="Optional: AFF-..."
                      className="w-full bg-black border border-emerald-500/25 rounded-xl px-3 py-2 text-emerald-300 text-xs font-mono uppercase outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-6 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setEditingSlot(null)}
                  className="px-6 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-orbitron text-xs uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-8 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-xs font-black uppercase tracking-widest shadow-lg"
                >
                  Save Rented Slot
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default RankAndRentView;
