/**
 * First path segments of /v1 that are not cities. A city can never take one of these slugs,
 * or its routes would collide with them (docs/03-api.md).
 */
export const RESERVED_CITY_SLUGS = ['tenants', 'auth', 'me', 'admin'] as const;
