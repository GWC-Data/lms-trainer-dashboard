"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Lock, ArrowLeft, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { authApi } from "@/services/api/authApi";
import { AuthCardWrapper } from "@/components/auth/AuthCardWrapper";
import { toast } from "sonner";

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [isVerifying, setIsVerifying] = useState(true);
  const [tokenValid, setTokenValid] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setIsVerifying(false);
      setTokenValid(false);
      setTokenError("Missing or invalid password reset token.");
      return;
    }

    let isMounted = true;
    async function verify() {
      try {
        const response = await authApi.verifyResetToken(token);
        if (!isMounted) return;
        if (response.success) {
          setTokenValid(true);
        } else {
          setTokenValid(false);
          setTokenError(response.message || "Reset link is invalid or has expired.");
        }
      } catch (err: any) {
        if (!isMounted) return;
        setTokenValid(false);
        setTokenError(
          err.response?.data?.message ||
            "Unable to verify password reset token. It may have expired."
        );
      } finally {
        if (isMounted) setIsVerifying(false);
      }
    }

    verify();
    return () => {
      isMounted = false;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (newPassword.length < 8) {
      setFormError("Password must be at least 8 characters long.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setFormError("Passwords do not match. Please re-enter.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await authApi.resetPassword({ token, newPassword });
      if (response.success) {
        setIsSuccess(true);
        toast.success("Password updated successfully.");
      } else {
        setFormError(response.message || "Failed to reset password.");
      }
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        err.message ||
        "An unexpected error occurred while resetting your password.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isVerifying) {
    return (
      <Card className="border border-border shadow-sm">
        <CardContent className="flex flex-col items-center justify-center py-12 space-y-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm font-medium text-muted-foreground">
            Verifying security token...
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border border-border shadow-sm">
      <CardHeader className="space-y-1 text-center pb-4">
        <div className="flex justify-center mb-1">
          <Badge variant="outline" className="text-[11px] font-medium tracking-wide">
            Account Security
          </Badge>
        </div>
        <CardTitle className="text-xl font-bold">
          {isSuccess
            ? "Password Updated"
            : !tokenValid
            ? "Invalid Reset Link"
            : "Create New Password"}
        </CardTitle>
        <CardDescription className="text-xs">
          {isSuccess
            ? "Your password has been successfully reset. You may now sign in."
            : !tokenValid
            ? "The password reset link is invalid, expired, or has already been used."
            : "Enter a strong password of at least 8 characters."}
        </CardDescription>
      </CardHeader>

      <CardContent>
        {formError && (
          <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="flex-1">
              <span className="font-semibold">Error:</span> {formError}
            </div>
          </div>
        )}

        {isSuccess ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div>
                <p className="font-semibold">Security Update Complete</p>
                <p className="mt-0.5 text-muted-foreground">
                  Your credentials have been securely updated. Please proceed to sign in with your new password.
                </p>
              </div>
            </div>

            <Button
              onClick={() => router.push("/login")}
              className="w-full font-semibold"
            >
              Sign In to Your Account
            </Button>
          </div>
        ) : !tokenValid ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="flex-1">
                <span className="font-semibold">Security Notice:</span> {tokenError}
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <Link href="/forgot-password">
                <Button className="w-full font-semibold">
                  Request New Reset Link
                </Button>
              </Link>
              <Link href="/login">
                <Button variant="outline" className="w-full font-medium">
                  Return to Sign In
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                New Password
              </label>
              <Input
                type="password"
                placeholder="••••••••••••"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                autoComplete="new-password"
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                Confirm New Password
              </label>
              <Input
                type="password"
                placeholder="••••••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                autoComplete="new-password"
                disabled={isSubmitting}
              />
            </div>

            <Button
              type="submit"
              className="w-full mt-2 font-semibold"
              isLoading={isSubmitting}
            >
              Reset Password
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
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthCardWrapper>
      <Suspense
        fallback={
          <Card className="border border-border shadow-sm">
            <CardContent className="flex flex-col items-center justify-center py-12 space-y-3">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="text-sm font-medium text-muted-foreground">
                Loading security portal...
              </p>
            </CardContent>
          </Card>
        }
      >
        <ResetPasswordContent />
      </Suspense>
    </AuthCardWrapper>
  );
}
