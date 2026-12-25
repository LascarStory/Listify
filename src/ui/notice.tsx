/** Full-page message for states such as "not found" and "failed to load". */
export function Notice({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action: React.ReactNode;
}) {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-start justify-center px-5 py-16">
      <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
      <p className="mt-3 text-lg leading-relaxed text-ink-muted">{description}</p>
      <div className="mt-8">{action}</div>
    </main>
  );
}

export const primaryActionClass =
  "bg-accent-solid text-on-accent inline-flex min-h-12 items-center rounded-xl px-6 font-bold";
