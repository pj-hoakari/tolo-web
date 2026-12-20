import {
  GUEST_PAGE_COMPONENTS,
  type GuestPageComponent,
} from "@/features/guest/pageComponents";

export type GuestPageCard = Exclude<GuestPageComponent, "staffMessages">;

export type GuestPageLayout = {
  cards: GuestPageCard[];
  staffMessages: boolean;
};

export const GUEST_PAGE_CARDS = GUEST_PAGE_COMPONENTS.filter(
  (component): component is GuestPageCard => component !== "staffMessages",
);

export function toLayout(
  saved: readonly GuestPageComponent[],
): GuestPageLayout {
  return {
    cards: saved.filter(
      (component): component is GuestPageCard => component !== "staffMessages",
    ),
    staffMessages: saved.includes("staffMessages"),
  };
}

export function toSaved(layout: GuestPageLayout): GuestPageComponent[] {
  return layout.staffMessages
    ? [...layout.cards, "staffMessages"]
    : [...layout.cards];
}

export function missingCards(layout: GuestPageLayout): GuestPageCard[] {
  return GUEST_PAGE_CARDS.filter((card) => !layout.cards.includes(card));
}

export function moveCards(
  layout: GuestPageLayout,
  moving: readonly GuestPageCard[],
  target: GuestPageCard,
  position: "before" | "after",
): GuestPageLayout {
  if (moving.includes(target)) return layout;
  const rest = layout.cards.filter((card) => !moving.includes(card));
  const index = rest.indexOf(target) + (position === "after" ? 1 : 0);
  return {
    ...layout,
    cards: [
      ...rest.slice(0, index),
      ...layout.cards.filter((card) => moving.includes(card)),
      ...rest.slice(index),
    ],
  };
}

export function addCard(
  layout: GuestPageLayout,
  card: GuestPageCard,
): GuestPageLayout {
  return layout.cards.includes(card)
    ? layout
    : { ...layout, cards: [...layout.cards, card] };
}

export function removeCard(
  layout: GuestPageLayout,
  card: GuestPageCard,
): GuestPageLayout {
  return { ...layout, cards: layout.cards.filter((c) => c !== card) };
}

export function setStaffMessages(
  layout: GuestPageLayout,
  staffMessages: boolean,
): GuestPageLayout {
  return { ...layout, staffMessages };
}
