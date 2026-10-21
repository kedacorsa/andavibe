// business and guide exist so phase 3 needs no migration; they have no permissions yet (D-011).
export const MEMBERSHIP_ROLES = ['admin', 'editor', 'business', 'guide'] as const;
export type MembershipRole = (typeof MEMBERSHIP_ROLES)[number];
