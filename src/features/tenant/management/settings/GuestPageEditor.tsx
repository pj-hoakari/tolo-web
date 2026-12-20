"use client";

import "@/features/guest/guest-theme.css";
import { CircleAlert, Plus, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useEffect, useId, useMemo, useState } from "react";
import { useDragAndDrop } from "react-aria-components";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  GridList,
  GridListDragHandle,
  GridListDropIndicator,
  GridListItem,
} from "@/components/ui/grid-list";
import { Switch } from "@/components/ui/switch";
import { CongestionContent } from "@/features/guest/info/Congestion";
import { GuideMapContent } from "@/features/guest/info/GuideMap";
import { QueuesContent } from "@/features/guest/info/Queues";
import { StaffMessageBellView } from "@/features/guest/info/StaffMessageBellView";
import type { GuestPageComponent } from "@/features/guest/pageComponents";
import { type ErrorMessageKeys, errorMessageKey } from "@/lib/errorMessageKey";
import { orpc } from "@/lib/orpc";
import {
  sampleGuestCrowd,
  sampleGuestMessages,
  sampleGuestQueues,
  sampleGuideMap,
} from "@/mocks/fixtures/guest";
import {
  addCard,
  type GuestPageCard,
  type GuestPageLayout,
  missingCards,
  moveCards,
  removeCard,
  setStaffMessages,
  toLayout,
  toSaved,
} from "./eventPageComponents";

const SAMPLE_GUIDE_MAP = sampleGuideMap();

const SAMPLE_STAFF_MESSAGES = sampleGuestMessages
  .map((message) => ({
    id: message.messageId,
    body: message.body,
    deliveredAt: message.sentAt,
  }))
  .reverse();

type Load =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; components: GuestPageComponent[] };

type Save =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved" }
  | { kind: "failed"; message: string };

const UPDATE_ERRORS: ErrorMessageKeys<"invalid" | "failed"> = {
  byCode: { BAD_REQUEST: "invalid" },
  fallback: "failed",
};

type Props = {
  eventId: string;
};

export function GuestPageEditor({ eventId }: Props) {
  const t = useTranslations("GuestPageSettings");
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [request, setRequest] = useState({ eventId });

  useEffect(() => {
    let active = true;
    orpc.guest.getEventPageComponents(request).then(
      ({ components }) => {
        if (active) setLoad({ status: "ready", components });
      },
      () => {
        if (active) setLoad({ status: "error" });
      },
    );
    return () => {
      active = false;
    };
  }, [request]);

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-3">
      <p className="text-sm text-muted-foreground">{t("description")}</p>
      {load.status === "loading" && (
        <p className="text-sm text-muted-foreground">{t("loading")}</p>
      )}
      {load.status === "error" && (
        <Alert
          variant="destructive"
          className="flex items-center gap-2 *:[svg]:translate-y-0"
        >
          <CircleAlert aria-hidden />
          <AlertTitle className="flex-1">{t("loadFailed")}</AlertTitle>
          <Button
            size="sm"
            onPress={() => {
              setLoad({ status: "loading" });
              setRequest({ eventId });
            }}
          >
            {t("retry")}
          </Button>
        </Alert>
      )}
      {load.status === "ready" && (
        <GuestPageForm eventId={eventId} saved={load.components} />
      )}
    </div>
  );
}

