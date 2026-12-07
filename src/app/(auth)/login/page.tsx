"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Loader2,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
} from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { loginThunk, verifyOtpThunk, logoutThunk, resetAuthError, resetOtpState } from "@/store/slices/authSlice";
import { getOrCreateDeviceId } from "@/lib/deviceId";
import { authApi } from "@/services/api/authApi";
import { categorizeApiError } from "@/services/api/apiClient";
import { PageLoader } from "@/components/ui/PageLoader";
import type { ApiErrorInfo } from "@/services/types/common.types";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { AuthAlert, AuthField, AuthLink, AuthSubmitButton } from "@/components/auth/AuthFields";

const OTP_RESEND_COOLDOWN_SECONDS = 45;

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return email;
  const visible = local.slice(0, 1);
  return `${visible}${"*".repeat(Math.max(local.length - 1, 3))}@${domain}`;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface FieldErrors {
  email?: string;
  password?: string;
}

function validate(email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};

  if (!email.trim()) {
    errors.email = "Email is required.";
  } else if (!EMAIL_PATTERN.test(email.trim())) {
    errors.email = "Enter a valid email address.";
  }

  if (!password) {
    errors.password = "Password is required.";
  } else if (password.length < 6) {
    errors.password = "Password must be at least 6 characters.";
  }

  return errors;
}

