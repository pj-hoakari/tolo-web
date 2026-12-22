"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { FormSelect } from "@/components/ui/form-select";
import { Link } from "@/components/ui/link";
import { SelectItem } from "@/components/ui/select";
import { FormTextField } from "@/components/ui/textfield";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  observationDevicePath,
  observationPath,
} from "@/features/tenant/observation/routes";
import { type ErrorMessageKeys, errorMessageKey } from "@/lib/errorMessageKey";
import { orpc } from "@/lib/orpc";
import type { EdgeDevice, EdgeDeviceKind } from "@/server/router";
import type { EdgeDeviceItem } from "../type";
import { cameraConnectionPath } from "../utils/cameraConnection";
import { CameraProvisioningDialog } from "./CameraProvisioningDialog";
import { type DeviceSetup, DeviceSetupGuide } from "./DeviceSetupGuide";
import { ObservationPageUrlField } from "./ObservationPageUrlField";

type Registration =
  | { kind: "idle" }
  | { kind: "submitting" }
  | {
      kind: "registered";
      device: EdgeDevice;
      page: { edgeDeviceId: string; name: string; online: boolean };
    }
  | { kind: "failed"; message: string };

const REGISTER_ERRORS: ErrorMessageKeys<
  "invalid" | "eventNotFound" | "failed"
> = {
  byCode: { BAD_REQUEST: "invalid", NOT_FOUND: "eventNotFound" },
  fallback: "failed",
};

const SETUPS: DeviceSetup[] = ["single", "esp"];

type CameraPageOption = {
  id: string;
  label: string;
  online: boolean;
};

function cameraPageOptions(edges: EdgeDeviceItem[]): CameraPageOption[] {
  return edges.flatMap((edge) => {
    if (edge.kind !== "observation_page") return [];
    return [
      {
        id: edge.edgeDeviceId,
        label: edge.name || edge.edgeDeviceId,
        online: edge.online === true,
      },
    ];
  });
}

type Props = {
  eventId: string;
  onRegistered: () => void;
  edges?: EdgeDeviceItem[];
  noDevices?: boolean;
};

const NO_EDGES: EdgeDeviceItem[] = [];

