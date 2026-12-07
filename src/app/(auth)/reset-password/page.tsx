"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import {
  AuthAlert,
  AuthBackLink,
  AuthCardHeader,
  AuthField,
  AuthSubmitButton,
} from "@/components/auth/AuthFields";
import {
  PASSWORD_RULES,
  PasswordMatchStatus,
  PasswordRequirements,
  evaluatePasswordRules,
} from "@/components/account/PasswordChecklist";
import { apiErrorMessage, isInvalidLinkError, parseApiError } from "@/lib/apiErrors";
import { authApi } from "@/services/api/authApi";

function VerifyingCard({ subtitle }: { subtitle: string }) {
  return (
    <AuthSplitLayout label="Verifying reset link">
      <AuthCardHeader status="loading" title="Verifying Reset Link" subtitle={subtitle} />
      <AuthBackLink />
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
        <AuthCardHeader
          status="success"
          title="Password Updated"
          subtitle="Your password has been successfully reset. Sign in with your new password to continue."
        />
        <div className="mt-6">
          <AuthSubmitButton type="button" onClick={() => router.push("/login")}>
            Sign In
          </AuthSubmitButton>
        </div>
      </AuthSplitLayout>
    );
  }

  if (!tokenValid) {
    return (
      <AuthSplitLayout label="Invalid reset link">
        <AuthCardHeader
          status="error"
          title="Invalid Reset Link"
          subtitle="This password reset link is invalid, expired, or has already been used."
        />
        <div className="mt-6 space-y-4">
          {tokenError && <AuthAlert>{tokenError}</AuthAlert>}
          <AuthSubmitButton href="/forgot-password">Request a New Link</AuthSubmitButton>
        </div>
        <AuthBackLink />
      </AuthSplitLayout>
    );
  }

  return (
    <AuthSplitLayout label="Create new password">
      <AuthCardHeader title="Create New Password" subtitle="Enter a strong password matching the requirements below." />

      <form onSubmit={handleSubmit} className="mt-6 space-y-3">
        {serverError && <AuthAlert>{serverError}</AuthAlert>}

        <AuthField
          id="reset-new-password"
          label="New Password"
          icon="lock"
          type="password"
          autoComplete="new-password"
          placeholder="Enter new password"
          maxLength={128}
          required
          disabled={isSubmitting}
          error={passwordError}
          describedBy={passwordError ? "reset-password-error reset-new-password-rules" : "reset-new-password-rules"}
          value={newPassword}
          onChange={(next) => {
            setNewPassword(next);
            if (passwordError) setPasswordError(null);
            if (serverError) setServerError(null);
          }}
        />

        <PasswordRequirements id="reset-new-password" rules={PASSWORD_RULES} password={newPassword} compact />

        <div>
          <AuthField
            id="reset-confirm-password"
            label="Confirm New Password"
            icon="lock"
            type="password"
            autoComplete="new-password"
            placeholder="Re-enter new password"
            maxLength={128}
            required
            disabled={isSubmitting}
            invalid={confirmPassword.length > 0 && !passwordsMatch}
            describedBy="reset-confirm-feedback"
            value={confirmPassword}
            onChange={(next) => {
              setConfirmPassword(next);
              if (serverError) setServerError(null);
            }}
          />
          <div className="mt-1">
            <PasswordMatchStatus id="reset-confirm-feedback" password={newPassword} confirm={confirmPassword} />
          </div>
        </div>

        <AuthSubmitButton loading={isSubmitting} loadingLabel="Resetting Password..." disabled={!canSubmit}>
          Reset Password
        </AuthSubmitButton>
      </form>
      <AuthBackLink />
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
