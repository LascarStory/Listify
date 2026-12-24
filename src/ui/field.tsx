import { useId, type ComponentProps, type ReactNode } from "react";

export const inputClass =
  "border-line bg-surface text-ink placeholder:text-ink-muted min-h-11 w-full rounded-xl border px-3 py-2";

/** A labelled input. `hint` and `error` are announced along with the label. */
export function Field({
  label,
  hint,
  error,
  suffix,
  className = "",
  ...props
}: ComponentProps<"input"> & {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  suffix?: ReactNode;
}) {
  const id = useId();
  const described = [hint ? `${id}-hint` : null, error ? `${id}-error` : null]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
        {suffix && <span className="font-normal text-ink-muted"> ({suffix})</span>}
      </label>
      <input
        id={id}
        className={inputClass}
        aria-describedby={described || undefined}
        aria-invalid={error ? true : undefined}
        {...props}
      />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-ink-muted">
          {hint}
        </p>
      )}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  );
}

export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="mt-1 text-sm font-semibold text-danger">
      {children}
    </p>
  );
}
