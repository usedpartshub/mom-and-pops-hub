export enum UserRole {
  HOBBYIST = 'hobbyist',
  PROFESSIONAL = 'professional',
  BUSINESS = 'business',
  ENTERPRISE = 'enterprise',
  SUPERADMIN = 'superadmin',
  VIP_FAMILY = 'vip_family'
}

export enum NicheType {
  MECHANICAL = 'mechanical',
  HEALTH = 'health',
  BEAUTY = 'beauty',
  LABOR = 'labor',
  EDUCATION = 'education',
  LIFESTYLE = 'lifestyle',
  ART = 'art',
  RENOVATION = 'renovation',
  FLORIST = 'florist',
  BAKERY = 'bakery',
  BOUTIQUE = 'boutique',
  PETS = 'pets',
  FOOD = 'food',
  PROFESSIONAL = 'professional'
}

export interface ISORequest {
  id: string;
  userId: string;
  userName: string;
  title: string;
  description: string;
  budget: string; // e.g. "$50" or "Barter: 2 doz eggs"
  deadline: string;
  niche: NicheType;
  region: string;
  status: 'open' | 'assigned' | 'completed';
  bids: number;
  isSurvival?: boolean; // If true, prioritizes barter/local mesh
  acceptedOfferId?: string;
  assignedProviderId?: string;
  assignedProviderName?: string;
  completedAt?: string;
  shopId?: string;
  shopName?: string;
}

export interface ServiceListing {
  id: string;
  userId: string;
  userName: string;
  title: string;
  description: string;
  rate: string;
  niche: NicheType;
  region: string;
  isLatent: boolean; // True if they have the skill but don't do it professionally yet
  verifiedByMesh: boolean;
}

export interface MeshSignal {
  type: 'wifi' | 'bluetooth' | 'radio' | 'morse' | 'satellite';
  strength: number; // 0-100
  active: boolean;
  frequency?: string;
}

export interface SovereignMacro {
  id: string;
  name: string;
  description: string;
  template: string; // e.g. "I need {task} by {date}. Budget is {budget}."
  fields: string[]; // ['task', 'date', 'budget']
  category: 'marketing' | 'logistics' | 'contract' | 'mesh';
}

export interface MiniContract {
  id: string;
  isoId: string;
  providerId: string;
  clientId: string;
  terms: string;
  value: string;
  status: 'draft' | 'signed' | 'disputed' | 'completed';
  signedAt?: string;
  hash: string; // For mesh verification
}

export interface NicheConfig {
  id: NicheType;
  label: string;
  icon: string;
  description: string;
  categories: string[];
  groundingSites?: string[];
  labels: {
    dashboard: string;
    marketplace: string;
    forum: string;
    blog: string;
  };
}

