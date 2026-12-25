"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useId, useState, useTransition, type FormEvent, type ReactNode } from "react";

import { createRecoveryLinkAction } from "@/app/actions";
import { LIMITS } from "@/trip/commands";
import type { Activity } from "@/trip/snapshot";
import { Button, buttonClass } from "@/ui/button";
import { Dialog, DialogActions } from "@/ui/dialog";
import { Field, FieldError, inputClass } from "@/ui/field";
import { InstallButton } from "@/ui/install-button";
import { useStandalone } from "@/ui/install-prompt";
import { LanguageSelect } from "@/ui/language-select";
import { useHydrated } from "@/ui/use-hydrated";

import { ConfirmDialog } from "./confirm-dialog";
import { useTrip } from "./context";
import { CopyField } from "./copy-field";
import { InviteLink } from "./invite";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

export function GroupPanel() {
  const { view } = useTrip();
  return (
    <div className="space-y-10">
      <Invite />
      {!view.me.hasAccount && <OtherDevice />}
      <Members />
      <ActivityFeed />
      <Export />
      {view.me.role === "owner" ? <TripSettings /> : <Leave />}
      <Install />
      <Preferences />
    </div>
  );
}

function Invite() {
  const t = useTranslations("Group");
  const { view, dispatch } = useTrip();
  const [confirming, setConfirming] = useState(false);
  const owner = view.members.find((member) => member.role === "owner");

  if (!view.trip.shareToken) {
    return (
      <Section title={t("inviteTitle")}>
        <p className="text-ink-muted">{t("inviteAsk", { owner: owner?.nickname ?? "" })}</p>
      </Section>
    );
  }

  return (
    <Section title={t("inviteTitle")}>
      <p className="mb-3 text-ink-muted">{t("inviteIntro")}</p>
      <InviteLink />
      <Button variant="quiet" className="mt-1 -ml-4" onClick={() => setConfirming(true)}>
        {t("rotate")}
      </Button>
      <ConfirmDialog
        open={confirming}
        title={t("rotateTitle")}
        body={t("rotateBody")}
        confirmLabel={t("rotate")}
        onConfirm={() => dispatch({ type: "link.rotate" })}
        onClose={() => setConfirming(false)}
      />
    </Section>
  );
}

function OtherDevice() {
  const t = useTranslations("Group");
  const { view } = useTrip();
  const [link, setLink] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  const create = () =>
    startTransition(async () => {
      const result = await createRecoveryLinkAction(view.trip.id);
      setLink(result?.url ?? null);
      setFailed(!result);
    });

  return (
    <Section title={t("deviceTitle")}>
      <p className="mb-3 text-ink-muted">{t("deviceIntro")}</p>
      {link ? (
        <CopyField label={t("deviceLink")} value={link} shareTitle={t("deviceTitle")} />
      ) : (
        <Button variant="secondary" onClick={create} disabled={pending}>
          {t("deviceCreate")}
        </Button>
      )}
      {failed && <FieldError>{t("deviceFailed")}</FieldError>}
    </Section>
  );
}

function Members() {
  const t = useTranslations("Group");
  const { view, activeMembers, dispatch, nameOf, allowed } = useTrip();
  const [renaming, setRenaming] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const target = activeMembers.find((member) => member.id === removing);

  return (
    <Section title={t("membersTitle")}>
      <ul className="divide-y divide-line rounded-2xl bg-surface">
        {activeMembers.map((member) => (
          <li key={member.id} className="flex min-h-14 items-center gap-3 px-4">
            <span className="flex-1">
              {nameOf(member.id)}
              {member.role === "owner" && (
                <span className="text-sm text-ink-muted"> · {t("owner")}</span>
              )}
            </span>
            {member.id === view.me.memberId && (
              <Button variant="quiet" onClick={() => setRenaming(true)}>
                {t("rename")}
              </Button>
            )}
            {member.role !== "owner" &&
              member.id !== view.me.memberId &&
              allowed("member.remove") && (
                <Button variant="quiet" onClick={() => setRemoving(member.id)}>
                  {t("remove", { name: member.nickname })}
                </Button>
              )}
          </li>
        ))}
      </ul>

      <Dialog open={renaming} onClose={() => setRenaming(false)} title={t("renameTitle")}>
        <RenameForm onClose={() => setRenaming(false)} />
      </Dialog>
      <ConfirmDialog
        open={target !== undefined}
        title={t("removeTitle", { name: target?.nickname ?? "" })}
        body={t("removeBody")}
        confirmLabel={t("removeConfirm")}
        onConfirm={() => target && dispatch({ type: "member.remove", memberId: target.id })}
        onClose={() => setRemoving(null)}
      />
    </Section>
  );
}

function RenameForm({ onClose }: { onClose: () => void }) {
  const t = useTranslations("Group");
  const common = useTranslations("Common");
  const { view, dispatch } = useTrip();
  const mine = view.members.find((member) => member.id === view.me.memberId);
  const [nickname, setNickname] = useState(mine?.nickname ?? "");

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!nickname.trim()) return;
    dispatch({ type: "member.rename", memberId: view.me.memberId, nickname: nickname.trim() });
    onClose();
  };

  return (
    <form onSubmit={save}>
      <Field
        label={t("nickname")}
        value={nickname}
        onChange={(event) => setNickname(event.target.value)}
        maxLength={LIMITS.nickname}
        required
      />
      <DialogActions>
        <Button variant="secondary" onClick={onClose}>
          {common("cancel")}
        </Button>
        <Button type="submit">{common("save")}</Button>
      </DialogActions>
    </form>
  );
}

