"use client";

import { useTranslations } from "next-intl";
import { IssuedUrlField } from "@/components/issued-url-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function QrLocationCodeDialog({
  name,
  path,
}: {
  name: string;
  path: string;
}) {
  const t = useTranslations("QrLocations.code");

  return (
    <DialogTrigger>
      <Button variant="outline" size="sm">
        {t("open")}
      </Button>
      <Dialog>
        {() => (
          <>
            <DialogHeader>
              <DialogTitle className="wrap-anywhere">
                {t("title", { name })}
              </DialogTitle>
              <DialogDescription>{t("description")}</DialogDescription>
            </DialogHeader>
            <IssuedUrlField
              url={new URL(path, window.location.origin).href}
              qrLabel={t("qrLabel")}
              showUrl
            />
          </>
        )}
      </Dialog>
    </DialogTrigger>
  );
}
