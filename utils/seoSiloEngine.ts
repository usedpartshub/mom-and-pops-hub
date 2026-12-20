import { BlogPost, FaqItem, NicheType, NICHES } from '../types';
import { safeReadCollection, safeWriteCollection } from './communityMatch';

export const SILO_SCHEDULES_KEY = 'nexus_silo_schedules';
export const BLOG_STORAGE_KEY = 'nexus_blog_posts';
export const FAQ_STORAGE_KEY = 'nexus_faqs';
export const RENTED_SLOTS_KEY = 'nexus_rented_slots_v2';

export type KeywordTier = 'long_tail' | 'medium_city' | 'head_hard';

export interface SiloRuleSet {
  plainGatewayButtonRule: boolean;     // Main niche entry is a plain page with a button named strictly after the head keyword
  keywordAnchorFunnelRule: boolean;    // All links/buttons funnel strictly through exact target keyword anchors
  reverseSiloUpwardRule: boolean;      // Long-tail -> Medium City -> Head/Hard keyword upward authority flow
  voiceFaqPairingRule: boolean;        // Pair pages with conversational Google Voice Search FAQ + JSON-LD
  cityRentalHookRule: boolean;         // Allow any city page to tap directly into a Rentable Slot
}

export const DEFAULT_SILO_RULES: SiloRuleSet = {
  plainGatewayButtonRule: true,
  keywordAnchorFunnelRule: true,
  reverseSiloUpwardRule: true,
  voiceFaqPairingRule: true,
  cityRentalHookRule: true,
};

export interface ScheduledSiloPost {
  id: string;
  siloId: string;
  niche: NicheType;
  headKeyword: string;
  city: string;
  targetKeyword: string;
  slug: string;
  tier: KeywordTier;
  buttonLabel: string; // Strictly matches keyword rule
  pointsToPostId?: string;
  pointsToKeyword?: string;
  pointsToSlug?: string;
  title: string;
  content: string;
  voiceFaqQuestion: string;
  voiceFaqAnswer: string;
  scheduledFor: string; // YYYY-MM-DD
  status: 'scheduled' | 'published' | 'rented';
  publishedBlogId?: string;
  linkedSlotId?: string;
  targetCpc: number;
  estimatedMonthlyRent: number;
}

export interface SiloBlueprint {
  id: string;
  name: string;
  niche: NicheType;
  headKeyword: string;
  gatewayButtonLabel: string; // Plain niche page CTA button === headKeyword (e.g. "Best Diet")
  cities: string[];
  cadenceDays: number;
  startDate: string;
  targetCpc: number;
  rules: SiloRuleSet;
  posts: ScheduledSiloPost[];
  createdAt: string;
}

export function toSeoSlug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 72) || `silo-${Date.now()}`
  );
}

