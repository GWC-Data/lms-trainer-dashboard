"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowRight, CircleCheck, Loader2, Lock, LockKeyhole } from "lucide-react";
import { toast } from "sonner";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { RecoveryBackLink, RecoveryCardHeader } from "@/components/auth/RecoveryParts";
import { Button } from "@/components/ui/Button";
import {
  PASSWORD_RULES,
  PasswordInput,
  PasswordMatchStatus,
  PasswordRequirements,
  evaluatePasswordRules,
} from "@/components/account/PasswordChecklist";
import { apiErrorMessage, isInvalidLinkError, parseApiError } from "@/lib/apiErrors";
import { authApi } from "@/services/api/authApi";

function VerifyingCard({ subtitle }: { subtitle: string }) {
  return (
    <AuthSplitLayout label="Verifying reset link">
      <RecoveryCardHeader
        icon={
          <Loader2
            className="h-[22px] w-[22px] animate-spin motion-reduce:animate-none"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        }
        title="Verifying reset link"
        description={subtitle}
      />
      <RecoveryBackLink label="Back to Sign In" />
    </AuthSplitLayout>
  );
}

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
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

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
        setTokenError(parseApiError(err, "Unable to verify password reset token. It may have expired.").message);
      } finally {
        if (isMounted) setIsVerifying(false);
      }
    }

    verify();
    return () => {
      isMounted = false;
    };
  }, [token]);

  const { allMet } = evaluatePasswordRules(PASSWORD_RULES, newPassword);
  const passwordsMatch = confirmPassword.length > 0 && confirmPassword === newPassword;
  const canSubmit = allMet && passwordsMatch;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setPasswordError(null);
    if (!canSubmit || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const response = await authApi.resetPassword({ token, newPassword });
      if (response.success) {
        setIsSuccess(true);
        toast.success("Password updated successfully.");
      } else {
        setServerError(response.message || "Failed to reset password.");
      }
    } catch (err: unknown) {
      const fallback = "An unexpected error occurred while resetting your password.";
      const parsed = parseApiError(err, fallback);
      const msg = apiErrorMessage(err, fallback);
      if (isInvalidLinkError(err)) {
        // The link was used or expired while the form was open: show the "Request a new link" screen.
        setTokenError(msg);
        setTokenValid(false);
      } else if (parsed.fieldErrors.newPassword) {
        setPasswordError(parsed.fieldErrors.newPassword);
      } else {
        setServerError(msg);
        toast.error(msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isVerifying) {
    return <VerifyingCard subtitle="Checking the validity of your password reset token..." />;
  }

  if (isSuccess) {
    return (
      <AuthSplitLayout label="Password updated">
        <RecoveryCardHeader
          tone="success"
          iconSize="lg"
          icon={<CircleCheck className="h-7 w-7" strokeWidth={1.75} aria-hidden="true" />}
          title="Password updated"
          description="Your password has been successfully reset. Sign in with your new password to continue."
        />

        <Button
          type="button"
          onClick={() => router.push("/login")}
          className="mt-6 h-[42px] w-full rounded-[6px] text-[14px] font-medium max-sm:min-h-[42px]"
        >
          <span className="inline-flex items-center justify-center gap-2">
            <span>Sign in</span>
            <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          </span>
        </Button>
      </AuthSplitLayout>
    );
  }

  if (!tokenValid) {
    return (
      <AuthSplitLayout label="Invalid reset link">
        <RecoveryCardHeader
          tone="danger"
          icon={<AlertCircle className="h-[22px] w-[22px]" strokeWidth={1.75} aria-hidden="true" />}
          title="Invalid reset link"
          description="This password reset link is invalid, expired, or has already been used."
        />

        {tokenError && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-[6px] border border-destructive/30 bg-destructive/5 p-3 text-[13px] leading-[18px] text-destructive"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="flex-1">{tokenError}</span>
          </div>
        )}

        <div className="mt-5">
          <Button
            asChild
            className="h-[42px] w-full rounded-[6px] text-[14px] font-medium max-sm:min-h-[42px]"
          >
            <Link href="/forgot-password">Request a new link</Link>
          </Button>
          <RecoveryBackLink label="Back to Sign In" />
        </div>
      </AuthSplitLayout>
    );
  }

  return (
    <AuthSplitLayout label="Create new password">
      <RecoveryCardHeader
        icon={<LockKeyhole className="h-[22px] w-[22px]" strokeWidth={1.75} aria-hidden="true" />}
        title="Create new password"
        description="Enter a strong password matching the requirements below."
      />

      {serverError && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-[6px] border border-destructive/30 bg-destructive/5 p-3 text-[13px] leading-[18px] text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="flex-1">{serverError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="reset-new-password" className="inline-flex items-center gap-1.5 text-[13px] font-medium leading-[18px] text-[#142B49]">
            <Lock className="h-3.5 w-3.5 text-[#64748B]" strokeWidth={1.75} aria-hidden="true" />
            <span>New Password</span>
          </label>
          <PasswordInput
            id="reset-new-password"
            autoComplete="new-password"
            placeholder="Enter new password"
            disabled={isSubmitting}
            invalid={Boolean(passwordError)}
            describedBy={passwordError ? "reset-password-error reset-new-password-rules" : "reset-new-password-rules"}
            value={newPassword}
            onChange={(next) => {
              setNewPassword(next);
              if (passwordError) setPasswordError(null);
              if (serverError) setServerError(null);
            }}
          />
          {passwordError && (
            <p id="reset-password-error" role="alert" className="text-[12px] font-medium leading-4 text-destructive">
              {passwordError}
            </p>
          )}
        </div>

        <PasswordRequirements id="reset-new-password" rules={PASSWORD_RULES} password={newPassword} />

        <div className="space-y-1.5">
          <label htmlFor="reset-confirm-password" className="inline-flex items-center gap-1.5 text-[13px] font-medium leading-[18px] text-[#142B49]">
            <Lock className="h-3.5 w-3.5 text-[#64748B]" strokeWidth={1.75} aria-hidden="true" />
            <span>Confirm New Password</span>
          </label>
          <PasswordInput
            id="reset-confirm-password"
            autoComplete="new-password"
            placeholder="Re-enter new password"
            disabled={isSubmitting}
            invalid={confirmPassword.length > 0 && !passwordsMatch}
            describedBy="reset-confirm-feedback"
            value={confirmPassword}
            onChange={(next) => {
              setConfirmPassword(next);
              if (serverError) setServerError(null);
            }}
          />
          <PasswordMatchStatus id="reset-confirm-feedback" password={newPassword} confirm={confirmPassword} />
        </div>

        <Button
          type="submit"
          isLoading={isSubmitting}
          disabled={isSubmitting || !canSubmit}
          className="mt-1 h-[42px] w-full rounded-[6px] text-[14px] font-medium max-sm:min-h-[42px] motion-reduce:[&_svg]:animate-none"
        >
          {isSubmitting ? "Resetting password..." : "Reset Password"}
        </Button>

        <RecoveryBackLink label="Back to Sign In" />
      </form>
    </AuthSplitLayout>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<VerifyingCard subtitle="Loading security portal..." />}>
      <ResetPasswordContent />
    </Suspense>
  );
}
