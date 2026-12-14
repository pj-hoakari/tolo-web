"use client";

import { FileTrigger } from "react-aria-components";
import { Button } from "@/components/ui/button";
import type { CredentialFile } from "../provisioning/eap";

type Props = {
  label: string;
  description?: string;
  accept: string[];
  file: CredentialFile | null;
  selectedText?: string;
  warning?: string;
  error?: string;
  isDisabled?: boolean;
  selectLabel: string;
  clearLabel: string;
  onSelect: (file: File) => void;
  onClear: () => void;
};

export function CredentialFileField({
  label,
  description,
  accept,
  file,
  selectedText,
  warning,
  error,
  isDisabled = false,
  selectLabel,
  clearLabel,
  onSelect,
  onClear,
}: Props) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-2 rounded-md border p-3">
      <legend className="px-1 text-sm font-medium">{label}</legend>
      {description && (
        <p className="text-xs text-muted-foreground">{description}</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <FileTrigger
          acceptedFileTypes={accept}
          onSelect={(files) => {
            const selected = files?.[0];
            if (selected) onSelect(selected);
          }}
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            isDisabled={isDisabled}
            aria-label={`${selectLabel}: ${label}`}
          >
            {selectLabel}
          </Button>
        </FileTrigger>
        {file && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            isDisabled={isDisabled}
            onPress={onClear}
            aria-label={`${clearLabel}: ${label}`}
          >
            {clearLabel}
          </Button>
        )}
      </div>
      {file && selectedText && (
        <p className="text-xs break-all text-muted-foreground">
          {selectedText}
        </p>
      )}
      {warning && <p className="text-xs text-muted-foreground">{warning}</p>}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}
