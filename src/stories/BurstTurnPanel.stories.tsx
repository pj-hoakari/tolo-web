import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { BurstTurnPanel } from "@/features/tenant/observation/components/BurstTurnPanel";

const now = Date.UTC(2026, 11, 20, 3, 0, 0);
const finished = {
  requested: 5,
  sent: 5,
  waitMs: 1_150,
  roundMs: 6_400,
  finishedAt: now - 3_000,
};

const meta = {
  title: "Tenant/Observation/BurstTurnPanel",
  component: BurstTurnPanel,
  parameters: {
    layout: "padded",
  },
  args: {
    now,
  },
} satisfies Meta<typeof BurstTurnPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Complete: Story = {
  args: {
    turn: {
      ...finished,
      outcome: "complete",
      people: [2, 3, 3, 2, 4],
      meanPeople: 2.8,
      captureIntervalMs: { min: 172, max: 230 },
      inferenceMs: 420,
    },
  },
  play: async ({ canvasElement }) => {
    const panel = within(canvasElement);
    await expect(panel.getByText("5/5 枚")).toBeVisible();
    await expect(panel.getByText("2.8 人")).toBeVisible();
  },
};

export const Partial: Story = {
  args: {
    turn: {
      ...finished,
      waitMs: 5_000,
      outcome: "partial",
      people: [1, 2, 4],
      meanPeople: 7 / 3,
      captureIntervalMs: { min: 172, max: 230 },
      inferenceMs: 260,
    },
  },
  play: async ({ canvasElement }) => {
    const panel = within(canvasElement);
    await expect(
      panel.getByText("要求した 5 枚のうち 2 枚が届きませんでした"),
    ).toBeVisible();
  },
};

export const CameraSentFewer: Story = {
  args: {
    turn: {
      ...finished,
      sent: 3,
      outcome: "partial",
      people: [1, 2, 4],
      meanPeople: 7 / 3,
      captureIntervalMs: { min: 172, max: 230 },
      inferenceMs: 260,
    },
  },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText("3/5 枚（カメラが送ったのは 3 枚）"),
    ).toBeVisible();
  },
};

export const EmptyAfterTimeout: Story = {
  args: {
    turn: {
      ...finished,
      sent: null,
      waitMs: 5_000,
      outcome: "empty",
      people: [],
    },
  },
  play: async ({ canvasElement }) => {
    const panel = within(canvasElement);
    await expect(
      panel.getByText("フレームが 1 枚も届きませんでした"),
    ).toBeVisible();
    await expect(panel.getByText("0/5 枚")).toBeVisible();
  },
};

export const BeforeFirstTurn: Story = {
  args: {
    turn: null,
  },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText("最初のバーストを待っています"),
    ).toBeVisible();
  },
};
