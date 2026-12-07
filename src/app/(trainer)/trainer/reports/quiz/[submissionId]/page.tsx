"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";

/** Legacy URL (old links, bookmarks, notifications): the attempt review now lives under Quizzes. */
export default function Page() {
  const router = useRouter();
  const submissionId = String(useParams<{ submissionId: string }>().submissionId);
  useEffect(() => {
    router.replace(`/trainer/quizzes/submissions/${encodeURIComponent(submissionId)}`);
  }, [router, submissionId]);
  return null;
}
