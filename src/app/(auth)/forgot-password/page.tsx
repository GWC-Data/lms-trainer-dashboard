"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Mail, ArrowLeft, CheckCircle2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { authApi } from "@/services/api/authApi";
import { AuthCardWrapper } from "@/components/auth/AuthCardWrapper";
import { toast } from "sonner";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSent, setIsSent] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      toast.error("Please enter your email address");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await authApi.forgotPassword(cleanEmail);
      if (response.success) {
        setIsSent(true);
        toast.success(response.message || "Password reset instructions sent.");
      } else {
        setErrorMessage(response.message || "Unable to send reset instructions.");
      }
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        err.message ||
        "Failed to request password reset. Please try again.";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthCardWrapper>
      <Card className="border border-border shadow-sm">
      <CardHeader className="space-y-1 text-center pb-4">
        <div className="flex justify-center mb-1">
          <Badge variant="outline" className="text-[11px] font-medium tracking-wide">
            Account Recovery
          </Badge>
        </div>
        <CardTitle className="text-xl font-bold">
          {isSent ? "Check Your Inbox" : "Reset Your Password"}
        </CardTitle>
        <CardDescription className="text-xs">
          {isSent
            ? "We have dispatched a password reset link to your registered email address"
            : "Enter your registered email address to receive password recovery instructions"}
        </CardDescription>
      </CardHeader>

      <CardContent>
        {errorMessage && (
          <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="flex-1">
              <span className="font-semibold">Error:</span> {errorMessage}
            </div>
          </div>
        )}

        {isSent ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div>
                <p className="font-semibold">Reset Link Dispatched</p>
                <p className="mt-0.5 text-muted-foreground">
                  Follow the link sent to <span className="font-medium text-foreground">{email}</span> to set your new password. The link expires in 1 hour.
                </p>
              </div>
            </div>

            <div className="pt-2">
              <Link href="/login" className="w-full">
                <Button variant="outline" className="w-full font-medium">
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Return to Sign In
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                Institutional Email Address
              </label>
              <Input
                type="email"
                placeholder="faculty@college.edu or trainee@domain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                disabled={isSubmitting}
              />
            </div>

            <Button
              type="submit"
              className="w-full mt-2 font-semibold"
              isLoading={isSubmitting}
            >
              Send Reset Link
            </Button>

            <div className="text-center pt-2">
              <Link
                href="/login"
                className="inline-flex items-center text-xs text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="mr-1 h-3.5 w-3.5" />
                Back to Sign In
              </Link>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
    </AuthCardWrapper>
  );
}