export function addDaysIso(baseIso: string, offsetDays: number): string {
  const base = baseIso ? new Date(`${baseIso}T12:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + offsetDays);
    return fallback.toISOString().split('T')[0];
  }
  base.setDate(base.getDate() + offsetDays);
  return base.toISOString().split('T')[0];
}

export function getStoredSiloBlueprints(): SiloBlueprint[] {
  return safeReadCollection<SiloBlueprint>(SILO_SCHEDULES_KEY);
}

export function saveSiloBlueprints(blueprints: SiloBlueprint[]): void {
  safeWriteCollection(SILO_SCHEDULES_KEY, blueprints);
}

export function buildFaqSchemaJsonLd(posts: ScheduledSiloPost[]): string {
  const entities = posts
    .filter(p => p.voiceFaqQuestion && p.voiceFaqAnswer)
    .map(p => ({
      '@type': 'Question',
      name: p.voiceFaqQuestion,
      acceptedAnswer: {
        '@type': 'Answer',
        text: p.voiceFaqAnswer,
      },
    }));

  return JSON.stringify(
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: entities,
    },
    null,
    2
  );
}

export function buildSiloBlueprintLocal(params: {
  niche: NicheType;
  headKeyword: string;
  cities: string[];
  targetCpc: number;
  cadenceDays: number;
  startDate: string;
  rules: SiloRuleSet;
  aiEntries?: {
    longTailAngles?: string[];
    cityFaqs?: Record<string, { question: string; answer: string }>;
    headSummary?: string;
  };
}): SiloBlueprint {
  const config = NICHES[params.niche];
  const headKeyword = params.headKeyword.trim() || `Best ${config.label}`;
  const cleanCities = params.cities.map(c => c.trim()).filter(Boolean);
  const targetCities = cleanCities.length > 0 ? cleanCities : ['Boissevain, MB'];
  const cadenceDays = Math.max(1, params.cadenceDays || 2);
  const startDate = params.startDate || new Date().toISOString().split('T')[0];
  const targetCpc = Math.max(0.5, Number(params.targetCpc) || 3.5);
  const siloId = `silo_${Date.now()}`;
  const headId = `${siloId}_head`;
  const headSlug = toSeoSlug(headKeyword);

  const posts: ScheduledSiloPost[] = [];
  let scheduleSlotIndex = 0;

  const defaultAngles = params.aiEntries?.longTailAngles?.length
    ? params.aiEntries.longTailAngles
    : [
        `affordable ${headKeyword.toLowerCase()} pricing guide`,
        `walk-in & same-day ${headKeyword.toLowerCase()} booking`,
        `local reviews & checklist for ${headKeyword.toLowerCase()}`,
      ];

  // Reverse Silo order: publish Long-Tail (Tier 3) first -> Medium City (Tier 2) -> Head Hard Keyword (Tier 1)
  for (const city of targetCities) {
    const mediumId = `${siloId}_city_${toSeoSlug(city)}`;
    const mediumKeyword = `${headKeyword} in ${city}`;
    const mediumSlug = toSeoSlug(mediumKeyword);

    // 2 Long-tail supporting posts per city pointing UP to the Medium-tail city page
    for (let i = 0; i < Math.min(2, defaultAngles.length); i++) {
      const longTailKw = `${defaultAngles[i]} in ${city}`;
      const longTailSlug = toSeoSlug(longTailKw);
      const scheduledFor = addDaysIso(startDate, scheduleSlotIndex * cadenceDays);
      scheduleSlotIndex++;

      const pointsToKeyword = params.rules.reverseSiloUpwardRule ? mediumKeyword : headKeyword;
      const pointsToSlug = params.rules.reverseSiloUpwardRule ? mediumSlug : headSlug;
      const pointsToPostId = params.rules.reverseSiloUpwardRule ? mediumId : headId;
      const buttonLabel = params.rules.keywordAnchorFunnelRule ? pointsToKeyword : `View ${city} Guide`;

      posts.push({
        id: `${siloId}_lt_${toSeoSlug(city)}_${i}`,
        siloId,
        niche: params.niche,
        headKeyword,
        city,
        targetKeyword: longTailKw,
        slug: longTailSlug,
        tier: 'long_tail',
        buttonLabel,
        pointsToPostId,
        pointsToKeyword,
        pointsToSlug,
        title: `${longTailKw.replace(/\b\w/g, c => c.toUpperCase())}`,
        content: [
          `Local ${config.label} Field Note for ${city}.`,
          `When neighbors search by voice or mobile for "${longTailKw}", quick local verification matters more than national directories.`,
          `Reverse-Silo Funnel: Click [${buttonLabel}] below to reach the main ${city} hub page.`,
        ].join('\n\n'),
        voiceFaqQuestion: `Where can I find ${defaultAngles[i]} in ${city}?`,
        voiceFaqAnswer: `Local specialists in ${city} provide transparent pricing, fast scheduling, and verified neighborhood service for ${headKeyword.toLowerCase()}. Check the ${mediumKeyword} directory to book direct without middleman markups.`,
        scheduledFor,
        status: 'scheduled',
        targetCpc,
        estimatedMonthlyRent: Math.round(targetCpc * 45),
      });
    }

    // Tier 2 Medium-Tail City Page pointing UP to Tier 1 Head Keyword
    const cityFaqOverride = params.aiEntries?.cityFaqs?.[city];
    const mediumScheduledFor = addDaysIso(startDate, scheduleSlotIndex * cadenceDays);
    scheduleSlotIndex++;

    posts.push({
      id: mediumId,
      siloId,
      niche: params.niche,
      headKeyword,
      city,
      targetKeyword: mediumKeyword,
      slug: mediumSlug,
      tier: 'medium_city',
      buttonLabel: params.rules.keywordAnchorFunnelRule ? headKeyword : `Explore ${headKeyword}`,
      pointsToPostId: headId,
      pointsToKeyword: headKeyword,
      pointsToSlug: headSlug,
      title: mediumKeyword,
      content: [
        `Looking for the ${mediumKeyword}?`,
        `Compare trusted local providers serving ${city} with fast response times, clear upfront rates, and zero corporate call centers.`,
        `Authority Link: Continue through [${headKeyword}] for the complete regional ${config.label} guide.`,
      ].join('\n\n'),
      voiceFaqQuestion: cityFaqOverride?.question || `Who is the ${mediumKeyword}?`,
      voiceFaqAnswer:
        cityFaqOverride?.answer ||
        `Neighbors in ${city} recommend verified local ${config.label.toLowerCase()} providers listed on Mom & Pop's Hub for direct booking, honest quotes, and fast turnaround in ${city}.`,
      scheduledFor: mediumScheduledFor,
      status: 'scheduled',
      targetCpc,
      estimatedMonthlyRent: Math.round(targetCpc * 75),
    });
  }

  // Tier 1 Head / Hard Keyword Pillar Page (reached from the Plain Niche Doorway Button)
  const headScheduledFor = addDaysIso(startDate, scheduleSlotIndex * cadenceDays);
  posts.push({
    id: headId,
    siloId,
    niche: params.niche,
    headKeyword,
    city: targetCities.join(', '),
    targetKeyword: headKeyword,
    slug: headSlug,
    tier: 'head_hard',
    buttonLabel: headKeyword,
    title: `${headKeyword} — Regional Authority Guide`,
    content:
      params.aiEntries?.headSummary ||
      [
        `${headKeyword} (${config.label})`,
        `This pillar page consolidates authority from every supporting local guide across ${targetCities.join(', ')}.`,
        `Every visitor enters from the plain niche doorway button labeled "${headKeyword}", keeping crawl depth shallow and anchor relevance 100% locked.`,
      ].join('\n\n'),
    voiceFaqQuestion: `What is the ${headKeyword.toLowerCase()} option near me?`,
    voiceFaqAnswer: `For ${headKeyword.toLowerCase()}, start with verified regional providers covering ${targetCities.slice(0, 3).join(', ')}. Direct neighborhood listings give faster replies and local accountability.`,
    scheduledFor: headScheduledFor,
    status: 'scheduled',
    targetCpc,
    estimatedMonthlyRent: Math.round(targetCpc * 110),
  });

  return {
    id: siloId,
    name: `${headKeyword} (${targetCities.join(' / ')})`,
    niche: params.niche,
    headKeyword,
    gatewayButtonLabel: headKeyword,
    cities: targetCities,
    cadenceDays,
    startDate,
    targetCpc,
    rules: { ...params.rules },
    posts,
    createdAt: new Date().toISOString(),
  };
}

