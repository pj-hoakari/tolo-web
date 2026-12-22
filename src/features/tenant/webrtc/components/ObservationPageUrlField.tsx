"use client";

import { useTranslations } from "next-intl";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormTextField } from "@/components/ui/textfield";

export function ObservationPageUrlField({ url }: { url: string }) {
  const t = useTranslations("Webrtc.registerEdge");
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(url);
      setCopy("copied");
    } catch (err) {
      console.error("failed to copy the issued URL", err);
      setCopy("failed");
    }
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <QRCodeSVG
        value={url}
        size={200}
        marginSize={4}
        title={t("qrLabel")}
        className="rounded-md border"
      />
      {copy === "failed" ? (
        <FormTextField
          className="w-full"
          label={t("urlLabel")}
          value={url}
          isReadOnly
        />
      ) : (
        <Button variant="outline" size="sm" onPress={copyUrl}>
          {t(copy === "copied" ? "copied" : "copy")}
        </Button>
      )}
    </div>
  );
}
