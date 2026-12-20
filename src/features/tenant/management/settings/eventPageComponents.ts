import {
  GUEST_PAGE_COMPONENTS,
  type GuestPageComponent,
} from "@/features/guest/pageComponents";

export type EventPageComponentRow = {
  component: GuestPageComponent;
  shown: boolean;
};

export function toRows(
  saved: readonly GuestPageComponent[],
): EventPageComponentRow[] {
  return [
    ...saved.map((component) => ({ component, shown: true })),
    ...GUEST_PAGE_COMPONENTS.filter((c) => !saved.includes(c)).map(
      (component) => ({ component, shown: false }),
    ),
  ];
}

export function moveRow(
  rows: readonly EventPageComponentRow[],
  index: number,
  offset: -1 | 1,
): EventPageComponentRow[] {
  const target = index + offset;
  if (index < 0 || target < 0 || target >= rows.length) return [...rows];
  const next = [...rows];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export function setShown(
  rows: readonly EventPageComponentRow[],
  index: number,
  shown: boolean,
): EventPageComponentRow[] {
  return rows.map((row, i) => (i === index ? { ...row, shown } : row));
}

export function toSaved(
  rows: readonly EventPageComponentRow[],
): GuestPageComponent[] {
  return rows.filter((row) => row.shown).map((row) => row.component);
}