export const NICHES: Record<NicheType, NicheConfig> = {
  [NicheType.MECHANICAL]: {
    id: NicheType.MECHANICAL,
    label: 'Mechanical & Parts',
    icon: 'fas fa-gears',
    description: 'Used parts, diagnostics, and shop management.',
    categories: ['Engines', 'Drivetrain', 'Electrical', 'Body', 'Tools'],
    groundingSites: ['wayback.com', 'rockauto.com'],
    labels: {
      dashboard: 'COMMAND CENTER',
      marketplace: 'PARTS VAULT',
      forum: 'SHOP TALK',
      blog: 'SOLUTION JOURNAL'
    }
  },
  [NicheType.HEALTH]: {
    id: NicheType.HEALTH,
    label: 'Health & Wellness',
    icon: 'fas fa-heart-pulse',
    description: 'Diet, supplements, fitness, and holistic health.',
    categories: ['Diet', 'Supplements', 'Equipment', 'Clothing', 'Courses', 'Gyms'],
    groundingSites: ['pubmed.ncbi.nlm.nih.gov', 'healthline.com'],
    labels: {
      dashboard: 'VITALITY HUB',
      marketplace: 'WELLNESS DEPOT',
      forum: 'HEALTH CIRCLE',
      blog: 'WELLNESS LEDGER'
    }
  },
  [NicheType.BEAUTY]: {
    id: NicheType.BEAUTY,
    label: 'Beauty & Style',
    icon: 'fas fa-sparkles',
    description: 'Hair, skin, fashion, and personal care.',
    categories: ['Hair', 'Skin', 'Makeup', 'Fashion', 'Fragrance'],
    labels: {
      dashboard: 'STYLE MANIFOLD',
      marketplace: 'BEAUTY VAULT',
      forum: 'STYLE SYNC',
      blog: 'STYLE JOURNAL'
    }
  },
  [NicheType.LABOR]: {
    id: NicheType.LABOR,
    label: 'Skilled Labor',
    icon: 'fas fa-hammer',
    description: 'Landscaping, plumbing, electrical, and construction.',
    categories: ['Landscaping', 'Plumbing', 'Electrical', 'Carpentry', 'Cleaning'],
    labels: {
      dashboard: 'OPERATIONS HUB',
      marketplace: 'GEAR DEPOT',
      forum: 'CREW TALK',
      blog: 'PROJECT JOURNAL'
    }
  },
  [NicheType.EDUCATION]: {
    id: NicheType.EDUCATION,
    label: 'Education & Courses',
    icon: 'fas fa-graduation-cap',
    description: 'Online learning, tutoring, and skill development.',
    categories: ['Coding', 'Business', 'Art', 'Music', 'Language'],
    labels: {
      dashboard: 'LEARNING MANIFOLD',
      marketplace: 'COURSE VAULT',
      forum: 'STUDY GROUP',
      blog: 'KNOWLEDGE BASE'
    }
  },
  [NicheType.LIFESTYLE]: {
    id: NicheType.LIFESTYLE,
    label: 'Lifestyle & Hobby',
    icon: 'fas fa-mountain-sun',
    description: 'Travel, gaming, outdoors, and niche hobbies.',
    categories: ['Travel', 'Gaming', 'Outdoors', 'Photography', 'Cooking'],
    labels: {
      dashboard: 'LIFESTYLE HUB',
      marketplace: 'HOBBY DEPOT',
      forum: 'LOUNGE',
      blog: 'LIFESTYLE LOG'
    }
  },
  [NicheType.ART]: {
    id: NicheType.ART,
    label: 'Art & Creative',
    icon: 'fas fa-palette',
    description: 'Galleries, studios, and creative services.',
    categories: ['Painting', 'Sculpture', 'Photography', 'Graphic Design', 'Classes'],
    labels: {
      dashboard: 'CREATIVE HUB',
      marketplace: 'ART VAULT',
      forum: 'STUDIO TALK',
      blog: 'CREATIVE LEDGER'
    }
  },
  [NicheType.RENOVATION]: {
    id: NicheType.RENOVATION,
    label: 'Home Renovations',
    icon: 'fas fa-house-chimney-crack',
    description: 'Contractors, interior design, and home improvement.',
    categories: ['Kitchen', 'Bath', 'Flooring', 'Painting', 'Design'],
    labels: {
      dashboard: 'PROJECT HUB',
      marketplace: 'RENO DEPOT',
      forum: 'BUILDER TALK',
      blog: 'RENO JOURNAL'
    }
  },
  [NicheType.FLORIST]: {
    id: NicheType.FLORIST,
    label: 'Flower Shops',
    icon: 'fas fa-seedling',
    description: 'Bouquets, events, and floral arrangements.',
    categories: ['Weddings', 'Events', 'Delivery', 'Plants', 'Workshops'],
    labels: {
      dashboard: 'BLOOM HUB',
      marketplace: 'FLORAL VAULT',
      forum: 'FLORIST CIRCLE',
      blog: 'BLOOM JOURNAL'
    }
  },
  [NicheType.BAKERY]: {
    id: NicheType.BAKERY,
    label: 'Bakery & Cafe',
    icon: 'fas fa-bread-slice',
    description: 'Fresh bread, pastries, and local coffee.',
    categories: ['Bread', 'Pastries', 'Coffee', 'Cakes', 'Catering'],
    labels: {
      dashboard: 'BAKERY HUB',
      marketplace: 'PASTRY VAULT',
      forum: 'CAFE TALK',
      blog: 'BAKERY LOG'
    }
  },
  [NicheType.BOUTIQUE]: {
    id: NicheType.BOUTIQUE,
    label: 'Local Boutiques',
    icon: 'fas fa-shirt',
    description: 'Curated clothing, accessories, and local fashion.',
    categories: ['Women', 'Men', 'Accessories', 'Vintage', 'Handmade'],
    labels: {
      dashboard: 'BOUTIQUE HUB',
      marketplace: 'STYLE VAULT',
      forum: 'BOUTIQUE TALK',
      blog: 'STYLE LOG'
    }
  },
  [NicheType.PETS]: {
    id: NicheType.PETS,
    label: 'Pet Services',
    icon: 'fas fa-paw',
    description: 'Grooming, supplies, and local pet care.',
    categories: ['Grooming', 'Supplies', 'Training', 'Boarding', 'Health'],
    labels: {
      dashboard: 'PET HUB',
      marketplace: 'PET VAULT',
      forum: 'PET TALK',
      blog: 'PET JOURNAL'
    }
  },
  [NicheType.FOOD]: {
    id: NicheType.FOOD,
    label: 'Local Food & Dining',
    icon: 'fas fa-utensils',
    description: 'Restaurants, diners, and food trucks.',
    categories: ['Dine-in', 'Takeout', 'Catering', 'Events', 'Local Sourcing'],
    labels: {
      dashboard: 'DINING HUB',
      marketplace: 'FOOD VAULT',
      forum: 'DINER TALK',
      blog: 'FOOD LOG'
    }
  },
  [NicheType.PROFESSIONAL]: {
    id: NicheType.PROFESSIONAL,
    label: 'Professional Services',
    icon: 'fas fa-briefcase',
    description: 'Accounting, legal, and business consulting.',
    categories: ['Accounting', 'Legal', 'Consulting', 'Marketing', 'Admin'],
    labels: {
      dashboard: 'PROFESSIONAL HUB',
      marketplace: 'SERVICE VAULT',
      forum: 'PRO TALK',
      blog: 'PRO JOURNAL'
    }
  }
};

