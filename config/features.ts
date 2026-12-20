export const FEATURE_FLAGS = {
  // TRUE views as requested
  landing: true,
  login: true,
  onboarding: true,
  marketplace: true,
  map: true,
  inbox: true,
  safety: true,
  profile: true,
  faq: true,
  'admin-reports': true,

  // FALSE views (everything else)
  dashboard: false,
  iso: false,
  radar: false,
  mesh: false,
  'member-profile': false,
  macrolab: false,
  adstudio: false,
  forum: false,
  marketing: false,
  mompop: false,
  blog: false,
  comparison: false,
  partners: false,
  mastermind: false,
  strategy: false,
  authority: false,
  lab: false,
  team: false,
  api: false,
  affiliates: false,
} as const;

export function isFeatureEnabled(view: string): boolean {
  return !!(FEATURE_FLAGS as Record<string, boolean>)[view];
}
