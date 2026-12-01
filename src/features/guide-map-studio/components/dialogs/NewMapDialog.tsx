"use client";

// 新規作成：どんなマップ（建物＝階あり／会場＝階なし）を作るか選ぶ

import { Building2, FilePlus, Trees } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "../../i18n/i18n";
import { Modal, ModalTitle } from "./Modal";

export function NewMapDialog({
  onPick,
  onClose,
}: {
  onPick: (kind: "building" | "single") => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <Modal width="xl" onClose={onClose}>
      <ModalTitle>
        <FilePlus className="size-4" />
        {t("どんなマップを作りますか？")}
      </ModalTitle>
      <p className="mt-1 text-xs text-muted-foreground">
        {t(
          "白紙のマップを新しいタブで作ります。いまのマップはそのまま残ります。",
        )}
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {(
          [
            {
              kind: "building",
              title: t("建物（階あり）"),
              text: t(
                "校舎やビルなど。1F から始めて、2F・3F…と階を増やし、階段やエレベーターでつなげます。",
              ),
              icon: <Building2 className="size-6" />,
            },
            {
              kind: "single",
              title: t("会場（階なし）"),
              text: t(
                "屋外のお祭り会場や広場など、階の無い場所を1枚の地図で作ります。あとから階を足すこともできます。",
              ),
              icon: <Trees className="size-6" />,
            },
          ] as const
        ).map((c) => (
          <Button
            key={c.kind}
            variant="outline"
            onPress={() => onPick(c.kind)}
            className="h-auto flex-col items-start justify-start gap-2 rounded-lg p-4 text-left font-normal whitespace-normal hover:border-primary"
          >
            <span className="text-primary">{c.icon}</span>
            <span className="text-sm font-medium">{c.title}</span>
            <span className="text-xs leading-relaxed text-muted-foreground">
              {c.text}
            </span>
          </Button>
        ))}
      </div>
      <div className="mt-4 flex justify-end">
        <Button
          variant="outline"
          size="sm"
          onPress={onClose}
          className="h-8 px-3 text-xs"
        >
          {t("キャンセル")}
        </Button>
      </div>
    </Modal>
  );
}
