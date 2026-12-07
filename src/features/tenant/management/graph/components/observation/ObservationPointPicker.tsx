import { useTranslations } from "next-intl";
import { CheckboxGroup } from "react-aria-components";
import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { FlowStateNotes } from "@/features/flowState/FlowStateNotes";
import type { FlowElementState } from "@/features/flowState/type";
import type { EdgeDevicesStatus } from "@/features/tenant/webrtc/hooks/useEdgeDevices";
import { cn } from "@/lib/utils";
import type { ObservationPoint } from "@/server/router";
import { buildObservationPointRows } from "./observationPointRows";

/**
 * 観測点ピッカーに渡す選択肢データ一式。
 * 中間層はこの1つを受け取ってそのまま展開する（`{...observationPoints}`）。
 */
export type ObservationPointsSource = {
  /** 稼働中のエッジ端末の観測点 */
  available: ObservationPoint[];
  status?: EdgeDevicesStatus;
  /** いずれかの要素で使用中（＝他では選択不可）の観測点 ID 集合 */
  usedIds: ReadonlySet<string>;
  flowStates?: ReadonlyMap<string, FlowElementState>;
  flowStatesFailed?: boolean;
  onRefresh?: () => void;
};

export type ObservationPointPickerProps = ObservationPointsSource & {
  /** この要素に紐づけ済みの観測点 ID */
  linkedIds: string[];
  onChange: (ids: string[]) => void;
};

/**
 * 観測点（稼働中のエッジ端末の観測点）をノード/ルートに紐づけるピッカー
 * 稼働中の観測点+紐づけ済みだが現在オフラインの観測点
 * いずれかの要素で使用中の観測点は、この要素で未選択なら選択不可
 */
export function ObservationPointPicker({
  linkedIds,
  available,
  status,
  usedIds,
  flowStates,
  flowStatesFailed,
  onRefresh,
  onChange,
}: ObservationPointPickerProps) {
  const rows = buildObservationPointRows(linkedIds, available);
  const loading = status === "loading";
  const t = useTranslations("Graph.observationPoints");
  const tFlow = useTranslations("FlowState");

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <p className="text-[11px] font-medium text-muted-foreground">
          {linkedIds.length > 0
            ? t("titleWithCount", { count: linkedIds.length })
            : t("title")}
        </p>
        {onRefresh ? (
          <Button
            variant="link"
            onPress={onRefresh}
            isDisabled={loading}
            className="h-auto px-1 py-0 text-[10px]"
          >
            {t("refresh")}
          </Button>
        ) : null}
      </div>

      {flowStatesFailed ? (
        <p className="mb-1 text-[10px] text-destructive">{tFlow("error")}</p>
      ) : null}
      {status === "error" ? (
        <p className="text-[10px] text-destructive">{t("error")}</p>
      ) : rows.length === 0 ? (
        <p className="text-[10px] text-muted-foreground">
          {loading ? t("loading") : t("empty")}
        </p>
      ) : (
        <CheckboxGroup
          aria-label={t("title")}
          value={linkedIds}
          onChange={onChange}
          className="space-y-1"
        >
          {rows.map((row) => {
            const checked = linkedIds.includes(row.id);
            // 自分で選択済みは解除可。他で使用中の未選択のみ選択不可
            const disabled = !checked && usedIds.has(row.id);
            return (
              <CheckboxField
                key={row.id}
                value={row.id}
                isDisabled={disabled}
                className="w-full items-start rounded-md border border-border px-2 py-1.5 hover:bg-accent has-data-selected:border-primary has-data-selected:bg-accent"
                labelClassName="min-w-0 flex-1 font-normal"
              >
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1">
                    <span
                      aria-hidden
                      title={row.online ? t("online") : t("offline")}
                      className={cn(
                        "inline-block h-1.5 w-1.5 shrink-0 rounded-full",
                        row.online
                          ? "bg-emerald-500"
                          : "bg-muted-foreground/40",
                      )}
                    />
                    <span className="font-mono text-[10px] break-all text-muted-foreground">
                      {row.name || row.id}
                    </span>
                  </span>
                  {disabled ? (
                    <span className="block text-[9px] text-amber-600 dark:text-amber-400">
                      {t("usedByOther")}
                    </span>
                  ) : !row.online ? (
                    <span className="block text-[9px] text-muted-foreground">
                      {t("offline")}
                    </span>
                  ) : null}
                  <FlowStateNotes state={flowStates?.get(row.id)} />
                </span>
              </CheckboxField>
            );
          })}
        </CheckboxGroup>
      )}
    </div>
  );
}
