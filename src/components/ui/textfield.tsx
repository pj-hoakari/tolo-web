"use client";

import {
  TextField as AriaTextField,
  type TextFieldProps as AriaTextFieldProps,
  type ValidationResult as AriaValidationResult,
  composeRenderProps,
} from "react-aria-components";

import { cn } from "@/lib/utils";

import { FieldDescription, FieldError } from "./field";
import { Input } from "./input";
import { Label } from "./label";
import { Textarea } from "./textarea";

function TextField(
  props: AriaTextFieldProps & React.RefAttributes<HTMLDivElement>,
) {
  return <AriaTextField data-slot="text-field" {...props} />;
}

interface FormTextFieldProps extends AriaTextFieldProps {
  label?: string;
  description?: string;
  errorMessage?: string | ((validation: AriaValidationResult) => string);
  textArea?: boolean;
}

function FormTextField({
  label,
  description,
  errorMessage,
  textArea,
  className,
  ...props
}: FormTextFieldProps) {
  return (
    <TextField
      className={composeRenderProps(className, (className) =>
        cn("group flex flex-col gap-2", className),
      )}
      {...props}
    >
      <Label>{label}</Label>
      {textArea ? <Textarea /> : <Input />}
      {description && <FieldDescription>{description}</FieldDescription>}
      <FieldError>{errorMessage}</FieldError>
    </TextField>
  );
}

export type { FormTextFieldProps };
export { FormTextField, TextField };
