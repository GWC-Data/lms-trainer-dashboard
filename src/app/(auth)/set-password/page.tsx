"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Lock, ArrowLeft, CheckCircle2, AlertCircle, Loader2, Sparkles, Mail } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { authApi } from "@/services/api/authApi";
import { AuthCardWrapper } from "@/components/auth/AuthCardWrapper";
import { toast } from "sonner";

function SetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";
  const emailParam = searchParams.get("email") || "";

  const [isVerifying, setIsVerifying] = useState(true);
  const [tokenValid, setTokenValid] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [verifiedEmail, setVerifiedEmail] = useState(emailParam);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setIsVerifying(false);
      setTokenValid(false);
      setTokenError("Missing or invalid invite activation token.");
      return;
    }

    let isMounted = true;
    async function verify() {
      try {
        const response = await authApi.verifySetupToken(token, emailParam || undefined);
        if (!isMounted) return;
        if (response.success) {
          setTokenValid(true);
          if (response.email) setVerifiedEmail(response.email);
        } else {
          setTokenValid(false);
          setTokenError(response.message || "Activation invite is invalid or has expired.");
        }
      } catch (err: any) {
        if (!isMounted) return;
        setTokenValid(false);
        setTokenError(
          err.response?.data?.message ||
            "Unable to verify activation link. It may have expired or already been activated."
        );
      } finally {
        if (isMounted) setIsVerifying(false);
      }
    }

    verify();
    return () => {
      isMounted = false;
    };
  }, [token, emailParam]);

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
      const response = await authApi.setPassword({
        token,
        newPassword,
        email: verifiedEmail || undefined,
      });

      if (response.success) {
        setIsSuccess(true);
        toast.success("Account activated successfully.");
      } else {
        setFormError(response.message || "Failed to set account password.");
      }
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        err.message ||
        "An unexpected error occurred while activating your account.";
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
            Verifying account invitation...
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
            Account Activation
          </Badge>
        </div>
        <CardTitle className="text-xl font-bold">
          {isSuccess
            ? "Welcome to TecQCertify"
            : !tokenValid
            ? "Invalid Activation Link"
            : "Set Account Password"}
        </CardTitle>
        <CardDescription className="text-xs">
          {isSuccess
            ? "Your account is activated and ready to use."
            : !tokenValid
            ? "The invitation link is invalid, expired, or has already been used."
            : "Complete your onboarding by setting your secure account password."}
        </CardDescription>
      </CardHeader>

      <CardContent>
        {verifiedEmail && tokenValid && !isSuccess && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            <Mail className="h-4 w-4 text-primary shrink-0" />
            <span>
              Activating account for: <strong className="text-foreground">{verifiedEmail}</strong>
            </span>
          </div>
        )}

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
              <Sparkles className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div>
                <p className="font-semibold">Account Activated</p>
                <p className="mt-0.5 text-muted-foreground">
                  Your credentials have been configured. You can now access your authorized portal workspace.
                </p>
              </div>
            </div>

            <Button
              onClick={() => router.push("/login")}
              className="w-full font-semibold"
            >
              Sign In to Your Workspace
            </Button>
          </div>
        ) : !tokenValid ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="flex-1">
                <span className="font-semibold">Activation Notice:</span> {tokenError}
              </div>
            </div>

            <p className="text-xs text-muted-foreground text-center">
              Please contact your institutional administrator or trainer coordinator to request a new invitation link.
            </p>

            <div className="pt-2">
              <Link href="/login">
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
                <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                Choose Password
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
                Confirm Password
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
              Activate Account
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

export default function SetPasswordPage() {
  return (
    <AuthCardWrapper>
      <Suspense
        fallback={
          <Card className="border border-border shadow-sm">
            <CardContent className="flex flex-col items-center justify-center py-12 space-y-3">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="text-sm font-medium text-muted-foreground">
                Loading activation portal...
              </p>
            </CardContent>
          </Card>
        }
      >
        <SetPasswordContent />
      </Suspense>
    </AuthCardWrapper>
  );
}
