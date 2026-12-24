"use client";

import { useFormStatus } from "react-dom";

import { Button, type ButtonVariant } from "./button";

/** A submit button that cannot be pressed twice while its form is being sent. */
export function SubmitButton({
  children,
  variant = "primary",
  className = "",
}: {
  children: React.ReactNode;
  variant?: ButtonVariant;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} className={className} disabled={pending}>
      {children}
    </Button>
  );
}
