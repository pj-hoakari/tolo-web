import { ORPCError } from "@orpc/client";
import type { GraphData } from "@/features/tenant/management/graph/type";
import { orpc } from "@/lib/orpc";
import {
  type GraphMeta,
  type GraphPlacementRejection,
  type GraphViolation,
  graphPlacementRejectionSchema,
  graphViolationsSchema,
  type LinkableElement,
  type ObservationPointLink,
  type QrLocation,
  type QrLocationInput,
  type QrLocationsSnapshot,
} from "./graphDataSchema";

/** グラフを特定するためのキー。tenant / guest のどちらからも同じ値で引く */
export type GraphKey = {
  tenantId: string;
  eventId: string;
};

export async function fetchGraph({ eventId }: GraphKey): Promise<GraphData> {
  return orpc.graph.getGraph({ eventId });
}

export async function fetchPublishedGraph({
  eventId,
}: GraphKey): Promise<GraphData> {
  return orpc.graph.getPublishedGraph({ eventId });
}

export async function fetchGraphMeta({
  eventId,
}: GraphKey): Promise<GraphMeta | null> {
  return orpc.graph.getGraphMeta({ eventId });
}

export async function saveGraph(
  { eventId }: GraphKey,
  graph: GraphData,
): Promise<GraphMeta> {
  return withPlacementRejection(() =>
    withViolations("BAD_REQUEST", () =>
      orpc.graph.saveGraph({ eventId, graph }),
    ),
  );
}

export async function saveObservationPointLinks(
  { eventId }: GraphKey,
  links: ObservationPointLink[],
): Promise<GraphMeta> {
  return withPlacementRejection(() =>
    orpc.graph.saveObservationPointLinks({ eventId, links }),
  );
}

export async function fetchQrLocations({
  eventId,
}: GraphKey): Promise<QrLocationsSnapshot> {
  return orpc.graph.getQrLocations({ eventId });
}

export async function addQrLocation(
  { eventId }: GraphKey,
  input: QrLocationInput,
): Promise<void> {
  return withPlacementRejection(() =>
    orpc.graph.addQrLocation({ eventId, ...input }),
  );
}

export async function updateQrLocation(
  { eventId }: GraphKey,
  location: QrLocation,
): Promise<void> {
  return withPlacementRejection(() =>
    orpc.graph.updateQrLocation({ eventId, ...location }),
  );
}

export async function removeQrLocation(
  { eventId }: GraphKey,
  qrLocationId: string,
): Promise<void> {
  return orpc.graph.removeQrLocation({ eventId, qrLocationId });
}

export async function publishGraph({ eventId }: GraphKey): Promise<GraphMeta> {
  return withViolations("PRECONDITION_FAILED", () =>
    orpc.graph.publishRevision({ eventId }),
  );
}

async function withViolations<T>(
  code: string,
  request: () => Promise<T>,
): Promise<T> {
  try {
    return await request();
  } catch (error) {
    if (error instanceof ORPCError && error.code === code) {
      const details = graphViolationsSchema.safeParse(error.data);
      if (details.success && details.data.violations.length > 0) {
        throw new GraphValidationError(details.data.violations);
      }
    }
    throw error;
  }
}

async function withPlacementRejection<T>(
  request: () => Promise<T>,
): Promise<T> {
  try {
    return await request();
  } catch (error) {
    if (error instanceof ORPCError) {
      const rejection = graphPlacementRejectionSchema.safeParse(error.data);
      if (rejection.success) throw new GraphPlacementError(rejection.data);
    }
    throw error;
  }
}

export class GraphPlacementError extends Error {
  readonly reason: GraphPlacementRejection["reason"];
  readonly elements: LinkableElement[];

  constructor({ reason, elements }: GraphPlacementRejection) {
    super(reason);
    this.name = "GraphPlacementError";
    this.reason = reason;
    this.elements = elements;
  }
}

export class GraphValidationError extends Error {
  readonly violations: GraphViolation[];

  constructor(violations: GraphViolation[]) {
    super();
    this.name = "GraphValidationError";
    this.violations = violations;
  }
}
