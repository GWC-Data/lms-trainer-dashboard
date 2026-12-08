"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { loginThunk, logoutThunk, resetAuthError } from "@/store/slices/authSlice";
import { getOrCreateDeviceId } from "@/lib/deviceId";
import { PageLoader } from "@/components/ui/PageLoader";
import type { ApiErrorInfo } from "@/services/types/common.types";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { AuthAlert, AuthField, AuthLink, AuthSubmitButton } from "@/components/auth/AuthFields";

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

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();

  const { user, status, error: reduxError, isBootstrapping } = useAppSelector((state) => state.auth);

  const [email, setEmail] = useState(searchParams?.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState<{ email?: boolean; password?: boolean }>({});
  const [submitError, setSubmitError] = useState<string | null>(
    searchParams?.get("error") ?? null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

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

      // On success the response is the session (the API has set the cookies and the
      // store holds the user), so the redirect effect above takes over.
      if (!loginThunk.fulfilled.match(resultAction)) {
        const errPayload = resultAction.payload as ApiErrorInfo | undefined;
        setSubmitError(
          errPayload?.message || "Invalid credentials. Please verify your email and password."
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const displayError = submitError || reduxError?.message;

  return (
    <AuthSplitLayout label="Trainer sign in">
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
