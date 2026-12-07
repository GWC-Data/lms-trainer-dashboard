"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { authApi } from "@/services/api/authApi";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import {
  AuthAlert,
  AuthBackLink,
  AuthCardHeader,
  AuthField,
  AuthNotice,
  AuthSubmitButton,
} from "@/components/auth/AuthFields";
import { toast } from "sonner";
import {
  PASSWORD_RULES,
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
      <>
        <AuthCardHeader status="loading" title="Verifying Invitation" subtitle="Verifying account invitation..." />
        <AuthBackLink />
      </>
    );
  }

  if (isSuccess) {
    return (
      <>
        <AuthCardHeader status="success" title="Account Activation" subtitle="Your account is activated and ready to use." />
        <div className="mt-6 space-y-4">
          <AuthNotice>
            <p className="font-semibold">Account Activated</p>
            <p className="mt-0.5">Your credentials have been configured. You can now access your authorized portal workspace.</p>
          </AuthNotice>
          <AuthSubmitButton type="button" onClick={() => router.push("/login")}>
            Sign In to Your Workspace
          </AuthSubmitButton>
        </div>
      </>
    );
  }

  if (!tokenValid) {
    return (
      <>
        <AuthCardHeader
          status="error"
          title="Invalid Activation Link"
          subtitle="The invitation link is invalid, expired, or has already been used."
        />
        <div className="mt-6 space-y-4">
          <AuthAlert>
            <span className="font-semibold">Activation Notice:</span> {tokenError}
          </AuthAlert>
          <p className="text-sm text-[#8C7A70]">
            Please contact your institutional administrator or trainer coordinator to request a new invitation link.
          </p>
        </div>
        <AuthBackLink />
      </>
    );
  }

  return (
    <>
      <AuthCardHeader title="Set Account Password" subtitle="Complete your onboarding by setting your secure account password." />

      <form onSubmit={handleSubmit} className="mt-6 space-y-3">
        {verifiedEmail && (
          <AuthNotice>
            Activating account for: <strong className="font-semibold">{verifiedEmail}</strong>
          </AuthNotice>
        )}
        {formError && <AuthAlert>{formError}</AuthAlert>}

        <AuthField
          id="set-new-password"
          label="Choose Password"
          icon="lock"
          type="password"
          autoComplete="new-password"
          placeholder="Enter new password"
          maxLength={128}
          required
          disabled={isSubmitting}
          error={passwordError}
          describedBy={passwordError ? "set-password-error set-new-password-rules" : "set-new-password-rules"}
          value={newPassword}
          onChange={(val) => {
            setNewPassword(val);
            if (passwordError) setPasswordError(null);
          }}
        />

        <PasswordRequirements id="set-new-password" rules={PASSWORD_RULES} password={newPassword} compact />

        <div>
          <AuthField
            id="set-confirm-password"
            label="Confirm Password"
            icon="lock"
            type="password"
            autoComplete="new-password"
            placeholder="Re-enter new password"
            maxLength={128}
            required
            disabled={isSubmitting}
            invalid={confirmPassword.length > 0 && !matches}
            describedBy="set-confirm-status"
            value={confirmPassword}
            onChange={setConfirmPassword}
          />
          <div className="mt-1">
            <PasswordMatchStatus id="set-confirm-status" password={newPassword} confirm={confirmPassword} />
          </div>
        </div>

        <AuthSubmitButton loading={isSubmitting} loadingLabel="Activating..." disabled={!canSubmit}>
          Activate Account
        </AuthSubmitButton>
      </form>
      <AuthBackLink />
    </>
  );
}

export default function SetPasswordPage() {
  return (
    <AuthSplitLayout label="Set your password">
      <Suspense fallback={<AuthCardHeader status="loading" title="Verifying Invitation" subtitle="Loading activation portal..." />}>
        <SetPasswordContent />
      </Suspense>
    </AuthSplitLayout>
  );
}
