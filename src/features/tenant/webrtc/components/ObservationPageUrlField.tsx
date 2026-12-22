"use client";

import { useTranslations } from "next-intl";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormTextField } from "@/components/ui/textfield";

export function ObservationPageUrlField({ url }: { url: string }) {
  const t = useTranslations("Webrtc.registerEdge");
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch (err) {
      console.error("failed to copy the issued URL", err);
    }
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <QRCodeSVG
        value={url}
        size={160}
        marginSize={4}
        title={t("qrLabel")}
        className="shrink-0 self-center rounded-md border"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <FormTextField label={t("urlLabel")} value={url} isReadOnly />
        <Button variant="outline" size="sm" className="self-end" onPress={copy}>
          {copied ? t("copied") : t("copy")}
        </Button>
      </div>
    </div>
  );
}
