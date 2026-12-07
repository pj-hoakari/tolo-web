"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { FormSelect } from "@/components/ui/form-select";
import { Link } from "@/components/ui/link";
import { SelectItem } from "@/components/ui/select";
import { FormTextField } from "@/components/ui/textfield";
import { observationPath } from "@/features/tenant/observation/routes";
import { type ErrorMessageKeys, errorMessageKey } from "@/lib/errorMessageKey";
import { orpc } from "@/lib/orpc";
import type { EdgeDevice, EdgeDeviceKind } from "@/server/router";
import type { EdgeDeviceItem } from "../type";
import { cameraConnectionPath } from "../utils/cameraConnection";
import { CameraProvisioningDialog } from "./CameraProvisioningDialog";

type Registration =
  | { kind: "idle" }
  | { kind: "submitting" }
  | {
      kind: "registered";
      device: EdgeDevice;
      path: string | null;
      url: string | null;
      connectionPath: string | null;
      copied: boolean;
    }
  | { kind: "failed"; message: string };

const REGISTER_ERRORS: ErrorMessageKeys<
  "invalid" | "eventNotFound" | "failed"
> = {
  byCode: { BAD_REQUEST: "invalid", NOT_FOUND: "eventNotFound" },
  fallback: "failed",
};

const REGISTER_KINDS: EdgeDeviceKind[] = ["observation_page", "camera"];

type CameraPageOption = {
  id: string;
  label: string;
};

function cameraPageOptions(edges: EdgeDeviceItem[]): CameraPageOption[] {
  return edges.flatMap((edge) => {
    if (edge.kind !== "observation_page") return [];
    return [{ id: edge.edgeDeviceId, label: edge.name || edge.edgeDeviceId }];
  });
}

type Props = {
  eventId: string;
  onRegistered: () => void;
  edges?: EdgeDeviceItem[];
  connectionReturnPath?: string;
};

const NO_EDGES: EdgeDeviceItem[] = [];

export function RegisterEdgeDeviceForm({
  eventId,
  onRegistered,
  edges = NO_EDGES,
  connectionReturnPath,
}: Props) {
  const t = useTranslations("Webrtc.registerEdge");
  const [kind, setKind] = useState<EdgeDeviceKind>("observation_page");
  const [name, setName] = useState("");
  const [linkedPageId, setLinkedPageId] = useState<string | null>(null);
  const [registration, setRegistration] = useState<Registration>({
    kind: "idle",
  });
  const submitting = registration.kind === "submitting";
  const options = useMemo(() => cameraPageOptions(edges), [edges]);
  const selectedPage = options.find((option) => option.id === linkedPageId);
  const valid = kind !== "camera" || selectedPage !== undefined;

  function changeKind(next: EdgeDeviceKind) {
    setKind(next);
    if (next !== "camera") setLinkedPageId(null);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!valid) return;
    setRegistration({ kind: "submitting" });
    try {
      const { device, observationPagePath } =
        await orpc.observation.registerEdgeDevice({
          eventId,
          name,
          kind,
          linkedObservationPageEdgeDeviceId:
            kind === "camera" ? (linkedPageId ?? undefined) : undefined,
        });
      const isCamera = device.kind === "camera";
      const owningPage =
        isCamera && linkedPageId
          ? edges.find((edge) => edge.edgeDeviceId === linkedPageId)
          : undefined;
      setRegistration({
        kind: "registered",
        device,
        path: isCamera ? null : observationPagePath,
        url: isCamera
          ? null
          : new URL(observationPagePath, window.location.origin).href,
        connectionPath:
          isCamera && owningPage
            ? cameraConnectionPath({
                eventId,
                pageEdgeDeviceId: owningPage.edgeDeviceId,
                returnPath: connectionReturnPath ?? observationPath(eventId),
              })
            : null,
        copied: false,
      });
      setName("");
      setLinkedPageId(null);
      onRegistered();
    } catch (err) {
      setRegistration({
        kind: "failed",
        message: t(errorMessageKey(err, REGISTER_ERRORS)),
      });
    }
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setRegistration((current) =>
        current.kind === "registered" && current.url === url
          ? { ...current, copied: true }
          : current,
      );
    } catch (err) {
      console.error("failed to copy the issued URL", err);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex w-full max-w-3xl flex-col gap-3 rounded-md border p-4"
    >
      <h3 className="text-lg font-semibold">{t("title")}</h3>
      <FormTextField
        label={t("nameLabel")}
        value={name}
        onChange={setName}
        isDisabled={submitting}
      />
      <FormSelect<{ id: EdgeDeviceKind }>
        label={t("kindLabel")}
        items={REGISTER_KINDS.map((id) => ({ id }))}
        selectedKey={kind}
        onSelectionChange={(key) => {
          if (key) changeKind(key as EdgeDeviceKind);
        }}
        isDisabled={submitting}
      >
        {({ id }) => (
          <SelectItem id={id} textValue={t(`kind.${id}`)}>
            {t(`kind.${id}`)}
          </SelectItem>
        )}
      </FormSelect>
      {kind === "camera" && (
        <>
          <FormSelect<CameraPageOption>
            label={t("cameraPageLabel")}
            description={t("cameraPageDescription")}
            placeholder={t("cameraPagePlaceholder")}
            items={options}
            selectedKey={linkedPageId}
            onSelectionChange={(key) =>
              setLinkedPageId(key ? String(key) : null)
            }
            isDisabled={submitting || options.length === 0}
          >
            {(option) => (
              <SelectItem id={option.id} textValue={option.label}>
                {option.label}
              </SelectItem>
            )}
          </FormSelect>
          {options.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {t("noObservationPages")}
            </p>
          )}
        </>
      )}
      <Button
        type="submit"
        className="self-end"
        isDisabled={submitting || !name.trim() || !valid}
      >
        {t("submit")}
      </Button>
      {registration.kind === "failed" && (
        <p role="alert" className="text-sm text-destructive">
          {registration.message}
        </p>
      )}
      {registration.kind === "registered" && (
        <div className="flex flex-col gap-2 border-t pt-3">
          {registration.device.kind === "camera" ? (
            <>
              <p className="text-sm">
                {t("cameraRegistered", { name: registration.device.name })}
              </p>
              <FormTextField
                label={t("edgeDeviceIdLabel")}
                value={registration.device.edgeDeviceId}
                isReadOnly
              />
              <div className="flex flex-wrap justify-end gap-2">
                {registration.connectionPath && (
                  <Link
                    href={registration.connectionPath}
                    variant="outline"
                    size="sm"
                  >
                    {t("authorizeConnection")}
                  </Link>
                )}
                <CameraProvisioningDialog
                  eventId={eventId}
                  edgeDeviceId={registration.device.edgeDeviceId}
                  edgeName={registration.device.name}
                  triggerLabel={t("openProvisioning")}
                  triggerVariant="secondary"
                  triggerSize="sm"
                />
              </div>
            </>
          ) : (
            <>
              <p className="text-sm">
                {t("registered", { name: registration.device.name })}
              </p>
              <FormTextField
                label={t("urlLabel")}
                value={registration.url ?? ""}
                isReadOnly
              />
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onPress={() => {
                    if (registration.url) void copy(registration.url);
                  }}
                >
                  {registration.copied ? t("copied") : t("copy")}
                </Button>
                {registration.path && (
                  <Link href={registration.path} variant="secondary" size="sm">
                    {t("open")}
                  </Link>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </form>
  );
}