const MONEY_ACTIVITY = new Set<Activity["type"]>([
  "payment.record",
  "payment.confirm",
  "payment.delete",
]);

const ACTIVITY_PREVIEW = 6;

function ActivityFeed() {
  const t = useTranslations("Group");
  const activity = useTranslations("Activity");
  const format = useFormatter();
  const { view, nameOf, formatAmount } = useTrip();
  const [all, setAll] = useState(false);
  // The server does not know the visitor's time zone, so times appear once the browser takes over.
  const timeZone = useHydrated() ? Intl.DateTimeFormat().resolvedOptions().timeZone : null;

  return (
    <Section title={t("activityTitle")}>
      {view.activity.length === 0 ? (
        <p className="text-ink-muted">{t("activityEmpty")}</p>
      ) : (
        <ol className="space-y-3">
          {view.activity.slice(0, all ? undefined : ACTIVITY_PREVIEW).map((entry) => {
            const key = entry.type.replace(".", "_") as Parameters<typeof activity>[0];
            const subject = MONEY_ACTIVITY.has(entry.type)
              ? formatAmount(Number(entry.subject))
              : (entry.subject ?? "");
            return (
              <li key={entry.id}>
                <p>{activity(key, { name: nameOf(entry.memberId), subject })}</p>
                <time dateTime={entry.at} className="text-sm text-ink-muted">
                  {timeZone &&
                    format.dateTime(new Date(entry.at), {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone,
                    })}
                </time>
              </li>
            );
          })}
        </ol>
      )}
      {!all && view.activity.length > ACTIVITY_PREVIEW && (
        <Button variant="secondary" className="mt-4" onClick={() => setAll(true)}>
          {t("activityMore")}
        </Button>
      )}
    </Section>
  );
}

function TripSettings() {
  const t = useTranslations("Group");
  const trips = useTranslations("Trips");
  const common = useTranslations("Common");
  const { view, dispatch } = useTrip();
  const [name, setName] = useState(view.trip.name);
  const [startDate, setStartDate] = useState(view.trip.startDate ?? "");
  const [endDate, setEndDate] = useState(view.trip.endDate ?? "");
  const [deleting, setDeleting] = useState(false);

  const unchanged =
    name.trim() === view.trip.name &&
    startDate === (view.trip.startDate ?? "") &&
    endDate === (view.trip.endDate ?? "");
  const invalid = !name.trim() || Boolean(startDate && endDate && startDate > endDate);

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (invalid) return;
    dispatch({
      type: "trip.update",
      details: { name: name.trim(), startDate: startDate || null, endDate: endDate || null },
    });
  };

  return (
    <Section title={t("settingsTitle")}>
      <form onSubmit={save} className="space-y-4">
        <Field
          label={trips("name")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={LIMITS.tripName}
          required
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={trips("startDate")}
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
          />
          <Field
            label={trips("endDate")}
            type="date"
            min={startDate || undefined}
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
            error={startDate && endDate && startDate > endDate ? trips("errors.invalid") : null}
          />
        </div>
        <div className="flex flex-wrap justify-between gap-2">
          <Button type="submit" variant="secondary" disabled={invalid || unchanged}>
            {common("save")}
          </Button>
          <Button variant="danger" onClick={() => setDeleting(true)}>
            {t("deleteTrip")}
          </Button>
        </div>
      </form>
      <ConfirmDialog
        open={deleting}
        title={t("deleteTitle")}
        body={t("deleteBody")}
        confirmLabel={t("deleteTrip")}
        onConfirm={() => dispatch({ type: "trip.delete" })}
        onClose={() => setDeleting(false)}
      />
    </Section>
  );
}

function Export() {
  const t = useTranslations("Group");
  const { view } = useTrip();
  if (view.expenses.length === 0) return null;
  return (
    <Section title={t("exportTitle")}>
      <p className="mb-3 text-ink-muted">{t("exportIntro")}</p>
      <a href={`/api/trips/${view.trip.id}/export`} download className={buttonClass("secondary")}>
        {t("exportButton")}
      </a>
    </Section>
  );
}

function Install() {
  const t = useTranslations("Install");
  // Nothing to offer inside the installed app itself.
  if (useStandalone()) return null;
  return (
    <Section title={t("title")}>
      <p className="mb-3 text-ink-muted">{t("intro")}</p>
      <InstallButton />
    </Section>
  );
}

function Leave() {
  const t = useTranslations("Group");
  const { view, dispatch } = useTrip();
  const [asking, setAsking] = useState(false);
  return (
    <Section title={t("leaveTitle")}>
      <Button variant="danger" onClick={() => setAsking(true)}>
        {t("leave")}
      </Button>
      <ConfirmDialog
        open={asking}
        title={t("leaveConfirm")}
        body={t("leaveBody")}
        confirmLabel={t("leave")}
        onConfirm={() => dispatch({ type: "member.remove", memberId: view.me.memberId })}
        onClose={() => setAsking(false)}
      />
    </Section>
  );
}

function Preferences() {
  const common = useTranslations("Common");
  const account = useTranslations("Account");
  const { view } = useTrip();
  const languageId = useId();

  return (
    <Section title={common("preferences")}>
      <label htmlFor={languageId} className="mb-1 block text-sm font-semibold">
        {common("language")}
      </label>
      <LanguageSelect id={languageId} className={`${inputClass} max-w-xs`} />
      {view.me.hasAccount && (
        <p className="mt-4">
          <Link href="/account" className={buttonClass("secondary")}>
            {account("title")}
          </Link>
        </p>
      )}
    </Section>
  );
}