function GuestPageForm({
  eventId,
  saved,
}: {
  eventId: string;
  saved: GuestPageComponent[];
}) {
  const t = useTranslations("GuestPageSettings");
  const tGuest = useTranslations("Guest");
  const locale = useLocale();
  const staffMessagesLabelId = useId();
  const staffMessagesNoteId = useId();
  const [layout, setLayout] = useState<GuestPageLayout>(() => toLayout(saved));
  const [save, setSave] = useState<Save>({ kind: "idle" });
  const saving = save.kind === "saving";
  const components = toSaved(layout);
  const missing = missingCards(layout);

  const { dragAndDropHooks } = useDragAndDrop({
    getItems: (keys) => [...keys].map((key) => ({ "text/plain": `${key}` })),
    onReorder: ({ keys, target }) => {
      if (target.dropPosition === "on") return;
      const position = target.dropPosition;
      setLayout((current) => {
        const to = current.cards.find((card) => card === target.key);
        if (to === undefined) return current;
        const moving = current.cards.filter((card) => keys.has(card));
        return moveCards(current, moving, to, position);
      });
    },
    renderDropIndicator: (target) => <GridListDropIndicator target={target} />,
    pointerDragSource: "handle",
    isDisabled: saving,
  });

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSave({ kind: "saving" });
    try {
      await orpc.guest.updateEventPageComponents({ eventId, components });
      setSave({ kind: "saved" });
    } catch (err) {
      setSave({
        kind: "failed",
        message: t(errorMessageKey(err, UPDATE_ERRORS)),
      });
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-x-3 gap-y-1 bg-background py-2">
        <Button type="submit" isDisabled={saving || components.length === 0}>
          {t("save")}
        </Button>
        {components.length === 0 && (
          <p role="status" className="text-sm text-destructive">
            {t("noneShown")}
          </p>
        )}
        {save.kind === "saved" && (
          <p role="status" className="text-sm text-muted-foreground">
            {t("saved")}
          </p>
        )}
        {save.kind === "failed" && (
          <p role="alert" className="text-sm text-destructive">
            {save.message}
          </p>
        )}
      </div>
      <div className="guest-theme guest-glow flex flex-col overflow-hidden rounded-2xl border">
        <div
          inert
          className="flex items-center gap-2 border-b border-primary/12 bg-secondary/95 px-4 py-2"
        >
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium tracking-wide text-primary/55">
              {tGuest("pageSubtitle")}
            </p>
            <p className="text-sm font-bold text-primary">{t("sample")}</p>
          </div>
          {layout.staffMessages && (
            <StaffMessageBellView
              messages={SAMPLE_STAFF_MESSAGES}
              unreadCount={SAMPLE_STAFF_MESSAGES.length}
              isOpen={false}
              onOpenChange={() => {}}
              title={tGuest("staffMessage.title")}
              ariaOpen={tGuest("staffMessage.ariaOpen")}
              emptyText={tGuest("staffMessage.empty")}
              locale={locale}
            />
          )}
        </div>
        <div className="flex flex-col gap-0.5 border-b bg-background px-3 py-2">
          <div className="flex items-center gap-2">
            <Switch
              isSelected={layout.staffMessages}
              onChange={(on) =>
                setLayout((current) => setStaffMessages(current, on))
              }
              isDisabled={saving}
              aria-labelledby={staffMessagesLabelId}
              aria-describedby={staffMessagesNoteId}
            />
            <span id={staffMessagesLabelId} className="text-sm font-medium">
              {t("components.staffMessages")}
            </span>
          </div>
          <p id={staffMessagesNoteId} className="text-xs text-muted-foreground">
            {t("staffMessagesNote")}
          </p>
        </div>
        <div className="flex flex-col gap-2 p-3">
          <GridList
            aria-label={t("preview")}
            dragAndDropHooks={dragAndDropHooks}
            renderEmptyState={() => (
              <p className="py-4 text-center text-sm text-muted-foreground">
                {t("empty")}
              </p>
            )}
          >
            {layout.cards.map((card) => {
              const name = t(`components.${card}`);
              return (
                <GridListItem
                  key={card}
                  id={card}
                  textValue={name}
                  className="border-transparent bg-transparent"
                >
                  <div className="flex items-center gap-1 px-1 pt-1">
                    <GridListDragHandle
                      aria-label={t("dragHandle", { name })}
                    />
                    <span className="flex-1 text-sm font-semibold text-primary">
                      {name}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("remove", { name })}
                      isDisabled={saving}
                      onPress={() =>
                        setLayout((current) => removeCard(current, card))
                      }
                    >
                      <X aria-hidden />
                    </Button>
                  </div>
                  <div inert className="pt-1">
                    <CardPreview card={card} />
                  </div>
                </GridListItem>
              );
            })}
          </GridList>
          {missing.length > 0 && (
            <DropdownMenuTrigger>
              <Button
                variant="outline"
                className="w-full border-dashed"
                isDisabled={saving}
              >
                <Plus aria-hidden />
                {t("add")}
              </Button>
              <DropdownMenu
                onAction={(key) => {
                  const card = missing.find((c) => c === key);
                  if (card) setLayout((current) => addCard(current, card));
                }}
              >
                {missing.map((card) => (
                  <DropdownMenuItem key={card} id={card}>
                    {t(`components.${card}`)}
                  </DropdownMenuItem>
                ))}
              </DropdownMenu>
            </DropdownMenuTrigger>
          )}
        </div>
      </div>
    </form>
  );
}

function CardPreview({ card }: { card: GuestPageCard }) {
  const locale = useLocale();
  const crowd = useMemo(() => sampleGuestCrowd(locale), [locale]);
  const queues = useMemo(() => sampleGuestQueues(locale), [locale]);
  if (card === "guideMap") {
    return <GuideMapContent guideMap={SAMPLE_GUIDE_MAP} crowd={crowd.crowd} />;
  }
  if (card === "queues") {
    return <QueuesContent result={{ status: "ready", data: { queues } }} />;
  }
  return <CongestionContent crowd={{ status: "ready", data: crowd }} />;
}
