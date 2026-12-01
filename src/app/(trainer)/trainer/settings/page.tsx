import { redirect } from "next/navigation";

/**
 * Backward-compatible alias for the sidebar "Settings" destination, which lives at /trainer/profile.
 */
export default function TrainerSettingsRedirectPage() {
  redirect("/trainer/profile");
}
