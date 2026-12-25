import type { ComponentProps } from "react";

const BASE =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 font-semibold transition-[filter,background-color] duration-100 not-disabled:active:brightness-90 disabled:opacity-50";

const VARIANTS = {
  primary: "bg-accent-solid text-on-accent not-disabled:hover:brightness-105",
  secondary: "border-line bg-surface text-ink border not-disabled:hover:bg-canvas",
  quiet: "text-ink-muted hover:text-ink underline-offset-4 hover:underline",
  danger: "border-danger text-danger border",
} as const;

export type ButtonVariant = keyof typeof VARIANTS;

export const buttonClass = (variant: ButtonVariant = "primary", extra = "") =>
  `${BASE} ${VARIANTS[variant]} ${extra}`;

export function Button({
  variant = "primary",
  className = "",
  type = "button",
  ...props
}: ComponentProps<"button"> & { variant?: ButtonVariant }) {
  return <button type={type} className={buttonClass(variant, className)} {...props} />;
}
