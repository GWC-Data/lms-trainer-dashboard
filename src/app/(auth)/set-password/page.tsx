"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Lock, ArrowLeft, CheckCircle2, AlertCircle, Loader2, Sparkles, Mail } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { authApi } from "@/services/api/authApi";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { toast } from "sonner";
import {
  PASSWORD_RULES,
  PasswordInput,
  PasswordMatchStatus,
  PasswordRequirements,
  evaluatePasswordRules,
} from "@/components/account/PasswordChecklist";
import { apiErrorMessage, isInvalidLinkError, parseApiError } from "@/lib/apiErrors";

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
  const [passwordError, setPasswordError] = useState<string | null>(null);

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
        setTokenError(parseApiError(err, "Unable to verify activation link. It may have expired or already been activated.").message);
      } finally {
        if (isMounted) setIsVerifying(false);
      }
    }

    verify();
    return () => {
      isMounted = false;
    };
  }, [token, emailParam]);

  const { allMet } = evaluatePasswordRules(PASSWORD_RULES, newPassword);
  const matches = confirmPassword.length > 0 && confirmPassword === newPassword;
  const canSubmit = allMet && matches;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setPasswordError(null);
    if (!canSubmit || isSubmitting) return;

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
      const parsed = parseApiError(err, "An unexpected error occurred while activating your account.");
      const msg = apiErrorMessage(err, "An unexpected error occurred while activating your account.");
      if (isInvalidLinkError(err)) {
        setTokenError(msg);
        setTokenValid(false);
      } else if (parsed.fieldErrors.newPassword) {
        setPasswordError(parsed.fieldErrors.newPassword);
      } else {
        setFormError(msg);
        toast.error(msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isVerifying) {
    return (
      <Card className="-m-4 border-0 bg-transparent shadow-none">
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
    <Card className="-m-4 border-0 bg-transparent shadow-none">
      <CardHeader className="space-y-1 text-center pb-4">
        <div className="flex justify-center mb-1">
          <Badge variant="outline" className="text-[11px] font-medium tracking-wide">
            Account Activation
          </Badge>
        </div>
        <CardTitle className="text-xl font-bold">
          {isSuccess
            ? "Welcome to TeqCertify"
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
              <label htmlFor="set-new-password" className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                Choose Password
              </label>
              <PasswordInput
                id="set-new-password"
                autoComplete="new-password"
                placeholder="Enter new password"
                disabled={isSubmitting}
                invalid={Boolean(passwordError)}
                describedBy={passwordError ? "set-password-error set-new-password-rules" : "set-new-password-rules"}
                value={newPassword}
                onChange={(val) => {
                  setNewPassword(val);
                  if (passwordError) setPasswordError(null);
                }}
              />
              {passwordError && (
                <p id="set-password-error" role="alert" className="text-[12px] font-medium leading-4 text-destructive">
                  {passwordError}
                </p>
              )}
            </div>

            <PasswordRequirements id="set-new-password" rules={PASSWORD_RULES} password={newPassword} />

            <div className="space-y-1.5">
              <label htmlFor="set-confirm-password" className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                Confirm Password
              </label>
              <PasswordInput
                id="set-confirm-password"
                autoComplete="new-password"
                placeholder="Re-enter new password"
                disabled={isSubmitting}
                invalid={confirmPassword.length > 0 && !matches}
                describedBy="set-confirm-status"
                value={confirmPassword}
                onChange={setConfirmPassword}
              />
              <PasswordMatchStatus id="set-confirm-status" password={newPassword} confirm={confirmPassword} />
            </div>

            <Button
              type="submit"
              className="w-full mt-2 font-semibold"
              isLoading={isSubmitting}
              disabled={isSubmitting || !canSubmit}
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
    <AuthSplitLayout label="Set your password">
      <Suspense
        fallback={
          <Card className="-m-4 border-0 bg-transparent shadow-none">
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
    </AuthSplitLayout>
  );
}
