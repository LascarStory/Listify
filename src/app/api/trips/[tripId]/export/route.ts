import { getTranslations } from "next-intl/server";

import { toCsv } from "@/domain/csv";
import { amountToInput } from "@/domain/money";
import { hasIdentity, resolveActor } from "@/server/actor";
import { rejection, signedOut } from "@/server/http";
import { loadSnapshot } from "@/server/snapshot";

/** The trip's expenses as a spreadsheet file, with one column per member's share. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/trips/[tripId]/export">,
) {
  const { tripId } = await params;
  const actor = await resolveActor(tripId);
  if (!actor) return (await hasIdentity(tripId)) ? rejection("forbidden") : signedOut();
  const snapshot = await loadSnapshot(tripId, actor);
  if (!snapshot) return rejection("not_found");

  const t = await getTranslations("Export");
  const { currency, name } = snapshot.trip;
  // Plain numbers, so a spreadsheet can add them up.
  const amount = (minor: number) => Number(amountToInput(minor, currency));
  const nickname = new Map(snapshot.members.map((member) => [member.id, member.nickname]));
  const spent = new Set(snapshot.expenses.flatMap((e) => e.shares.map((s) => s.memberId)));
  const columns = snapshot.members.filter((member) => !member.removed || spent.has(member.id));

  const csv = toCsv([
    [
      t("date"),
      t("label"),
      t("payer"),
      t("amount", { currency }),
      ...columns.map((member) => t("share", { name: member.nickname })),
    ],
    ...snapshot.expenses.map((expense) => [
      expense.spentOn ?? expense.createdAt.slice(0, 10),
      expense.label,
      nickname.get(expense.payerId) ?? "",
      amount(expense.amount),
      ...columns.map((member) =>
        amount(expense.shares.find((share) => share.memberId === member.id)?.amount ?? 0),
      ),
    ]),
  ]);

  const fileName = encodeURIComponent(`${name}.csv`);
  // The leading mark tells Excel the file is UTF-8, so Korean text is readable.
  return new Response(`\uFEFF${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="expenses.csv"; filename*=UTF-8''${fileName}`,
      "Cache-Control": "no-store",
    },
  });
}
