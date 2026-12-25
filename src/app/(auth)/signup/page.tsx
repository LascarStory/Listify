import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { currentUser } from "@/server/auth";
import { env } from "@/server/env";
import { SiteFooter } from "@/ui/site-footer";
import { SiteHeader } from "@/ui/site-header";

import { AuthForm } from "../auth-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Auth"))("signupTitle") };
}

export default async function Page({ searchParams }: PageProps<"/signup">) {
  if (await currentUser()) redirect("/");
  // New accounts are turned off on this server; joining by invite link still works.
  if (env().SIGNUP === "closed") redirect("/login");
  const { next } = await searchParams;
  return (
    <>
      <SiteHeader />
      <AuthForm mode="signup" next={typeof next === "string" ? next : undefined} />
      <SiteFooter />
    </>
  );
}
