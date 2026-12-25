"use client";

import "@/features/guest/guest-theme.css";
import { useEffect, useState } from "react";
import Congestion from "@/features/guest/info/Congestion";
import GuideMap from "@/features/guest/info/GuideMap";
import Queues from "@/features/guest/info/Queues";
import type { GuestInfoComponent } from "@/features/guest/info/type";
import {
  DEFAULT_GUEST_PAGE_COMPONENTS,
  type GuestPageComponent,
} from "@/features/guest/pageComponents";
import { orpc } from "@/lib/orpc";
import { GuestHeader } from "./GuestHeader";
import { GuestInfoContainer } from "./GuestInfoContainer";

const SESSION_ID_KEY = "tolo:guest-session";

const infoComponents: Record<
  Exclude<GuestPageComponent, "staffMessages">,
  GuestInfoComponent
> = { guideMap: GuideMap, queues: Queues, crowd: Congestion };

function guestSessionId(): string {
  try {
    const stored = localStorage.getItem(SESSION_ID_KEY);
    if (stored) return stored;
    const created = crypto.randomUUID();
    localStorage.setItem(SESSION_ID_KEY, created);
    return created;
  } catch {
    return "";
  }
}

export type GuestPageProps = {
  tenantId: string;
  eventId: string;
  qrLocationId: string;
};

export function GuestPage({ tenantId, eventId, qrLocationId }: GuestPageProps) {
  const [pageComponents, setPageComponents] = useState<
    readonly GuestPageComponent[]
  >([]);
  const [eventName, setEventName] = useState<string>();

  useEffect(() => {
    let active = true;
    orpc.guest
      .openGuestPage({ eventId, qrLocationId, sessionId: guestSessionId() })
      .then(
        ({ components, eventName }) => {
          if (!active) return;
          setPageComponents(components);
          setEventName(eventName);
        },
        () => {
          if (active) setPageComponents(DEFAULT_GUEST_PAGE_COMPONENTS);
        },
      );
    return () => {
      active = false;
    };
  }, [eventId, qrLocationId]);

  return (
    <div className="guest-theme guest-glow min-h-full">
      <GuestHeader
        eventName={eventName}
        tenantId={tenantId}
        eventId={eventId}
        showStaffMessages={pageComponents.includes("staffMessages")}
      />
      {/* iPhone のホームバー・左右の欠けにかからないよう、その分だけ内側に寄せる */}
      <main className="mx-auto w-full max-w-md pt-4 pr-[max(1rem,env(safe-area-inset-right))] pb-[calc(1.5rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))]">
        <GuestInfoContainer
          tenantId={tenantId}
          eventId={eventId}
          qrLocationId={qrLocationId}
          components={pageComponents.flatMap((component) =>
            component === "staffMessages" ? [] : infoComponents[component],
          )}
        />
      </main>
    </div>
  );
}
