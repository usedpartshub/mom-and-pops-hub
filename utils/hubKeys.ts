export const SHARED_COLLECTION_KEYS = [
  'nexus_all_users',
  'nexus_verified_silos',
  'nexus_flooded_silos',
  'nexus_mesh_nodes',
  'nexus_iso_requests',
  'nexus_marketplace_listings',
  'nexus_forum_posts',
  'nexus_forum_replies',
  'nexus_blog_posts',
  'nexus_faqs',
  'nexus_member_inquiries',
  'nexus_iso_offers',
  'nexus_trade_vouches',
  'nexus_team_members',
  'nexus_team_activity',
  'nexus_mini_contracts',
  'nexus_macros',
  'nexus_mesh_outbox',
  'nexus_mesh_signals',
  'nexus_mesh_transmissions',
  'nexus_saved_ads',
  'nexus_marketing_printables',
  'nexus_marketing_emails',
  'nexus_external_services',
  'nexus_external_service_meta',
  'nexus_sponsor_codes',
  'nexus_scam_reports',
  'nexus_blocked_senders',
  'nexus_trade_loops',
  'nexus_shops',
  'nexus_rented_slots_v2',
  'nexus_rented_events_v2',
  'nexus_silo_schedules',
  'nexus_affiliate_ledger',
  'nexus_affiliate_subscriptions',
  'nexus_affiliate_redemptions',
  'nexus_affiliate_config',
] as const;

export const LOCAL_BACKUP_KEYS = [
  'nexus_forum_upvoted',
  'nexus_saved_blueprints',
  'nexus_macro_runs',
] as const;

export const BACKUP_COLLECTION_KEYS = [
  ...SHARED_COLLECTION_KEYS,
  ...LOCAL_BACKUP_KEYS,
] as const;

export type SharedCollectionKey = (typeof SHARED_COLLECTION_KEYS)[number];
export type BackupCollectionKey = (typeof BACKUP_COLLECTION_KEYS)[number];

const SHARED_SET = new Set<string>(SHARED_COLLECTION_KEYS);
const BACKUP_SET = new Set<string>(BACKUP_COLLECTION_KEYS);

export function isAllowedCollectionKey(key: string): key is SharedCollectionKey {
  return SHARED_SET.has(key);
}

export function isBackupCollectionKey(key: string): key is BackupCollectionKey {
  return BACKUP_SET.has(key);
}
