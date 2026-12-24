"use client";

import {
  Camera,
  Check,
  ChevronRight,
  LoaderCircle,
  MonitorSmartphone,
  Plus,
  QrCode,
  Smartphone,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { IssuedUrlField } from "@/components/issued-url-field";
import { Button } from "@/components/ui/button";
import { Link } from "@/components/ui/link";
import { FormTextField } from "@/components/ui/textfield";
import { eventGraphPath } from "@/features/tenant/management/routes";
import {
  observationDevicePath,
  observationPath,
} from "@/features/tenant/observation/routes";
import { type ErrorMessageKeys, errorMessageKey } from "@/lib/errorMessageKey";
import { orpc } from "@/lib/orpc";
import { useEdgeDevices } from "../hooks/useEdgeDevices";
import type { EdgeDeviceItem } from "../type";
import {
  cameraConnectionNotice,
  cameraConnectionPath,
  machineSessionPath,
} from "../utils/cameraConnection";
import {
  type DeviceSetup,
  deviceSetupPath,
  readDeviceSetup,
  SETUP_STEPS,
  type SetupStep,
} from "../utils/deviceSetup";
import { CameraProvisioningDialog } from "./CameraProvisioningDialog";

const REGISTER_ERRORS: ErrorMessageKeys<
  "invalid" | "eventNotFound" | "failed"
> = {
  byCode: { BAD_REQUEST: "invalid", NOT_FOUND: "eventNotFound" },
  fallback: "failed",
};

const EQUIPMENT = [
  { type: "single", note: "singleNote", icon: Smartphone },
  { type: "esp", note: "espNote", icon: Camera },
] as const;

const CHOICE_CLASS =
  "h-auto min-h-14 w-full justify-start gap-3 px-4 py-3 text-left whitespace-normal";

export function DeviceSetupWizard({
  eventId,
  authMocking,
}: {
  eventId: string;
  authMocking: boolean;
}) {
  const t = useTranslations("ObservationSetup");
  const tControls = useTranslations("Observation.controls");
  const tLines = useTranslations("Detection.lines");
  const tRegister = useTranslations("Webrtc.registerEdge");
  const search = useSearchParams();
  const setup = readDeviceSetup(new URLSearchParams(search.toString()));
  const { edges, status, error, refresh } = useEdgeDevices({
    eventId,
    intervalMs: 3_000,
  });
  const [otherDevice, setOtherDevice] = useState(false);
  const [loaded, setLoaded] = useState(false);
  if (!loaded && status === "ready") setLoaded(true);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shownStepRef = useRef(setup.step);

  useEffect(() => {
    if (shownStepRef.current === setup.step) return;
    shownStepRef.current = setup.step;
    headingRef.current?.focus();
  }, [setup.step]);

  const steps: readonly SetupStep[] = SETUP_STEPS[setup.type];
  const index = steps.indexOf(setup.step);
  const go = (patch: Partial<DeviceSetup>) =>
    window.history.pushState(
      null,
      "",
      deviceSetupPath(eventId, { ...setup, ...patch }),
    );
  const next = () => go({ step: steps[index + 1] });
  const registered = (patch: Partial<DeviceSetup>) => {
    refresh();
    go({ ...patch, step: steps[index + 1] });
  };

  const pages = edges.filter((edge) => edge.kind === "observation_page");
  const page = edges.find((edge) => edge.edgeDeviceId === setup.pageId);
  const camera = edges.find((edge) => edge.edgeDeviceId === setup.cameraId);
  const pageName = page?.name || setup.pageId || "";
  const provisioned = camera?.authorizationState === "active";
  const pagePath = observationDevicePath(eventId, setup.pageId ?? "");
  const choosingDevice = !otherDevice && !page?.online;
  const points = page?.observationPoints ?? [];
  const notice = cameraConnectionNotice(
    search.get("cameraConnection") ?? undefined,
  );

  return (
    <section
      aria-labelledby="setup-step"
      className="flex w-full max-w-md flex-col gap-6 py-4"
    >
      {index > 0 && (
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <div aria-hidden className="h-1 flex-1 rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-[width]"
              style={{ width: `${((index + 1) / steps.length) * 100}%` }}
            />
          </div>
          {t("progress", { current: index + 1, total: steps.length })}
        </div>
      )}
      <h3
        id="setup-step"
        ref={headingRef}
        tabIndex={-1}
        className="text-2xl font-bold outline-none"
      >
        {t(setup.step)}
      </h3>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {setup.step === "equipment" && (
        <div className="flex flex-col gap-3">
          {EQUIPMENT.map(({ type, note, icon: Icon }) => (
            <Button
              key={type}
              variant="outline"
              className={`${CHOICE_CLASS} min-h-20`}
              onPress={() =>
                go({ type, step: "page", pageId: null, cameraId: null })
              }
            >
              <Icon aria-hidden className="size-7" />
              <ChoiceText title={t(type)} note={t(note)} />
              <ChevronRight aria-hidden />
            </Button>
          ))}
        </div>
      )}

      {setup.step === "page" &&
        (!loaded ? (
          <LoaderCircle aria-hidden className="size-6 animate-spin" />
        ) : (
          <DeviceStep
            key="page"
            eventId={eventId}
            kind="observation_page"
            label={t("pageName")}
            devices={setup.type === "esp" ? pages : page ? [page] : []}
            onDone={(pageId) => registered({ pageId })}
          />
        ))}

      {setup.step === "camera" &&
        (!loaded ? (
          <LoaderCircle aria-hidden className="size-6 animate-spin" />
        ) : (
          <DeviceStep
            key="camera"
            eventId={eventId}
            kind="camera"
            label={t("cameraName")}
            linkedPageId={setup.pageId ?? undefined}
            devices={edges.filter(
              (edge) =>
                edge.kind === "camera" &&
                edge.cameraLinks.some(
                  (link) => link.observationPageEdgeDeviceId === setup.pageId,
                ),
            )}
            onDone={(cameraId) => registered({ cameraId })}
          />
        ))}

      {setup.step === "wifi" && setup.cameraId && (
        <div className="flex flex-col gap-4">
          {provisioned ? (
            <Status done>{t("wifiDone")}</Status>
          ) : (
            <p>{t("wifiNote")}</p>
          )}
          <CameraProvisioningDialog
            eventId={eventId}
            edgeDeviceId={setup.cameraId}
            edgeName={camera?.name || setup.cameraId}
            triggerLabel={t("wifiAction")}
            triggerVariant={provisioned ? "outline" : "default"}
            triggerSize="lg"
          />
        </div>
      )}

      {setup.step === "connect" && setup.pageId && (
        <div className="flex flex-col gap-4">
          <p>{t("connectNote", { page: pageName })}</p>
          {notice && notice !== "authorized" && (
            <p role="alert" className="text-sm text-destructive">
              {t("connectFailed")}
            </p>
          )}
          <Link
            href={cameraConnectionPath({
              eventId,
              pageEdgeDeviceId: setup.pageId,
              returnPath: deviceSetupPath(eventId, setup),
            })}
            variant="default"
            size="lg"
          >
            {t("connectAction")}
          </Link>
        </div>
      )}

      {setup.step === "open" && setup.pageId && (
        <div className="flex flex-col gap-4">
          {choosingDevice && (
            <>
              <Link
                href={
                  authMocking
                    ? pagePath
                    : machineSessionPath({
                        eventId,
                        pageEdgeDeviceId: setup.pageId,
                        returnPath: pagePath,
                      })
                }
                variant="outline"
                className={`${CHOICE_CLASS} min-h-20`}
              >
                <MonitorSmartphone aria-hidden className="size-7" />
                <ChoiceText
                  title={t("thisDevice")}
                  note={t("thisDeviceNote")}
                />
                <ChevronRight aria-hidden />
              </Link>
              <Button
                variant="outline"
                className={`${CHOICE_CLASS} min-h-20`}
                onPress={() => setOtherDevice(true)}
              >
                <QrCode aria-hidden className="size-7" />
                <ChoiceText
                  title={t("otherDevice")}
                  note={t("otherDeviceNote")}
                />
                <ChevronRight aria-hidden />
              </Button>
            </>
          )}
          {loaded && otherDevice && !page?.online && (
            <IssuedUrlField
              qrLabel={tRegister("qrLabel")}
              url={new URL(pagePath, window.location.origin).href}
            />
          )}
          <div
            role="status"
            className={choosingDevice ? "hidden" : "flex flex-col gap-3"}
          >
            <Status done={page?.online === true}>
              {t(page?.online ? "onlineDone" : "onlineWaiting")}
            </Status>
            {page?.online && (
              <Status done={points.length > 0}>
                {points.length > 0
                  ? t("pointDone", {
                      names: points.map((point) => point.name).join(", "),
                    })
                  : t("pointWaiting")}
              </Status>
            )}
            {!page?.online ? (
              <p>
                {t("openNote", { observe: tControls("observeOnThisDevice") })}
              </p>
            ) : points.length === 0 ? (
              <p>{t("pointNote", { addPoint: tLines("addPoint") })}</p>
            ) : null}
          </div>
        </div>
      )}

      {setup.step === "done" && (
        <div className="flex flex-col gap-3">
          <Link href={eventGraphPath(eventId)} variant="default" size="lg">
            {t("link")}
          </Link>
          <Link href={observationPath(eventId)} variant="outline" size="lg">
            {t("devices")}
          </Link>
        </div>
      )}

      {index > 0 && setup.step !== "done" && (
        <div className="flex justify-between border-t pt-4">
          <Button
            variant="ghost"
            onPress={() => go({ step: steps[index - 1] })}
          >
            {t("back")}
          </Button>
          {setup.step === "wifi" && (
            <NextButton ready={provisioned} onPress={next} />
          )}
          {setup.step === "connect" && (
            <NextButton ready={false} onPress={next} />
          )}
          {setup.step === "open" && (
            <NextButton
              ready={page?.online === true && points.length > 0}
              onPress={next}
            />
          )}
        </div>
      )}
    </section>
  );
}

function ChoiceText({ title, note }: { title: string; note: string }) {
  return (
    <span className="flex flex-1 flex-col">
      <span className="text-base">{title}</span>
      <span className="font-normal text-muted-foreground">{note}</span>
    </span>
  );
}

function NextButton({
  ready,
  onPress,
}: {
  ready: boolean;
  onPress: () => void;
}) {
  const t = useTranslations("ObservationSetup");
  return (
    <Button variant={ready ? "default" : "ghost"} onPress={onPress}>
      {t(ready ? "next" : "later")}
    </Button>
  );
}

function Status({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 font-medium">
      {done ? (
        <Check aria-hidden className="size-5 text-green-600" />
      ) : (
        <LoaderCircle
          aria-hidden
          className="size-5 animate-spin text-muted-foreground"
        />
      )}
      {children}
    </p>
  );
}

function DeviceStep({
  eventId,
  kind,
  label,
  linkedPageId,
  devices,
  onDone,
}: {
  eventId: string;
  kind: "observation_page" | "camera";
  label: string;
  linkedPageId?: string;
  devices: EdgeDeviceItem[];
  onDone: (edgeDeviceId: string) => void;
}) {
  const t = useTranslations("ObservationSetup");
  const tRegister = useTranslations("Webrtc.registerEdge");
  const [adding, setAdding] = useState(devices.length === 0);
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !name.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const { device } = await orpc.observation.registerEdgeDevice({
        eventId,
        name,
        kind,
        linkedObservationPageEdgeDeviceId: linkedPageId,
      });
      onDone(device.edgeDeviceId);
    } catch (err) {
      setError(tRegister(errorMessageKey(err, REGISTER_ERRORS)));
      setSubmitting(false);
    }
  }

  if (!adding) {
    return (
      <div className="flex flex-col gap-2">
        {devices.map((device) => (
          <Button
            key={device.edgeDeviceId}
            variant="outline"
            className={CHOICE_CLASS}
            onPress={() => onDone(device.edgeDeviceId)}
          >
            <span className="flex-1 break-all">
              {device.name || device.edgeDeviceId}
            </span>
            <ChevronRight aria-hidden />
          </Button>
        ))}
        <Button
          variant="ghost"
          className={CHOICE_CLASS}
          onPress={() => setAdding(true)}
        >
          <Plus aria-hidden />
          {t(kind === "camera" ? "newCamera" : "newPage")}
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={register} className="flex flex-col gap-4">
      <FormTextField
        label={label}
        value={name}
        onChange={setName}
        isDisabled={submitting}
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" isDisabled={submitting || !name.trim()}>
        {t("next")}
      </Button>
    </form>
  );
}
