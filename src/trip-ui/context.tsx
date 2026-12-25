"use client";

import { useLocale, useTranslations } from "next-intl";
import { createContext, use, useMemo, type ReactNode } from "react";

import { formatMoney, money } from "@/domain/money";
import { can, type Action, type Subject } from "@/domain/permissions";
import type { Command } from "@/trip/commands";
import type { Member, Snapshot } from "@/trip/snapshot";

type TripContextValue = {
  view: Snapshot;
  /** Members who are still in the trip, in the order they joined. */
  activeMembers: Member[];
  dispatch: (command: Command) => void;
  /** A member's display name, marked when it is the viewer or someone who left. */
  nameOf: (memberId: string | null) => string;
  formatAmount: (amount: number) => string;
  allowed: (action: Action, subject?: Subject) => boolean;
};

const TripContext = createContext<TripContextValue | null>(null);

export function useTrip(): TripContextValue {
  const value = use(TripContext);
  if (!value) throw new Error("useTrip must be used inside TripProvider");
  return value;
}

export function TripProvider({
  view,
  dispatch,
  children,
}: {
  view: Snapshot;
  dispatch: (command: Command) => void;
  children: ReactNode;
}) {
  const t = useTranslations("Common");
  const locale = useLocale();

  const value = useMemo<TripContextValue>(() => {
    const byId = new Map(view.members.map((member) => [member.id, member]));
    return {
      view,
      dispatch,
      activeMembers: view.members.filter((member) => !member.removed),
      nameOf: (memberId) => {
        const member = memberId ? byId.get(memberId) : undefined;
        if (!member) return t("unknownMember");
        if (member.removed) return t("left", { name: member.nickname });
        return member.id === view.me.memberId ? `${member.nickname} (${t("me")})` : member.nickname;
      },
      formatAmount: (amount) => formatMoney(money(amount, view.trip.currency), locale),
      allowed: (action, subject) => can(view.me, action, subject),
    };
  }, [view, dispatch, t, locale]);

  return <TripContext value={value}>{children}</TripContext>;
}
