"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { AuthAlert, AuthBackLink, AuthCardHeader, AuthField, AuthSubmitButton } from "@/components/auth/AuthFields";
import { apiErrorMessage, parseApiError } from "@/lib/apiErrors";
import { authApi } from "@/services/api/authApi";

const RESEND_COOLDOWN_SECONDS = 60;

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSent, setIsSent] = useState(false);
  const [sentTo, setSentTo] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setInterval(() => setCooldown((s) => Math.max(s - 1, 0)), 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);

  // Same words whether or not the account exists, so the screen never reveals it.
  const neutralMessage = (address: string) => `If an account exists for ${address}, we've sent a password reset link.`;

  const request = async (address: string) => {
    setErrorMessage(null);
    setFieldError(null);
    setIsSubmitting(true);
    try {
      const response = await authApi.forgotPassword(address);
      if (response.success) {
        setSentTo(address);
        setIsSent(true);
        setCooldown(RESEND_COOLDOWN_SECONDS);
        toast.success(neutralMessage(address));
      } else {
        setErrorMessage(response.message || "Unable to send reset instructions.");
      }
    } catch (err: unknown) {
      const fallback = "Failed to request password reset. Please try again.";
      const msg = apiErrorMessage(err, fallback);
      if (parseApiError(err, fallback).fieldErrors.email) {
        setFieldError(msg);
      } else {
        setErrorMessage(msg);
        toast.error(msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setFieldError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      const msg = "Please enter your email address";
      setErrorMessage(msg);
      toast.error(msg);
      return;
    }
    await request(cleanEmail);
  };

  return (
    <AuthSplitLayout label="Password recovery">
      {isSent ? (
        <>
          <AuthCardHeader
            status="success"
            title="Check Your Inbox"
            subtitle={
              <>
                If an account exists for <span className="break-all font-medium text-[#3A2A22]">{sentTo}</span>, we&apos;ve sent a password reset
                link. The link expires in 1 hour. Check your spam folder if you don&apos;t see it.
              </>
            }
          />
          <div className="mt-6 space-y-4">
            {errorMessage && <AuthAlert>{errorMessage}</AuthAlert>}
            <AuthSubmitButton
              type="button"
              arrow={false}
              loading={isSubmitting}
              loadingLabel="Sending..."
              disabled={cooldown > 0}
              onClick={() => void request(sentTo)}
            >
              {cooldown > 0 ? `Resend Link in ${cooldown}s` : "Resend Link"}
            </AuthSubmitButton>
          </div>
          <AuthBackLink />
        </>
      ) : (
        <>
          <AuthCardHeader title="Forgot Password?" subtitle="Enter your registered email address to receive a password reset link." />
          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            {errorMessage && <AuthAlert>{errorMessage}</AuthAlert>}
            <AuthField
              id="forgot-email"
              label="Email"
              icon="mail"
              type="email"
              autoComplete="email"
              placeholder="you@teqcertify.com"
              value={email}
              disabled={isSubmitting}
              invalid={Boolean(errorMessage)}
              error={fieldError}
              describedBy="forgot-email-error"
              onChange={(value) => {
                setEmail(value);
                if (errorMessage) setErrorMessage(null);
                if (fieldError) setFieldError(null);
              }}
            />
            <AuthSubmitButton loading={isSubmitting} loadingLabel="Sending Reset Link...">
              Send Reset Link
            </AuthSubmitButton>
          </form>
          <AuthBackLink />
        </>
      )}
    </AuthSplitLayout>
  );
}
