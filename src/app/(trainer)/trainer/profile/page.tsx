"use client";

import React from "react";
import { useAppSelector } from "@/store/hooks";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import AccountSecurity from "@/components/account/AccountSecurity";
import { User, Mail, Shield, Building } from "lucide-react";

export default function TrainerProfilePage() {
  const { user } = useAppSelector((state) => state.auth);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF1E8] text-[#F36B16]">
          <User className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172B45] sm:text-page-title">
            Trainer Profile
          </h1>
          <p className="text-xs text-[#64748B]">
            Verified institutional identity and credentials.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Account Details</CardTitle>
          <CardDescription>
            Identity details from your TeqCertify account.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex items-center gap-3 p-3 rounded-lg border border-border bg-card">
              <User className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Full Name</p>
                <p className="text-sm font-semibold text-foreground">
                  {[user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.fullName || user?.name || "—"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 p-3 rounded-lg border border-border bg-card">
              <Mail className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Email Address</p>
                <p className="text-sm font-semibold text-foreground">
                  {user?.email || "—"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 p-3 rounded-lg border border-border bg-card">
              <Shield className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Assigned Role</p>
                <Badge variant="default" className="mt-0.5 text-xs">
                  {user?.role || "TRAINER"}
                </Badge>
              </div>
            </div>

            <div className="flex items-center gap-3 p-3 rounded-lg border border-border bg-card">
              <Building className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Assigned Institution</p>
                <p className="text-sm font-semibold text-foreground">
                  {user?.institutions?.map((item) => item.name).join(", ") || user?.organizations?.map((item) => item.name).join(", ") || "No institution assigned"}
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <AccountSecurity />
    </div>
  );
}