export enum ForumTier {
  GREASE_MONKEY = 'Grease Monkey',
  SHOP_LEAD = 'Shop Lead',
  MASTER_TECH = 'Master Tech',
  HUB_ARCHITECT = 'Hub Architect',
  HUB_MAGNATE = 'Hub Magnate',
  SOVEREIGN_LEGACY = 'Sovereign Legacy'
}

export enum NEXusEffectMode {
  IDLE = 'idle',
  MASK = 'mask',
  TRAP = 'trap',
  SHELF = 'shelf',
  CRAWL = 'crawl',
  LOGIC_SYNC = 'logic_sync',
  WEALTH_FLOW = 'wealth_flow',
  TOLL_COLLECT = 'toll_collect',
  DOMINATION_DEMO = 'domination_demo',
  RED_CARPET = 'red_carpet',
  SPOOKY = 'spooky'
}

export type SiloStatus = 'verified' | 'flooded' | 'pending';

export interface Silo {
  id: string;
  name: string;
  authorityLevel: number; // 0-1.0
  inventoryCount: number;
  inventoryValue?: number; // Added for 2026 Wealth Metrics
  isFlooded: boolean; // True if marketing data, False if verified parts
  lastSync: string;
  nodeCount: number;
  keyword: string;
  status: SiloStatus;
  type?: 'verified' | 'flooded';
  wealthMetric: number;
  valuation?: number;
  value?: number;
  timestamp?: string;
  metadata?: Record<string, any>;
  location?: string;
  capacity?: number;
}

export interface VerifiedSilo extends Silo {
  type: 'verified';
  rank: number;
  rent: number;
  volume: number;
  authorityScore: number; 
  verificationDate: string; 
  sources: { title: string; url: string }[];
  valuation: number;
}

export interface FloodedSilo extends Silo {
  type: 'flooded';
  title: string;
  slug: string;
  action: string;
  pageCount: number; 
  deploymentStatus: 'active' | 'pending' | 'flooding';
}

export interface MeshNode {
  id: string;
  nodeId?: string;
  alias?: string;
  region: string;
  status: 'active' | 'drifting' | 'offline' | 'latent' | 'dormant' | 'alert' | 'syncing';
  reputationScore: number;
  integrityScore?: number;
  integrity?: number;
  latency: number; 
  active?: boolean;
  lastSync?: string;
  isNeighbor?: boolean;
  type?: 'shop' | 'relay' | 'emergency' | 'corporate_interference';
  protocol?: 'p2p' | 'bridge';
}

export interface MeshProtocolManifest {
  version: string;
  standards: {
    verification: string;
    encryption: string;
    logistics: string;
  };
  handshakeRequirements: string[];
  lastUpdate: string;
}

