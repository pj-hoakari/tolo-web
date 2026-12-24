"use client";

import { useTranslations } from "next-intl";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormTextField } from "@/components/ui/textfield";

export function IssuedUrlField({
  url,
  qrLabel,
  showUrl = false,
}: {
  url: string;
  qrLabel: string;
  showUrl?: boolean;
}) {
  const t = useTranslations("IssuedUrl");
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
    <div className="flex min-w-0 flex-col items-center gap-3">
      <QRCodeSVG
        value={url}
        size={200}
        marginSize={4}
        title={qrLabel}
        className="rounded-md border"
      />
      {(showUrl || copy === "failed") && (
        <FormTextField
          className="w-full"
          label={t("urlLabel")}
          value={url}
          description={copy === "failed" ? t("copyFailed") : undefined}
          isReadOnly
          textArea
        />
      )}
      <Button variant="outline" size="sm" onPress={copyUrl}>
        {t(copy === "copied" ? "copied" : "copy")}
      </Button>
    </div>
  );
}
