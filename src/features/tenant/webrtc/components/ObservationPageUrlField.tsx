"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { FormTextField } from "@/components/ui/textfield";

type Props = {
  url: string;
  children?: ReactNode;
};

export function ObservationPageUrlField({ url, children }: Props) {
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
    <div className="flex flex-col gap-2">
      <FormTextField label={t("urlLabel")} value={url} isReadOnly />
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" size="sm" onPress={copy}>
          {copied ? t("copied") : t("copy")}
        </Button>
        {children}
      </div>
    </div>
  );
}
