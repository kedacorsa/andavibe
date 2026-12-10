/**
 * `next dev` compiles a page the first time it is opened, which in a cold run takes longer
 * than the 5 seconds of each expectation. Only the first check after reaching a new page
 * waits this long; every other one keeps the default (task 13 of sprint 4).
 */
export const FIRST_LOAD = { timeout: 45_000 } as const;