export function publishScheduledPostToHub(
  post: ScheduledSiloPost,
  blueprint: SiloBlueprint,
  authorName: string
): { blogPost: BlogPost; faqItem?: FaqItem } {
  const existingBlogs = safeReadCollection<BlogPost>(BLOG_STORAGE_KEY);

  const funnelBlock =
    post.pointsToKeyword && post.pointsToSlug
      ? `\n\n---\nINTERNAL SILO CTA BUTTON: [${post.buttonLabel}] -> /${post.pointsToSlug}\nTARGET KEYWORD ANCHOR: ${post.pointsToKeyword}`
      : `\n\n---\nGATEWAY DOORWAY BUTTON: [${blueprint.gatewayButtonLabel}] -> /${post.slug}`;

  const voiceBlock =
    blueprint.rules.voiceFaqPairingRule && post.voiceFaqQuestion
      ? `\n\nGOOGLE VOICE FAQ:\nQ: ${post.voiceFaqQuestion}\nA: ${post.voiceFaqAnswer}`
      : '';

  const blogPost: BlogPost = {
    id: post.publishedBlogId || `silo_post_${post.id}`,
    title: post.title,
    slug: post.slug,
    content: `${post.content}${voiceBlock}${funnelBlock}`,
    author: authorName,
    tags: [
      post.targetKeyword,
      post.city,
      NICHES[post.niche].label,
      post.tier === 'long_tail' ? 'Long-Tail Silo' : post.tier === 'medium_city' ? 'City Rental Page' : 'Head Keyword',
    ].filter(Boolean),
    viewCount: 1,
    createdAt: post.scheduledFor,
    status: 'published',
    seoScore: post.tier === 'head_hard' ? 96 : post.tier === 'medium_city' ? 93 : 89,
  };

  const nextBlogs = existingBlogs.some(b => b.id === blogPost.id)
    ? existingBlogs.map(b => (b.id === blogPost.id ? blogPost : b))
    : [blogPost, ...existingBlogs];
  safeWriteCollection(BLOG_STORAGE_KEY, nextBlogs);

  let faqItem: FaqItem | undefined;
  if (blueprint.rules.voiceFaqPairingRule && post.voiceFaqQuestion && post.voiceFaqAnswer) {
    const existingFaqs = safeReadCollection<FaqItem>(FAQ_STORAGE_KEY);
    faqItem = {
      id: `faq_${post.id}`,
      intent: post.tier === 'medium_city' ? 'location' : 'voice-search',
      question: post.voiceFaqQuestion,
      answer: post.voiceFaqAnswer,
      keywords: [post.targetKeyword, post.city, post.headKeyword].filter(Boolean),
    };
    const nextFaqs = existingFaqs.some(f => f.id === faqItem!.id)
      ? existingFaqs.map(f => (f.id === faqItem!.id ? faqItem! : f))
      : [faqItem, ...existingFaqs];
    safeWriteCollection(FAQ_STORAGE_KEY, nextFaqs);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('nexus:faqs-updated'));
    }
  }

  return { blogPost, faqItem };
}

