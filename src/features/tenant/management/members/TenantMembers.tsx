"use client";

import { CircleAlert } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { errorMessageKey } from "@/lib/errorMessageKey";
import { orpc } from "@/lib/orpc";
import { useTenantEvents } from "../events/useTenantEvents";
import { CreateInvitationForm } from "./CreateInvitationForm";
import { EventRolesDialog } from "./EventRolesDialog";
import { MEMBER_ERROR_MESSAGES } from "./errorMessages";
import { formatDateTime } from "./formatDateTime";
import { MEMBER_ACTIONS, MemberActionDialog } from "./MemberActionDialog";
import type { TenantInvitation } from "./type";
import { type Remote, useTenantMembers } from "./useTenantMembers";

type Props = {
  tenantId: string;
  canWrite: boolean;
  eventId?: string;
};

export function TenantMembers({ tenantId, canWrite, eventId }: Props) {
  const t = useTranslations("TenantMembers");
  const locale = useLocale();
  const { members, invitations, refresh } = useTenantMembers(
    tenantId,
    canWrite && !eventId,
  );
  const tenantEvents = useTenantEvents(tenantId, true);
  const events =
    tenantEvents.status === "ready"
      ? tenantEvents.events.filter(
          (event) => !eventId || event.eventId === eventId,
        )
      : [];
  const eventName = (eventId: string) =>
    events.find((e) => e.eventId === eventId)?.name ?? eventId;

  return (
    <div className="flex w-full max-w-3xl flex-col gap-8">
      {canWrite && !eventId && (
        <>
          <section className="flex flex-col gap-3">
            <h3 className="text-lg font-semibold">{t("invite.heading")}</h3>
            <CreateInvitationForm tenantId={tenantId} onCreated={refresh} />
          </section>
          <section className="flex flex-col gap-2">
            <h3 className="text-lg font-semibold">
              {t("invitations.heading")}
            </h3>
            <RemoteList
              remote={invitations}
              label={t("invitations.heading")}
              empty={t("invitations.empty")}
              error={t("invitations.error")}
              retry={refresh}
            >
              {(invitation) => (
                <li
                  key={invitation.invitationId}
                  className="flex flex-col items-start justify-between gap-4 px-4 py-3 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 flex-col wrap-anywhere">
                    <span className="font-medium">
                      {invitation.displayName}
                    </span>
                    {invitation.expiresAt && (
                      <span className="text-sm text-muted-foreground">
                        {t("invitations.expiresAt", {
                          expiresAt: formatDateTime(
                            invitation.expiresAt,
                            locale,
                          ),
                        })}
                      </span>
                    )}
                  </div>
                  <RevokeInvitationButton
                    tenantId={tenantId}
                    invitation={invitation}
                    onRevoked={refresh}
                  />
                </li>
              )}
            </RemoteList>
          </section>
        </>
      )}
      <section className="flex flex-col gap-2">
        <h3 className="text-lg font-semibold">{t("members.heading")}</h3>
        <RemoteList
          remote={members}
          label={t("members.heading")}
          empty={t("members.empty")}
          error={t("members.error")}
          retry={refresh}
        >
          {(tenantMember) => {
            const member = eventId
              ? {
                  ...tenantMember,
                  eventRoles: tenantMember.eventRoles.filter(
                    (role) => role.eventId === eventId,
                  ),
                }
              : tenantMember;
            return (
              <li
                key={member.userId}
                className="flex flex-col items-start justify-between gap-4 px-4 py-3 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-col wrap-anywhere">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-medium">{member.displayName}</span>
                    <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                      {t(`roles.${member.role}`)}
                    </span>
                  </div>
                  <span className="text-sm text-muted-foreground">
                    {t("members.joinedAt", {
                      joinedAt: member.joinedAt
                        ? formatDateTime(member.joinedAt, locale)
                        : t("members.joinedAtUnknown"),
                    })}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {member.eventRoles.length === 0
                      ? t("members.noEvents")
                      : t("members.events", {
                          events: member.eventRoles
                            .map((r) => eventName(r.eventId))
                            .join(t("members.eventSeparator")),
                        })}
                  </span>
                </div>
                {canWrite && (
                  <div className="flex flex-wrap items-center gap-2">
                    <EventRolesDialog
                      member={member}
                      events={events}
                      onChanged={refresh}
                    />
                    {!eventId &&
                      MEMBER_ACTIONS[member.role].map((action) => (
                        <MemberActionDialog
                          key={action}
                          action={action}
                          tenantId={tenantId}
                          member={member}
                          onDone={refresh}
                        />
                      ))}
                  </div>
                )}
              </li>
            );
          }}
        </RemoteList>
      </section>
    </div>
  );
}

function RemoteList<T>({
  remote,
  label,
  empty,
  error,
  retry,
  children,
}: {
  remote: Remote<T[]>;
  label: string;
  empty: string;
  error: string;
  retry: () => void;
  children: (item: T) => React.ReactNode;
}) {
  const t = useTranslations("TenantMembers");
  switch (remote.status) {
    case "loading":
      return <p className="text-sm text-muted-foreground">{t("loading")}</p>;
    case "error":
      return (
        <Alert
          variant="destructive"
          className="flex items-center gap-2 *:[svg]:translate-y-0"
        >
          <CircleAlert aria-hidden />
          <AlertTitle className="flex-1">{error}</AlertTitle>
          <Button size="sm" onPress={retry}>
            {t("retry")}
          </Button>
        </Alert>
      );
    case "ready":
      return remote.value.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul aria-label={label} className="divide-y rounded-md border">
          {remote.value.map(children)}
        </ul>
      );
  }
}

function RevokeInvitationButton({
  tenantId,
  invitation,
  onRevoked,
}: {
  tenantId: string;
  invitation: TenantInvitation;
  onRevoked: () => void;
}) {
  const t = useTranslations("TenantMembers");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function revoke() {
    setSubmitting(true);
    setError(null);
    try {
      await orpc.tenant.revokeInvitation({
        tenantId,
        invitationId: invitation.invitationId,
      });
      onRevoked();
    } catch (err) {
      setError(t(errorMessageKey(err, MEMBER_ERROR_MESSAGES.revokeInvitation)));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button
        variant="outline"
        size="sm"
        onPress={revoke}
        isDisabled={submitting}
      >
        {t("invitations.revoke")}
      </Button>
    </div>
  );
}
