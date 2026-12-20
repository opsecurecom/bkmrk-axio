import App from "../ui";
import { redirect, notFound } from "next/navigation";
export default async function Page({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}) {
  const page = (await params).slug?.join("/") || "home";
  if (page === "install") redirect("/#install");
  if (page === "tracker" || page === "dashboard") redirect("/premium");
  if (
    [
      "discover",
      "alerts",
      "watchlist",
      "settings",
      "status",
      "kols",
      "docs",
      "privacy",
    ].includes(page)
  )
    redirect("/");
  if (page !== "home" && page !== "premium") notFound();
  return <App page={page} />;
}
