"use client";

import { useId } from "react";
import type { CheckboxProps } from "react-aria-components";

import { Checkbox } from "./checkbox";
import { Field, FieldLabel } from "./field";

interface CheckboxFieldProps
  extends Omit<CheckboxProps, "children" | "className" | "id"> {
  children: React.ReactNode;
  className?: string;
  labelClassName?: string;
}

function CheckboxField({
  children,
  className,
  labelClassName,
  ...props
}: CheckboxFieldProps) {
  const id = useId();
  return (
    <Field
      orientation="horizontal"
      data-disabled={props.isDisabled || undefined}
      className={className}
    >
      <Checkbox id={id} {...props} />
      <FieldLabel htmlFor={id} className={labelClassName}>
        {children}
      </FieldLabel>
    </Field>
  );
}

export type { CheckboxFieldProps };
export { CheckboxField };
