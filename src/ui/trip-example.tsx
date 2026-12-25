import { useLocale, useTranslations } from "next-intl";

import { formatMoney, money } from "@/domain/money";

/** A still picture of the product for the landing page. Its data is made up. */
export function TripExample() {
  const t = useTranslations("Example");
  const locale = useLocale();
  const items = [
    { name: t("license"), names: t("licenseNames") },
    { name: t("charger"), names: t("chargerNames") },
    { name: t("sunscreen"), names: null },
  ];

  return (
    <figure aria-label={t("label")}>
      <div className="overflow-hidden rounded-2xl bg-surface">
        <div className="flex items-baseline justify-between px-6 pt-6">
          <h2 className="text-2xl font-bold">{t("trip")}</h2>
          <p className="text-ink-muted">{t("members")}</p>
        </div>

        <h3 className="mt-6 px-6 font-semibold">{t("checklist")}</h3>
        <ul className="mt-1 divide-y divide-line px-6">
          {items.map((item) => (
            <li key={item.name} className="flex items-center gap-3 py-3">
              <CheckMark checked={item.names !== null} />
              <span>{item.name}</span>
              <span className="ml-auto text-sm text-ink-muted">
                {item.names ? t("done", { names: item.names }) : t("waiting")}
              </span>
            </li>
          ))}
        </ul>

        <h3 className="mt-5 px-6 font-semibold">{t("plan")}</h3>
        <p className="mt-2 flex gap-4 px-6 pb-2">
          <span className="font-semibold tabular-nums">{t("planTime")}</span>
          {t("planTitle")}
        </p>

        <div className="mt-4 bg-accent-solid px-6 py-5 text-on-accent">
          <h3 className="font-semibold">{t("settlement")}</h3>
          <p className="mt-1 flex flex-wrap items-baseline justify-between gap-x-4">
            <span>{t("transfer", { from: t("from"), to: t("to") })}</span>
            <strong className="text-2xl font-extrabold tabular-nums">
              {formatMoney(money(48000, "KRW"), locale)}
            </strong>
          </p>
        </div>
      </div>
      <figcaption className="mt-3 text-sm text-ink-muted">{t("caption")}</figcaption>
    </figure>
  );
}

function CheckMark({ checked }: { checked: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="size-6 shrink-0" aria-hidden="true">
      <circle
        cx="12"
        cy="12"
        r="10"
        strokeWidth="2"
        className={checked ? "fill-ink stroke-ink" : "fill-none stroke-ink-muted"}
      />
      {checked && (
        <path
          d="m7.5 12.5 3 3 6-6.5"
          fill="none"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-surface"
        />
      )}
    </svg>
  );
}