type LoginStep = "credentials" | "otp";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();

  const {
    user,
    status,
    requiresOtp: reduxRequiresOtp,
    verificationId: reduxVerificationId,
    error: reduxError,
    isBootstrapping,
  } = useAppSelector((state) => state.auth);

  const [email, setEmail] = useState(searchParams?.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState<{ email?: boolean; password?: boolean }>({});
  const [submitError, setSubmitError] = useState<string | null>(
    searchParams?.get("error") ?? null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [step, setStep] = useState<LoginStep>("credentials");
  const [verificationId, setVerificationId] = useState<string | null>(null);
  const [otpDigits, setOtpDigits] = useState<string[]>(Array(6).fill(""));
  const [otpError, setOtpError] = useState<string | null>(null);
  const [resendInfo, setResendInfo] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Redirect if already authenticated
  useEffect(() => {
    if (!isBootstrapping && status === "SUCCESS" && user) {
      if (user.role === "TRAINER") {
        router.replace("/trainer/dashboard");
      } else {
        /*
         * Should no longer be reachable: sign-in sends `portal: "TRAINER"` and
         * the server refuses any other role with 403 PORTAL_ROLE_MISMATCH
         * before a session exists, so there is nothing here to end.
         *
         * Kept as a backstop for a session restored from before that check
         * shipped — including the administrator sessions this portal used to
         * accept. Those are ended rather than redirected.
         */
        setSubmitError(
          "This is the Trainer dashboard. Please sign in with a Trainer account."
        );
        void dispatch(logoutThunk({ redirect: false }));
      }
    }
  }, [user, status, isBootstrapping, router, dispatch]);

  // Synchronize Redux OTP required state on mount if already requiring OTP
  useEffect(() => {
    if (reduxRequiresOtp && reduxVerificationId && step === "credentials") {
      setVerificationId(reduxVerificationId);
      setStep("otp");
      setCooldownSeconds(OTP_RESEND_COOLDOWN_SECONDS);
      setOtpDigits(Array(6).fill(""));
      setOtpError(null);
      setResendInfo(null);
      setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 50);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cooldown countdown timer
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const interval = setInterval(() => {
      setCooldownSeconds((s) => Math.max(s - 1, 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [cooldownSeconds]);

  const errors = validate(email, password);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || status === "LOADING") return;

    setTouched({ email: true, password: true });
    setSubmitError(null);
    dispatch(resetAuthError());

    const freshErrors = validate(email, password);
    if (Object.keys(freshErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      const deviceId = getOrCreateDeviceId();
      const resultAction = await dispatch(
        loginThunk({
          email: email.trim(),
          password,
          deviceId,
        })
      );

      if (loginThunk.fulfilled.match(resultAction)) {
        const data = resultAction.payload;
        if (data?.requiresOtp && data.verificationId) {
          setVerificationId(data.verificationId);
          setStep("otp");
          setCooldownSeconds(OTP_RESEND_COOLDOWN_SECONDS);
          setOtpDigits(Array(6).fill(""));
          setOtpError(null);
          setResendInfo(null);
          setTimeout(() => {
            otpInputRefs.current[0]?.focus();
          }, 50);
        }
        // If no OTP required, tokens are set in Redux and the useEffect handles redirection
      } else {
        const errPayload = resultAction.payload as ApiErrorInfo | undefined;
        setSubmitError(
          errPayload?.message || "Invalid credentials. Please verify your email and password."
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOtpDigitChange = (index: number, value: string) => {
    const digit = value.replace(/\D/g, "").slice(-1);
    setOtpDigits((prev) => {
      const next = [...prev];
      next[index] = digit;
      return next;
    });
    setOtpError(null);
    if (digit && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    setOtpDigits(Array.from({ length: 6 }, (_, i) => pasted[i] || ""));
    otpInputRefs.current[Math.min(pasted.length, 5)]?.focus();
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const activeVerificationId = verificationId || reduxVerificationId;
    if (!activeVerificationId || isVerifying || status === "LOADING") return;

    const otp = otpDigits.join("");
    if (otp.length !== 6) {
      setOtpError("Enter the 6-digit code.");
      return;
    }

    setIsVerifying(true);
    setOtpError(null);
    dispatch(resetAuthError());

    try {
      const deviceId = getOrCreateDeviceId();
      const resultAction = await dispatch(
        verifyOtpThunk({
          verificationId: activeVerificationId,
          otp,
          deviceId,
        })
      );

      if (!verifyOtpThunk.fulfilled.match(resultAction)) {
        const errPayload = resultAction.payload as ApiErrorInfo | undefined;
        setOtpError(errPayload?.message || "Invalid OTP code. Please check and try again.");
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResendOtp = async () => {
    const activeVerificationId = verificationId || reduxVerificationId;
    if (!activeVerificationId || cooldownSeconds > 0 || isResending) return;

    setIsResending(true);
    setOtpError(null);
    setResendInfo(null);
    try {
      const deviceId = getOrCreateDeviceId();
      const response = await authApi.resendOtp({
        verificationId: activeVerificationId,
        deviceId,
      });
      setResendInfo(response.message || "A new OTP has been sent to your registered email.");
      setCooldownSeconds(OTP_RESEND_COOLDOWN_SECONDS);
      setOtpDigits(Array(6).fill(""));
      setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 50);
    } catch (err) {
      const { errorInfo } = categorizeApiError(err, "/auth/resend-otp");
      setOtpError(errorInfo.message || "Could not resend OTP. Please try again.");
    } finally {
      setIsResending(false);
    }
  };

  const handleBackToCredentials = () => {
    dispatch(resetOtpState());
    setStep("credentials");
    setVerificationId(null);
    setOtpDigits(Array(6).fill(""));
    setOtpError(null);
    setResendInfo(null);
    setSubmitError(null);
    setPassword("");
    setTouched((t) => ({ ...t, password: false }));
  };

  const displayError = submitError || reduxError?.message;

  return (
    <AuthSplitLayout label="Trainer sign in">
      {step === "credentials" ? (
        <>
          <h1 className="text-2xl font-bold text-[#3A2A22]">Trainer Login</h1>
          <p className="mt-1 text-sm text-[#8C7A70]">
            Sign in to manage your assigned courses.
          </p>

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            {displayError && <AuthAlert>{displayError}</AuthAlert>}

            <AuthField
              id="email"
              label="Email"
              icon="mail"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(value) => {
                setEmail(value);
                setSubmitError(null);
                dispatch(resetAuthError());
              }}
              onBlur={() => setTouched((t) => ({ ...t, email: true }))}
              placeholder="you@teqcertify.com"
              error={touched.email ? errors.email : undefined}
              describedBy="email-error"
            />

            <AuthField
              id="password"
              label="Password"
              icon="lock"
              type="password"
              autoComplete="current-password"
              labelAside={<AuthLink href="/forgot-password">Forgot Password?</AuthLink>}
              value={password}
              onChange={(value) => {
                setPassword(value);
                setSubmitError(null);
                dispatch(resetAuthError());
              }}
              onBlur={() => setTouched((t) => ({ ...t, password: true }))}
              placeholder="••••••••"
              error={touched.password ? errors.password : undefined}
              describedBy="password-error"
            />

            <AuthSubmitButton loading={isSubmitting || status === "LOADING"} loadingLabel="Signing in...">
              Sign In
            </AuthSubmitButton>
          </form>
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={handleBackToCredentials}
            className="mb-3 flex items-center gap-1 text-xs font-medium text-[#8C7A70] hover:text-[#DE896A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>

          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#DE896A]" />
            <h1 className="text-2xl font-bold text-[#3A2A22]">Verify Your Account</h1>
          </div>
          <p className="mt-1 text-sm text-[#8C7A70]">
            We&apos;ve sent a 6-digit OTP to your registered email
            {email ? ` (${maskEmail(email)})` : ""}.
          </p>

          <form onSubmit={handleVerifyOtp} noValidate className="mt-6 space-y-4">
            {otpError && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-600">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{otpError}</span>
              </div>
            )}
            {resendInfo && !otpError && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-700">
                {resendInfo}
              </div>
            )}

            <div className="flex justify-between gap-2">
              {otpDigits.map((digit, i) => (
                <input
                  key={i}
                  ref={(el) => {
                    otpInputRefs.current[i] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleOtpDigitChange(i, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(i, e)}
                  onPaste={handleOtpPaste}
                  className="h-12 w-11 rounded-xl border border-[#F0DED4] bg-white text-center text-lg font-semibold text-[#3A2A22] transition-colors focus:border-[#DE896A] focus:outline-none focus:ring-2 focus:ring-[#DE896A]/20"
                />
              ))}
            </div>

            <button
              type="submit"
              disabled={isVerifying || status === "LOADING"}
              className="h-11 w-full rounded-xl bg-[#DE896A] text-white shadow-sm shadow-[#DE896A]/30 hover:bg-[#D47A5A] active:bg-[#C26D4D] font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 flex items-center justify-center gap-2 group mt-2"
            >
              {isVerifying || status === "LOADING" ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Verifying...
                </>
              ) : (
                <>
                  Verify OTP
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </>
              )}
            </button>

            <div className="pt-2 text-center text-xs text-[#8C7A70]">
              Didn&apos;t receive the OTP?{" "}
              {cooldownSeconds > 0 ? (
                <span className="font-medium text-[#C7B6AC]">
                  Resend in {cooldownSeconds}s
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={isResending}
                  className="font-semibold text-[#DE896A] hover:underline disabled:opacity-50"
                >
                  {isResending ? "Resending..." : "Resend OTP"}
                </button>
              )}
            </div>
          </form>
        </>
      )}
    </AuthSplitLayout>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={<PageLoader label="Getting your workspace ready…" />}
    >
      <LoginContent />
    </Suspense>
  );
}
