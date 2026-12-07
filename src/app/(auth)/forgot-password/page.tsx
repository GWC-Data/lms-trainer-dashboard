"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound, Mail, Send } from "lucide-react";
import { toast } from "sonner";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { RecoveryBackLink, RecoveryCardHeader } from "@/components/auth/RecoveryParts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { apiErrorMessage, parseApiError } from "@/lib/apiErrors";
import { authApi } from "@/services/api/authApi";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSent, setIsSent] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);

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

    setIsSubmitting(true);
    try {
      const response = await authApi.forgotPassword(cleanEmail);
      if (response.success) {
        setIsSent(true);
        toast.success(response.message || "Password reset instructions sent.");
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

  return (
    <AuthSplitLayout label="Password recovery">
      <RecoveryCardHeader
        tone={isSent ? "success" : "brand"}
        icon={
          isSent ? (
            <CheckCircle2 className="h-[22px] w-[22px]" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <KeyRound className="h-[22px] w-[22px]" strokeWidth={1.75} aria-hidden="true" />
          )
        }
        title={isSent ? "Check your inbox" : "Forgot password?"}
        description={
          isSent
            ? "We sent a password reset link to your registered email address."
            : "Enter your registered email address to receive a password reset link."
        }
      />

      {errorMessage && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-[6px] border border-destructive/30 bg-destructive/5 p-3 text-[13px] leading-[18px] text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="flex-1">{errorMessage}</span>
        </div>
      )}

      {isSent ? (
        <div className="mt-6">
          <div className="rounded-[6px] border border-emerald-200 bg-emerald-50 p-3.5 text-[13px] leading-[19px] text-emerald-900">
            <p className="font-medium text-[#142B49]">Reset link dispatched</p>
            <p className="mt-1 text-[#64748B]">
              Follow the link sent to{" "}
              <span className="break-all font-medium text-[#142B49]">{email}</span> to set a new
              password. The link expires in 1 hour.
            </p>
          </div>

          <div className="mt-5 border-t border-[#E5E7EB] pt-5 text-center">
            <Button
              asChild
              variant="outline"
              className="h-[42px] w-full rounded-[6px] text-[14px] font-medium max-sm:min-h-[42px]"
            >
              <Link href="/login" className="inline-flex items-center justify-center gap-2">
                <ArrowLeft className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Back to sign in</span>
              </Link>
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6">
          <div className="space-y-2">
            <label
              htmlFor="forgot-email"
              className="inline-flex items-center gap-1.5 text-[13px] font-medium leading-[18px] text-[#142B49]"
            >
              <Mail className="h-3.5 w-3.5 text-[#64748B]" strokeWidth={1.75} aria-hidden="true" />
              <span>Email address</span>
            </label>
            <Input
              id="forgot-email"
              type="email"
              placeholder="Enter your institutional email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errorMessage) setErrorMessage(null);
                if (fieldError) setFieldError(null);
              }}
              error={Boolean(errorMessage || fieldError)}
              aria-describedby={fieldError ? "forgot-email-error" : undefined}
              required
              autoComplete="email"
              disabled={isSubmitting}
              className="h-[42px] rounded-[6px] text-[14px] max-sm:min-h-[42px] max-sm:text-[14px]"
            />
            {fieldError && (
              <p id="forgot-email-error" role="alert" className="text-[12px] font-medium leading-4 text-destructive">
                {fieldError}
              </p>
            )}
          </div>

          <Button
            type="submit"
            isLoading={isSubmitting}
            className="mt-5 h-[42px] w-full rounded-[6px] text-[14px] font-medium max-sm:min-h-[42px] motion-reduce:[&_svg]:animate-none"
          >
            {isSubmitting ? (
              "Sending reset link..."
            ) : (
              <span className="inline-flex items-center gap-2">
                <Send className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Send Reset Link</span>
              </span>
            )}
          </Button>

          <RecoveryBackLink label="Back to sign in" />
        </form>
      )}
    </AuthSplitLayout>
  );
}
