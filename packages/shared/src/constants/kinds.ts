export const CATEGORY_KINDS = ['place', 'event'] as const;
export type CategoryKind = (typeof CATEGORY_KINDS)[number];

/** Getaways are places outside the city; stops only exist inside a route. */
export const PLACE_KINDS = ['place', 'getaway', 'stop'] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];

export const ROUTE_MODES = ['walk', 'car', 'mixed'] as const;
export type RouteMode = (typeof ROUTE_MODES)[number];

export const MEDIA_KINDS = ['photo', 'illustration'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export const MEDIA_LICENSES = ['own', 'cc0', 'cc-by', 'cc-by-sa', 'permission'] as const;
export type MediaLicense = (typeof MEDIA_LICENSES)[number];

export const AUTH_TOKEN_KINDS = ['email_verify', 'password_reset'] as const;
export type AuthTokenKind = (typeof AUTH_TOKEN_KINDS)[number];

export const OAUTH_PROVIDERS = ['google'] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];