export function sendCityPageToRentalSlot(post: ScheduledSiloPost): { slotId: string; slug: string; created: boolean } {
  const existingSlots = safeReadCollection<any>(RENTED_SLOTS_KEY);
  const existing = existingSlots.find(s => s.slug === post.slug);
  if (existing) {
    return { slotId: existing.id, slug: existing.slug, created: false };
  }

  const nextMonth = new Date();
  nextMonth.setMonth(nextMonth.getMonth() + 1);
  const slotId = `slot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const newSlot = {
    id: slotId,
    slug: post.slug,
    title: post.title,
    niche: post.niche,
    region: post.city,
    isActive: false, // House Default until leased to a paying client
    expirationDate: nextMonth.toISOString().split('T')[0],
    routingMode: 'dynamic_swap',
    clientTargetUrl: 'https://example.com',
    clientLead: {
      businessName: `${post.city} Verified Partner (Available)`,
      phone: '(204) 555-0199',
      email: 'partner@usedpartshub.ca',
      webhookUrl: '',
    },
    houseDetails: {
      businessName: `Mom & Pop's Hub • ${post.headKeyword}`,
      phone: '(204) 555-0100',
      email: 'usedpartshub@gmail.com',
    },
    metrics: { pageviews: 0, phoneClicks: 0, formSubmissions: 0, outboundRedirects: 0 },
    monthlyRentUsd: post.estimatedMonthlyRent,
    targetCpc: post.targetCpc,
    createdAt: new Date().toISOString(),
  };

  safeWriteCollection(RENTED_SLOTS_KEY, [newSlot, ...existingSlots]);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('nexus:rented-slots-updated'));
  }
  return { slotId, slug: post.slug, created: true };
}
