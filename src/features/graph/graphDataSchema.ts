import { z } from "zod";
import type { GraphData } from "@/features/tenant/management/graph/type";

const coordinate = z.number().finite();
const position = z.object({ x: coordinate, y: coordinate });
const labels = z.record(z.string(), z.string());
const observationPointIds = z.array(z.string()).optional();

const pointNode = z.object({
  id: z.string().min(1),
  type: z.literal("graph"),
  position,
  parentId: z.string().min(1).optional(),
  data: z.object({
    labels,
    nodeType: z.enum([
      "GOAL",
      "GOAL_TRANSIT_MIXED",
      "TRANSIT_ONLY",
      "EXTERNAL",
    ]),
    gate: z.boolean().optional(),
    observationPointIds,
  }),
});

const groupNode = z.object({
  id: z.string().min(1),
  type: z.literal("graphGroup"),
  position,
  parentId: z.string().min(1).optional(),
  width: coordinate,
  height: coordinate,
  data: z.object({
    labels,
    minWidth: coordinate.optional(),
    minHeight: coordinate.optional(),
  }),
});

const edge = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  target: z.string().min(1),
  type: z.literal("graph"),
  data: z.object({
    direction: z.enum(["both", "oneway"]),
    label: z.string().optional(),
    observationPointIds,
    directionChangeable: z.boolean().optional(),
    capacityHint: z.number().optional(),
  }),
});

export const graphDataSchema: z.ZodType<GraphData> = z.object({
  nodes: z.array(z.discriminatedUnion("type", [pointNode, groupNode])),
  edges: z.array(edge),
});

export const graphViolationsSchema = z.object({
  violations: z.array(
    z.object({
      kind: z.string(),
      elementKind: z.enum(["node", "group", "edge", "gate"]).nullable(),
      elementId: z.string(),
      relatedIds: z.array(z.string()),
    }),
  ),
});

export type GraphViolation = z.infer<
  typeof graphViolationsSchema
>["violations"][number];

const linkableElement = z.object({
  kind: z.enum(["node", "edge"]),
  id: z.string().min(1),
});

export type LinkableElement = z.infer<typeof linkableElement>;

export const observationPointLinksSchema = z.array(
  z.object({
    observationPointId: z.string().min(1),
    element: linkableElement.nullable(),
  }),
);

export type ObservationPointLink = z.infer<
  typeof observationPointLinksSchema
>[number];

export const qrLocationInputSchema = z.object({
  name: z.string().trim().min(1),
  kind: z.string().trim().min(1),
  element: linkableElement,
});

export type QrLocationInput = z.infer<typeof qrLocationInputSchema>;

export type QrLocation = QrLocationInput & { qrLocationId: string };

export const graphPlacementRejectionSchema = z.object({
  reason: z.enum([
    "qrLocation",
    "observationPoint",
    "notLinkable",
    "linkedElementRemoved",
  ]),
  elements: z.array(linkableElement),
});

export type GraphPlacementRejection = z.infer<
  typeof graphPlacementRejectionSchema
>;

export type GraphMeta = {
  revisionId: string;
  draftRevisionId: string;
};

export type QrLocationsSnapshot = {
  graph: GraphData;
  qrLocations: QrLocation[];
  meta: GraphMeta | null;
};