export interface SovereignMetrics {
  totalVerifiedParts: number;
  networkHealth: number; // Percentage
  sovereignWealth: number; // Calculated value
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar?: string;
  reputation: number;
  tier: ForumTier;
  niche?: NicheType;
  region?: string;
  businessName?: string;
  subdomain?: string;
  handshakeKey?: string;
  bio?: string;
  showOnMap?: boolean;
  serviceOffering?: string;
  isSponsored?: boolean;
  sponsoredByShopId?: string;
  sponsoredByShopName?: string;
  sponsorCodeClaimed?: string;
  shopId?: string;
  shopName?: string;
  referralCode?: string;
  referredByCode?: string;
  referredByUserId?: string;
  referredByName?: string;
  location?: {
    lat: number;
    lng: number;
    label?: string;
  };
  settings?: {
    silentMode: boolean;
    persistentOverlay: boolean;
    voiceAccessCode?: string;
    showScanEffect: boolean;
    safetySwitchActive: boolean;
    tactileMode: boolean; 
    tvMode: boolean;
    freedomAmbiance?: boolean;
  };
}

export interface AdCreative {
  id: string;
  platform: 'facebook' | 'instagram' | 'google';
  title: string;
  body: string;
  suggestedVisual: string;
  callToAction: string;
  neighborAudit?: string;
}

export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  content: string;
  author: string;
  tags: string[];
  viewCount: number;
  createdAt: string;
  status: 'published' | 'draft' | 'indexing';
  seoScore: number;
}

export enum TeamRole {
  POSTER = 'poster',
  RESPONDER = 'responder',
  AD_MANAGER = 'ad_manager',
  ADMIN = 'admin',
  FAMILY_LEGACY = 'family_legacy'
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: TeamRole;
  spendLimit: number;
  joinedAt: string;
  shopId?: string;
  seatRole?: 'owner' | 'manager' | 'staff';
  inviteStatus?: 'pending' | 'active';
}

export type ShopSeatRole = 'owner' | 'manager' | 'staff';

export interface ShopMemberSeat {
  id: string;
  userId?: string;
  name: string;
  email: string;
  seatRole: ShopSeatRole;
  status: 'pending' | 'active';
  joinedAt: string;
}

export interface ShopWorkspace {
  id: string;
  name: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  ownerRole: UserRole;
  niche: NicheType;
  region: string;
  members: ShopMemberSeat[];
  createdAt: string;
}

export interface SystemAuditReport {
  timestamp: string;
  integrityScore: number;
  status: string;
  leaks: string[];
  repairPath: string;
  dependencyWarnings: string[];
  integrity?: number;
  activeSilos?: number;
  vortexFlow?: number;
  recommendations?: string[];
}

export interface TechStackManifest {
  framework: string;
  intelligence: string;
  styling: string;
  persistence: string;
  audio: string;
}

export interface NEXusCampaign {
  id: string;
  message: string;
}

export interface ForumPost {
  id: string;
  userId: string;
  authorName: string;
  title: string;
  content: string;
  category: string;
  upvotes: number;
  timestamp: string;
  mediaUrl?: string;
}

export interface PrintableTemplate {
  id: string;
  type: string;
  title: string;
  dimensions: string;
  lastUsed: string;
  content: string;
}

export interface MarketingAsset {
  id: string;
  name: string;
  type: string;
  url: string;
}

export interface ExternalService {
  id: string;
  name: string;
  type: string;
  endpoint: string;
  isActive: boolean;
  capabilities: string[];
}

export interface MastermindProject {
  id: string;
  name: string;
  status: string;
}

export interface AppStructureNode {
  id: string;
  label: string;
  file: string;
  dependencies: string[];
  stateDependencies: string[];
  role: string;
  description: string;
}

export interface FaqItem {
  id: string;
  intent: string;
  question: string;
  answer: string;
  keywords: string[];
}

export interface PartListing {
  id: string;
  title: string;
  description: string;
  price: number;
  category: string;
  condition: string;
  sellerId: string;
  shopId?: string;
  shopName?: string;
  isSold?: boolean;
  isFeatured?: boolean;
  updatedBy?: string;
  location: {
    lat: number;
    lng: number;
    city: string;
  };
  images: string[];
}

export interface ISOOffer {
  id: string;
  isoId: string;
  isoTitle: string;
  requesterId: string;
  requesterName: string;
  providerId: string;
  providerName: string;
  providerBusiness?: string;
  offerTerms: string;
  eta: string;
  isBarter: boolean;
  status: 'pending' | 'accepted' | 'declined' | 'completed';
  createdAt: string;
}

export interface TradeVouch {
  id: string;
  isoId?: string;
  title: string;
  fromUserId: string;
  fromUserName: string;
  toUserId: string;
  toUserName: string;
  tradeType: 'barter' | 'cash' | 'mutual_credit';
  note: string;
  createdAt: string;
}

