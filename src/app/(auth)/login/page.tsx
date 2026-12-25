import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { currentUser } from "@/server/auth";
import { env } from "@/server/env";
import { SiteFooter } from "@/ui/site-footer";
import { SiteHeader } from "@/ui/site-header";

import { AuthForm } from "../auth-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Auth"))("loginTitle") };
}

export default async function Page({ searchParams }: PageProps<"/login">) {
  if (await currentUser()) redirect("/");
  const { next } = await searchParams;
  return (
    <>
      <SiteHeader />
      <AuthForm
        mode="login"
        next={typeof next === "string" ? next : undefined}
        signupOpen={env().SIGNUP === "open"}
      />
      <SiteFooter />
    </>
  );
}
