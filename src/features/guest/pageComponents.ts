export const GUEST_PAGE_COMPONENTS = [
  "guideMap",
  "queues",
  "crowd",
  "staffMessages",
] as const;

export type GuestPageComponent = (typeof GUEST_PAGE_COMPONENTS)[number];

export const DEFAULT_GUEST_PAGE_COMPONENTS: readonly GuestPageComponent[] =
  GUEST_PAGE_COMPONENTS;
