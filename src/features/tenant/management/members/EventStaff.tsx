"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { Key } from "react-aria-components";
import {
  AlertDialog,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DialogTrigger } from "@/components/ui/dialog";
import { FormSelect } from "@/components/ui/form-select";
import { SelectItem } from "@/components/ui/select";
import { errorMessageKey } from "@/lib/errorMessageKey";
import { orpc } from "@/lib/orpc";
import { eventListPath } from "../routes";
import { MEMBER_ERROR_MESSAGES } from "./errorMessages";
import { RemoteList } from "./TenantMembers";
import type { TenantMember } from "./type";
import { type Remote, useTenantMembers } from "./useTenantMembers";

type Props = {
  tenantId: string;
  eventId: string;
  canWrite: boolean;
  viewerUserId: string;
};

export function EventStaff({
  tenantId,
  eventId,
  canWrite,
  viewerUserId,
}: Props) {
  const t = useTranslations("TenantMembers");
  const router = useRouter();
  const { members, refresh } = useTenantMembers(tenantId, false);
  const [selected, setSelected] = useState<Key | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAssigned = (member: TenantMember) =>
    member.eventRoles.some((role) => role.eventId === eventId);
  const all = members.status === "ready" ? members.value : [];
  const candidates = all.filter((member) => !isAssigned(member));
  const staff: Remote<TenantMember[]> =
    members.status === "ready"
      ? { status: "ready", value: all.filter(isAssigned) }
      : members;

  async function change(
    run: () => Promise<unknown>,
    messages: (typeof MEMBER_ERROR_MESSAGES)[
      | "grantEventRole"
      | "revokeEventRole"],
  ) {
    setSubmitting(true);
    setError(null);
    try {
      await run();
      setSelected(null);
      refresh();
      return true;
    } catch (err) {
      setError(t(errorMessageKey(err, messages)));
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  function add() {
    const member = candidates.find((m) => m.userId === selected);
    if (!member) return;
    change(
      () =>
        orpc.tenant.grantEventRole({
          eventId,
          userId: member.userId,
          role: member.role,
        }),
      MEMBER_ERROR_MESSAGES.grantEventRole,
    );
  }

  const remove = (userId: string) =>
    change(
      () => orpc.tenant.revokeEventRole({ eventId, userId }),
      MEMBER_ERROR_MESSAGES.revokeEventRole,
    );

  async function removeSelf(close: () => void) {
    if (await remove(viewerUserId)) {
      close();
      router.replace(eventListPath);
    }
  }

  return (
    <div className="flex w-full max-w-3xl flex-col gap-8">
      {canWrite && (
        <section className="flex flex-col gap-3">
          <h3 className="text-lg font-semibold">
            {t("eventStaff.add.heading")}
          </h3>
          <div className="flex items-end gap-2">
            <FormSelect
              label={t("eventStaff.add.label")}
              placeholder={t("eventStaff.add.choose")}
              items={candidates}
              selectedKey={selected}
              onSelectionChange={setSelected}
              isDisabled={submitting || candidates.length === 0}
              className="flex-1"
            >
              {(member) => (
                <SelectItem id={member.userId}>{member.displayName}</SelectItem>
              )}
            </FormSelect>
            <Button onPress={add} isDisabled={submitting || !selected}>
              {t("eventStaff.add.submit")}
            </Button>
          </div>
        </section>
      )}
      <section className="flex flex-col gap-2">
        <h3 className="text-lg font-semibold">{t("eventStaff.heading")}</h3>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <RemoteList
          remote={staff}
          label={t("eventStaff.heading")}
          empty={t("eventStaff.empty")}
          error={t("members.error")}
          retry={refresh}
        >
          {(member) => (
            <li
              key={member.userId}
              className="flex items-center justify-between gap-4 px-4 py-3"
            >
              <span className="min-w-0 font-medium wrap-anywhere">
                {member.displayName}
              </span>
              {canWrite &&
                (member.userId === viewerUserId ? (
                  <DialogTrigger>
                    <Button variant="outline" size="sm" isDisabled={submitting}>
                      {t("eventStaff.remove")}
                    </Button>
                    <AlertDialog isDismissable={!submitting}>
                      {({ close }) => (
                        <>
                          <AlertDialogHeader>
                            <AlertDialogTitle>
                              {t("eventStaff.removeSelf.title")}
                            </AlertDialogTitle>
                            <AlertDialogDescription>
                              {t("eventStaff.removeSelf.description")}
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          {error && (
                            <p
                              role="alert"
                              className="text-sm text-destructive"
                            >
                              {error}
                            </p>
                          )}
                          <AlertDialogFooter>
                            <Button
                              variant="outline"
                              onPress={close}
                              isDisabled={submitting}
                            >
                              {t("actions.cancel")}
                            </Button>
                            <Button
                              variant="destructive"
                              onPress={() => removeSelf(close)}
                              isDisabled={submitting}
                            >
                              {t("eventStaff.removeSelf.confirm")}
                            </Button>
                          </AlertDialogFooter>
                        </>
                      )}
                    </AlertDialog>
                  </DialogTrigger>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onPress={() => remove(member.userId)}
                    isDisabled={submitting}
                  >
                    {t("eventStaff.remove")}
                  </Button>
                ))}
            </li>
          )}
        </RemoteList>
      </section>
    </div>
  );
}