export function RegisterEdgeDeviceForm({
  eventId,
  onRegistered,
  edges = NO_EDGES,
  noDevices = false,
}: Props) {
  const t = useTranslations("Webrtc.registerEdge");
  const tGuide = useTranslations("Webrtc.setupGuide");
  const [setup, setSetup] = useState<DeviceSetup>("single");
  const [name, setName] = useState("");
  const [linkedPageId, setLinkedPageId] = useState<string | null>(null);
  const [registration, setRegistration] = useState<Registration>({
    kind: "idle",
  });
  const submitting = registration.kind === "submitting";
  const options = useMemo(() => cameraPageOptions(edges), [edges]);
  const kind: EdgeDeviceKind =
    setup === "esp" && options.length > 0 ? "camera" : "observation_page";
  const selectedPage =
    options.length === 1
      ? options[0]
      : options.find((option) => option.id === linkedPageId);
  const valid = kind !== "camera" || selectedPage !== undefined;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!valid) return;
    setRegistration({ kind: "submitting" });
    try {
      const page = kind === "camera" ? selectedPage : undefined;
      const { device } = await orpc.observation.registerEdgeDevice({
        eventId,
        name,
        kind,
        linkedObservationPageEdgeDeviceId: page?.id,
      });
      setRegistration({
        kind: "registered",
        device,
        page: page
          ? {
              edgeDeviceId: page.id,
              name: page.label,
              online: page.online,
            }
          : {
              edgeDeviceId: device.edgeDeviceId,
              name: device.name,
              online: false,
            },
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

  return (
    <section className="flex w-full max-w-3xl flex-col gap-3 rounded-md border p-4 pb-0">
      <h3 className="text-lg font-semibold">{t("title")}</h3>
      <p className="text-sm text-muted-foreground">{tGuide("intro")}</p>
      <ToggleGroup
        aria-label={tGuide("tabsLabel")}
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[setup]}
        onSelectionChange={(keys) => {
          const next = SETUPS.find((id) => keys.has(id));
          if (next) setSetup(next);
        }}
        isDisabled={submitting}
        className="w-full rounded-lg border border-input bg-muted p-1"
      >
        {SETUPS.map((id) => (
          <ToggleGroupItem
            key={id}
            id={id}
            className="selected:bg-primary selected:text-primary-foreground selected:shadow-sm h-auto min-h-9 flex-1 py-1 whitespace-normal"
          >
            {tGuide(`${id}.tab`)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div className="flex flex-col gap-1 text-sm">
        <p>{tGuide(`${setup}.description`)}</p>
        <p className="text-muted-foreground">{tGuide(`${setup}.prepare`)}</p>
      </div>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <FormTextField
          label={t(kind === "camera" ? "cameraNameLabel" : "pageNameLabel")}
          value={name}
          onChange={setName}
          isDisabled={submitting}
        />
        {kind === "camera" && (
          <FormSelect<CameraPageOption>
            label={t("cameraPageLabel")}
            description={t("cameraPageDescription", {
              single: tGuide("single.tab"),
            })}
            placeholder={t("cameraPagePlaceholder")}
            items={options}
            selectedKey={selectedPage?.id ?? null}
            onSelectionChange={(key) =>
              setLinkedPageId(key ? String(key) : null)
            }
            isDisabled={submitting}
          >
            {(option) => (
              <SelectItem id={option.id} textValue={option.label}>
                {option.label}
              </SelectItem>
            )}
          </FormSelect>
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
      </form>
      {registration.kind === "registered" && (
        <div className="flex flex-col gap-3 border-t pt-3 text-sm">
          <p role="status">
            {t("registered", { name: registration.device.name })}
          </p>
          <h4 className="font-semibold">{t("next.title")}</h4>
          {setup === "esp" && registration.device.kind !== "camera" ? (
            <p>{t("next.registerCamera")}</p>
          ) : (
            <ol className="flex list-decimal flex-col gap-4 pl-7">
              {registration.device.kind === "camera" && (
                <li>
                  <div className="flex flex-col gap-2">
                    <p>{t("next.provision")}</p>
                    <div className="self-end">
                      <CameraProvisioningDialog
                        eventId={eventId}
                        edgeDeviceId={registration.device.edgeDeviceId}
                        edgeName={registration.device.name}
                        triggerLabel={t("openProvisioning")}
                      />
                    </div>
                  </div>
                </li>
              )}
              {!registration.page.online && (
                <li>
                  <div className="flex flex-col gap-2">
                    <p>
                      {t("next.openPage", { page: registration.page.name })}
                    </p>
                    <ObservationPageUrlField
                      key={registration.page.edgeDeviceId}
                      url={
                        new URL(
                          observationDevicePath(
                            eventId,
                            registration.page.edgeDeviceId,
                          ),
                          window.location.origin,
                        ).href
                      }
                    />
                  </div>
                </li>
              )}
              {registration.device.kind === "camera" && (
                <li>
                  <div className="flex flex-col gap-2">
                    <p>
                      {t("next.authorize", { page: registration.page.name })}
                    </p>
                    <Link
                      href={cameraConnectionPath({
                        eventId,
                        pageEdgeDeviceId: registration.page.edgeDeviceId,
                        returnPath: observationPath(eventId),
                      })}
                      variant="outline"
                      size="sm"
                      className="self-end"
                    >
                      {t("authorizeConnection")}
                    </Link>
                  </div>
                </li>
              )}
            </ol>
          )}
        </div>
      )}
      <DeviceSetupGuide setup={setup} noDevices={noDevices} />
    </section>
  );
}
