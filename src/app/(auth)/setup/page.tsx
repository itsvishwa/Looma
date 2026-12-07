import { redirect } from "next/navigation";
import { isSetupDone } from "@/lib/server/settings";
import { SetupForm } from "./setup-form";
import { allCurrencies } from "@/lib/money";

export const metadata = { title: "Welcome" };

export default async function SetupPage() {
  if (await isSetupDone()) redirect("/login");
  const currencies = allCurrencies();
  return <SetupForm currencies={currencies} needsCode={Boolean(process.env.SETUP_CODE)} />;
}
