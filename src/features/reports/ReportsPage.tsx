"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/layouts/PageHeader";
import type { ReportView } from "@/services/pages/reports";
import { useAppSelector } from "@/store/hooks";
import { AssignmentReportPanel } from "./AssignmentReportPanel";
import { AttendanceReportPanel } from "./AttendanceReportPanel";
import { CertificatesReportPanel, ProgressReportPanel } from "./BatchReports";
import { ProjectReportPanel } from "./ProjectReportPanel";
import { QuizReportPanel } from "./QuizReportPanel";

const TABS: { id: ReportView; label: string; permission: string }[] = [
  { id: "quizzes", label: "Quiz", permission: "assessment:read" },
  { id: "assignments", label: "Assignments", permission: "assessment:read" },
  { id: "projects", label: "Projects", permission: "assessment:read" },
  { id: "progress", label: "Progress", permission: "trainee:read" },
  { id: "attendance", label: "Attendance", permission: "attendance:read" },
  { id: "certificates", label: "Certificates", permission: "certificate:read" },
];

const PANELS: Record<ReportView, () => React.JSX.Element> = {
  quizzes: QuizReportPanel,
  assignments: AssignmentReportPanel,
  projects: ProjectReportPanel,
  progress: ProgressReportPanel,
  attendance: AttendanceReportPanel,
  certificates: CertificatesReportPanel,
};

export default function ReportsPage() {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState(() => searchParams.get("tab") ?? "");

  const tabs = TABS.filter((t) => permissions.includes(t.permission));
  const active = tabs.find((t) => t.id === tab)?.id ?? tabs[0]?.id;

  const changeTab = (next: string) => {
    setTab(next);
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", next);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  if (!active) {
    return (
      <div
        role="alert"
        className="rounded-[8px] border border-[#E5E7EB] bg-white p-6 text-sm text-[#142B49]"
      >
        Your account does not have access to reports.
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      <PageHeader
        title="Reports"
        subtitle="Track assessment results, trainee progress, attendance, and certificate issuance."
      />

      <Tabs value={active} onValueChange={changeTab} className="min-w-0 space-y-3 sm:space-y-4">
        <div className="border-b border-[#E5E7EB]">
          <TabsList
            aria-label="Report sections"
            className="h-auto gap-1 border-b-0 bg-transparent p-0 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]"
          >
            {tabs.map((t) => (
              <TabsTrigger
                key={t.id}
                value={t.id}
                className="h-11 rounded-none border-b-2 border-transparent px-4 py-0 text-[14px] font-medium text-[#64748B] no-underline outline-none ring-0 hover:text-[#142B49] hover:no-underline focus:outline-none focus:ring-0 focus-visible:bg-transparent focus-visible:outline-none focus-visible:ring-0 focus-visible:border-[#DE896A]/60 focus-visible:text-[#8C4438] focus-visible:no-underline data-[state=active]:border-[#DE896A] data-[state=active]:text-[#142B49] data-[state=active]:no-underline sm:h-10 sm:text-[13px]"
              >
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {tabs.map((t) => {
          const Panel = PANELS[t.id];
          return (
            <TabsContent
              key={t.id}
              value={t.id}
              className={t.id === "attendance" ? "tab-fade mt-0 space-y-3.5" : "tab-fade mt-0"}
            >
              <Panel />
            </TabsContent>
          );
        })}
      </Tabs>
    </div>
  );
}
