import { redirect } from "next/navigation";

/** The breadcrumb segment "Submissions" has no page of its own: it leads to the Submissions tab of Quizzes. */
export default function Page() {
  redirect("/trainer/quizzes?tab=submissions");
}
