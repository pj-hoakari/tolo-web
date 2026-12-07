"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DialogTrigger } from "@/components/ui/dialog";
import { errorMessageKey } from "@/lib/errorMessageKey";
import { orpc } from "@/lib/orpc";
import { MEMBER_ERROR_MESSAGES } from "./errorMessages";
import { formatDateTime } from "./formatDateTime";
import type { TenantMember, TenantRole } from "./type";

export type MemberAction = "promote" | "demote" | "remove";

export const MEMBER_ACTIONS: Record<TenantRole, MemberAction[]> = {
  owner: ["demote", "remove"],
  staff: ["promote", "remove"],
};

const RUN: Record<
  MemberAction,
  (input: { tenantId: string; userId: string }) => Promise<unknown>
> = {
  promote: (input) => orpc.tenant.changeMemberRole({ ...input, role: "owner" }),
  demote: (input) => orpc.tenant.changeMemberRole({ ...input, role: "staff" }),
  remove: (input) => orpc.tenant.removeMember(input),
};

type Props = {
  action: MemberAction;
  tenantId: string;
  member: TenantMember;
  onDone: () => void;
};

export function MemberActionDialog({
  action,
  tenantId,
  member,
  onDone,
}: Props) {
  const t = useTranslations("TenantMembers");
  const locale = useLocale();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(close: () => void) {
    setSubmitting(true);
    setError(null);
    try {
      await RUN[action]({ tenantId, userId: member.userId });
      close();
      onDone();
    } catch (err) {
      setError(t(errorMessageKey(err, MEMBER_ERROR_MESSAGES[action])));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DialogTrigger onOpenChange={(open) => open && setError(null)}>
      <Button variant="outline" size="sm">
        {t(`actions.${action}.button`)}
      </Button>
      <AlertDialog isDismissable={!submitting}>
        {({ close }) => (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {t(`actions.${action}.title`)}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {t(`actions.${action}.description`, {
                  name: member.displayName,
                  joinedAt: member.joinedAt
                    ? formatDateTime(member.joinedAt, locale)
                    : t("members.joinedAtUnknown"),
                })}
              </AlertDialogDescription>
            </AlertDialogHeader>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <AlertDialogFooter>
              <Button variant="outline" onPress={close} isDisabled={submitting}>
                {t("actions.cancel")}
              </Button>
              <Button
                variant={action === "remove" ? "destructive" : "default"}
                onPress={() => run(close)}
                isDisabled={submitting}
              >
                {t(`actions.${action}.confirm`)}
              </Button>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialog>
    </DialogTrigger>
  );
}
