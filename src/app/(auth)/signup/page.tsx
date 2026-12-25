import { redirect } from "next/navigation";

import { currentUser } from "@/server/auth";
import { env } from "@/server/env";
import { SiteHeader } from "@/ui/site-header";

import { AuthForm } from "../auth-form";

export default async function Page() {
  if (await currentUser()) redirect("/");
  // New accounts are turned off on this server; joining by invite link still works.
  if (env().SIGNUP === "closed") redirect("/login");
  return (
    <>
      <SiteHeader />
      <AuthForm mode="signup" />
    </>
  );
}
