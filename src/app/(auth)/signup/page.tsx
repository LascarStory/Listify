import { redirect } from "next/navigation";

import { currentUser } from "@/server/auth";
import { SiteHeader } from "@/ui/site-header";

import { AuthForm } from "../auth-form";

export default async function Page() {
  if (await currentUser()) redirect("/");
  return (
    <>
      <SiteHeader />
      <AuthForm mode="signup" />
    </>
  );
}
