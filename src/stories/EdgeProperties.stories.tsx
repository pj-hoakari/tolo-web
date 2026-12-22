import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";

import {
  EdgeProperties,
  resolveEdgeDirectionState,
} from "@/features/tenant/management/graph/components/properties";
import { relatedElementsOf } from "@/features/tenant/management/graph/utils/relatedElements";
import {
  GRAPH_EDGES,
  GRAPH_NODES,
  graphEdge,
  PanelFrame,
  passThroughNotice,
} from "./_helpers/propertiesFixtures";

function directionStateOf(edgeId: string) {
  return resolveEdgeDirectionState(
    graphEdge(edgeId),
    GRAPH_NODES,
    GRAPH_EDGES,
    passThroughNotice,
  );
}

function endpointsOf(edgeId: string) {
  return {
    ...relatedElementsOf(
      { nodes: GRAPH_NODES, edges: GRAPH_EDGES },
      graphEdge(edgeId),
    ),
    onSelect: fn(),
  };
}

const meta = {
  title: "Tenant/Management/Graph/Properties/EdgeProperties",
  component: EdgeProperties,
  parameters: {
    layout: "padded",
  },
  tags: ["autodocs"],
  decorators: [
    (Story) => (
      <PanelFrame>
        <Story />
      </PanelFrame>
    ),
  ],
  args: {
    edge: graphEdge("ph_e2"),
    directionState: directionStateOf("ph_e2"),
    connectsInternalPoints: true,
    endpoints: endpointsOf("ph_e2"),
    onChange: fn(),
    onReverse: fn(),
  },
} satisfies Meta<typeof EdgeProperties>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 両通行のルート（向きの反転はできない） */
export const Both: Story = {};

export const DirectionChangeable: Story = {
  args: {
    edge: {
      ...graphEdge("ph_e2"),
      data: { direction: "both", directionChangeable: true, capacityHint: 40 },
    },
  },
};

/** 片方向のルート（向きを反転できる） */
export const Oneway: Story = {
  args: {
    edge: graphEdge("ph_e1"),
    directionState: directionStateOf("ph_e1"),
    endpoints: endpointsOf("ph_e1"),
  },
};

/** 片方向のルートでも容量の目安を入れられる */
export const OnewayWithCapacity: Story = {
  args: {
    edge: {
      ...graphEdge("ph_e1"),
      data: {
        ...graphEdge("ph_e1").data,
        direction: "oneway",
        capacityHint: 12,
      },
    },
    directionState: directionStateOf("ph_e1"),
    endpoints: endpointsOf("ph_e1"),
  },
};

/** 片方向が制約違反で選択できず、反転もできない状態 */
export const DirectionRestricted: Story = {
  args: {
    directionState: {
      ...directionStateOf("ph_e2"),
      onewayDisabled: true,
      directionReason: "接続中のポイントのタイプでは片方向にできません",
    },
  },
};