export interface SponsorVouchCode {
  code: string;
  issuerShopId: string;
  issuerShopName: string;
  createdAt: string;
  claimedByUserId?: string;
  claimedByUserName?: string;
  claimedAt?: string;
  status: 'active' | 'claimed' | 'revoked';
}

export interface ScamAnalysisResult {
  isSafe: boolean;
  riskLevel: 'safe' | 'low' | 'suspicious' | 'scam';
  flags: string[];
  advisory: string;
  scannedAt: string;
}

export interface ScamReport {
  id: string;
  reportedUserId: string;
  reportedUserName: string;
  reporterId: string;
  reporterName: string;
  context: string;
  reason: string;
  createdAt: string;
  status: 'quarantined' | 'reviewed' | 'dismissed';
}

export interface MemberInquiry {
  id: string;
  recipientId: string;
  recipientName: string;
  senderId?: string;
  senderName: string;
  senderEmail: string;
  subject: string;
  message: string;
  offerContext?: string;
  isoId?: string;
  status?: 'unread' | 'replied' | 'resolved';
  replyMessage?: string;
  repliedAt?: string;
  safetyScan?: ScamAnalysisResult;
  isFlagged?: boolean;
  createdAt: string;
}

export interface TradeRingParticipant {
  userId: string;
  userName: string;
  businessName?: string;
  niche: NicheType;
  region: string;
  reputation: number;
  givingItem: string;
  receivingItem: string;
  givingToUserId: string;
  givingToUserName: string;
  milestoneStatus: 'pending' | 'accepted' | 'fulfilled' | 'verified';
  fulfillmentNote?: string;
  fulfilledAt?: string;
}

export interface TradeRingLoop {
  id: string;
  title: string;
  description: string;
  participants: TradeRingParticipant[];
  cycleLength: 2 | 3;
  status: 'suggested' | 'forming' | 'active' | 'completed' | 'canceled';
  parityScore: number;
  aiRationale?: string;
  createdAt: string;
  completedAt?: string;
}

export interface NavigationIntent {
  nonce?: number;
  isoBarterOnly?: boolean;
  isoFocusStartup?: boolean;
  isoFocusId?: string;
  inboxTab?: 'inquiries' | 'offers' | 'ledger' | 'reports';
  marketplaceOpenVault?: boolean;
  marketplaceArmShield?: boolean;
  marketplaceSearch?: string;
  adPrefill?: string;
  radarFocusId?: string;
  radarNiche?: NicheType;
}

export type AffiliateSpendCategory = 'membership' | 'ad_space' | 'services';

export interface AffiliateCommissionRates {
  membershipPct: number;
  adSpacePct: number;
  servicesPct: number;
  minCashoutPoints: number;
}

export interface AffiliateLedgerEntry {
  id: string;
  referrerUserId: string;
  referrerName: string;
  referrerCode: string;
  referredUserId?: string;
  referredBusinessName: string;
  category: AffiliateSpendCategory;
  description: string;
  grossUsd: number;
  commissionPct: number;
  pointsAwarded: number;
  isRecurring: boolean;
  billingCycle: string; // e.g. '2026-12'
  subscriptionId?: string;
  status: 'verified' | 'reversed';
  prevHash: string;
  entryHash: string;
  createdAt: string;
}

export interface AffiliateRecurringSubscription {
  id: string;
  referrerUserId: string;
  referrerName: string;
  referrerCode: string;
  referredUserId?: string;
  referredBusinessName: string;
  category: AffiliateSpendCategory;
  title: string;
  monthlyUsd: number;
  commissionPct: number;
  status: 'active' | 'paused' | 'canceled';
  sourceType: 'membership' | 'rented_slot' | 'ad_space' | 'service';
  sourceId?: string;
  lastCreditedMonth?: string;
  createdAt: string;
}

export type AffiliateRedemptionType =
  | 'cash_etransfer'
  | 'cash_paypal'
  | 'cash_local'
  | 'cash_bank'
  | 'service_credit'
  | 'ad_credit'
  | 'membership_credit';

export interface AffiliateRedemptionRequest {
  id: string;
  userId: string;
  userName: string;
  pointsRedeemed: number;
  usdValue: number;
  redemptionType: AffiliateRedemptionType;
  destination: string; // email / payout handle / service note
  status: 'pending' | 'paid' | 'canceled';
  payoutNote?: string;
  createdAt: string;
  processedAt?: string;
}