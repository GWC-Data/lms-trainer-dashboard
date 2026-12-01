import { redirect } from "next/navigation";

/** The breadcrumb segment "Quiz" has no page of its own: it leads back to the Reports list. */
export default function Page() {
  redirect("/trainer/reports");
}
